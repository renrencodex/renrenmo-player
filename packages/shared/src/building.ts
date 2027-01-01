export * from './buildingCatalog';

import {
  BASE_BUILDING_BLUEPRINTS, BUILDING_BLUEPRINTS, BUILDING_BLUEPRINT_IDS, BUILDING_BODY_HEIGHT,
  BUILDING_BUFFER, BUILDING_CHUNK_COVERAGE, BUILDING_CHUNK_SIZE, BUILDING_COLLAPSE_RATIO,
  BUILDING_DOOR_APPROACH_DEPTH, BUILDING_MAX_DEPTH,
  BUILDING_MAX_FLOORS, BUILDING_MAX_HEIGHT, BUILDING_MAX_INTERIOR_FURNITURE,
  BUILDING_MAX_PER_CHUNK, BUILDING_MAX_PIECES, BUILDING_MAX_WIDTH, BUILDING_MATERIALS, BUILDING_MATERIAL_IDS,
  BUILDING_PART_DEFS, BUILDING_PART_IDS, BUILDING_PARTS, BUILDING_REMOVE_REFUND, BUILDING_SCHEMA_VERSION, BUILDING_TONES,
  buildingFurnitureSize, buildingPartSize, buildingPieceSize, isBuildingBlueprintId, isBuildingFurnitureId,
  isBuildingMaterialId, isBuildingPartId, isBuildingRotation,
} from './buildingCatalog';
import type {
  BuildingBlueprint, BuildingBlueprintId, BuildingMaterialId, BuildingPartId, BuildingPiece, BuildingRotation,
} from './buildingCatalog';

export type BuildingProblemCode =
  | 'version'
  | 'empty'
  | 'pieceLimit'
  | 'bounds'
  | 'overlap'
  | 'unknownPart'
  | 'lockedPart'
  | 'material'
  | 'tone'
  | 'rotation'
  | 'coordinates'
  | 'doorRequired'
  | 'interior'
  | 'mapBounds'
  | 'bufferOverlap'
  | 'chunkCount'
  | 'chunkCoverage';

export interface BuildingProblem {
  code: BuildingProblemCode;
  message: string;
  piece?: number;
  floor?: number;
}

