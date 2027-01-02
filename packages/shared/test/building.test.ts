import { describe, expect, it } from 'vitest';
import {
  BUILDING_BLUEPRINT_ITEM_IDS, BUILDING_CODEC_VERSION, BUILDING_MAX_PIECES, BUILDING_SCHEMA_VERSION, BUILDING_TONES,
  availableBuildingParts, blueprintBounds, blueprintCost, blueprintOccupancy, blueprintProblem,
  buildingCollapseThreshold, buildingCollapsed, decodeBuildingBlueprint, doorApproachCells,
  encodeBuildingBlueprint, interiorProblem, pieceIndexAtCell, pieceMaterialCost, pieceRefund, decodeClientMsg,
  ITEMS, piecesRefund, placementProblem, placementRect, readBuildingUnlocks, unlockBuildingBlueprint,
} from '../src';
import type {
  BuildingBlueprint, BuildingInterior, BuildingMaterialId, BuildingPartId, BuildingPiece, BuildingPlacement,
  BuildingRotation,
} from '../src';
import { chunkQuotaProblem } from '../src';

const p = (part: BuildingPartId, x = 0, y = 0, z = 0, rotation: BuildingRotation = 0,
  material: BuildingMaterialId = 'wood', tone = 0): BuildingPiece => ({ part, x, y, z, rotation, material, tone });

const bp = (pieces: BuildingPiece[], interior?: BuildingInterior): BuildingBlueprint => ({
  version: BUILDING_SCHEMA_VERSION, pieces, ...(interior ? { interior } : {}),
});

const placement = (x: number, z: number, pieces: BuildingPiece[] = [p('block', 0, 0, 0)]): BuildingPlacement => ({
  originX: x, originZ: z, blueprint: bp(pieces),
});

describe('建筑蓝图规则', () => {
  it('基础体块、门与解锁请求按目录校验', () => {
    expect(blueprintProblem(bp([]))?.code).toBe('empty');
    expect(blueprintProblem(bp([]), { allowEmpty: true })).toBeNull();
    const plain = bp([p('wall_panel', 0, 0, 0)]);
    expect(blueprintProblem(plain, { requireDoor: true })?.code).toBe('doorRequired');
    expect(blueprintProblem(plain)).toBeNull();
    expect(blueprintProblem(bp([p('door', 0, 0, 0), p('wall_panel', 2, 0, 0)]))).toBeNull();
    expect(blueprintProblem(bp([p('door', 0, 0, 0, 0, 'glass')]))?.code).toBe('material');
    expect(blueprintProblem(bp([p('wall_panel', 0, 0, 0, 0, 'wood', BUILDING_TONES.length)]))?.code).toBe('tone');
    expect(blueprintProblem(bp([p('wall_panel', 0, 0, 0, 4 as BuildingRotation)]))?.code).toBe('rotation');
    expect(blueprintProblem(bp([p('wall_panel', 0, 7, 0)]))?.code).toBe('bounds');
    expect(blueprintProblem(bp([p('wall_panel', 11, 0, 0), p('wall_panel', 11, 0, 1)]))).toBeNull();
    expect(blueprintProblem(bp([p('door', 11, 0, 0)]))?.code).toBe('bounds');
    expect(blueprintProblem(bp([p('wall_panel', 0, 0, 0), p('block', 0, 2, 0)]))?.code).toBe('overlap');
    expect(blueprintProblem(bp(Array.from({ length: BUILDING_MAX_PIECES + 1 }, () => p('block'))))?.code).toBe('pieceLimit');
  });

  it('活动限定部件需对应图纸解锁，解锁记录清洗且幂等', () => {
    const ember = bp([p('ember_window', 0, 0, 0)]);
    expect(availableBuildingParts()).not.toContain('ember_window');
    expect(blueprintProblem(ember)?.code).toBe('lockedPart');
    expect(blueprintProblem(ember, { unlocked: ['base', 'ember'] })).toBeNull();
    expect(readBuildingUnlocks(undefined)).toEqual(['base']);
    expect(readBuildingUnlocks(['ember', 'ember', 'nope', 42])).toEqual(['base', 'ember']);
    expect(unlockBuildingBlueprint(['base'], 'ember')).toEqual(['base', 'ember']);
    expect(unlockBuildingBlueprint(['base', 'ember'], 'ember')).toEqual(['base', 'ember']);
    expect(availableBuildingParts(['base', 'ember'])).toContain('ember_roof');
  });

  it('室内布置独立校验，家具不能重叠且不超楼层', () => {
    const valid: BuildingInterior = { floors: [{ floor: 0, furniture: [
      { item: 'bed', x: 0, z: 0, rotation: 0, tone: 1 },
      { item: 'chair', x: 2, z: 0, rotation: 1, tone: 0 },
    ] }] };
    expect(interiorProblem(valid)).toBeNull();
    expect(interiorProblem({ floors: [{ floor: 0, furniture: [
      { item: 'bed', x: 0, z: 0, rotation: 0, tone: 0 },
      { item: 'chair', x: 1, z: 1, rotation: 0, tone: 0 },
    ] }] })?.code).toBe('interior');
    expect(interiorProblem({ floors: [{ floor: 2, furniture: [] }] })?.code).toBe('interior');
    expect(interiorProblem({ floors: [{ floor: 0, furniture: [{ item: 'bed', x: 11, z: 0, rotation: 0, tone: 0 }] }] })?.code).toBe('interior');
    expect(blueprintProblem(bp([p('wall_panel', 0, 0, 0)], valid))).toBeNull();
  });
});

