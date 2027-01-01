import {
  MAX_MONSTER_RESPAWN_CHECKS_PER_TICK, MEME_MONSTER_RESPAWN_MAX_MS, MEME_MONSTER_RESPAWN_MIN_MS, MONSTER_CORPSE_MS,
  MONSTER_RARE_RESPAWN_MAX_MS, MONSTER_RARE_RESPAWN_MIN_MS, MONSTER_RESPAWN_CANDIDATES, MONSTER_RESPAWN_MIN_MS,
  MONSTER_RESPAWN_MAX_MS, MONSTER_RESPAWN_RETRY_MS, MONSTER_RESPAWN_TERRITORY_RADIUS, MONSTER_RESPAWN_TERRITORY_RETRIES,
  mulberry32,
} from '@mmo/shared';
import type { Point } from '@mmo/shared';
import type { Monster } from './entity';

interface RespawnState {
  random: () => number;
  nextTryAt: number;
  cursor: number;
  localCursor: number;
  localMisses: number;
  /** 第一次死亡时的驻点，作为这只怪固定的活动领地中心，避免连续重生慢慢漂走。 */
  territoryX: number;
  territoryZ: number;
  local: readonly Point[];
}

/** 死亡时只抽取一次；重试不能延长冷却或消耗掉落、日常活动的随机序列。 */
export function monsterRespawnDelay(random: number): number {
  return MONSTER_RESPAWN_MIN_MS + Math.floor(random * (MONSTER_RESPAWN_MAX_MS - MONSTER_RESPAWN_MIN_MS + 1));
}

/** 稀有精英的冷却明显长于普通怪，但仍只抽一次。 */
export function rareRespawnDelay(random: number): number {
  return MONSTER_RARE_RESPAWN_MIN_MS + Math.floor(random * (MONSTER_RARE_RESPAWN_MAX_MS - MONSTER_RARE_RESPAWN_MIN_MS + 1));
}

/** 梗怪换一只回来得更快，死了不用等十几分钟。 */
export function memeRespawnDelay(random: number): number {
  return MEME_MONSTER_RESPAWN_MIN_MS + Math.floor(random * (MEME_MONSTER_RESPAWN_MAX_MS - MEME_MONSTER_RESPAWN_MIN_MS + 1));
}

const CELL = MONSTER_RESPAWN_TERRITORY_RADIUS;
const cellKey = (x: number, z: number) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);

export class MonsterRespawns {
  private readonly states = new WeakMap<Monster, RespawnState>();
  /** 同一片栖息地共用候选点数组，空间索引只建一次。 */
  private readonly habitatGrids = new WeakMap<readonly Point[], Map<number, Point[]>>();
  private cursor = 0;
  constructor(private readonly seed: number) {}

  private grid(points: readonly Point[]): Map<number, Point[]> {
    let grid = this.habitatGrids.get(points);
    if (grid) return grid;
    grid = new Map();
    for (const point of points) {
      const key = cellKey(point.x, point.z);
      const cell = grid.get(key);
      if (cell) cell.push(point); else grid.set(key, [point]);
    }
    this.habitatGrids.set(points, grid);
    return grid;
  }