export interface BuildingValidationOptions {
  /** 该角色已解锁的图纸；基础套始终可用。 */
  unlocked?: readonly BuildingBlueprintId[];
  /** 是否要求至少有一扇门；编辑中间态可关闭。 */
  requireDoor?: boolean;
  /** 是否允许空蓝图；用于清空和编辑草稿。 */
  allowEmpty?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function blueprintUnlockedBy(unlocked: readonly BuildingBlueprintId[] | undefined, id: BuildingBlueprintId): boolean {
  return id === 'base' || unlocked?.includes(id) === true;
}

/** 账号解锁记录清洗。基础套始终保留，非法项丢弃，输出按目录顺序稳定排列。 */
export function readBuildingUnlocks(value: unknown): BuildingBlueprintId[] {
  const unlocked = new Set<BuildingBlueprintId>(BASE_BUILDING_BLUEPRINTS);
  if (Array.isArray(value)) {
    for (const item of value) if (isBuildingBlueprintId(item)) unlocked.add(item);
  }
  return BUILDING_BLUEPRINT_IDS.filter(id => unlocked.has(id));
}

/** 使用一张图纸：消耗在物品层处理，解锁记录对同一图纸幂等。 */
export function unlockBuildingBlueprint(current: readonly BuildingBlueprintId[], id: BuildingBlueprintId): BuildingBlueprintId[] {
  const unlocked = new Set(current);
  unlocked.add('base');
  unlocked.add(id);
  return BUILDING_BLUEPRINT_IDS.filter(item => unlocked.has(item));
}

export function availableBuildingParts(unlocked: readonly BuildingBlueprintId[] = BASE_BUILDING_BLUEPRINTS): BuildingPartId[] {
  return BUILDING_PART_IDS.filter(id => blueprintUnlockedBy(unlocked, BUILDING_PARTS[id].blueprint));
}

export function interiorProblem(value: unknown): BuildingProblem | null {
  if (!isRecord(value) || !Array.isArray(value.floors)) {
    return { code: 'interior', message: '屋内布置格式无效' };
  }
  if (value.floors.length > BUILDING_MAX_FLOORS) {
    return { code: 'interior', message: `屋内最多 ${BUILDING_MAX_FLOORS} 层` };
  }
  const floors = new Set<number>();
  let total = 0;
  for (let floorIndex = 0; floorIndex < value.floors.length; floorIndex++) {
    const rawFloor = value.floors[floorIndex];
    if (!isRecord(rawFloor)) return { code: 'interior', message: '屋内层数格式无效', floor: floorIndex };
    const floor = rawFloor.floor;
    if (floor !== 0 && floor !== 1) return { code: 'interior', message: '屋内层号只能是 0 或 1', floor: floorIndex };
    if (floors.has(floor)) return { code: 'interior', message: '屋内层重复', floor };
    floors.add(floor);
    if (!Array.isArray(rawFloor.furniture)) return { code: 'interior', message: '屋内家具列表无效', floor };
    const occupied = new Set<number>();
    for (let index = 0; index < rawFloor.furniture.length; index++) {
      const raw = rawFloor.furniture[index];
      if (!isRecord(raw)) return { code: 'interior', message: '家具数据无效', floor };
      if (++total > BUILDING_MAX_INTERIOR_FURNITURE) {
        return { code: 'interior', message: `家具总数不能超过 ${BUILDING_MAX_INTERIOR_FURNITURE}` };
      }
      const item = raw.item;
      if (!isBuildingFurnitureId(item)) return { code: 'interior', message: '未知的家具类型', floor };
      const rotation = raw.rotation;
      if (!isBuildingRotation(rotation)) return { code: 'interior', message: '家具朝向无效', floor };
      const tone = raw.tone;
      if (typeof tone !== 'number' || !Number.isInteger(tone) || tone < 0 || tone >= BUILDING_TONES.length) {
        return { code: 'interior', message: '家具色调无效', floor };
      }
      const x = raw.x, z = raw.z;
      if (typeof x !== 'number' || typeof z !== 'number' || !Number.isInteger(x) || !Number.isInteger(z)) {
        return { code: 'interior', message: '家具位置无效', floor };
      }
      const [width, depth] = buildingFurnitureSize(item, rotation);
      if (x < 0 || z < 0 || x + width > BUILDING_MAX_WIDTH || z + depth > BUILDING_MAX_DEPTH) {
        return { code: 'interior', message: '家具超出屋内网格', floor };
      }
      for (let dz = 0; dz < depth; dz++) for (let dx = 0; dx < width; dx++) {
        const key = (z + dz) * 16 + x + dx;
        if (occupied.has(key)) return { code: 'interior', message: '家具位置重叠', floor };
        occupied.add(key);
      }
    }
  }
  return null;
}

/**
 * 校验整份建筑蓝图。除结构、边界和重叠外，还会核对图纸解锁、材料匹配与门的需求。
 * 远景和空白蓝图可由 allowEmpty 放行，编辑中间态可关闭 requireDoor。
 */
export function blueprintProblem(value: unknown, options: BuildingValidationOptions = {}): BuildingProblem | null {
  if (!isRecord(value)) return { code: 'version', message: '营建蓝图格式无效' };
  if (value.version !== BUILDING_SCHEMA_VERSION) return { code: 'version', message: '营建蓝图版本不匹配' };
  if (!Array.isArray(value.pieces)) return { code: 'version', message: '营建体块列表无效' };
  if (value.pieces.length > BUILDING_MAX_PIECES) {
    return { code: 'pieceLimit', message: `营建最多 ${BUILDING_MAX_PIECES} 个体块` };
  }
  if (!value.pieces.length && !options.allowEmpty) return { code: 'empty', message: '营建至少要有一个体块' };
  const occupied = new Set<number>();
  let doors = 0;
  for (let index = 0; index < value.pieces.length; index++) {
    const raw = value.pieces[index];
    if (!isRecord(raw)) return { code: 'coordinates', message: '体块数据无效', piece: index };
    const part = raw.part;
    if (!isBuildingPartId(part)) return { code: 'unknownPart', message: '未知的营建部件', piece: index };
    const definition = BUILDING_PART_DEFS[part];
    if (!blueprintUnlockedBy(options.unlocked, definition.blueprint)) {
      return { code: 'lockedPart', message: `蓝图未解锁：${BUILDING_BLUEPRINTS[definition.blueprint].name}`, piece: index };
    }
    const material = raw.material;
    if (!isBuildingMaterialId(material) || !definition.materials.includes(material)) {
      return { code: 'material', message: '该部件不能使用这种材料', piece: index };
    }
    if (typeof raw.tone !== 'number' || !Number.isInteger(raw.tone) || raw.tone < 0 || raw.tone >= BUILDING_TONES.length) {
      return { code: 'tone', message: '体块色调无效', piece: index };
    }
    if (!isBuildingRotation(raw.rotation)) return { code: 'rotation', message: '体块朝向无效', piece: index };
    const x = raw.x, y = raw.y, z = raw.z;
    if (typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number' ||
      !Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z)) {
      return { code: 'coordinates', message: '体块坐标无效', piece: index };
    }
    const size = buildingPartSize(part, raw.rotation);
    if (x < 0 || z < 0 || y < 0 ||
      x + size[0] > BUILDING_MAX_WIDTH || z + size[2] > BUILDING_MAX_DEPTH || y + size[1] > BUILDING_MAX_HEIGHT) {
      return { code: 'bounds', message: `体块超出 ${BUILDING_MAX_WIDTH}×${BUILDING_MAX_DEPTH}×${BUILDING_MAX_HEIGHT} 米网格`, piece: index };
    }
    for (let yy = y; yy < y + size[1]; yy++) {
      for (let zz = z; zz < z + size[2]; zz++) {
        for (let xx = x; xx < x + size[0]; xx++) {
          const key = (yy * BUILDING_MAX_DEPTH + zz) * BUILDING_MAX_WIDTH + xx;
          if (occupied.has(key)) return { code: 'overlap', message: '两个体块占用了同一格', piece: index };
          occupied.add(key);
        }
      }
    }
    if (definition.door) doors++;
  }
  if (options.requireDoor && !doors) return { code: 'doorRequired', message: '营建至少需要一扇门' };
  if (value.interior !== undefined) {
    const problem = interiorProblem(value.interior);
    if (problem) return problem;
  }
  return null;
}