describe('阻挡、门与占位', () => {
  it('只有玩家身高范围内的实体格参与地面移动和视线', () => {
    const wall = blueprintOccupancy(bp([p('wall_panel', 1, 0, 1)]));
    expect(wall.movement).toEqual([{ x: 1, z: 1 }]);
    expect(wall.sight).toEqual([{ x: 1, z: 1 }]);
    const window = blueprintOccupancy(bp([p('window', 1, 0, 1)]));
    expect(window.movement).toEqual([{ x: 1, z: 1 }]);
    expect(window.sight).toEqual([]);
    const fence = blueprintOccupancy(bp([p('fence', 1, 0, 1)]));
    expect(fence.movement).toEqual([{ x: 1, z: 1 }, { x: 2, z: 1 }]);
    expect(fence.sight).toEqual([]);
    const floor = blueprintOccupancy(bp([p('floor_slab', 1, 0, 1)]));
    expect(floor.movement).toEqual([]);
    expect(floor.sight).toEqual([]);
    const upper = blueprintOccupancy(bp([p('wall_panel', 1, 3, 1), p('block', 4, 2, 4)]));
    expect(upper.movement).toEqual([]);
    expect(upper.sight).toEqual([]);
    const pillar = blueprintOccupancy(bp([p('pillar', 2, 0, 2, 0, 'stone')]));
    expect(pillar.movement).toEqual([{ x: 2, z: 2 }]);
    expect(pillar.sight).toEqual([]);
  });

  it('双扇门四个朝向给出正前方 2×2 通道格', () => {
    const door = (rotation: BuildingRotation) => bp([p('door', 1, 0, 1, rotation)]);
    expect(blueprintOccupancy(door(0)).doors).toEqual([{ x: 1, z: 1, rotation: 0 }]);
    expect(blueprintOccupancy(door(1)).movement).toEqual([{ x: 1, z: 1 }, { x: 1, z: 2 }]);
    expect(doorApproachCells(p('door', 1, 0, 1, 0))).toEqual([
      { x: 1, z: 2 }, { x: 2, z: 2 }, { x: 1, z: 3 }, { x: 2, z: 3 },
    ]);
    expect(doorApproachCells(p('door', 1, 0, 1, 1))).toEqual([
      { x: 2, z: 1 }, { x: 2, z: 2 }, { x: 3, z: 1 }, { x: 3, z: 2 },
    ]);
    expect(doorApproachCells(p('door', 1, 0, 5, 2))).toEqual([
      { x: 1, z: 4 }, { x: 2, z: 4 }, { x: 1, z: 3 }, { x: 2, z: 3 },
    ]);
    expect(doorApproachCells(p('door', 5, 0, 1, 3))).toEqual([
      { x: 4, z: 1 }, { x: 4, z: 2 }, { x: 3, z: 1 }, { x: 3, z: 2 },
    ]);
    expect(doorApproachCells(p('wall_panel'))).toEqual([]);
  });

  it('外框按实际体块计算，与地图边界和另一栋建筑缓冲冲突', () => {
    const house = placement(10, 20, [p('door', 11, 0, 2), p('wall_panel', 9, 0, 1)]);
    expect(blueprintBounds(house.blueprint)).toMatchObject({ minX: 9, minZ: 1, maxX: 12, maxZ: 2, width: 4, depth: 2, height: 3 });
    expect(placementRect(house)).toEqual({ x: 19, z: 21, w: 4, d: 2 });
    expect(placementProblem(house, [], { mapSize: 100 })).toBeNull();
    expect(placementProblem({ ...house, originX: 97 }, [], { mapSize: 100 })?.code).toBe('mapBounds');
    // 两格外扩缓冲：一格距离重叠，五格距离才不重叠。
    expect(placementProblem(placement(4, 0), [placement(0, 0)])?.code).toBe('bufferOverlap');
    expect(placementProblem(placement(5, 0), [placement(0, 0)])).toBeNull();
    expect(placementProblem(placement(0, 0, []), [])?.code).toBe('empty');
    expect(pieceIndexAtCell(bp([p('door', 1, 0, 1)]), 2, 1, 1)).toBe(0);
    expect(pieceIndexAtCell(bp([p('door', 1, 0, 1)]), 3, 1, 1)).toBe(-1);
  });

  it('64 米区块最多 3 栋，覆盖面积和跨区块计数都生效', () => {
    const existing = [placement(0, 0), placement(5, 5), placement(10, 10)];
    expect(chunkQuotaProblem(existing, placement(20, 20))?.code).toBe('chunkCount');
    expect(chunkQuotaProblem(existing, placement(20, 20))?.chunkX).toBe(0);
    expect(chunkQuotaProblem([placement(0, 0), placement(5, 5)], placement(10, 10))).toBeNull();
    // 跨区块的建筑在两个区块各占一个名额；63 格的方块同时触及 0 号与 1 号区块。
    const straddle = placement(63, 0, [p('block', 0, 0, 0), p('block', 1, 0, 0)]);
    expect(chunkQuotaProblem([placement(0, 0), placement(10, 0), placement(20, 0)], straddle)?.chunkX).toBe(0);
    expect(chunkQuotaProblem([placement(0, 0), placement(10, 0)], straddle)).toBeNull();
    expect(chunkQuotaProblem([placement(64, 0), placement(74, 0), placement(84, 0)], placement(70, 20))?.chunkX)
      .toBe(1);
    expect(chunkQuotaProblem([placement(64, 0), placement(74, 0)], placement(84, 0))).toBeNull();
    expect(chunkQuotaProblem([], placement(0, 0), { maxCoverage: 0.1, buildableArea: 2 })?.code).toBe('chunkCoverage');
  });
});

