import { describe, expect, it } from 'vitest';
import {
  BuildingWorld, Pathfinder, Terrain, buildingWorldProblem, clearableCellsUnderRect, emptyMap, generateMap,
  buildingZoneProblem, placementRect,
} from '../src';
import type { BuildingBlueprint, BuildingPlacement, BuildingPiece, Obstacle } from '../src';

const piece = (part: BuildingPiece['part'], x = 0, y = 0, z = 0, rotation: BuildingPiece['rotation'] = 0,
  material: BuildingPiece['material'] = 'wood', tone = 0): BuildingPiece => ({ part, material, x, y, z, rotation, tone });
const bp = (pieces: BuildingPiece[]): BuildingBlueprint => ({ version: 1, pieces });
const placement = (x: number, z: number, pieces: BuildingPiece[]): BuildingPlacement => ({
  originX: x, originZ: z, blueprint: bp(pieces),
});

describe('动态建筑覆盖层', () => {
  it('建筑阻挡寻路和视线，移除后恢复静态通路', () => {
    const map = emptyMap(12, 1);
    const world = new BuildingWorld(map);
    const pathfinder = new Pathfinder(map, world);
    const wall = placement(6, 0, Array.from({ length: 12 }, (_, z) => piece('wall_panel', 0, 0, z)));
    expect(pathfinder.lineOfSight(3.5, 5.5, 8.5, 5.5)).toBe(true);
    expect(pathfinder.findPath(3.5, 5.5, 8.5, 5.5)).not.toBeNull();
    world.addBuilding({ ...wall, id: 'b1', ownerCharacterId: 11, revision: 0 });
    expect(world.movementBlocked(6, 5)).toBe(true);
    expect(world.sightBlocked(6, 5)).toBe(true);
    expect(pathfinder.lineOfSight(3.5, 5.5, 8.5, 5.5)).toBe(false);
    expect(pathfinder.findPath(3.5, 5.5, 8.5, 5.5)).toBeNull();
    world.removeBuilding('b1');
    expect(world.movementBlocked(6, 5)).toBe(false);
    expect(pathfinder.findPath(3.5, 5.5, 8.5, 5.5)).not.toBeNull();
  });

  it('采光板挡移动但不挡视线，悬空和二层不挡地面', () => {
    const map = emptyMap(12, 1);
    const world = new BuildingWorld(map);
    const pathfinder = new Pathfinder(map, world);
    const window = placement(6, 0, Array.from({ length: 12 }, (_, z) => piece('window', 0, 0, z)));
    world.addBuilding({ ...window, id: 'b2', ownerCharacterId: 11, revision: 0 });
    expect(pathfinder.lineOfSight(3.5, 5.5, 8.5, 5.5)).toBe(true);
    expect(pathfinder.findPath(3.5, 5.5, 8.5, 5.5)).toBeNull();
    world.removeBuilding('b2');
    const upper = placement(6, 0, [piece('wall_panel', 0, 3, 5), piece('block', 0, 2, 5)]);
    world.addBuilding({ ...upper, id: 'b3', ownerCharacterId: 11, revision: 0 });
    expect(world.movementBlocked(6, 5)).toBe(false);
    expect(world.sightBlocked(6, 5)).toBe(false);
    expect(pathfinder.lineOfSight(3.5, 5.5, 8.5, 5.5)).toBe(true);
  });

  it('清除普通树石后恢复格子的移动与视线，并支持替换蓝图', () => {
    const map = emptyMap(12, 2);
    const tree: Obstacle = { kind: 'tree', x: 6, z: 5, w: 1, d: 1, h: 4 };
    (map.obstacles as Obstacle[]).push(tree);
    map.blocked[5 * 12 + 6] = 1;
    const world = new BuildingWorld(map);
    const pathfinder = new Pathfinder(map, world);
    expect(pathfinder.lineOfSight(3.5, 5.5, 8.5, 5.5)).toBe(false);
    const version = world.version;
    expect(world.clearNature(tree)).toEqual([{ x: 6, z: 5 }]);
    expect(world.version).toBeGreaterThan(version);
    expect(world.movementBlocked(6, 5)).toBe(false);
    expect(world.sightBlocked(6, 5)).toBe(false);
    expect(pathfinder.lineOfSight(3.5, 5.5, 8.5, 5.5)).toBe(true);
    const building = { ...placement(2, 2, [piece('block', 0, 0, 0)]), id: 'b4', ownerCharacterId: 11, revision: 0 };
    world.addBuilding(building);
    expect(world.buildingAt(2, 2)?.id).toBe('b4');
    world.replaceBuilding({ ...building, originX: 3, originZ: 3, revision: 1 });
    expect(world.movementBlocked(2, 2)).toBe(false);
    expect(world.movementBlocked(3, 3)).toBe(true);
    expect(world.doors()).toEqual([]);
  });
});

