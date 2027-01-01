import { CAPITAL_CITY } from './capital';
import { Terrain } from './map';
import type { GameMap, Obstacle } from './map';
import {
  BUILDING_MAX_PER_CHUNK, BUILDING_CHUNK_COVERAGE, BUILDING_CHUNK_SIZE,
  blueprintOccupancy, blueprintProblem, chunkQuotaProblem,
  doorApproachCells, isBuildingPartId, placementProblem, placementRect, rectsOverlap,
} from './building';
import type { BuildingPlacement, BuildingProblem, BuildingBlueprintId, BuildingRect, GridCell } from './building';
import type { PathObstacleOverlay } from './pathfinding';

export type BuildingZoneProblemCode =
  | 'zoneBounds'
  | 'zoneCapital'
  | 'zoneTerrain'
  | 'zoneStructure'
  | 'zoneProtected'
  | 'zoneClearable'
  | 'zoneBlocked';

export interface BuildingWorldProblem extends Omit<BuildingProblem, 'code'> {
  code: BuildingProblem['code'] | BuildingZoneProblemCode;
  cells?: GridCell[];
}

export interface ProtectedCircle {
  x: number;
  z: number;
  radius: number;
}

interface BuildingSiteRules {
  circles: ProtectedCircle[];
  /** 不可清除的地形物件格：房屋、城墙、摊位、围栏等。 */
  structures: Map<number, Obstacle>;
  /** 可用工具清除的普通树石格。 */
  clearable: Map<number, Obstacle>;
}

const rulesCache = new WeakMap<GameMap, BuildingSiteRules>();

const OBJECT_RADIUS: Record<string, number> = {
  portal: 5,
  chest: 3,
  campfire: 4,
  forge: 4,
  mine: 3,
  timber: 3,
  hearth: 3,
};

function isClearableObstacle(obstacle: Obstacle): boolean {
  return obstacle.kind === 'tree' || obstacle.kind === 'rock';
}

function obstacleCells(obstacle: Obstacle): GridCell[] {
  const cells: GridCell[] = [];
  for (let z = obstacle.z; z < obstacle.z + obstacle.d; z++)
    for (let x = obstacle.x; x < obstacle.x + obstacle.w; x++) cells.push({ x, z });
  return cells;
}

function siteRules(map: GameMap): BuildingSiteRules {
  const cached = rulesCache.get(map);
  if (cached) return cached;
  const rules: BuildingSiteRules = { circles: [], structures: new Map(), clearable: new Map() };
  const addCircle = (x: number, z: number, radius: number) => {
    if (Number.isFinite(x) && Number.isFinite(z)) rules.circles.push({ x, z, radius });
  };
  for (const object of map.sites?.objects ?? []) {
    const radius = OBJECT_RADIUS[object.kind] ?? 3;
    addCircle(object.x, object.z, radius);
    addCircle(object.at.x, object.at.z, radius);
  }
  for (const story of map.sites?.story ?? []) addCircle(story.x, story.z, 3);
  for (const discovery of map.expansion?.discoveries ?? []) addCircle(discovery.x, discovery.z, 3);
  for (const obstacle of map.obstacles) {
    const target = isClearableObstacle(obstacle) ? rules.clearable : rules.structures;
    for (const cell of obstacleCells(obstacle)) target.set(cell.z * map.size + cell.x, obstacle);
  }
  rulesCache.set(map, rules);
  return rules;
}

function circleTouchesRect(circle: ProtectedCircle, rect: BuildingRect): boolean {
  const nearestX = Math.min(rect.x + rect.w, Math.max(rect.x, circle.x));
  const nearestZ = Math.min(rect.z + rect.d, Math.max(rect.z, circle.z));
  return Math.hypot(nearestX - circle.x, nearestZ - circle.z) < circle.radius;
}

export function isClearableNature(obstacle: Obstacle | undefined): boolean {
  return !!obstacle && isClearableObstacle(obstacle);
}

/**
 * 检查建筑世界落点是否在可建范围内。主城石板区、道路、桥面、水域、固定建筑和关键交互点
 * 都不可动工；普通树石必须先用工具清除，再在 cleared 传入已清除的格下标（z * size + x）。
 */