export interface BuildingBounds {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  minY: number;
  maxY: number;
  width: number;
  depth: number;
  height: number;
}

export function blueprintBounds(blueprint: BuildingBlueprint): BuildingBounds | null {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  for (const piece of blueprint.pieces) {
    if (!isBuildingPartId(piece.part)) continue;
    const size = buildingPieceSize(piece);
    minX = Math.min(minX, piece.x);
    minZ = Math.min(minZ, piece.z);
    maxX = Math.max(maxX, piece.x + size[0] - 1);
    maxZ = Math.max(maxZ, piece.z + size[2] - 1);
    minY = Math.min(minY, piece.y);
    maxY = Math.max(maxY, piece.y + size[1] - 1);
  }
  if (!Number.isFinite(minX)) return null;
  return { minX, minZ, maxX, maxZ, minY, maxY,
    width: maxX - minX + 1, depth: maxZ - minZ + 1, height: maxY - minY + 1 };
}

export interface GridCell {
  x: number;
  z: number;
}

export interface DoorSite extends GridCell {
  rotation: BuildingRotation;
}

export interface BuildingOccupancy {
  /** 玩家身高范围内的实体格，参与地面寻路。 */
  movement: GridCell[];
  /** 玩家身高范围内的不透明实体格，参与远程视线。 */
  sight: GridCell[];
  doors: DoorSite[];
}

function cellsFromKeys(keys: Set<number>): GridCell[] {
  return [...keys].sort((a, b) => a - b).map(key => ({ x: key % 16, z: Math.floor(key / 16) }));
}

