import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generateMap, MAP_MONSTER_ELITE, MAP_MONSTER_RARE, MONSTER_COUNT, planMonsterSpawns, REGULAR_MONSTER_KINDS, type GameMap, type MapMonsterMark } from '@mmo/shared';
import type { Hud } from '../src/hud';
import { setupHud } from './hudFixture';

const chrome = process.env.MMO_AUTH_TEST_CHROMIUM;
let plannedMarks: MapMonsterMark[] = [];

describe.skipIf(!chrome)('世界地图怪物标记交互', () => {
  let fixture: Awaited<ReturnType<typeof setupHud>>;
  beforeAll(async () => {
    fixture = await setupHud(chrome!);
    const map = generateMap(20261127);
    plannedMarks = planMonsterSpawns(map, MONSTER_COUNT).map((spawn, index) => [
      index + 1, REGULAR_MONSTER_KINDS.indexOf(spawn.kind), spawn.x, spawn.z, spawn.level,
      (spawn.elite ? MAP_MONSTER_ELITE : 0) | (spawn.rare ? MAP_MONSTER_RARE : 0),
    ] as MapMonsterMark);
  }, 60_000);
  afterAll(async () => { await fixture?.browser.close(); });

  it('总览显示汇总图标，点开放大后点单个怪物触发导航，死亡稀有怪保留倒计时', async () => {
    const { page, handle } = await fixture.open(1366, 768, false);
    try {
      const map = generateMap(20261127);
      const data: GameMap = {
        ...map, obstacles: [], blocked: new Uint8Array(), terrain: new Uint8Array(),
        expansion: { ...map.expansion!, biomes: new Uint8Array(), elevation: new Uint8Array() },
      };
      const now = 10_000;
      const marks: MapMonsterMark[] = [
        [1, 0, 360, 360, 5, 0], [2, 0, 366, 364, 5, 0],
        [3, 2, 480, 360, 15, MAP_MONSTER_ELITE], [4, 5, 480, 420, 18, 0],
        [90, 6, 362, 240, 20, MAP_MONSTER_RARE | MAP_MONSTER_ELITE],
        [91, 6, 362, 220, 23, MAP_MONSTER_RARE | MAP_MONSTER_ELITE, now + 65_000],
      ];
      await handle.evaluate((hud: Hud, args: { world: GameMap; marks: MapMonsterMark[]; now: number }) => {
        (window as unknown as { monsterHits: MapMonsterMark[] }).monsterHits = [];
        hud.worldMap.onMonster = mark => (window as unknown as { monsterHits: MapMonsterMark[] }).monsterHits.push(mark);
        hud.worldMap.setMap(args.world, document.createElement('canvas'));
        hud.worldMap.setMines([], () => args.now);
        hud.worldMap.setMonsters(args.marks, () => args.now);
        hud.worldMap.setPlayer(362, 362, 0);
        hud.toggleMap();
      }, { world: data, marks, now });
      await page.waitForTimeout(150);
      const state = await handle.evaluate(async (hud: Hud) => {
        await document.fonts.ready;
        await new Promise(requestAnimationFrame);
        const panel = hud.worldMap;
        const markers = panel['monsterMarkers'].map(m => ({
          x: m.x, z: m.z, count: m.count, rare: m.rare, dead: m.dead, respawnAt: m.respawnAt,
          ids: m.marks.map((mark: MapMonsterMark) => mark[0]),
        }));
        const rect = panel.canvas.getBoundingClientRect();
        return { markers, rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height } };
      });
      type MarkerView = { x: number; z: number; count: number; rare: boolean; dead: boolean; respawnAt?: number; ids: number[] };
      expect(state.markers.some((m: MarkerView) => m.count === 2 && !m.rare)).toBe(true);
      expect(state.markers.filter((m: MarkerView) => m.rare)).toHaveLength(2);
      expect(state.markers.some((m: MarkerView) => m.rare && m.dead && m.respawnAt === now + 65_000)).toBe(true);
      // 点汇总图标放大到逐个视图
      const cluster = state.markers.find((m: MarkerView) => m.count === 2 && !m.rare)!;
      await page.mouse.click(state.rect.left + cluster.x, state.rect.top + cluster.z);
      await page.waitForTimeout(100);
      const overview = 720 / map.size;
      const afterZoom = await handle.evaluate((hud: Hud, overviewScale: number) => {
        const panel = hud.worldMap;
        return {
          scale: panel['scale'], overview: overviewScale,
          markers: panel['monsterMarkers'].map(m => ({ x: m.x, z: m.z, count: m.count, kinds: m.kind, ids: m.marks.map((mark: MapMonsterMark) => mark[0]) })),
        };
      }, overview);
      expect(afterZoom.scale).toBeGreaterThan(afterZoom.overview * 1.75);
      type ZoomMark = { x: number; z: number; count: number; ids: number[] };
      expect(afterZoom.markers.filter((m: ZoomMark) => !m.ids.some((id: number) => id === 90 || id === 91)).some((m: ZoomMark) => m.ids.length === 1)).toBe(true);
      // 点单个普通怪触发导航回调
      const single = afterZoom.markers.find((m: ZoomMark) => m.count === 1 && (m.ids[0] === 1 || m.ids[0] === 2 || m.ids[0] === 3 || m.ids[0] === 4));
      if (single) {
        const rect = await handle.evaluate((hud: Hud) => {
          const r = hud.worldMap.canvas.getBoundingClientRect();
          return { left: r.left, top: r.top };
        });
        await page.mouse.click(rect.left + single.x, rect.top + single.z);
        const hits = await handle.evaluate((hud: Hud) => {
          hud.toggleMap();
          return (window as unknown as { monsterHits: MapMonsterMark[] }).monsterHits;
        });
        expect(hits.length).toBeGreaterThan(0);
        expect(hits[0]![1]).toBeGreaterThanOrEqual(0);
      }
    } finally { await page.close(); }
  }, 20_000);

  it.each([[1366, 768, false, 'desktop'], [390, 844, true, 'portrait'], [844, 390, true, 'landscape']] as const)(
    '怪物图标在 %s×%s 的地图上可见并适配', async (width, height, mobile, name) => {
      const { page, handle } = await fixture.open(width, height, mobile);
      try {
        const map = generateMap(20261127);
        const data: GameMap = {
          ...map, obstacles: [], blocked: new Uint8Array(), terrain: new Uint8Array(),
          expansion: { ...map.expansion!, biomes: new Uint8Array(), elevation: new Uint8Array() },
        };
        const marks = plannedMarks;
        await handle.evaluate((hud: Hud, args: { world: GameMap; marks: MapMonsterMark[] }) => {
          hud.worldMap.setMap(args.world, document.createElement('canvas'));
          hud.worldMap.setMines([], () => 1000);
          hud.worldMap.setMonsters(args.marks, () => 1000);
          hud.toggleMap();
        }, { world: data, marks });
        await page.waitForTimeout(180);
        const result = await handle.evaluate(async (hud: Hud) => {
          await document.fonts.ready;
          await new Promise(requestAnimationFrame);
          const panel = hud.worldMap;
          const canvas = panel.canvas;
          const rect = canvas.getBoundingClientRect();
          const markers = panel['monsterMarkers'];
          return {
            width: rect.width, height: rect.height, canvasLeft: rect.left, canvasTop: rect.top,
            legend: document.querySelector('.world-map-legend')?.getBoundingClientRect().toJSON(),
            panel: panel.element.getBoundingClientRect().toJSON(),
            markers: markers.length,
            markerBoundsOk: markers.every(m => m.x >= -20 && m.x <= rect.width + 20 && m.z >= -20 && m.z <= rect.height + 20),
            canvasVisible: canvas.scrollWidth <= Math.ceil(rect.width) && canvas.scrollHeight <= Math.ceil(rect.height),
          };
        });
        expect(result.markers).toBeGreaterThan(0);
        expect(result.markerBoundsOk).toBe(true);
        expect(result.panel.width).toBeLessThanOrEqual(width);
        expect(result.panel.height).toBeLessThanOrEqual(height);
        expect(result.legend.height).toBeGreaterThan(0);
        await page.screenshot({ path: `../../test/map-monsters-${name}.png` });
      } finally { await page.close(); }
    }, 20_000);
});