export function buildingZoneProblem(map: GameMap, rect: BuildingRect, cleared?: ReadonlySet<number>): BuildingWorldProblem | null {
  const { size } = map;
  if (rect.x < 0 || rect.z < 0 || rect.x + rect.w > size || rect.z + rect.d > size) {
    return { code: 'zoneBounds', message: '此处超出地图范围' };
  }
  if (rectsOverlap(rect, CAPITAL_CITY.ground)) {
    return { code: 'zoneCapital', message: '主城范围不能营建' };
  }
  const rules = siteRules(map);
  for (let z = rect.z; z < rect.z + rect.d; z++) for (let x = rect.x; x < rect.x + rect.w; x++) {
    const terrain = map.terrain[z * size + x];
    if (terrain === Terrain.Water || terrain === Terrain.Road || terrain === Terrain.Bridge || terrain === Terrain.Village) {
      return { code: 'zoneTerrain', message: '道路、桥面、水面和石板地面不能营建' };
    }
  }
  for (const circle of rules.circles) {
    if (circleTouchesRect(circle, rect)) return { code: 'zoneProtected', message: '离关键设施或交互点太近' };
  }
  const blocking: GridCell[] = [];
  for (let z = rect.z; z < rect.z + rect.d; z++) for (let x = rect.x; x < rect.x + rect.w; x++) {
    const index = z * size + x;
    if (rules.structures.has(index)) return { code: 'zoneStructure', message: '这里有固定物件或围挡，不能营建' };
    const clearable = rules.clearable.get(index);
    if (clearable && !cleared?.has(index)) {
      blocking.push({ x, z });
      continue;
    }
    if (map.blocked[index] === 1 && !clearable) return { code: 'zoneBlocked', message: '此处地面不可营建' };
  }
  if (blocking.length) {
    return { code: 'zoneClearable', message: '需要先清除这里的树木或石块', cells: blocking };
  }
  return null;
}

/** 建筑落点占用的可清除树石格，供客户端提示需要清理的目标。 */
export function clearableCellsUnderRect(map: GameMap, rect: BuildingRect): GridCell[] {
  const rules = siteRules(map);
  const cells: GridCell[] = [];
  for (let z = rect.z; z < rect.z + rect.d; z++) for (let x = rect.x; x < rect.x + rect.w; x++) {
    if (rules.clearable.has(z * map.size + x)) cells.push({ x, z });
  }
  return cells;
}

export interface PathOverlayCell {
  index: number;
  movement: 0 | 1 | 2;
  sight: 0 | 1 | 2;
}

export interface PlacedBuilding extends BuildingPlacement {
  id: string;
  ownerCharacterId: number;
  revision: number;
}

export interface BuildingPlacementCheckOptions {
  unlocked?: readonly BuildingBlueprintId[];
  requireDoor?: boolean;
  buffer?: number;
  cleared?: ReadonlySet<number>;
  maxPerChunk?: number;
  maxCoverage?: number;
  buildableArea?: number | ((chunkX: number, chunkZ: number) => number);
}

/** 综合校验蓝图、地图边界、缓冲冲突、禁建区和每区块限额；服务端和客户端共用。 */
export function buildingWorldProblem(
  map: GameMap,
  existing: readonly BuildingPlacement[],
  placement: BuildingPlacement,
  options: BuildingPlacementCheckOptions = {},
): BuildingWorldProblem | null {
  const blueprint = blueprintProblem(placement.blueprint, {
    unlocked: options.unlocked,
    requireDoor: options.requireDoor ?? true,
    allowEmpty: false,
  });
  if (blueprint) return blueprint;
  const rect = placementRect(placement);
  if (!rect) return { code: 'empty', message: '营建至少需要一个体块' };
  const mapProblem = placementProblem(placement, existing, { mapSize: map.size, buffer: options.buffer });
  if (mapProblem) return mapProblem;
  const zone = buildingZoneProblem(map, rect, options.cleared);
  if (zone) return zone;
  const quota = chunkQuotaProblem(existing, placement, {
    maxPerChunk: options.maxPerChunk,
    maxCoverage: options.maxCoverage,
    buildableArea: options.buildableArea,
  });
  if (quota) return quota;
  return null;
}

