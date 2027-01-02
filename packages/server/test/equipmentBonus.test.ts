import { describe, expect, it } from 'vitest';
import { defaultAppearance, emptyMap, levelDamage, MAX_TOTAL_XP, merchantPosition } from '@mmo/shared';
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

  it('洗练预览关闭或重新选择后可以重新发起，旧预览不会锁死后续操作', () => {
    const conn = new FakeConn();
    const world = new World(emptyMap(256), () => 0.5, undefined, undefined, Math.random, () => 0, () => 1,
      undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, () => 0);
    const bonus: BonusAffix[] = [{ family: 'lifePct', tier: 2 }, { family: 'critRate', tier: 1 }];
    const id = world.join('e', conn, 0, { x: 40.5, z: 40.5 }, undefined, { gold: 1000 }, null, {
      characterId: 5, faction: 'stonewatch', appearance: defaultAppearance('male'), classId: 'knight', xp: 10000,
      slots: [
        { item: 'knight_blade_2', count: 1, bonus },
        { item: 'quench_sand', count: 10 },
      ] as any,
    });
    expect(world.bonusReforgePreview(id, 0, 'knight_blade_2', [0])).toBe(true);
    expect(world['players'].get(id)?.bonusPreview).toBeDefined();
    // 不调用 bonusResolve，直接重新预览新候选；旧预览作废而不是永久拒绝。
    expect(world.bonusReforgePreview(id, 0, 'knight_blade_2', [])).toBe(true);
    expect(world.bonusResolve(id, true)).toBe(true);
    expect(world['players'].get(id)?.bonusPreview).toBeUndefined();
  });

  it('资源回复词条同时作用于怒气、圣能与专注恢复', () => {
    const make = (classId: 'adventurer' | 'knight' | 'archer') => {
      const conn = new FakeConn();
      const world = new World(emptyMap(256), () => 0.5, undefined, undefined, Math.random, () => 0, () => 1);
      const id = world.join('回复', conn, 0, { x: 40.5, z: 40.5 }, undefined, undefined, null, {
        characterId: 20, faction: 'stonewatch', appearance: defaultAppearance('male'), classId, xp: MAX_TOTAL_XP,
        equipment: { chest: classId === 'archer' ? 'shadow_chest' : classId === 'knight' ? 'templar_chest' : 'breaker_chest' },
        equipmentBonus: { chest: [{ family: 'resourceRegen', tier: 3 }] },
      });
      const p = world['players'].get(id)!;
      p.rage = 0; p.holy = 0; p.focus = 0; p.mana = 0; p.lastCombatAt = -Infinity; p.nextManaRegenAt = 1000;
      world.tick(1000);
      return p;
    };
    expect(make('adventurer').rage).toBe(13);
    expect(make('knight').holy).toBe(13);
    expect(make('archer').focus).toBeCloseTo(4.24);
  });

  it('回春符文提高药水回复，经验词条在单次奖励中只乘一次', () => {
    const conn = new FakeConn();
    const world = new World(emptyMap(256), () => 0.5, undefined, undefined, Math.random, () => 0, () => 1);
    const id = world.join('回复测试', conn, 0, { x: 40.5, z: 40.5 }, undefined, undefined, null, {
      characterId: 23, faction: 'stonewatch', appearance: defaultAppearance('male'), classId: 'adventurer', xp: 0,
      equipment: { mainHand: 'blade_5' },
      equipmentAffixes: { mainHand: [{ kind: 'bloom', tier: 3 }] },
      slots: [{ item: 'potion', count: 1 }, { item: 'breaker_chest', count: 1 }],
    });
    const p = world['players'].get(id)!;
    p.hp = 50; p.nextPotionAt = 0;
    expect(world.useItem(id, 'potion', 1000, 0)).toBe(true);
    expect(p.hp).toBe(94);

    const xp = world.join('经验测试', new FakeConn(), 0, { x: 40.5, z: 40.5 }, undefined, undefined, null, {
      characterId: 24, faction: 'stonewatch', appearance: defaultAppearance('male'), classId: 'adventurer', xp: 0,
      equipment: { chest: 'breaker_chest' },
      equipmentBonus: { chest: [{ family: 'experienceGain', tier: 3 }] },
    });
    const xpPlayer = world['players'].get(xp)!;
    const before = xpPlayer.xp;
    expect(world['addXp'](xpPlayer, 100, 'story')).toBe(true);
    expect(xpPlayer.xp - before).toBe(103);
  });

  it('PvP 中随机词条战斗数值减半、探索类归零并作用到实际攻击', () => {
    const aConn = new FakeConn(), bConn = new FakeConn();
    const world = new World(emptyMap(256), () => .99, undefined, undefined, undefined, undefined, () => .99);
    const profile = (faction: 'stonewatch' | 'tidebound', extra: Record<string, unknown> = {}) => ({
      characterId: faction === 'stonewatch' ? 11 : 12, faction, appearance: defaultAppearance('male'),
      classId: 'adventurer' as const, xp: MAX_TOTAL_XP, ...extra,
    });
    const aId = world.join('甲', aConn, 0, { x: 40.5, z: 40.5 }, undefined, undefined, null,
      profile('stonewatch', { equipment: { mainHand: 'dragon_blade' },
        equipmentBonus: { mainHand: [{ family: 'weaponDamagePct', tier: 4 }, { family: 'pickupRadius', tier: 4 }] } }));
    const bId = world.join('乙', bConn, 0, { x: 41.5, z: 40.5 }, undefined, undefined, null, profile('tidebound'));
    const a = world['players'].get(aId)!, b = world['players'].get(bId)!;
    expect(a.stats.bonus?.pickupRadius).toBeGreaterThan(0);
    expect(a.pvpStats.bonus?.pickupRadius).toBe(0);
    expect(a.pvpStats.damage).toBeLessThan(a.stats.damage);
    expect(b.pvpStats.lifesteal).toBe(b.stats.lifesteal);
    expect(b.pvpStats.thorns).toBe(b.stats.thorns);

    world.setTarget(aId, bId, 1, false, true);
    world.attackInput(aId, true, 0);
    const hit = bConn.messages.find((m): m is Extract<ServerMsg, { t: 'hit' }> => m.t === 'hit' && m.from === aId);
    expect(hit?.damage).toBe(levelDamage(a.pvpStats.damage, a.level));
    expect(hit!.damage).toBeLessThan(levelDamage(a.stats.damage, a.level));
  });

  it('PvP 中受击护盾与命中溅射的机制冷却延长到 1.5 倍', () => {
    const aConn = new FakeConn(), bConn = new FakeConn();
    const world = new World(emptyMap(256), () => .99, undefined, undefined, undefined, undefined, () => 0);
    const aId = world.join('甲', aConn, 0, { x: 40.5, z: 40.5 }, undefined, undefined, null,
      { characterId: 21, faction: 'stonewatch', appearance: defaultAppearance('male'), classId: 'adventurer', xp: MAX_TOTAL_XP,
        equipment: { mainHand: 'dragon_blade' },
        equipmentBonus: { mainHand: [{ family: 'hitSplash', tier: 4 }, { family: 'weaponDamagePct', tier: 1 }] } });
    const bId = world.join('乙', bConn, 0, { x: 41.5, z: 40.5 }, undefined, undefined, null,
      { characterId: 22, faction: 'tidebound', appearance: defaultAppearance('male'), classId: 'knight', xp: MAX_TOTAL_XP,
        equipment: { chest: 'dragon_plate' },
        equipmentBonus: { chest: [{ family: 'hitShield', tier: 4 }] } });
    const a = world['players'].get(aId)!, b = world['players'].get(bId)!;
    expect(b.pvpStats.bonus?.hitShield).toBeCloseTo((b.stats.bonus?.hitShield ?? 0) / 2);
    world.setTarget(aId, bId, 1, false, true);
    world.attackInput(aId, true, 0);
    expect(b.bonusShieldReadyAt).toBe(18_000);
    expect(a.bonusSplashReadyAt).toBe(7_500);
  });
});
