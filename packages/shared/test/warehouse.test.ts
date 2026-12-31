import { describe, expect, it } from 'vitest';
import {
  CAPITAL_CITY, generateMap, insideCapitalCity, insideSameHouse, isWalkable, MAP_SIZE, Pathfinder,
  serviceVillages, villageAt, villagePositions, warehousePosition,
} from '../src';

describe('归桥城仓库管理员', () => {
  it('并城后仓库管理员在仓廪屋里，城内可走并可到达', () => {
    const map = generateMap(MAP_SIZE);
    const at = warehousePosition(map.size, 'stonewatch');
    expect(serviceVillages(MAP_SIZE)).toHaveLength(1);
    expect(at).toEqual(CAPITAL_CITY.servicePoints.warehouse);
    expect(insideCapitalCity(at.x, at.z)).toBe(true);
    expect(villageAt(villagePositions(MAP_SIZE), at.x, at.z)?.name).toBe('归桥城');
    expect(isWalkable(map, at.x, at.z)).toBe(true);
    expect(new Pathfinder(map).findPath(CAPITAL_CITY.center.x + .5, CAPITAL_CITY.center.z + .5, at.x, at.z)).not.toBeNull();
  });
  it('同屋交互点不受带角色半径的视线误挡，屋外仍不能隔墙使用', () => {
    const map = generateMap(MAP_SIZE);
    const at = warehousePosition(map.size, 'stonewatch');
    const finder = new Pathfinder(map);
    const inside = { x: 373.5, z: 340.8 };
    expect(finder.lineOfSight(inside.x, inside.z, at.x, at.z)).toBe(false);
    expect(insideSameHouse(map, inside, at)).toBe(true);
    expect(insideSameHouse(map, { x: 368.5, z: 340.5 }, at)).toBe(false);
  });
  it('仓库和商人、导师、任务板分开站位，避免两个固定 NPC 重叠', () => {
    const map = generateMap(MAP_SIZE);
    for (const { faction, x, z } of villagePositions(MAP_SIZE)) {
      const at = warehousePosition(map.size, faction);
      expect(Math.hypot(at.x - x, at.z - z)).toBeGreaterThan(3);
    }
  });
  it('从村庄中心能走到仓库管理员身边，不会被建筑挡住', () => {
    const map = generateMap(MAP_SIZE);
    for (const village of villagePositions(MAP_SIZE)) {
      const at = warehousePosition(map.size, village.faction);
      const path = new Pathfinder(map).findPath(village.x, village.z, at.x, at.z);
      expect(path, village.faction).not.toBeNull();
    }
  });
});
