import { describe, expect, it } from 'vitest';
import { MAP_MONSTER_ELITE, MAP_MONSTER_RARE } from '@mmo/shared';
import type { MapMonsterMark } from '@mmo/shared';
import { hitMonsterMarker, layoutMonsterMarkers, MONSTER_BADGE } from '../src/monsterMapMarkers';

const center = { x: 362, z: 362 };
const side = 720;
const scale = 1;

function regular(id: number, x: number, z: number, level = 5): MapMonsterMark {
  return [id, 0, x, z, level, 0];
}
function rare(id: number, x: number, z: number, respawnAt?: number): MapMonsterMark {
  return respawnAt === undefined
    ? [id, 6, x, z, 25, MAP_MONSTER_RARE | MAP_MONSTER_ELITE]
    : [id, 6, x, z, 25, MAP_MONSTER_RARE | MAP_MONSTER_ELITE, respawnAt];
}

describe('世界地图怪物标记布局', () => {
  it('总览按屏幕格汇总普通怪，放大后按重叠程度拆分，稀有怪始终单独显示', () => {
    const marks = [
      regular(1, 360, 360), regular(2, 366, 364),
      regular(3, 460, 360), regular(4, 470, 360),
      rare(5, 361, 361), rare(6, 362, 362, 9000),
    ];
    const overview = layoutMonsterMarkers(marks, center, scale, side, false);
    const regularClusters = overview.filter(m => !m.rare);
    const rares = overview.filter(m => m.rare);
    expect(rares).toHaveLength(2);
    expect(rares.find(m => m.marks[0][0] === 6)).toMatchObject({ dead: true, respawnAt: 9000 });
    expect(regularClusters.reduce((sum, m) => sum + m.count, 0)).toBe(4);
    expect(regularClusters.some(m => m.count >= 2)).toBe(true);

    const detailed = layoutMonsterMarkers(marks, center, scale * 3, side, true);
    expect(detailed.filter(m => !m.rare).reduce((sum, m) => sum + m.count, 0)).toBe(4);
    // 缩放 3 倍后画面坐标分开，四只普通怪都应独立显示。
    expect(detailed.filter(m => !m.rare)).toHaveLength(4);
    expect(detailed.filter(m => m.rare)).toHaveLength(2);
  });

  it('屏幕外怪物被裁掉，命中包含汇总角标', () => {
    const markers = layoutMonsterMarkers([
      regular(1, 10, 10), regular(2, 12, 12), regular(3, 900, 900),
      rare(4, 800, 900),
    ], center, scale, side, false);
    expect(markers.some(m => m.marks.some(mark => mark[0] === 3 || mark[0] === 4))).toBe(false);
    const cluster = markers.find(m => m.count === 2)!;
    expect(hitMonsterMarker(markers, { x: cluster.x, z: cluster.z })).toBe(cluster);
    expect(hitMonsterMarker(markers, {
      x: cluster.x + MONSTER_BADGE.x * cluster.unit, z: cluster.z + MONSTER_BADGE.z * cluster.unit,
    })).toBe(cluster);
    expect(hitMonsterMarker(markers, { x: cluster.x + 80, z: cluster.z + 80 })).toBeUndefined();
  });
});