describe('营建区域与组合校验', () => {
  it('主城、禁建地形、固定建筑、保护区、可清树石和边界分别报错', () => {
    const map = emptyMap(64, 3);
    const capital = generateMap(20261127);
    expect(buildingZoneProblem(capital, { x: 360, z: 360, w: 2, d: 2 })?.code).toBe('zoneCapital');
    expect(buildingZoneProblem(map, { x: 63, z: 0, w: 2, d: 2 })?.code).toBe('zoneBounds');

    const sample = emptyMap(64, 4);
    sample.terrain[10 * 64 + 10] = Terrain.Water;
    expect(buildingZoneProblem(sample, { x: 10, z: 10, w: 1, d: 1 })?.code).toBe('zoneTerrain');
    sample.terrain[10 * 64 + 10] = Terrain.Road;
    expect(buildingZoneProblem(sample, { x: 10, z: 10, w: 1, d: 1 })?.code).toBe('zoneTerrain');

    const occupied = emptyMap(64, 5);
    (occupied.obstacles as Obstacle[]).push({ kind: 'stall', x: 20, z: 20, w: 2, d: 2, h: 2 });
    expect(buildingZoneProblem(occupied, { x: 20, z: 20, w: 2, d: 2 })?.code).toBe('zoneStructure');

    const blocked = emptyMap(64, 6);
    blocked.blocked[30 * 64 + 30] = 1;
    expect(buildingZoneProblem(blocked, { x: 30, z: 30, w: 1, d: 1 })?.code).toBe('zoneBlocked');

    const protectedMap = { ...emptyMap(64, 7),
      sites: { objects: [{ id: 'portal_test', kind: 'portal' as const, name: '传送阵', model: 'Portal', x: 10, z: 10, at: { x: 10, z: 11 } }], props: [] } };
    expect(buildingZoneProblem(protectedMap, { x: 13, z: 10, w: 2, d: 2 })?.code).toBe('zoneProtected');
    expect(buildingZoneProblem(protectedMap, { x: 20, z: 20, w: 2, d: 2 })).toBeNull();

    const treeMap = emptyMap(64, 8);
    const tree: Obstacle = { kind: 'tree', x: 12, z: 12, w: 1, d: 1, h: 4 };
    (treeMap.obstacles as Obstacle[]).push(tree);
    treeMap.blocked[12 * 64 + 12] = 1;
    expect(clearableCellsUnderRect(treeMap, { x: 11, z: 11, w: 3, d: 3 })).toEqual([{ x: 12, z: 12 }]);
    expect(buildingZoneProblem(treeMap, { x: 12, z: 12, w: 1, d: 1 })?.code).toBe('zoneClearable');
    expect(buildingZoneProblem(treeMap, { x: 12, z: 12, w: 1, d: 1 }, new Set([12 * 64 + 12]))).toBeNull();
  });

  it('组合校验按蓝图、边界、缓冲区、禁建区和区块限额依次拒绝', () => {
    const map = emptyMap(128, 9);
    const door = (x: number, z: number): BuildingPlacement => placement(x, z, [piece('door', 0, 0, 0)]);
    const existing = [door(0, 0), door(5, 0), door(10, 0)];
    expect(buildingWorldProblem(map, [], door(40, 40))).toBeNull();
    expect(buildingWorldProblem(map, [], placement(40, 40, [piece('ember_window')]), { unlocked: ['base'] })?.code).toBe('lockedPart');
    expect(buildingWorldProblem(map, [], placement(40, 40, [piece('block')]))?.code).toBe('doorRequired');
    expect(buildingWorldProblem(map, existing, door(40, 40))?.code).toBe('chunkCount');
    expect(buildingWorldProblem(map, [door(20, 40)], door(22, 40))?.code).toBe('bufferOverlap');
    expect(buildingWorldProblem(map, [], door(127, 0))?.code).toBe('mapBounds');
    const road = emptyMap(64, 10);
    road.terrain[40 * 64 + 40] = Terrain.Road;
    expect(buildingWorldProblem(road, [], door(40, 40))?.code).toBe('zoneTerrain');
    expect(placementRect(door(40, 40))).toEqual({ x: 40, z: 40, w: 2, d: 1 });
  });

  it('真实地图存在可建空地，传送阵和主城附近被保护', () => {
    const map = generateMap(20261127);
    const portal = map.sites!.objects.find(object => object.kind === 'portal' &&
      (object.x < 300 || object.x > 430 || object.z < 310 || object.z > 420))!;
    expect(buildingZoneProblem(map, { x: Math.floor(portal.x), z: Math.floor(portal.z), w: 2, d: 2 })?.code).toBe('zoneProtected');
    let found: { x: number; z: number } | undefined;
    for (let z = 8; z < map.size - 8 && !found; z += 4) for (let x = 8; x < map.size - 8; x += 4) {
      if (!buildingZoneProblem(map, { x, z, w: 2, d: 2 })) { found = { x, z }; break; }
    }
    expect(found).toBeDefined();
  });
});
