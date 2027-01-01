import { MAP_MONSTER_ELITE, MAP_MONSTER_RARE } from '@mmo/shared';
import type { MapMonsterMark, Point } from '@mmo/shared';

/** 超过这个倍率（相对全图总览）后不再按格子汇总，改为逐个图标并按重叠轻度合并。 */
export const MONSTER_DETAIL_ZOOM = 1.75;
export const MONSTER_BADGE = { x: 9, z: 6, radius: 7.5 };

export interface MonsterMapMarker {
  /** 画布 CSS 像素坐标。 */
  x: number;
  z: number;
  /** 世界坐标，供点选导航或放大时居中。 */
  anchor: Point;
  marks: MapMonsterMark[];
  count: number;
  /** REGULAR_MONSTER_KINDS 下标，汇总时取数量最多的物种。 */
  kind: number;
  level: number;
  minLevel: number;
  maxLevel: number;
  elite: boolean;
  rare: boolean;
  dead: boolean;
  respawnAt?: number;
  unit: number;
}

interface Cluster {
  x: number; z: number;
  anchorX: number; anchorZ: number;
  marks: MapMonsterMark[];
  elite: boolean;
  rare: boolean;
  dead: boolean;
  respawnAt?: number;
  unit: number;
  sumLevel: number;
  minLevel: number;
  maxLevel: number;
}

function finish(cluster: Cluster): MonsterMapMarker {
  const marks = cluster.marks;
  const counts = new Map<number, number>();
  for (const mark of marks) counts.set(mark[1], (counts.get(mark[1]) ?? 0) + 1);
  let kind = marks[0]?.[1] ?? 0, best = 0;
  for (const [candidate, count] of counts) if (count > best || (count === best && candidate < kind)) { best = count; kind = candidate; }
  const count = marks.length;
  return {
    x: cluster.x, z: cluster.z,
    anchor: { x: cluster.anchorX, z: cluster.anchorZ },
    marks, count, kind,
    level: Math.round(cluster.sumLevel / count),
    minLevel: cluster.minLevel, maxLevel: cluster.maxLevel,
    elite: cluster.elite, rare: cluster.rare, dead: cluster.dead,
    ...(cluster.respawnAt === undefined ? {} : { respawnAt: cluster.respawnAt }),
    unit: cluster.unit,
  };
}

function clusterOf(mark: MapMonsterMark, x: number, z: number, unit: number): Cluster {
  const flags = mark[5], respawnAt = mark.length > 6 ? mark[6] : undefined;
  return {
    x, z, anchorX: mark[2], anchorZ: mark[3], marks: [mark],
    elite: (flags & MAP_MONSTER_ELITE) !== 0,
    rare: (flags & MAP_MONSTER_RARE) !== 0,
    dead: respawnAt !== undefined,
    ...(respawnAt === undefined ? {} : { respawnAt }),
    unit, sumLevel: mark[4], minLevel: mark[4], maxLevel: mark[4],
  };
}

function merge(target: Cluster, mark: MapMonsterMark, x: number, z: number): void {
  const flags = mark[5], respawnAt = mark.length > 6 ? mark[6] : undefined;
  const count = target.marks.length;
  target.marks.push(mark);
  target.x = (target.x * count + x) / (count + 1);
  target.z = (target.z * count + z) / (count + 1);
  target.anchorX = (target.anchorX * count + mark[2]) / (count + 1);
  target.anchorZ = (target.anchorZ * count + mark[3]) / (count + 1);
  target.elite ||= (flags & MAP_MONSTER_ELITE) !== 0;
  target.rare ||= (flags & MAP_MONSTER_RARE) !== 0;
  if (respawnAt !== undefined && (target.respawnAt === undefined || respawnAt < target.respawnAt)) {
    target.dead = true; target.respawnAt = respawnAt;
  }
  target.sumLevel += mark[4];
  target.minLevel = Math.min(target.minLevel, mark[4]);
  target.maxLevel = Math.max(target.maxLevel, mark[4]);
}

/**
 * 把服务端怪物标记投影到世界地图。
 * 总览按屏幕格汇总成带数量的怪物图标；放大后逐个显示，只把贴得很近的普通怪轻度合并。
 * 稀有精英和梗怪无论缩放都单独显示，死亡时保留倒计时。
 */
export function layoutMonsterMarkers(marks: readonly MapMonsterMark[], center: Point, scale: number,
  side: number, zoomed: boolean): MonsterMapMarker[] {
  const unit = side < 420 ? .86 : 1;
  const margin = 24 * unit;
  const project = (mark: MapMonsterMark) => ({
    x: side / 2 + (mark[2] - center.x) * scale,
    z: side / 2 + (mark[3] - center.z) * scale,
  });
  const visible = (p: Point) => p.x >= -margin && p.x <= side + margin && p.z >= -margin && p.z <= side + margin;
  const regular: { mark: MapMonsterMark; x: number; z: number }[] = [];
  const rare: MonsterMapMarker[] = [];
  for (const mark of marks) {
    if (mark[1] < 0 || mark[1] > 6) continue;
    const p = project(mark);
    if (!visible(p)) continue;
    if ((mark[5] & MAP_MONSTER_RARE) !== 0) rare.push(finish(clusterOf(mark, p.x, p.z, unit)));
    else regular.push({ mark, x: p.x, z: p.z });
  }
  const clusters: Cluster[] = [];
  // 总览用较大的合并半径汇总成好点选的数量图标，放大后只合并几乎重叠的图标，避免跨格边界把相邻怪拆开。
  const mergeRadius = (zoomed ? 16 : 48) * unit;
  const grid = new Map<string, Cluster[]>();
  for (const { mark, x, z } of regular) {
    const cx = Math.floor(x / mergeRadius), cz = Math.floor(z / mergeRadius);
    let found: Cluster | undefined, nearest = mergeRadius * mergeRadius;
    for (let dz = -1; dz <= 1 && !found; dz++) for (let dx = -1; dx <= 1 && !found; dx++) {
      for (const candidate of grid.get(`${cx + dx}:${cz + dz}`) ?? []) {
        const distance = (candidate.x - x) ** 2 + (candidate.z - z) ** 2;
        if (distance <= nearest) { nearest = distance; found = candidate; }
      }
    }
    if (found) { merge(found, mark, x, z); continue; }
    const cluster = clusterOf(mark, x, z, unit);
    clusters.push(cluster);
    const key = `${cx}:${cz}`, list = grid.get(key);
    if (list) list.push(cluster); else grid.set(key, [cluster]);
  }
  return [...clusters.map(finish), ...rare];
}

/** 只在已绘制的怪物图标中命中；数量角标也属于该图标。 */
export function hitMonsterMarker(markers: readonly MonsterMapMarker[], tap: Point): MonsterMapMarker | undefined {
  let best: MonsterMapMarker | undefined, nearest = Infinity;
  for (const marker of markers) {
    const badge = marker.count > 1 && Math.hypot(tap.x - marker.x - MONSTER_BADGE.x * marker.unit,
      tap.z - marker.z - MONSTER_BADGE.z * marker.unit) <= (MONSTER_BADGE.radius + 1) * marker.unit;
    const d = Math.hypot(tap.x - marker.x, tap.z - marker.z);
    const limit = (marker.rare || marker.count > 1 ? 17 : 14) * marker.unit;
    if ((badge || d <= limit) && d < nearest) { best = marker; nearest = d; }
  }
  return best;
}