  private territoryPoints(points: readonly Point[], x: number, z: number): Point[] {
    const grid = this.grid(points), cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), found: Point[] = [];
    const r2 = MONSTER_RESPAWN_TERRITORY_RADIUS * MONSTER_RESPAWN_TERRITORY_RADIUS;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const cell = grid.get((cx + dx) * 4096 + (cz + dz));
      if (!cell) continue;
      for (const point of cell) if ((point.x - x) ** 2 + (point.z - z) ** 2 <= r2) found.push(point);
    }
    return found;
  }

  /** delayScale 只作用于普通怪：栖息地越空，同一片区域的怪回来得越快。 */
  onDeath(m: Monster, now: number, delayScale = 1): void {
    if (m.monsterKind === 'ancientDragon' || m.relicGuard || m.hunter || m.clone || m.surge) {
      // 世界首领的复活截止时间由整场结算的数据库回执指定；遗迹守卫、猎手、分身和涌动怪不复活。
      m.respawnAt = Infinity;
      return;
    }
    let state = this.states.get(m);
    if (!state) {
      state = {
        random: mulberry32(this.seed ^ Math.imul(m.id, 0x85ebca6b)),
        nextTryAt: 0, cursor: 0, localCursor: 0, localMisses: 0,
        territoryX: m.homeX, territoryZ: m.homeZ, local: [],
      };
      this.states.set(m, state);
    }
    const base = m.memeId ? memeRespawnDelay(state.random())
      : m.rare ? rareRespawnDelay(state.random()) : monsterRespawnDelay(state.random());
    const scale = m.rare || !Number.isFinite(delayScale) ? 1 : Math.min(1, Math.max(.25, delayScale));
    // 尸体保留时间计入冷却；倍率只缩短等待，不改变随机区间顺序。
    m.respawnAt = now + (scale === 1 ? base : Math.max(MONSTER_CORPSE_MS, Math.round(base * scale)));
    state.nextTryAt = m.respawnAt;
    state.localMisses = 0;
    const points = m.habitat?.points ?? [];
    state.local = this.territoryPoints(points, state.territoryX, state.territoryZ);
    const tile = state.random();
    state.cursor = points.length ? Math.floor(tile * points.length) : 0;
    state.localCursor = state.local.length ? Math.floor(tile * state.local.length) : 0;
  }

  update(monsters: readonly Monster[], now: number, canSpawn: (m: Monster, point: Point) => boolean,
    spawn: (m: Monster, point: Point, now: number) => void): void {
    let budget = MAX_MONSTER_RESPAWN_CHECKS_PER_TICK;
    const start = this.cursor;
    for (let offset = 0; offset < monsters.length; offset++) {
      const index = (start + offset) % monsters.length, m = monsters[index];
      this.cursor = (index + 1) % monsters.length;
      const state = this.states.get(m);
      if (!m.dead || !m.habitat || !state || now < m.respawnAt || now < state.nextTryAt) continue;
      const points = m.habitat.points;
      if (!points.length) { state.nextTryAt = now + MONSTER_RESPAWN_RETRY_MS; continue; }
      if (!budget) break;
      state.nextTryAt = now + MONSTER_RESPAWN_RETRY_MS;
      let checks = Math.min(MONSTER_RESPAWN_CANDIDATES, budget);
      let spawned = false;
      const tryPoint = (point: Point) => {
        budget--; checks--;
        // 不在原格原地刷新，避免尸体刚消失又立刻出现在同一位置。
        if (Math.floor(point.x) === Math.floor(m.homeX) && Math.floor(point.z) === Math.floor(m.homeZ)) return false;
        if (!canSpawn(m, point)) return false;
        spawn(m, point, now);
        spawned = true;
        return true;
      };
      // 先在固定领地内换点；领地连续拥挤时才回退到整片栖息地，既稳定又好找。
      if (state.local.length && state.localMisses < MONSTER_RESPAWN_TERRITORY_RETRIES) {
        const localChecks = Math.min(checks, state.local.length);
        for (let i = 0; i < localChecks && !spawned; i++) {
          const point = state.local[state.localCursor];
          state.localCursor = (state.localCursor + 1) % state.local.length;
          tryPoint(point);
        }
        if (!spawned) state.localMisses++;
      }
      if (!spawned && checks > 0) {
        // 领地没有候选或连续失败后，从原栖息地的游标继续检查，保证不会永久缺额。
        const globalChecks = Math.min(checks, points.length);
        for (let i = 0; i < globalChecks && !spawned; i++) {
          const point = points[state.cursor];
          state.cursor = (state.cursor + 1) % points.length;
          tryPoint(point);
        }
      }
      if (spawned) state.localMisses = 0;
      // 从下一只继续，优先照顾还没有得到检查额度的怪物。
      if (!budget) break;
    }
  }
}