/**
 * 主世界的动态建筑与清除记录。只改覆盖层，不修改静态 GameMap；
 * 寻路、视线和后续区块同步都从这里读取覆盖结果。
 */
export class BuildingWorld implements PathObstacleOverlay {
  readonly size: number;
  version = 0;
  private readonly buildings = new Map<string, PlacedBuilding>();
  /** 每个格子被建筑占用的次数；悬挑和二层只计入各自阻挡层。 */
  private readonly movementCounts: Uint16Array;
  private readonly sightCounts: Uint16Array;
  private readonly clearedNature = new Set<number>();
  private readonly dirtyOverlay = new Set<number>();
  private readonly chunkBuildings = new Map<number, Set<string>>();

  constructor(readonly map: GameMap) {
    this.size = map.size;
    const cells = map.size * map.size;
    this.movementCounts = new Uint16Array(cells);
    this.sightCounts = new Uint16Array(cells);
  }

  get buildingCount(): number { return this.buildings.size; }
  get clearedCount(): number { return this.clearedNature.size; }

  building(id: string): PlacedBuilding | undefined { return this.buildings.get(id); }
  list(): PlacedBuilding[] { return [...this.buildings.values()]; }
  clearedCells(): Set<number> { return new Set(this.clearedNature); }

  private eachOccupied(placement: BuildingPlacement, visit: (index: number, kind: 'movement' | 'sight', delta: number) => void,
    delta = 1): void {
    const occupancy = blueprintOccupancy(placement.blueprint);
    for (const cell of occupancy.movement) {
      const x = placement.originX + cell.x, z = placement.originZ + cell.z;
      if (x >= 0 && z >= 0 && x < this.size && z < this.size) {
        this.dirtyOverlay.add(z * this.size + x); visit(z * this.size + x, 'movement', delta);
      }
    }
    for (const cell of occupancy.sight) {
      const x = placement.originX + cell.x, z = placement.originZ + cell.z;
      if (x >= 0 && z >= 0 && x < this.size && z < this.size) {
        this.dirtyOverlay.add(z * this.size + x); visit(z * this.size + x, 'sight', delta);
      }
    }
  }

  private chunkKeysFor(placement: BuildingPlacement): number[] {
    const rect = placementRect(placement);
    if (!rect) return [];
    const keys = new Set<number>();
    const minX = Math.floor(rect.x / BUILDING_CHUNK_SIZE), maxX = Math.floor((rect.x + rect.w - 1) / BUILDING_CHUNK_SIZE);
    const minZ = Math.floor(rect.z / BUILDING_CHUNK_SIZE), maxZ = Math.floor((rect.z + rect.d - 1) / BUILDING_CHUNK_SIZE);
    for (let cz = minZ; cz <= maxZ; cz++) for (let cx = minX; cx <= maxX; cx++)
      keys.add(cz * 4096 + cx);
    return [...keys];
  }

  private trackChunks(placement: PlacedBuilding): void {
    for (const key of this.chunkKeysFor(placement)) {
      let set = this.chunkBuildings.get(key);
      if (!set) { set = new Set(); this.chunkBuildings.set(key, set); }
      set.add(placement.id);
    }
  }

  private untrackChunks(placement: PlacedBuilding): void {
    for (const key of this.chunkKeysFor(placement)) {
      const set = this.chunkBuildings.get(key);
      if (!set) continue;
      set.delete(placement.id);
      if (!set.size) this.chunkBuildings.delete(key);
    }
  }

  /** 已通过 buildingWorldProblem 的落点加入覆盖层。同一编号请先移除再替换。 */
  addBuilding(placement: PlacedBuilding): void {
    if (this.buildings.has(placement.id)) throw new Error('营建编号重复');
    this.eachOccupied(placement, (index, kind, delta) => {
      if (kind === 'movement') this.movementCounts[index] = (this.movementCounts[index] ?? 0) + delta;
      else this.sightCounts[index] = (this.sightCounts[index] ?? 0) + delta;
    });
    this.buildings.set(placement.id, placement);
    this.trackChunks(placement);
    this.version++;
  }

