import * as THREE from 'three';
import { BuildingWorld, decodeBuildingBlueprint, interiorProblem } from '@mmo/shared';
import type {
  BuildingChunkMessage, BuildingClearedMessage, BuildingRemovedMessage, BuildingUpdatedMessage, BuildingWire,
  GameMap, PlacedBuilding,
} from '@mmo/shared';
import { buildBuildingMesh } from './buildingMesh';
import type { BuildingMeshResult } from './buildingMesh';

function decodeBase64(text: string): Uint8Array | null {
  if (typeof text !== 'string' || !text || text.length > 200_000) return null;
  try {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/** 主世界建筑的客户端投影：共享覆盖层驱动寻路预测，独立网格按服务端版本替换。 */
export class BuildingView {
  private readonly meshes = new Map<string, BuildingMeshResult>();
  private readonly clearedCells = new Set<number>();
  onChange: () => void = () => {};
  onClear: (cells: readonly { x: number; z: number }[]) => void = () => {};

  constructor(readonly map: GameMap, private readonly scene: THREE.Scene, readonly overlay: BuildingWorld) {}

  private decode(wire: BuildingWire): PlacedBuilding | null {
    if (typeof wire.id !== 'string' || !Number.isFinite(wire.originX) || !Number.isFinite(wire.originZ)) return null;
    const bytes = decodeBase64(wire.blueprint);
    if (!bytes) return null;
    const blueprint = decodeBuildingBlueprint(bytes);
    if (!blueprint) return null;
    if (wire.interior !== undefined) {
      if (interiorProblem(wire.interior)) return null;
      blueprint.interior = wire.interior;
    }
    return {
      id: wire.id,
      ownerCharacterId: wire.ownerCharacterId,
      originX: wire.originX,
      originZ: wire.originZ,
      revision: wire.revision,
      blueprint,
    };
  }

  private removeMesh(id: string): void {
    const result = this.meshes.get(id);
    if (!result) return;
    this.scene.remove(result.group);
    result.dispose();
    this.meshes.delete(id);
  }

  private addMesh(building: PlacedBuilding): void {
    const result = buildBuildingMesh(building.blueprint);
    result.group.position.set(building.originX, 0, building.originZ);
    this.scene.add(result.group);
    this.meshes.set(building.id, result);
  }

  private upsert(wire: BuildingWire): void {
    const building = this.decode(wire);
    if (!building) return;
    const current = this.overlay.building(building.id);
    if (current && current.revision === building.revision) return;
    this.removeMesh(building.id);
    if (current) this.overlay.removeBuilding(building.id);
    this.overlay.addBuilding(building);
    this.addMesh(building);
    this.onChange();
  }

  private clearCells(indices: readonly number[]): void {
    const cells: { x: number; z: number }[] = [];
    const fresh: { x: number; z: number }[] = [];
    for (const index of indices) {
      if (!Number.isSafeInteger(index) || index < 0 || index >= this.map.size * this.map.size) continue;
      if (this.clearedCells.has(index)) continue;
      this.clearedCells.add(index);
      const cell = { x: index % this.map.size, z: Math.floor(index / this.map.size) };
      cells.push(cell);
      fresh.push(cell);
    }
    if (cells.length) this.overlay.restoreCleared(cells);
    if (fresh.length) this.onClear(fresh);
  }

  receiveChunk(message: BuildingChunkMessage): void {
    this.clearCells(message.cleared);
    for (const wire of message.buildings) this.upsert(wire);
  }

  updated(message: BuildingUpdatedMessage): void {
    this.upsert(message.building);
  }

  removed(message: BuildingRemovedMessage): void {
    this.removeMesh(message.id);
    this.overlay.removeBuilding(message.id);
    this.onChange();
  }

  cleared(message: BuildingClearedMessage): void {
    this.clearCells(message.cells.map(cell => cell.z * this.map.size + cell.x));
  }

  dispose(): void {
    for (const id of [...this.meshes.keys()]) this.removeMesh(id);
  }
}
