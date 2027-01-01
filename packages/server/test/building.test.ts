import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  BUILDING_SCHEMA_VERSION, Pathfinder, decodeBuildingBlueprint, defaultAppearance, emptyMap, putInBag,
} from '@mmo/shared';
import type { BuildingBlueprint, Obstacle, ServerMsg } from '@mmo/shared';
import type { PathResult } from '../src/compute';
import { ComputePool } from '../src/compute';
import { loadWorldBuildings } from '../src/buildingStore';
import { loadAccountBuildingUnlocks } from '../src/accountBuildingStore';
import { writeLootTransfer } from '../src/pvpLoot';
import type { LootTransfer } from '../src/pvpLoot';
import { World } from '../src/world';
import type { WorldPersistence } from '../src/world';

class Conn {
  readonly messages: ServerMsg[] = [];
  send(message: ServerMsg): void { this.messages.push(message); }
}

const ALL_MATERIALS = {
  mat_plank: 200, mat_plaster: 200, mat_stone: 200, mat_brick: 200,
  mat_tile: 200, mat_iron: 200, mat_glass: 200,
};

function join(world: World, conn: Conn, point: { x: number; z: number }, items: Record<string, number>,
  characterId = 501, name = '营建者',
  extra: { accountId?: number; buildingUnlocks?: readonly ('base' | 'ember')[] } = {}): number {
  return world.join(name, conn, 0, point, undefined, items, null, {
    characterId, accountId: extra.accountId, buildingUnlocks: extra.buildingUnlocks,
    faction: 'stonewatch', appearance: defaultAppearance('male'),
  });
}

function resultFor(conn: Conn, requestId: number) {
  const message = conn.messages.filter(message => message.t === 'buildingResult' && message.requestId === requestId).at(-1);
  return message?.t === 'buildingResult' ? message : undefined;
}