describe('材料成本、返还与倒塌', () => {
  it('按材料目录累加，拆除正好返还一半且倒塌按阈值判定', () => {
    expect(pieceMaterialCost(p('wall_panel', 0, 0, 0, 0, 'wood'))).toEqual({ wood: 4 });
    expect(pieceMaterialCost(p('door', 0, 0, 0, 0, 'wood'))).toEqual({ wood: 4, iron: 2 });
    expect(blueprintCost(bp([
      p('wall_panel', 0, 0, 0, 0, 'wood'),
      p('window', 2, 0, 0, 0, 'wood'),
      p('fence', 3, 0, 0, 0, 'iron'),
    ]))).toEqual({ materials: { wood: 6, glass: 2, iron: 2 }, gold: 6 * 3 + 2 * 8 + 2 * 10 });
    expect(pieceRefund(p('wall_panel', 0, 0, 0, 0, 'wood'))).toEqual({ wood: 2 });
    expect(pieceRefund(p('window', 0, 0, 0, 0, 'wood'))).toEqual({ wood: 1, glass: 1 });
    expect(piecesRefund([p('door', 0, 0, 0, 0, 'wood'), p('door', 2, 0, 0, 0, 'stone')]))
      .toEqual({ wood: 2, iron: 2, stone: 2 });
    expect(buildingCollapseThreshold(10)).toBe(7);
    expect(buildingCollapseThreshold(3)).toBe(3);
    expect(buildingCollapseThreshold(0)).toBe(0);
    expect(buildingCollapsed(10, 6)).toBe(false);
    expect(buildingCollapsed(10, 7)).toBe(true);
    expect(buildingCollapsed(0, 0)).toBe(false);
  });
});