/** 生成建筑本地网格里的移动/视线阻挡格与门位置。悬空或高于 2 米的体块不挡地面。 */
export function blueprintOccupancy(blueprint: BuildingBlueprint): BuildingOccupancy {
  const movement = new Set<number>();
  const sight = new Set<number>();
  const doors: DoorSite[] = [];
  for (const piece of blueprint.pieces) {
    if (!isBuildingPartId(piece.part)) continue;
    const definition = BUILDING_PART_DEFS[piece.part];
    const size = buildingPieceSize(piece);
    const inBodyHeight = piece.y < BUILDING_BODY_HEIGHT && piece.y + size[1] > 0;
    for (let zz = piece.z; zz < piece.z + size[2]; zz++) for (let xx = piece.x; xx < piece.x + size[0]; xx++) {
      const key = zz * 16 + xx;
      if (inBodyHeight && definition.movement) movement.add(key);
      if (inBodyHeight && definition.sight) sight.add(key);
    }
    if (definition.door) doors.push({ x: piece.x, z: piece.z, rotation: piece.rotation });
  }
  return { movement: cellsFromKeys(movement), sight: cellsFromKeys(sight), doors };
}

/** 门正前方 2 格深的通道格，用于防止别人用体块或建筑堵门。 */
export function doorApproachCells(piece: BuildingPiece): GridCell[] {
  if (!isBuildingPartId(piece.part) || !BUILDING_PART_DEFS[piece.part].door) return [];
  const [width, , depth] = buildingPieceSize(piece);
  const cells: GridCell[] = [];
  if (piece.rotation === 0) {
    for (let dz = 0; dz < BUILDING_DOOR_APPROACH_DEPTH; dz++) for (let dx = 0; dx < width; dx++) {
      cells.push({ x: piece.x + dx, z: piece.z + depth + dz });
    }
  } else if (piece.rotation === 2) {
    for (let dz = 0; dz < BUILDING_DOOR_APPROACH_DEPTH; dz++) for (let dx = 0; dx < width; dx++) {
      cells.push({ x: piece.x + dx, z: piece.z - 1 - dz });
    }
  } else if (piece.rotation === 1) {
    for (let dx = 0; dx < BUILDING_DOOR_APPROACH_DEPTH; dx++) for (let dz = 0; dz < depth; dz++) {
      cells.push({ x: piece.x + width + dx, z: piece.z + dz });
    }
  } else {
    for (let dx = 0; dx < BUILDING_DOOR_APPROACH_DEPTH; dx++) for (let dz = 0; dz < depth; dz++) {
      cells.push({ x: piece.x - 1 - dx, z: piece.z + dz });
    }
  }
  return cells;
}

/** 找到覆盖指定本地格的体块下标；没有时返回 -1。 */
export function pieceIndexAtCell(blueprint: BuildingBlueprint, x: number, y: number, z: number): number {
  for (let index = blueprint.pieces.length - 1; index >= 0; index--) {
    const piece = blueprint.pieces[index];
    if (!isBuildingPartId(piece.part)) continue;
    const size = buildingPieceSize(piece);
    if (x >= piece.x && x < piece.x + size[0] && y >= piece.y && y < piece.y + size[1] &&
      z >= piece.z && z < piece.z + size[2]) return index;
  }
  return -1;
}