describe('主世界营建服务端', () => {
  it('放置、加块、移除和清空建筑时同步扣料返还与覆盖层', () => {
    const map = emptyMap(64, 5);
    const world = new World(map, () => .5);
    const conn = new Conn();
    const id = join(world, conn, { x: 14.5, z: 10.5 }, { ...ALL_MATERIALS });
    expect(world.buildingPlace(id, { t: 'buildingPlace', requestId: 1, x: 10, y: 0, z: 10,
      part: 'door', material: 'wood', tone: 0, rotation: 0 }, 1)).toBe(true);
    const placed = resultFor(conn, 1);
    expect(placed).toMatchObject({ t: 'buildingResult', requestId: 1, ok: true });
    const buildingId = placed?.buildingId as string;
    expect(world.buildings.building(buildingId)).toBeDefined();
    expect(world.buildings.building(buildingId)!.blueprint.pieces).toHaveLength(1);
    expect(world.getPlayer(id)!.items).toMatchObject({ mat_plank: 196, mat_iron: 198 });
    expect(world.buildings.movementBlocked(10, 10)).toBe(true);
    expect(world.buildings.sightBlocked(11, 10)).toBe(true);
    expect(new Pathfinder(map, world.buildings).findPath(9.5, 9.5, 9.5, 9.5)).not.toBeNull();

    expect(world.buildingPlace(id, { t: 'buildingPlace', requestId: 2, buildingId, x: 12, y: 0, z: 10,
      part: 'wall_panel', material: 'wood', tone: 0, rotation: 0 }, 2)).toBe(true);
    expect(world.buildings.building(buildingId)!.blueprint.pieces).toHaveLength(2);
    expect(world.getPlayer(id)!.items).toMatchObject({ mat_plank: 192 });
    expect(world.buildings.movementBlocked(12, 10)).toBe(true);
    expect(conn.messages.some(message => message.t === 'buildingUpdated' && message.building.revision === 2)).toBe(true);

    expect(world.buildingRemove(id, { t: 'buildingRemove', requestId: 3, buildingId, x: 12, y: 0, z: 10 }, 3)).toBe(true);
    expect(world.getPlayer(id)!.items).toMatchObject({ mat_plank: 194 });
    expect(world.buildings.building(buildingId)!.blueprint.pieces).toHaveLength(1);
    expect(world.buildingRemove(id, { t: 'buildingRemove', requestId: 4, buildingId, x: 10, y: 0, z: 10 }, 4)).toBe(true);
    expect(world.buildings.building(buildingId)).toBeUndefined();
    expect(world.getPlayer(id)!.items).toMatchObject({ mat_plank: 196, mat_iron: 199 });
    expect(conn.messages.some(message => message.t === 'buildingRemoved' && message.id === buildingId)).toBe(true);
    expect(world.buildings.movementBlocked(10, 10)).toBe(false);
  });

  it('材料和距离不足、非屋主、缓冲冲突都会被拒绝', () => {
    const map = emptyMap(64, 6);
    const world = new World(map, () => .5);
    const owner = new Conn();
    const ownerId = join(world, owner, { x: 14.5, z: 10.5 }, { ...ALL_MATERIALS }, 601, '屋主');
    expect(world.buildingPlace(ownerId, { t: 'buildingPlace', requestId: 1, x: 10, y: 0, z: 10,
      part: 'door', material: 'wood', tone: 0, rotation: 0 }, 1)).toBe(true);
    const buildingId = resultFor(owner, 1)!.buildingId as string;

    const other = new Conn();
    const otherId = join(world, other, { x: 11.5, z: 10.5 }, { ...ALL_MATERIALS }, 602, '路人');
    expect(world.buildingPlace(otherId, { t: 'buildingPlace', requestId: 2, buildingId, x: 10, y: 0, z: 11,
      part: 'wall_panel', material: 'wood', tone: 0, rotation: 0 }, 2)).toBe(false);
    expect(resultFor(other, 2)?.reason).toBe('notOwner');
    expect(world.buildingRemove(otherId, { t: 'buildingRemove', requestId: 3, buildingId, x: 10, y: 0, z: 10 }, 3)).toBe(false);
    expect(resultFor(other, 3)?.reason).toBe('notOwner');

    const poor = new Conn();
    const poorId = join(world, poor, { x: 30.5, z: 30.5 }, {}, 603, '空手');
    expect(world.buildingPlace(poorId, { t: 'buildingPlace', requestId: 4, x: 32, y: 0, z: 30,
      part: 'wall_panel', material: 'wood', tone: 0, rotation: 0 }, 4)).toBe(false);
    expect(resultFor(poor, 4)?.reason).toBe('material');
    expect(world.buildings.buildingCount).toBe(1);

    const far = new Conn();
    const farId = join(world, far, { x: 40.5, z: 40.5 }, { ...ALL_MATERIALS }, 604, '远处');
    expect(world.buildingPlace(farId, { t: 'buildingPlace', requestId: 5, x: 30, y: 0, z: 30,
      part: 'wall_panel', material: 'wood', tone: 0, rotation: 0 }, 5)).toBe(false);
    expect(resultFor(far, 5)?.reason).toBe('range');

    expect(world.buildingPlace(ownerId, { t: 'buildingPlace', requestId: 6, x: 12, y: 0, z: 10,
      part: 'wall_panel', material: 'wood', tone: 0, rotation: 0 }, 6)).toBe(false);
    expect(resultFor(owner, 6)?.reason).toBe('conflict');

    // 门正前方两格通道不能放墙，也不能把体块放在玩家或怪物脚下。
    expect(world.buildingPlace(ownerId, { t: 'buildingPlace', requestId: 7, buildingId, x: 10, y: 0, z: 11,
      part: 'wall_panel', material: 'wood', tone: 0, rotation: 0 }, 7)).toBe(false);
    expect(resultFor(owner, 7)?.reason).toBe('conflict');
    expect(world.buildingPlace(ownerId, { t: 'buildingPlace', requestId: 8, buildingId, x: 14, y: 0, z: 10,
      part: 'wall_panel', material: 'wood', tone: 0, rotation: 0 }, 8)).toBe(false);
    expect(resultFor(owner, 8)?.reason).toBe('conflict');
  });

  it('屋内家具只能由屋主在装门后逐件摆放和移除，广播带室内布置', () => {
    const map = emptyMap(64, 9);
    const world = new World(map, () => .5);
    const conn = new Conn();
    const id = join(world, conn, { x: 14.5, z: 10.5 }, { ...ALL_MATERIALS }, 901, '屋主');
    expect(world.buildingPlace(id, { t: 'buildingPlace', requestId: 1, x: 10, y: 0, z: 10,
      part: 'door', material: 'wood', tone: 0, rotation: 0 }, 1)).toBe(true);
    const buildingId = resultFor(conn, 1)!.buildingId as string;
    expect(world.buildingInterior(id, { t: 'buildingInterior', requestId: 2, buildingId,
      action: 'place', floor: 0, x: 2, z: 3, item: 'bed', rotation: 0, tone: 1 }, 2)).toBe(true);
    const stored = world.buildings.building(buildingId)!;
    expect(stored.blueprint.interior?.floors[0]?.furniture).toEqual([
      { item: 'bed', x: 2, z: 3, rotation: 0, tone: 1 },
    ]);
    const updated = conn.messages.filter(message => message.t === 'buildingUpdated').at(-1);
    expect(updated?.t === 'buildingUpdated' ? updated.building.interior : undefined)
      .toEqual(stored.blueprint.interior);
    expect(resultFor(conn, 2)).toMatchObject({ ok: true, buildingId });

    // 家具不能重叠或超出 12×12 网格，非屋主无权修改。
    expect(world.buildingInterior(id, { t: 'buildingInterior', requestId: 3, buildingId,
      action: 'place', floor: 0, x: 3, z: 3, item: 'table', rotation: 0, tone: 0 }, 3)).toBe(false);
    expect(resultFor(conn, 3)?.reason).toBe('conflict');
    expect(world.buildingInterior(id, { t: 'buildingInterior', requestId: 4, buildingId,
      action: 'place', floor: 0, x: 11, z: 11, item: 'bed', rotation: 0, tone: 0 }, 4)).toBe(false);
    expect(resultFor(conn, 4)?.reason).toBe('bounds');
    const other = new Conn();
    const otherId = join(world, other, { x: 10.5, z: 11.5 }, { ...ALL_MATERIALS }, 902, '路人');
    expect(world.buildingInterior(otherId, { t: 'buildingInterior', requestId: 5, buildingId,
      action: 'remove', floor: 0, x: 2, z: 3 }, 5)).toBe(false);
    expect(resultFor(other, 5)?.reason).toBe('notOwner');

    expect(world.buildingInterior(id, { t: 'buildingInterior', requestId: 6, buildingId,
      action: 'remove', floor: 0, x: 2, z: 3 }, 6)).toBe(true);
    expect(world.buildings.building(buildingId)!.blueprint.interior).toBeUndefined();
  });

  it('没有门的营建不能布置屋内', () => {
    const map = emptyMap(64, 10);
    const world = new World(map, () => .5);
    const conn = new Conn();
    // 站在 20,20 附近放一块墙板，再尝试布置屋内。
    const id = join(world, conn, { x: 24.5, z: 20.5 }, { ...ALL_MATERIALS }, 911);
    expect(world.buildingPlace(id, { t: 'buildingPlace', requestId: 1, x: 20, y: 0, z: 20,
      part: 'wall_panel', material: 'wood', tone: 0, rotation: 0 }, 1)).toBe(true);
    const buildingId = resultFor(conn, 1)!.buildingId as string;
    expect(world.buildingInterior(id, { t: 'buildingInterior', requestId: 2, buildingId,
      action: 'place', floor: 0, x: 0, z: 0, item: 'chair', rotation: 0, tone: 0 }, 2)).toBe(false);
    expect(resultFor(conn, 2)?.reason).toBe('invalid');
  });

  it('使用余烬图纸消耗物品并永久解锁账号，未解锁时拒绝余烬部件', () => {
    const map = emptyMap(64, 12);
    const changes: LootTransfer[] = [];
    const persistence: WorldPersistence = {
      save() {},
      transfer(_characterId, _state, change, confirm) { changes.push(change); confirm('bp-1', 1); },
    };
    const world = new World(map, () => .5, persistence);
    const conn = new Conn();
    const id = join(world, conn, { x: 14.5, z: 10.5 }, { ...ALL_MATERIALS, blueprint_ember: 1 },
      921, '图纸测试', { accountId: 77 });
    expect(world.buildingPlace(id, { t: 'buildingPlace', requestId: 1, x: 10, y: 0, z: 10,
      part: 'door', material: 'wood', tone: 0, rotation: 0 }, 1)).toBe(true);
    const buildingId = resultFor(conn, 1)!.buildingId as string;
    expect(world.buildingPlace(id, { t: 'buildingPlace', requestId: 2, buildingId, x: 12, y: 0, z: 10,
      part: 'ember_banner', material: 'wood', tone: 6, rotation: 0 }, 2)).toBe(false);
    expect(resultFor(conn, 2)).toMatchObject({ reason: 'invalid', text: '图样尚未解锁' });

    expect(world.useItem(id, 'blueprint_ember', 2)).toBe(true);
    expect(changes.at(-1)).toMatchObject({ kind: 'blueprint', change: { accountId: 77, blueprintId: 'ember' } });
    expect(world.getPlayer(id)!.items.blueprint_ember).toBeUndefined();
    expect(conn.messages.some(message => message.t === 'buildingUnlocks' && message.unlocked.includes('ember'))).toBe(true);
    expect(world.buildingPlace(id, { t: 'buildingPlace', requestId: 3, buildingId, x: 12, y: 0, z: 10,
      part: 'ember_banner', material: 'wood', tone: 6, rotation: 0 }, 3)).toBe(true);
    expect(world.buildings.building(buildingId)!.blueprint.pieces.some(piece => piece.part === 'ember_banner')).toBe(true);

    // 再次使用同一图纸不会消耗，并提示已解锁。
    const internal = (world as unknown as { players: Map<number, { bag: import('@mmo/shared').Bag; buildingUnlocks: string[]; conn: Conn }> }).players.get(id)!;
    expect(putInBag(internal.bag, 'blueprint_ember', 1)).toBe(1);
    expect(world.useItem(id, 'blueprint_ember', 3)).toBe(false);
    expect(conn.messages.some(message => message.t === 'useError' && message.reason === 'blueprintKnown')).toBe(true);
    expect(world.getPlayer(id)!.items.blueprint_ember).toBe(1);

    const unlockedConn = new Conn();
    join(world, unlockedConn, { x: 30.5, z: 30.5 }, {}, 922, '已解锁角色', { accountId: 78, buildingUnlocks: ['base', 'ember'] });
    expect(unlockedConn.messages.find(message => message.t === 'welcome')).toMatchObject({ buildingUnlocks: ['base', 'ember'] });
  });

  it('读取账号图纸解锁记录时过滤未知值并始终包含基础套', async () => {
    const rows = await loadAccountBuildingUnlocks({
      async query(text, params) {
        expect(text).toContain('account_building_unlocks');
        expect(params).toEqual([88]);
        return { rows: [{ blueprint_id: 'ember' }, { blueprint_id: 'unknown' }, { blueprint_id: 1 }] };
      },
    }, 88);
    expect(rows).toEqual(['base', 'ember']);
    expect(await loadAccountBuildingUnlocks({ async query() { throw new Error('不应查询'); } }, 0)).toEqual(['base']);
  });

  it('清除普通树石会产出材料、广播并解除地面阻挡', () => {
    const map = emptyMap(64, 7);
    const tree: Obstacle = { kind: 'tree', x: 20, z: 20, w: 1, d: 1, h: 4 };
    (map.obstacles as Obstacle[]).push(tree);
    map.blocked[20 * 64 + 20] = 1;
    const world = new World(map, () => .5);
    const conn = new Conn();
    const id = join(world, conn, { x: 20.5, z: 20.5 }, {}, 701);
    expect(world.buildingClear(id, { t: 'buildingClear', requestId: 1, x: 20, z: 20 }, 1)).toBe(true);
    expect(world.getPlayer(id)!.items).toMatchObject({ mat_plank: 1 });
    expect(world.buildings.clearedCells().has(20 * 64 + 20)).toBe(true);
    expect(world.buildings.movementBlocked(20, 20)).toBe(false);
    expect(conn.messages.some(message => message.t === 'buildingCleared' && message.cells.length === 1)).toBe(true);
    expect(world.buildingClear(id, { t: 'buildingClear', requestId: 2, x: 20, z: 20 }, 2)).toBe(false);
    expect(resultFor(conn, 2)?.reason).toBe('missing');
  });

  it('落库通过营建事务传递，失败与恢复可读回蓝图和清除记录', async () => {
    const blueprint: BuildingBlueprint = { version: BUILDING_SCHEMA_VERSION, pieces: [
      { part: 'door', material: 'wood', tone: 0, x: 0, y: 0, z: 0, rotation: 0 },
    ] };
    const changes: { change: LootTransfer; items: Record<string, number> }[] = [];
    const persistence: WorldPersistence = {
      save() {},
      transfer(_characterId, state, change, confirm) {
        changes.push({ change, items: state.items });
        confirm('transfer-1', 1234);
      },
    };
    const world = new World(emptyMap(64, 8), () => .5, persistence);
    const conn = new Conn();
    const id = join(world, conn, { x: 14.5, z: 10.5 }, { ...ALL_MATERIALS }, 801);
    expect(world.buildingPlace(id, { t: 'buildingPlace', requestId: 1, x: 10, y: 0, z: 10,
      part: 'door', material: 'wood', tone: 0, rotation: 0 }, 1)).toBe(true);
    expect(changes[0]!.change).toMatchObject({ kind: 'building', change: { op: 'create', mapSeed: 8, revision: 1 } });
    expect(changes[0]!.items).toMatchObject({ mat_plank: 196, mat_iron: 198 });
    const idFromChange = changes[0]!.change.kind === 'building' && changes[0]!.change.change.op === 'create'
      ? changes[0]!.change.change.id : '';
    expect(changes[0]!.change).toMatchObject({ kind: 'building', change: { id: idFromChange } });

    const restored = new World(emptyMap(64, 8));
    restored.restoreBuildings({
      buildings: [{ id: randomUUID(), ownerCharacterId: 801, originX: 10, originZ: 10, revision: 1, blueprint }],
      cleared: [{ x: 20, z: 20 }],
    });
    expect(restored.buildings.buildingCount).toBe(1);
    expect(restored.buildings.clearedCells().has(20 * 64 + 20)).toBe(true);

    const conn2 = new Conn();
    const viewer = join(restored, conn2, { x: 10.5, z: 10.5 }, {}, 802, '访客');
    restored.buildingSync(viewer, { t: 'buildingSync', cx: 0, cz: 0 });
    const chunk = conn2.messages.find(message => message.t === 'buildingChunk');
    expect(chunk?.t).toBe('buildingChunk');
    if (chunk?.t === 'buildingChunk') {
      expect(chunk.buildings).toHaveLength(1);
      expect(chunk.cleared).toContain(20 * 64 + 20);
      const decoded = decodeBuildingBlueprint(new Uint8Array(Buffer.from(chunk.buildings[0]!.blueprint, 'base64')));
      expect(decoded?.pieces).toHaveLength(1);
    }

    const rows = await loadWorldBuildings({
      async query(text: string) {
        if (text.includes('FROM world_buildings')) return { rows: [{
          id: randomUUID(), character_id: 801, origin_x: 10, origin_z: 10, blueprint, revision: 1,
        }] };
        return { rows: [{ x: 20, z: 20 }] };
      },
    }, 8);
    expect(rows.buildings).toHaveLength(1);
    expect(rows.cleared).toEqual([{ x: 20, z: 20 }]);
  });


  it('营建事务的占位符和参数数量一致，四种操作共用持久化通道', async () => {
    const blueprint: BuildingBlueprint = { version: BUILDING_SCHEMA_VERSION, pieces: [] };
    for (const change of [
      { op: 'create' as const, id: randomUUID(), mapSeed: 1, originX: 10, originZ: 10, revision: 1, blueprint },
      { op: 'update' as const, id: randomUUID(), mapSeed: 1, expectedRevision: 1, revision: 2, originX: 10, originZ: 10, blueprint },
      { op: 'remove' as const, id: randomUUID(), mapSeed: 1, expectedRevision: 2 },
      { op: 'clear' as const, mapSeed: 1, cells: [{ x: 20, z: 20 }] },
    ]) {
      let sql = '', params: unknown[] = [];
      const result = await writeLootTransfer({
        async query(text, values) {
          sql = text; params = values;
          return { rows: [{ settled_at: 2222 }] };
        },
      }, randomUUID(), 5, { x: 0, z: 0, hp: 100, items: {}, weapon: null, xp: 0 }, {
        kind: 'building', change,
      });
      expect(result.settledAt).toBe(2222);
      const placeholders = [...sql.matchAll(/\$(\d+)/g)].map(match => Number(match[1]));
      expect(Math.max(...placeholders)).toBe(52);
      expect(params).toHaveLength(52);
      expect(sql).toContain('building_result');
      if (change.op === 'clear') expect(sql).toContain('INSERT INTO world_cleared_nature');
      else expect(sql).toContain(change.op === 'create' ? 'INSERT INTO world_buildings'
        : change.op === 'update' ? 'UPDATE world_buildings' : 'DELETE FROM world_buildings');
    }
    let blueprintSql = '', blueprintParams: unknown[] = [];
    const result = await writeLootTransfer({
      async query(text, values) {
        blueprintSql = text; blueprintParams = values;
        return { rows: [{ settled_at: 3333 }] };
      },
    }, randomUUID(), 5, { x: 0, z: 0, hp: 100, items: {}, weapon: null, xp: 0 }, {
      kind: 'blueprint', change: { accountId: 88, blueprintId: 'ember' },
    });
    expect(result.settledAt).toBe(3333);
    expect(blueprintSql).toContain('INSERT INTO account_building_unlocks');
    expect(Math.max(...[...blueprintSql.matchAll(/\$(\d+)/g)].map(match => Number(match[1])))).toBe(46);
    expect(blueprintParams).toHaveLength(46);
    expect(blueprintParams.slice(40, 42)).toEqual([88, 'ember']);
  });

  it('寻路 worker 收到动态建筑覆盖后有墙则无路，清除后恢复', async () => {
    const map = emptyMap(16, 1);
    const pool = new ComputePool(map, 1, 0);
    const find = (id: number) => new Promise<PathResult[]>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('寻路超时')), 10000);
      pool.submit([{ id, seq: id, from: { x: 3.5, z: 5.5 }, to: { x: 8.5, z: 5.5 } }], (_batch, result) => {
        clearTimeout(timer);
        if (!result) reject(new Error('寻路线程失败'));
        else resolve(result);
      });
    });
    try {
      expect((await find(1))[0]!.path).not.toBeNull();
      pool.updateBuildingOverlay(Array.from({ length: 16 }, (_, z) => ({
        index: z * 16 + 6, movement: 1 as const, sight: 1 as const,
      })));
      expect((await find(2))[0]!.path).toBeNull();
      pool.updateBuildingOverlay(Array.from({ length: 16 }, (_, z) => ({
        index: z * 16 + 6, movement: 0 as const, sight: 0 as const,
      })));
      expect((await find(3))[0]!.path).not.toBeNull();
    } finally {
      pool.close();
    }
  });
});