  replaceBuilding(placement: PlacedBuilding): boolean {
    const current = this.buildings.get(placement.id);
    if (!current) return false;
    this.untrackChunks(current);
    this.eachOccupied(current, (index, kind, delta) => {
      if (kind === 'movement') this.movementCounts[index] = Math.max(0, (this.movementCounts[index] ?? 0) + delta);
      else this.sightCounts[index] = Math.max(0, (this.sightCounts[index] ?? 0) + delta);
    }, -1);
    this.eachOccupied(placement, (index, kind, delta) => {
      if (kind === 'movement') this.movementCounts[index] = (this.movementCounts[index] ?? 0) + delta;
      else this.sightCounts[index] = (this.sightCounts[index] ?? 0) + delta;
    });
    this.buildings.set(placement.id, placement);
    this.trackChunks(placement);
    this.version++;
    return true;
  }

  removeBuilding(id: string): boolean {
    const current = this.buildings.get(id);
    if (!current) return false;
    this.untrackChunks(current);
    this.eachOccupied(current, (index, kind, delta) => {
      if (kind === 'movement') this.movementCounts[index] = Math.max(0, (this.movementCounts[index] ?? 0) + delta);
      else this.sightCounts[index] = Math.max(0, (this.sightCounts[index] ?? 0) + delta);
    }, -1);
    this.buildings.delete(id);
    this.version++;
    return true;
  }

  /** 读档时恢复已清除格；不要求再查地图物件。 */
  restoreCleared(cells: readonly { x: number; z: number }[]): void {
    let changed = false;
    for (const cell of cells) {
      if (cell.x < 0 || cell.z < 0 || cell.x >= this.size || cell.z >= this.size) continue;
      const index = cell.z * this.size + cell.x;
      if (this.clearedNature.has(index)) continue;
      this.clearedNature.add(index);
      this.dirtyOverlay.add(index);
      changed = true;
    }
    if (changed) this.version++;
  }

  /** 清除普通树石：只接受地图里本来就有的 tree/rock 物件，重复清除不递增版本。 */
  clearNature(obstacle: Obstacle): GridCell[] | null {
    if (!isClearableObstacle(obstacle)) return null;
    if (!this.map.obstacles.includes(obstacle)) return null;
    const changed: GridCell[] = [];
    for (const cell of obstacleCells(obstacle)) {
      const index = cell.z * this.size + cell.x;
      if (this.clearedNature.has(index)) continue;
      this.clearedNature.add(index);
      this.dirtyOverlay.add(index);
      changed.push(cell);
    }
    if (changed.length) this.version++;
    return changed;
  }

  private movementOverride(index: number): boolean | undefined {
    if (this.movementCounts[index]) return true;
    if (this.clearedNature.has(index)) return false;
    return undefined;
  }

  private sightOverride(index: number): boolean | undefined {
    if (this.sightCounts[index]) return true;
    if (this.clearedNature.has(index)) return false;
    return undefined;
  }

  movement(cx: number, cz: number): boolean | undefined {
    if (cx < 0 || cz < 0 || cx >= this.size || cz >= this.size) return undefined;
    return this.movementOverride(cz * this.size + cx);
  }

  sight(cx: number, cz: number): boolean | undefined {
    if (cx < 0 || cz < 0 || cx >= this.size || cz >= this.size) return undefined;
    return this.sightOverride(cz * this.size + cx);
  }

  movementBlocked(x: number, z: number): boolean {
    const cx = Math.floor(x), cz = Math.floor(z);
    if (cx < 0 || cz < 0 || cx >= this.size || cz >= this.size) return true;
    const index = cz * this.size + cx;
    const override = this.movementOverride(index);
    return override === undefined ? this.map.blocked[index] === 1 : override;
  }

  sightBlocked(x: number, z: number): boolean {
    const cx = Math.floor(x), cz = Math.floor(z);
    if (cx < 0 || cz < 0 || cx >= this.size || cz >= this.size) return true;
    const index = cz * this.size + cx;
    const override = this.sightOverride(index);
    return override === undefined ? this.map.blocked[index] === 1 : override;
  }


  /** 查询某个 64 米区块内占地相交的建筑，供入世界同步按区块下发。 */
  buildingsInChunk(cx: number, cz: number): PlacedBuilding[] {
    const ids = this.chunkBuildings.get(cz * 4096 + cx);
    if (!ids?.size) return [];
    return [...ids].sort().map(id => this.buildings.get(id)!).filter(Boolean);
  }