describe('紧凑蓝图编码', () => {
  it('600 个体块可往返，顺序稳定且拒绝损坏数据', () => {
    const pieces: BuildingPiece[] = [];
    for (let y = 0; y < 8 && pieces.length < 600; y++) for (let z = 0; z < 12 && pieces.length < 600; z++) {
      for (let x = 0; x < 12 && pieces.length < 600; x++) {
        pieces.push(p('block', x, y, z, (x + z + y) % 4 as BuildingRotation,
          (['wood', 'plaster', 'stone', 'brick'] as const)[(x + y + z) % 4]!, (x + z) % BUILDING_TONES.length));
      }
    }
    expect(pieces).toHaveLength(BUILDING_MAX_PIECES);
    const blueprint = bp(pieces);
    expect(blueprintProblem(blueprint)).toBeNull();
    const bytes = encodeBuildingBlueprint(blueprint);
    expect(bytes.length).toBe(6 + BUILDING_MAX_PIECES * 4);
    expect(bytes[2]).toBe(BUILDING_CODEC_VERSION);
    const decoded = decodeBuildingBlueprint(bytes);
    expect(decoded?.pieces).toHaveLength(BUILDING_MAX_PIECES);
    expect(decoded?.pieces).toEqual(encodeDecodeCanonical(blueprint));
    expect(encodeBuildingBlueprint({ ...blueprint, pieces: [...pieces].reverse() })).toEqual(bytes);
    expect(decodeBuildingBlueprint(bytes.subarray(0, bytes.length - 1))).toBeNull();
    expect(decodeBuildingBlueprint(new Uint8Array([...bytes, 0]))).toBeNull();
    const badMagic = bytes.slice(); badMagic[0] = 0;
    expect(decodeBuildingBlueprint(badMagic)).toBeNull();
    const badVersion = bytes.slice(); badVersion[2] = 99;
    expect(decodeBuildingBlueprint(badVersion)).toBeNull();
  });

  it('保留活动限定部件并允许空蓝图', () => {
    const ember = bp([p('ember_window', 0, 0, 0, 0, 'wood', 6), p('ember_roof', 4, 0, 0, 3, 'tile', 6)]);
    const decoded = decodeBuildingBlueprint(encodeBuildingBlueprint(ember));
    expect(decoded?.pieces).toHaveLength(2);
    expect(decoded?.pieces.map(item => item.part).sort()).toEqual(['ember_roof', 'ember_window']);
    expect(decodeBuildingBlueprint(encodeBuildingBlueprint(bp([])))?.pieces).toEqual([]);
  });
});

/** 编解码会把体块按稳定顺序重新排列，比较前使用同一规则。 */
function encodeDecodeCanonical(blueprint: BuildingBlueprint): BuildingPiece[] {
  return decodeBuildingBlueprint(encodeBuildingBlueprint(blueprint))!.pieces;
}

