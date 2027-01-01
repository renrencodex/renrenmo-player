import { describe, expect, it } from 'vitest';
import { defaultAppearance, emptyMap, merchantPosition } from '@mmo/shared';
import type { BonusAffix, ServerMsg } from '@mmo/shared';
import { World } from '../src/world';
import type { Connection } from '../src/world';

class FakeConn implements Connection {
  readonly messages: ServerMsg[] = [];
  send(msg: ServerMsg): void { this.messages.push(msg); }
  take(): ServerMsg[] { return this.messages.splice(0); }
}

describe('装备随机特殊属性的世界链路', () => {
  it('进场下发、卸下回背包、再穿上都保留随机词条', () => {
    const conn = new FakeConn();
    const world = new World(emptyMap(256), () => 0.5, undefined, undefined, Math.random, () => 0, () => 1);
    const bonus: BonusAffix[] = [{ family: 'lifePct', tier: 2 }, { family: 'attribute', tier: 1, attribute: 'strength' }];
    const id = world.join('a', conn, 0, { x: 40.5, z: 40.5 }, undefined, {}, 'knight_blade_2', {
      characterId: 1, faction: 'stonewatch', appearance: defaultAppearance('male'), classId: 'knight',
      equipment: { mainHand: 'knight_blade_2' }, equipmentBonus: { mainHand: bonus }, xp: 10000,
    });
    const inv = conn.messages.find((m): m is Extract<ServerMsg, { t: 'inv' }> => m.t === 'inv');
    expect(inv?.equipmentBonus).toEqual({ mainHand: bonus });
    expect(world.getPlayer(id)?.equipmentBonus).toEqual({ mainHand: bonus });

    expect(world.unequip(id, 'mainHand', 'knight_blade_2')).toBe(true);
    const afterUnequip = world.getPlayer(id)!;
    expect(afterUnequip.equipmentBonus).toEqual({});
    const index = afterUnequip.slots.findIndex((stack) => stack?.item === 'knight_blade_2');
    expect(afterUnequip.slots[index]?.bonus).toEqual(bonus);

    conn.take();
    expect(world.equip(id, 'knight_blade_2', index, 1)).toBe(true);
    expect(world.getPlayer(id)?.equipmentBonus).toEqual({ mainHand: bonus });
    const newInv = conn.messages.find((m): m is Extract<ServerMsg, { t: 'inv' }> => m.t === 'inv');
    expect(newInv?.equipmentBonus).toEqual({ mainHand: bonus });
  });

  it('付费预览后先冻结候选，替换或保留都不再重复扣费', () => {
    const conn = new FakeConn();
    const world = new World(emptyMap(256), () => 0.5, undefined, undefined, Math.random, () => 0, () => 1,
      undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, () => 0);
    const bonus: BonusAffix[] = [{ family: 'lifePct', tier: 2 }, { family: 'critRate', tier: 1 }];
    const id = world.join('c', conn, 0, { x: 40.5, z: 40.5 }, undefined, { gold: 1000 }, null, {
      characterId: 3, faction: 'stonewatch', appearance: defaultAppearance('male'), classId: 'knight', xp: 10000,
      slots: [
        { item: 'knight_blade_2', count: 1, bonus },
        { item: 'quench_sand', count: 10 },
      ] as any,
    });
    expect(world.bonusReforgePreview(id, 0, 'knight_blade_2', [0])).toBe(true);
    expect(world.getPlayer(id)?.slots[0]?.bonus).toEqual(bonus);
    expect(world.getPlayer(id)?.items.gold).toBeLessThan(1000);
    const paid = world.getPlayer(id)!.items.gold;
    const preview = conn.messages.find((m): m is Extract<ServerMsg, { t: 'bonusPreview' }> => m.t === 'bonusPreview');
    expect(preview?.candidates?.[0]).toEqual(bonus[0]);
    expect(world.bonusResolve(id, false)).toBe(true);
    expect(world.getPlayer(id)?.slots[0]?.bonus).toEqual(bonus);
    expect(world.getPlayer(id)?.items.gold).toBe(paid);

    expect(world.bonusReforgePreview(id, 0, 'knight_blade_2', [0])).toBe(true);
    expect(world.getPlayer(id)?.slots[0]?.bonus).toEqual(bonus);
    expect(world.bonusResolve(id, true)).toBe(true);
    const resolved = world.getPlayer(id)!.slots[0]!.bonus!;
    expect(resolved[0]).toEqual(bonus[0]);
    expect(world['players'].get(id)!.bonusPreview).toBeUndefined();
  });

  it('淬灵砂默认绑定，商人处整叠解绑后使用会重新绑定剩余堆叠', () => {
    const conn = new FakeConn();
    const world = new World(emptyMap(256), () => 0.5, undefined, undefined, Math.random, () => 0, () => 1,
      undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, () => 0);
    const bonus: BonusAffix[] = [{ family: 'lifePct', tier: 2 }];
    const id = world.join('d', conn, 0, merchantPosition(world.map.size, 'stonewatch'), undefined,
      { gold: 500, quench_sand: 5, unbind_voucher: 1 }, null, {
        characterId: 4, faction: 'stonewatch', appearance: defaultAppearance('male'), classId: 'knight', xp: 10000,
        slots: [
          { item: 'quench_sand', count: 5 },
          { item: 'unbind_voucher', count: 1 },
          { item: 'knight_blade_2', count: 1, bonus },
        ] as any,
      });
    expect(world.unbindStack(id, 0)).toBe(true);
    expect(world.getPlayer(id)?.slots[0]?.bound).toBe(false);
    expect(world.getPlayer(id)?.items.gold).toBe(300);
    expect(world.getPlayer(id)?.items.unbind_voucher).toBeUndefined();
    expect(world.bonusReforgePreview(id, 2, 'knight_blade_2', [])).toBe(true);
    const after = world.getPlayer(id)!;
    expect(after.slots[0]?.bound).toBeUndefined();
    expect(after.slots[1]).toBeNull();
    expect(after.items.quench_sand).toBe(4);
    expect(world.bonusResolve(id, false)).toBe(true);
  });

  it('洗练保留锁定词条，分解非军装退回材料并产出淬灵砂', () => {
    const conn = new FakeConn();
    const world = new World(emptyMap(256), () => 0.5, undefined, undefined, Math.random, () => 0, () => 1,
      undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, () => 0);
    const bonus: BonusAffix[] = [{ family: 'lifePct', tier: 2 }, { family: 'critRate', tier: 1 }];
    const id = world.join('b', conn, 0, { x: 40.5, z: 40.5 }, undefined, { gold: 1000 }, null, {
      characterId: 2, faction: 'stonewatch', appearance: defaultAppearance('male'), classId: 'knight', xp: 10000,
      slots: [
        { item: 'knight_blade_2', count: 1, bonus },
        { item: 'quench_sand', count: 10 },
      ] as any,
    });
    expect(world.bonusReforge(id, 0, 'knight_blade_2', [0])).toBe(true);
    const afterReforge = world.getPlayer(id)!;
    expect(afterReforge.slots[0]?.bonus?.[0]).toEqual(bonus[0]);
    expect(afterReforge.slots[1]?.count).toBeLessThan(10);
    expect(afterReforge.slots[1]?.count).toBeGreaterThanOrEqual(8);
    expect(afterReforge.items.gold).toBe(850);

    expect(world.dismantleItem(id, 0, 'knight_blade_2')).toBe(true);
    const afterDismantle = world.getPlayer(id)!;
    expect(afterDismantle.slots.some((stack) => stack?.item === 'knight_blade_2')).toBe(false);
    expect(afterDismantle.slots.some((stack) => stack?.item === 'quench_sand' && stack.count > 0)).toBe(true);
  });
});