  /** 超时或重连时可直接读取当前全部覆盖快照，用于重启后的寻路 worker 初始化。 */
  overlaySnapshot(): PathOverlayCell[] {
    const cells = new Set<number>(this.clearedNature);
    const collection = (placement: PlacedBuilding) => {
      const occupancy = blueprintOccupancy(placement.blueprint);
      for (const cell of occupancy.movement) {
        const x = placement.originX + cell.x, z = placement.originZ + cell.z;
        if (x >= 0 && z >= 0 && x < this.size && z < this.size) cells.add(z * this.size + x);
      }
      for (const cell of occupancy.sight) {
        const x = placement.originX + cell.x, z = placement.originZ + cell.z;
        if (x >= 0 && z >= 0 && x < this.size && z < this.size) cells.add(z * this.size + x);
      }
    };
    for (const building of this.buildings.values()) collection(building);
    return [...cells].sort((a, b) => a - b).map(index => {
      const movement = this.movementOverride(index);
      const sight = this.sightOverride(index);
      return { index, movement: movement === undefined ? 0 : movement ? 1 : 2,
        sight: sight === undefined ? 0 : sight ? 1 : 2 };
    });
  }

  /** 取走自上次调用以来有变化的格覆盖，供寻路线程增量同步。 */
  takeOverlayChanges(): PathOverlayCell[] {
    if (!this.dirtyOverlay.size) return [];
    const indexes = [...this.dirtyOverlay].sort((a, b) => a - b);
    this.dirtyOverlay.clear();
    return indexes.map(index => {
      const movement = this.movementOverride(index);
      const sight = this.sightOverride(index);
      return { index, movement: movement === undefined ? 0 : movement ? 1 : 2,
        sight: sight === undefined ? 0 : sight ? 1 : 2 };
    });
  }

  buildingAt(x: number, z: number): PlacedBuilding | undefined {
    for (const building of this.buildings.values()) {
      const rect = placementRect(building);
      if (rect && x >= rect.x && x < rect.x + rect.w && z >= rect.z && z < rect.z + rect.d) return building;
    }
    return undefined;
  }

  /** 门交互点与正前方 2 格深通道格，供客户端和后续脚本共用。 */
  doors(): { buildingId: string; ownerCharacterId: number; x: number; z: number; rotation: number; approach: GridCell[] }[] {
    const result: { buildingId: string; ownerCharacterId: number; x: number; z: number; rotation: number; approach: GridCell[] }[] = [];
    for (const building of this.buildings.values()) {
      for (const piece of building.blueprint.pieces) {
        if (!isBuildingPartId(piece.part) || piece.part !== 'door') continue;
        result.push({
          buildingId: building.id,
          ownerCharacterId: building.ownerCharacterId,
          x: building.originX + piece.x,
          z: building.originZ + piece.z,
          rotation: piece.rotation,
          approach: doorApproachCells(piece).map(cell => ({ x: building.originX + cell.x, z: building.originZ + cell.z })),
        });
      }
    }
    return result;
  }
}

/** 把建筑状态交给后续的寻路器使用；覆盖层必须在每次寻路前读取最新版本。 */
export function pathOverlayFor(world: BuildingWorld): PathObstacleOverlay {
  return world;
}

/** 读档或运行时检查已有建筑是否仍在可建范围；不修改覆盖层。 */
export function existingPlacementProblem(map: GameMap, placement: PlacedBuilding, cleared?: ReadonlySet<number>): BuildingWorldProblem | null {
  const blueprint = blueprintProblem(placement.blueprint, { unlocked: ['base', 'ember'], requireDoor: true });
  if (blueprint) return blueprint;
  const rect = placementRect(placement);
  if (!rect) return { code: 'empty', message: '营建至少需要一个体块' };
  return buildingZoneProblem(map, rect, cleared);
}

export const BUILDING_ZONE_LIMITS = {
  chunkSize: BUILDING_CHUNK_SIZE,
  maxPerChunk: BUILDING_MAX_PER_CHUNK,
  maxCoverage: BUILDING_CHUNK_COVERAGE,
  maxWidth: 12,
  maxDepth: 12,
} as const;
