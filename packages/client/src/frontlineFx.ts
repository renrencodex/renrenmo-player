import * as THREE from 'three';
import { FRONTLINE } from '@mmo/shared';
import type { Faction, PvpStateView } from '@mmo/shared';

const STONE_COLOR = 0xf4b06f;
const TIDE_COLOR = 0x7ee4ee;
const CORE_COLOR = 0xffe08a;

/** 裂隙前线的世界内标记：核心、光柱与双方前线营地圈。几何体只建一次，随事件显隐。 */
export class FrontlineFx {
  private readonly group = new THREE.Group();
  private readonly core = new THREE.Group();
  private readonly coreMat: THREE.MeshBasicMaterial;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly campMeshes: Record<Faction, THREE.Mesh>;
  private readonly campMats: Record<Faction, THREE.MeshBasicMaterial>;
  private readonly supplyMeshes: THREE.Mesh[] = [];
  private readonly supplyMat: THREE.MeshBasicMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private shown = false;

  constructor(private readonly scene: THREE.Scene) {
    const coreGeo = new THREE.OctahedronGeometry(.48, 0);
    const beamGeo = new THREE.CylinderGeometry(.08, .22, 20, 8, 1, true);
    const ringGeo = new THREE.RingGeometry(FRONTLINE.campRadius - .5, FRONTLINE.campRadius, 40);
    const supplyGeo = new THREE.OctahedronGeometry(.3, 0);
    this.geometries.push(coreGeo, beamGeo, ringGeo, supplyGeo);
    this.coreMat = new THREE.MeshBasicMaterial({ color: CORE_COLOR, transparent: true, opacity: .9 });
    this.beamMat = new THREE.MeshBasicMaterial({
      color: CORE_COLOR, transparent: true, opacity: .22, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    const coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
    coreMesh.position.y = 1.5;
    const beam = new THREE.Mesh(beamGeo, this.beamMat);
    beam.position.y = 10;
    this.core.add(coreMesh, beam);
    this.core.visible = false;
    this.group.add(this.core);

    const makeCamp = (faction: Faction): { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial } => {
      const mat = new THREE.MeshBasicMaterial({
        color: faction === 'stonewatch' ? STONE_COLOR : TIDE_COLOR,
        transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = .12;
      mesh.visible = false;
      return { mesh, mat };
    };
    const stone = makeCamp('stonewatch'), tide = makeCamp('tidebound');
    this.campMeshes = { stonewatch: stone.mesh, tidebound: tide.mesh };
    this.campMats = { stonewatch: stone.mat, tidebound: tide.mat };
    this.supplyMat = new THREE.MeshBasicMaterial({ color: 0x9ce88a, transparent: true, opacity: .88 });
    for (let i = 0; i < FRONTLINE.supplyMax; i++) {
      const mesh = new THREE.Mesh(supplyGeo, this.supplyMat);
      mesh.visible = false;
      this.supplyMeshes.push(mesh);
    }
    this.group.matrixAutoUpdate = false;
    this.group.add(stone.mesh, tide.mesh, ...this.supplyMeshes);
    scene.add(this.group);
  }

  update(serverNow: number, state: PvpStateView | null, carrier: { x: number; z: number } | null): void {
    const frontline = state?.frontline ?? null;
    if (!frontline) {
      if (this.shown) {
        this.shown = false;
        this.core.visible = false;
        this.campMeshes.stonewatch.visible = false;
        this.campMeshes.tidebound.visible = false;
        for (const mesh of this.supplyMeshes) mesh.visible = false;
      }
      return;
    }
    this.shown = true;
    for (const faction of ['stonewatch', 'tidebound'] as const) {
      const camp = frontline.camps[faction];
      const mesh = this.campMeshes[faction];
      mesh.position.x = camp.x;
      mesh.position.z = camp.z;
      mesh.visible = true;
      this.campMats[faction].opacity = .38 + .12 * Math.sin(serverNow / 420 + (faction === 'stonewatch' ? 0 : 1.6));
    }
    for (let i = 0; i < this.supplyMeshes.length; i++) {
      const mesh = this.supplyMeshes[i]!;
      const supply = frontline.supplies[i];
      mesh.visible = !!supply;
      if (!supply) continue;
      mesh.position.set(supply.x, .85 + .12 * Math.sin(serverNow / 320 + i * 1.7), supply.z);
      mesh.rotation.y = serverNow / 700 + i;
      this.supplyMat.opacity = .74 + .18 * Math.sin(serverNow / 240);
    }
    const core = frontline.core;
    const visible = core.state !== 'respawning';
    this.core.visible = visible;
    if (!visible) return;
    const pos = core.state === 'ground' ? core : (carrier ?? core);
    this.core.position.set(pos.x, 0, pos.z);
    const faction = core.state === 'carried' ? core.carrierFaction : null;
    const color = faction === 'stonewatch' ? STONE_COLOR : faction === 'tidebound' ? TIDE_COLOR : CORE_COLOR;
    this.coreMat.color.setHex(color);
    this.beamMat.color.setHex(color);
    this.coreMat.opacity = .78 + .16 * Math.sin(serverNow / 190);
    this.beamMat.opacity = .16 + .08 * Math.sin(serverNow / 260);
    this.core.rotation.y = serverNow / 900;
  }

  dispose(): void {
    this.scene.remove(this.group);
    for (const geo of this.geometries) geo.dispose();
    this.coreMat.dispose();
    this.beamMat.dispose();
    this.supplyMat.dispose();
    this.campMats.stonewatch.dispose();
    this.campMats.tidebound.dispose();
  }
}