describe('营建协议校验', () => {
  it('只接受字段完整、范围和编号合法的营建请求', () => {
    const valid = {
      t: 'buildingPlace', requestId: 1, buildingId: '11111111-2222-3333-4444-555555555555',
      x: 10, y: 0, z: 20, part: 'wall_panel', material: 'wood', tone: 0, rotation: 0,
    };
    expect(decodeClientMsg(JSON.stringify(valid))).toEqual(valid);
    const create = { ...valid, buildingId: undefined };
    expect(decodeClientMsg(JSON.stringify(create))).toEqual({ t: 'buildingPlace', requestId: 1,
      x: 10, y: 0, z: 20, part: 'wall_panel', material: 'wood', tone: 0, rotation: 0 });
    for (const bad of [
      { requestId: 0 }, { requestId: 1.5 }, { x: -1 }, { z: 2048 }, { y: 8 }, { y: 1.2 },
      { part: 'unknown' }, { material: 'unknown' }, { tone: 8 }, { rotation: 4 }, { buildingId: 'abc' },
      { extra: 1 }, { x: undefined },
    ]) expect(decodeClientMsg(JSON.stringify({ ...valid, ...bad }))).toBeNull();
    expect(decodeClientMsg(JSON.stringify({ t: 'buildingRemove', requestId: 2, buildingId: '11111111-2222-3333-4444-555555555555',
      x: 10, y: 0, z: 20 }))).not.toBeNull();
    expect(decodeClientMsg(JSON.stringify({ t: 'buildingRemove', requestId: 2, buildingId: 'no', x: 10, y: 0, z: 20 }))).toBeNull();
    expect(decodeClientMsg(JSON.stringify({ t: 'buildingClear', requestId: 3, x: 10, z: 20 }))).not.toBeNull();
    expect(decodeClientMsg(JSON.stringify({ t: 'buildingClear', requestId: 3, x: -1, z: 20 }))).toBeNull();
    expect(decodeClientMsg(JSON.stringify({ t: 'buildingSync', cx: 1, cz: 2 }))).toEqual({ t: 'buildingSync', cx: 1, cz: 2 });
    expect(decodeClientMsg(JSON.stringify({ t: 'buildingSync', cx: -1, cz: 2 }))).toBeNull();
    expect(BUILDING_BLUEPRINT_ITEM_IDS.blueprint_ember).toBe('ember');
    expect(ITEMS.blueprint_ember).toMatchObject({ name: '余烬大屋图纸', stackSize: 1, usable: true, useEffect: 'buildingBlueprint' });
    expect(ITEMS.blueprint_ember.buyPrice).toBeUndefined();
    expect(BUILDING_BLUEPRINT_ITEM_IDS.blueprint_spring_garden).toBe('springGarden');
    expect(ITEMS.blueprint_spring_garden).toMatchObject({ name: '花灯庭院图纸', stackSize: 1, usable: true, useEffect: 'buildingBlueprint' });
    expect(ITEMS.spring_firework).toMatchObject({ name: '春节烟花', stackSize: 10, usable: true, useEffect: 'firework' });
    expect(availableBuildingParts(['base', 'springGarden'])).toEqual(expect.arrayContaining(['spring_arch', 'spring_screen', 'spring_firework_rack']));

    const placeInterior = {
      t: 'buildingInterior', requestId: 4, buildingId: '11111111-2222-3333-4444-555555555555',
      action: 'place', floor: 0, x: 2, z: 3, item: 'bed', rotation: 1, tone: 2,
    };
    expect(decodeClientMsg(JSON.stringify(placeInterior))).toEqual(placeInterior);
    const removeInterior = {
      t: 'buildingInterior', requestId: 5, buildingId: '11111111-2222-3333-4444-555555555555',
      action: 'remove', floor: 1, x: 11, z: 11,
    };
    expect(decodeClientMsg(JSON.stringify(removeInterior))).toEqual(removeInterior);
    for (const bad of [
      { action: 'remove', item: 'bed', rotation: 0, tone: 0 },
      { floor: 2 }, { x: 12 }, { z: -1 }, { item: 'unknown' }, { rotation: 4 }, { tone: 8 },
      { buildingId: 'bad' }, { action: 'move' }, { extra: 1 },
    ]) {
      const source = bad.action === 'remove' ? removeInterior : placeInterior;
      expect(decodeClientMsg(JSON.stringify({ ...source, ...bad }))).toBeNull();
    }
  });
});
