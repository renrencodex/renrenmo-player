import {
  BUILDING_MAX_DEPTH, BUILDING_MAX_WIDTH, BUILDING_TONES,
  isBuildingFurnitureId, isBuildingMaterialId, isBuildingPartId, isBuildingRotation,
} from './buildingCatalog';
import type {
  BuildingFurnitureId, BuildingInterior, BuildingMaterialId, BuildingPartId, BuildingRotation,
} from './buildingCatalog';

const BUILDING_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_CELL = 2047;

export function isBuildingId(value: unknown): value is string {
  return typeof value === 'string' && BUILDING_ID.test(value);
}

function cell(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= MAX_CELL;
}

function localCell(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 &&
    value < Math.max(BUILDING_MAX_WIDTH, BUILDING_MAX_DEPTH);
}

function layer(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 7;
}

function requestId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 0x7fffffff;
}

function tone(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value < BUILDING_TONES.length;
}

export interface BuildingWire {
  id: string;
  ownerCharacterId: number;
  originX: number;
  originZ: number;
  revision: number;
  /** encodeBuildingBlueprint 的二进制结果做 base64。 */
  blueprint: string;
  /** 门后屋内布置；没有家具时省略。 */
  interior?: BuildingInterior;
}

export type BuildingErrorReason =
  | 'dead'
  | 'busy'
  | 'combat'
  | 'missing'
  | 'notOwner'
  | 'bounds'
  | 'invalid'
  | 'material'
  | 'bagFull'
  | 'conflict'
  | 'range'
  | 'rejected';

export type BuildingPlaceRequest = {
  t: 'buildingPlace';
  requestId: number;
  buildingId?: string;
  x: number;
  y: number;
  z: number;
  part: BuildingPartId;
  material: BuildingMaterialId;
  tone: number;
  rotation: BuildingRotation;
};

export type BuildingRemoveRequest = {
  t: 'buildingRemove';
  requestId: number;
  buildingId: string;
  x: number;
  y: number;
  z: number;
};

export type BuildingInteriorRequest = {
  t: 'buildingInterior';
  requestId: number;
  buildingId: string;
  action: 'place' | 'remove';
  floor: 0 | 1;
  x: number;
  z: number;
  item?: BuildingFurnitureId;
  rotation?: BuildingRotation;
  tone?: number;
};

export type BuildingClearRequest = { t: 'buildingClear'; requestId: number; x: number; z: number };
export type BuildingSyncRequest = { t: 'buildingSync'; cx: number; cz: number };

export type BuildingResultMessage = {
  t: 'buildingResult';
  requestId: number;
  ok: boolean;
  buildingId?: string;
  reason?: BuildingErrorReason;
  text?: string;
};

export type BuildingChunkMessage = {
  t: 'buildingChunk';
  cx: number;
  cz: number;
  version: number;
  buildings: BuildingWire[];
  cleared: number[];
};

export type BuildingUpdatedMessage = { t: 'buildingUpdated'; building: BuildingWire };
export type BuildingRemovedMessage = { t: 'buildingRemoved'; id: string };
export type BuildingClearedMessage = { t: 'buildingCleared'; cells: { x: number; z: number }[] };

const PLACE_KEYS = ['t', 'requestId', 'buildingId', 'x', 'y', 'z', 'part', 'material', 'tone', 'rotation'] as const;
const REMOVE_KEYS = ['t', 'requestId', 'buildingId', 'x', 'y', 'z'] as const;

function exactKeys(record: Record<string, unknown>, allowed: readonly string[], required: readonly string[]): boolean {
  return Object.keys(record).every(key => allowed.includes(key)) && required.every(key => key in record);
}

export function readBuildingPlace(raw: Record<string, unknown>): BuildingPlaceRequest | null {
  const required = ['t', 'requestId', 'x', 'y', 'z', 'part', 'material', 'tone', 'rotation'];
  if (!exactKeys(raw, PLACE_KEYS, required)) return null;
  if (!requestId(raw.requestId) || !cell(raw.x) || !layer(raw.y) || !cell(raw.z) ||
    !isBuildingPartId(raw.part) || !isBuildingMaterialId(raw.material) ||
    !tone(raw.tone) || !isBuildingRotation(raw.rotation)) return null;
  if (raw.buildingId !== undefined && !isBuildingId(raw.buildingId)) return null;
  return {
    t: 'buildingPlace', requestId: raw.requestId, x: raw.x, y: raw.y, z: raw.z,
    part: raw.part, material: raw.material, tone: raw.tone, rotation: raw.rotation,
    ...(raw.buildingId === undefined ? {} : { buildingId: raw.buildingId }),
  };
}

export function readBuildingRemove(raw: Record<string, unknown>): BuildingRemoveRequest | null {
  if (!exactKeys(raw, REMOVE_KEYS, REMOVE_KEYS)) return null;
  if (!requestId(raw.requestId) || !isBuildingId(raw.buildingId) ||
    !cell(raw.x) || !layer(raw.y) || !cell(raw.z)) return null;
  return { t: 'buildingRemove', requestId: raw.requestId, buildingId: raw.buildingId,
    x: raw.x, y: raw.y, z: raw.z };
}

export function readBuildingInterior(raw: Record<string, unknown>): BuildingInteriorRequest | null {
  const base = ['t', 'requestId', 'buildingId', 'action', 'floor', 'x', 'z'];
  if (raw.action === 'remove') {
    if (!exactKeys(raw, base, base)) return null;
    if (!requestId(raw.requestId) || !isBuildingId(raw.buildingId) || (raw.floor !== 0 && raw.floor !== 1) ||
      !localCell(raw.x) || !localCell(raw.z)) return null;
    return { t: 'buildingInterior', requestId: raw.requestId, buildingId: raw.buildingId,
      action: 'remove', floor: raw.floor, x: raw.x, z: raw.z };
  }
  if (raw.action !== 'place') return null;
  const keys = [...base, 'item', 'rotation', 'tone'] as const;
  if (!exactKeys(raw, keys, keys)) return null;
  if (!requestId(raw.requestId) || !isBuildingId(raw.buildingId) || (raw.floor !== 0 && raw.floor !== 1) ||
    !localCell(raw.x) || !localCell(raw.z) || !isBuildingFurnitureId(raw.item) ||
    !isBuildingRotation(raw.rotation) || !tone(raw.tone)) return null;
  return { t: 'buildingInterior', requestId: raw.requestId, buildingId: raw.buildingId,
    action: 'place', floor: raw.floor, x: raw.x, z: raw.z,
    item: raw.item, rotation: raw.rotation, tone: raw.tone };
}

export function readBuildingClear(raw: Record<string, unknown>): BuildingClearRequest | null {
  const keys = ['t', 'requestId', 'x', 'z'] as const;
  if (!exactKeys(raw, keys, keys)) return null;
  if (!requestId(raw.requestId) || !cell(raw.x) || !cell(raw.z)) return null;
  return { t: 'buildingClear', requestId: raw.requestId, x: raw.x, z: raw.z };
}

export function readBuildingSync(raw: Record<string, unknown>): BuildingSyncRequest | null {
  const keys = ['t', 'cx', 'cz'] as const;
  if (!exactKeys(raw, keys, keys)) return null;
  if (typeof raw.cx !== 'number' || typeof raw.cz !== 'number' ||
    !Number.isSafeInteger(raw.cx) || !Number.isSafeInteger(raw.cz) ||
    raw.cx < 0 || raw.cz < 0 || raw.cx > 1024 || raw.cz > 1024) return null;
  return { t: 'buildingSync', cx: raw.cx, cz: raw.cz };
}