export interface BuildingRect {
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface BuildingPlacement {
  /** 蓝图本地 (0,0) 对应的世界格坐标。 */
  originX: number;
  originZ: number;
  blueprint: BuildingBlueprint;
}

export function placementRect(placement: BuildingPlacement): BuildingRect | null {
  const bounds = blueprintBounds(placement.blueprint);
  if (!bounds) return null;
  return {
    x: placement.originX + bounds.minX,
    z: placement.originZ + bounds.minZ,
    w: bounds.width,
    d: bounds.depth,
  };
}

export function expandRect(rect: BuildingRect, margin: number): BuildingRect {
  return { x: rect.x - margin, z: rect.z - margin, w: rect.w + margin * 2, d: rect.d + margin * 2 };
}

export function rectsOverlap(a: BuildingRect, b: BuildingRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.z < b.z + b.d && a.z + a.d > b.z;
}

export function rectIntersection(a: BuildingRect, b: BuildingRect): BuildingRect | null {
  const x = Math.max(a.x, b.x), z = Math.max(a.z, b.z);
  const right = Math.min(a.x + a.w, b.x + b.w), bottom = Math.min(a.z + a.d, b.z + b.d);
  if (right <= x || bottom <= z) return null;
  return { x, z, w: right - x, d: bottom - z };
}

/** 两栋建筑各自外扩缓冲带后不得重叠。 */
export function placementsConflict(a: BuildingPlacement, b: BuildingPlacement, buffer = BUILDING_BUFFER): boolean {
  const ra = placementRect(a), rb = placementRect(b);
  if (!ra || !rb) return false;
  return rectsOverlap(expandRect(ra, buffer), expandRect(rb, buffer));
}

export interface PlacementProblemOptions {
  mapSize?: number;
  buffer?: number;
}

/** 检查世界落点是否在地图内、是否与其他建筑的缓冲带重叠。蓝图结构由 blueprintProblem 负责。 */
export function placementProblem(
  placement: BuildingPlacement,
  others: readonly BuildingPlacement[],
  options: PlacementProblemOptions = {},
): BuildingProblem | null {
  const rect = placementRect(placement);
  if (!rect) return { code: 'empty', message: '营建至少需要一个体块' };
  if (options.mapSize !== undefined) {
    if (rect.x < 0 || rect.z < 0 || rect.x + rect.w > options.mapSize || rect.z + rect.d > options.mapSize) {
      return { code: 'mapBounds', message: '营建超出地图边界' };
    }
  }
  for (const other of others) {
    if (placementsConflict(placement, other, options.buffer)) {
      return { code: 'bufferOverlap', message: '营建外框与其他营建的缓冲带重叠' };
    }
  }
  return null;
}

export interface ChunkQuotaProblem extends BuildingProblem {
  chunkX?: number;
  chunkZ?: number;
}

export interface ChunkQuotaOptions {
  chunkSize?: number;
  maxPerChunk?: number;
  maxCoverage?: number;
  /** 每个区块可建面积；可传函数排除禁建区。默认整块 64×64。 */
  buildableArea?: number | ((chunkX: number, chunkZ: number) => number);
}

/** 区块限额：每个被候选建筑触及的区块都检查建筑数与覆盖面积。 */
export function chunkQuotaProblem(
  existing: readonly BuildingPlacement[],
  candidate: BuildingPlacement,
  options: ChunkQuotaOptions = {},
): ChunkQuotaProblem | null {
  const candidateRect = placementRect(candidate);
  if (!candidateRect) return { code: 'empty', message: '营建至少需要一个体块' };
  const chunkSize = options.chunkSize ?? BUILDING_CHUNK_SIZE;
  const maxPerChunk = options.maxPerChunk ?? BUILDING_MAX_PER_CHUNK;
  const maxCoverage = options.maxCoverage ?? BUILDING_CHUNK_COVERAGE;
  const minChunkX = Math.floor(candidateRect.x / chunkSize);
  const maxChunkX = Math.floor((candidateRect.x + candidateRect.w - 1) / chunkSize);
  const minChunkZ = Math.floor(candidateRect.z / chunkSize);
  const maxChunkZ = Math.floor((candidateRect.z + candidateRect.d - 1) / chunkSize);
  for (let cz = minChunkZ; cz <= maxChunkZ; cz++) for (let cx = minChunkX; cx <= maxChunkX; cx++) {
    const chunkRect: BuildingRect = { x: cx * chunkSize, z: cz * chunkSize, w: chunkSize, d: chunkSize };
    const candidatePart = rectIntersection(candidateRect, chunkRect);
    if (!candidatePart) continue;
    let count = 1;
    let area = candidatePart.w * candidatePart.d;
    for (const other of existing) {
      const rect = placementRect(other);
      if (!rect) continue;
      const part = rectIntersection(rect, chunkRect);
      if (!part) continue;
      count++;
      area += part.w * part.d;
    }
    if (count > maxPerChunk) {
      return { code: 'chunkCount', message: `该区块最多建 ${maxPerChunk} 项营建`, chunkX: cx, chunkZ: cz };
    }
    const available = typeof options.buildableArea === 'function'
      ? options.buildableArea(cx, cz)
      : options.buildableArea ?? chunkSize * chunkSize;
    if (available > 0 && area > available * maxCoverage + 1e-9) {
      return { code: 'chunkCoverage', message: '该区块营建占地超过可建面积上限', chunkX: cx, chunkZ: cz };
    }
  }
  return null;
}

export type BuildingMaterialCounts = Partial<Record<BuildingMaterialId, number>>;

export function pieceMaterialCost(piece: BuildingPiece): BuildingMaterialCounts {
  if (!isBuildingPartId(piece.part) || !isBuildingMaterialId(piece.material)) return {};
  const definition = BUILDING_PART_DEFS[piece.part];
  if (!definition.materials.includes(piece.material)) return {};
  const counts: BuildingMaterialCounts = { [piece.material]: definition.units };
  if (definition.extra) {
    for (const material of BUILDING_MATERIAL_IDS) {
      const quantity = definition.extra[material];
      if (quantity) counts[material] = (counts[material] ?? 0) + quantity;
    }
  }
  return counts;
}

export interface BuildingCost {
  materials: BuildingMaterialCounts;
  gold: number;
}

export function blueprintCost(blueprint: BuildingBlueprint): BuildingCost {
  const materials: BuildingMaterialCounts = {};
  for (const piece of blueprint.pieces) {
    const counts = pieceMaterialCost(piece);
    for (const material of BUILDING_MATERIAL_IDS) {
      const quantity = counts[material];
      if (quantity) materials[material] = (materials[material] ?? 0) + quantity;
    }
  }
  let gold = 0;
  for (const material of BUILDING_MATERIAL_IDS) {
    const quantity = materials[material];
    if (quantity) gold += quantity * BUILDING_MATERIALS[material].price;
  }
  return { materials, gold };
}

/** 主动拆除单块返还的材料：向下取整，目录成本为偶数所以正好一半。 */
export function pieceRefund(piece: BuildingPiece): BuildingMaterialCounts {
  const counts: BuildingMaterialCounts = {};
  const cost = pieceMaterialCost(piece);
  for (const material of BUILDING_MATERIAL_IDS) {
    const quantity = cost[material];
    if (!quantity) continue;
    const refund = Math.floor(quantity * BUILDING_REMOVE_REFUND);
    if (refund > 0) counts[material] = refund;
  }
  return counts;
}

export function piecesRefund(pieces: readonly BuildingPiece[]): BuildingMaterialCounts {
  const total: BuildingMaterialCounts = {};
  for (const piece of pieces) {
    const refund = pieceRefund(piece);
    for (const material of BUILDING_MATERIAL_IDS) {
      const quantity = refund[material];
      if (quantity) total[material] = (total[material] ?? 0) + quantity;
    }
  }
  return total;
}

export function buildingCollapseThreshold(totalPieces: number): number {
  if (!Number.isInteger(totalPieces) || totalPieces <= 0) return 0;
  return Math.ceil(totalPieces * BUILDING_COLLAPSE_RATIO);
}

export function buildingCollapsed(totalPieces: number, destroyedPieces: number): boolean {
  const threshold = buildingCollapseThreshold(totalPieces);
  return threshold > 0 && destroyedPieces >= threshold;
}

/** 建筑外观体块的紧凑二进制编码；室内布置不在这里，单独随 JSONB 保存。 */
export const BUILDING_CODEC_VERSION = 1;
const CODEC_MAGIC_0 = 0x52;
const CODEC_MAGIC_1 = 0x42;

function comparePieces(a: BuildingPiece, b: BuildingPiece): number {
  return a.y - b.y || a.z - b.z || a.x - b.x ||
    BUILDING_PART_IDS.indexOf(a.part) - BUILDING_PART_IDS.indexOf(b.part) ||
    BUILDING_MATERIAL_IDS.indexOf(a.material) - BUILDING_MATERIAL_IDS.indexOf(b.material) ||
    a.tone - b.tone || a.rotation - b.rotation;
}

function packPiece(piece: BuildingPiece): number {
  if (!isBuildingPartId(piece.part)) throw new Error('蓝图包含未知部件');
  if (!isBuildingMaterialId(piece.material)) throw new Error('蓝图包含未知材料');
  if (!Number.isInteger(piece.x) || !Number.isInteger(piece.y) || !Number.isInteger(piece.z) ||
    piece.x < 0 || piece.x > 15 || piece.z < 0 || piece.z > 15 || piece.y < 0 || piece.y > 7) {
    throw new Error('体块坐标超出编码范围');
  }
  if (!Number.isInteger(piece.tone) || piece.tone < 0 || piece.tone > 15) throw new Error('体块色调超出编码范围');
  if (!isBuildingRotation(piece.rotation)) throw new Error('体块朝向无效');
  const partIndex = BUILDING_PART_IDS.indexOf(piece.part);
  const materialIndex = BUILDING_MATERIAL_IDS.indexOf(piece.material);
  if (partIndex > 31 || materialIndex > 15) throw new Error('营建目录超出编码容量');
  return (piece.x & 15) | ((piece.z & 15) << 4) | ((piece.rotation & 3) << 8) |
    ((piece.y & 7) << 10) | ((partIndex & 31) << 13) | ((materialIndex & 15) << 18) | ((piece.tone & 15) << 22);
}

export function encodeBuildingBlueprint(blueprint: BuildingBlueprint): Uint8Array {
  if (blueprint.pieces.length > BUILDING_MAX_PIECES) throw new Error(`营建最多 ${BUILDING_MAX_PIECES} 个体块`);
  const pieces = [...blueprint.pieces].sort(comparePieces);
  const bytes = new Uint8Array(6 + pieces.length * 4);
  bytes[0] = CODEC_MAGIC_0;
  bytes[1] = CODEC_MAGIC_1;
  bytes[2] = BUILDING_CODEC_VERSION;
  bytes[3] = 0;
  bytes[4] = pieces.length & 255;
  bytes[5] = (pieces.length >>> 8) & 255;
  for (let index = 0; index < pieces.length; index++) {
    const word = packPiece(pieces[index]);
    const at = 6 + index * 4;
    bytes[at] = word & 255;
    bytes[at + 1] = (word >>> 8) & 255;
    bytes[at + 2] = (word >>> 16) & 255;
    bytes[at + 3] = (word >>> 24) & 255;
  }
  return bytes;
}

export function decodeBuildingBlueprint(bytes: Uint8Array): BuildingBlueprint | null {
  if (bytes.length < 6 || bytes[0] !== CODEC_MAGIC_0 || bytes[1] !== CODEC_MAGIC_1 ||
    bytes[2] !== BUILDING_CODEC_VERSION || bytes[3] !== 0) return null;
  const count = bytes[4] | (bytes[5] << 8);
  if (count > BUILDING_MAX_PIECES || bytes.length !== 6 + count * 4) return null;
  const pieces: BuildingPiece[] = [];
  for (let index = 0; index < count; index++) {
    const at = 6 + index * 4;
    const word = (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0;
    const x = word & 15;
    const z = (word >>> 4) & 15;
    const rotation = (word >>> 8) & 3;
    const y = (word >>> 10) & 7;
    const partIndex = (word >>> 13) & 31;
    const materialIndex = (word >>> 18) & 15;
    const tone = (word >>> 22) & 15;
    const part = BUILDING_PART_IDS[partIndex];
    const material = BUILDING_MATERIAL_IDS[materialIndex];
    if (!part || !material || tone >= BUILDING_TONES.length || !isBuildingRotation(rotation)) return null;
    pieces.push({ part, material, tone, x, y, z, rotation });
  }
  const blueprint: BuildingBlueprint = { version: BUILDING_SCHEMA_VERSION, pieces };
  if (blueprintProblem(blueprint, {
    unlocked: BUILDING_BLUEPRINT_IDS,
    allowEmpty: true,
  })) return null;
  return blueprint;
}
