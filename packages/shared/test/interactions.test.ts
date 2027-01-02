import { describe, expect, it } from 'vitest';
import { BAG_SIZE, ITEMS } from '../src/items';
import { decodeClientMsg } from '../src/protocol';
import { CHESTS, chestRewards } from '../src/interactions';
import { enhanceCap, enhanceChance, enhanceCost, enhanceEffectiveChance, enhanceProtectFee, prepareEnhance, prepareEnhanceInherit } from '../src/enhance';
import type { Bag } from '../src/bag';

describe('营地交互规则', () => {
  it('三档宝箱奖励范围与钥匙概率边界正确', () => {
    for (const kind of ['supply', 'iron', 'treasure'] as const) {
      const low = chestRewards(kind, () => 0);
      const high = chestRewards(kind, () => 0.999999);
      expect(low[0].count).toBe({ supply: 10, iron: 30, treasure: 80 }[kind]);
      expect(high[0].count).toBe({ supply: 20, iron: 50, treasure: 120 }[kind]);
      expect(high.some((r) => r.item === 'iron_key' || r.item === 'gold_key')).toBe(false);
      expect(CHESTS[kind].cooldownMs).toBeGreaterThan(0);
    }
    expect(chestRewards('supply', () => 0.25).some((r) => r.item === 'iron_key')).toBe(false);
    expect(chestRewards('iron', () => 0.2).some((r) => r.item === 'gold_key')).toBe(false);
    expect(chestRewards('treasure', () => 0).filter((r) => ITEMS[r.item].series)).toHaveLength(2);
    expect(chestRewards('treasure', () => 0.999999).filter((r) => ITEMS[r.item].series)).toHaveLength(1);
  });
});

describe('铁匠强化', () => {
  const bag = (): Bag => ({ gold: 1000, slots: [{ item: 'blade_1', count: 1 }, { item: 'whetstone', count: 2 }] });

  it('成功率逐级递减，+9 到 +10 为 10%，成本只收金币', () => {
    expect(enhanceChance(1)).toBe(1);
    expect(enhanceChance(10)).toBe(.10);
    expect(enhanceCost('blade_1', 1)).toBe(2);
    expect(enhanceCost('blade_2', 10)).toBe(60);
  });

  it('成功提升一级并扣金币，其他格子和材料不变', () => {
    const before = bag();
    const result = prepareEnhance(before, 0, 'blade_1', 1, () => 0);
    expect(typeof result).not.toBe('string');
    if (typeof result === 'string') return;
    expect(result.success).toBe(true);
    expect(result.bag.slots[0]).toEqual({ item: 'blade_1', count: 1, enhance: 1 });
    expect(result.bag.slots[1]).toEqual({ item: 'whetstone', count: 2 });
    expect(result.bag.gold).toBe(998);
    expect(before).toEqual(bag());
  });

  it('失败按 50% 降一级或保持，不破碎', () => {
    const start: Bag = { gold: 1000, slots: [{ item: 'blade_1', count: 1, enhance: 2 }] };
    let downRolls = 0;
    const down = prepareEnhance(start, 0, 'blade_1', 3, () => (downRolls++ === 0 ? .999 : .1));
    let rolls = 0;
    const keep = prepareEnhance(start, 0, 'blade_1', 3, () => (rolls++ === 0 ? .999 : .9));
    if (typeof down === 'string' || typeof keep === 'string') throw new Error('强化应当可以失败');
    expect(down.success).toBe(false);
    expect(down.bag.slots[0]).toEqual({ item: 'blade_1', count: 1, enhance: 1, blessing: 1 });
    expect(keep.downgraded).toBe(false);
  });

  it('只能逐级强化，满级、金币不足和原格不符都拒绝且不扣物', () => {
    const start = bag();
    expect(prepareEnhance(start, 0, 'blade_1', 2, () => 0)).toBe('target');
    expect(prepareEnhance({ ...start, gold: 1 }, 0, 'blade_1', 1, () => 0)).toBe('gold');
    expect(prepareEnhance(start, 1, 'blade_1', 1, () => 0)).toBe('item');
    expect(prepareEnhance({ ...start, slots: [{ item: 'blade_1', count: 1, enhance: 10 }] }, 0, 'blade_1', 10, () => 0)).toBe('max');
    expect(prepareEnhance(start, BAG_SIZE, 'blade_1', 1, () => 0)).toBe('invalid');
    expect(start).toEqual(bag());
  });

  it('祝福值失败累计每层 +10% 最高 +50%，成功后清零', () => {
    expect(enhanceEffectiveChance(6, 0)).toBeCloseTo(enhanceChance(6));
    expect(enhanceEffectiveChance(6, 1)).toBeCloseTo(enhanceChance(6) + .1);
    expect(enhanceEffectiveChance(6, 5)).toBe(1);
    const start: Bag = { gold: 1000, slots: [{ item: 'blade_7', count: 1, enhance: 6, blessing: 4 }] };
    const result = prepareEnhance(start, 0, 'blade_7', 7, () => .99);
    if (typeof result === 'string') throw new Error(result);
    expect(result.success).toBe(false);
    expect(result.blessingFrom).toBe(4);
    expect(result.blessingTo).toBe(5);
    expect(result.bag.slots[0]?.blessing).toBe(5);
    const success = prepareEnhance({ ...start, slots: [{ item: 'blade_7', count: 1, enhance: 6, blessing: 5 }] },
      0, 'blade_7', 7, () => 0);
    if (typeof success === 'string') throw new Error(success);
    expect(success.success).toBe(true);
    expect(success.blessingTo).toBe(0);
    expect(success.bag.slots[0]?.blessing).toBeUndefined();
  });

  it('协议严格校验保护模式，只允许金币强化携带', () => {
    const base = { t: 'enhance', id: 'forge_test', index: 0, item: 'blade_7', target: 10, mode: 'gold', requestId: 1 };
    expect(decodeClientMsg(JSON.stringify({ ...base, protect: true }))).toEqual({ ...base, protect: true });
    expect(decodeClientMsg(JSON.stringify({ ...base, mode: 'ingot', protect: true }))).toBeNull();
    expect(decodeClientMsg(JSON.stringify({ ...base, protect: 1 }))).toBeNull();
  });

  it('保护模式预付额外 50% 金币，失败不降级但仍累计祝福', () => {
    const base = enhanceCost('blade_7', 10);
    expect(enhanceProtectFee('blade_7', 10)).toBe(Math.ceil(base * .5));
    const start: Bag = { gold: 100000, slots: [{ item: 'blade_7', count: 1, enhance: 9 }] };
    expect(prepareEnhance(start, 0, 'blade_7', 10, () => 0, 'ingot', true)).toBe('protect');
    expect(prepareEnhance({ ...start, gold: 1 }, 0, 'blade_7', 10, () => 0, 'gold', true)).toBe('gold');
    const result = prepareEnhance(start, 0, 'blade_7', 10, () => .999, 'gold', true);
    if (typeof result === 'string') throw new Error(result);
    expect(result.success).toBe(false);
    expect(result.protected).toBe(true);
    expect(result.downgraded).toBe(false);
    expect(result.to).toBe(9);
    expect(result.gold).toBe(base + Math.ceil(base * .5));
    expect(result.bag.gold).toBe(100000 - result.gold);
    expect(result.bag.slots[0]?.blessing).toBe(1);
  });
});

describe('强化继承', () => {
  it('同部位 +0 新装备继承旧强化一半（向下取整），旧装备强化与祝福清零', () => {
    const before: Bag = { gold: 5000, slots: [
      { item: 'blade_5', count: 1, enhance: 9, blessing: 3 },
      { item: 'blade_5', count: 1 },
    ] };
    const result = prepareEnhanceInherit(before, 0, 1, 'blade_5', 'blade_5');
    expect(typeof result).not.toBe('string');
    if (typeof result === 'string') return;
    expect(result.moved).toBe(4);
    expect(result.cost).toBe(100 * 5 * 4);
    expect(result.bag.gold).toBe(3000);
    expect(result.bag.slots[0]).toEqual({ item: 'blade_5', count: 1 });
    expect(result.bag.slots[1]).toEqual({ item: 'blade_5', count: 1, enhance: 4 });
    expect(before.slots[0]).toMatchObject({ enhance: 9, blessing: 3 });
  });

  it('目标受品质上限截断，并拒绝非同部位、非 +0、金币不足或 +1 旧件', () => {
    expect(enhanceCap('blade_1')).toBe(5);
    expect(enhanceCap('dragon_blade')).toBe(12);
    const same: Bag = { gold: 100000, slots: [
      { item: 'dragon_blade', count: 1, enhance: 12 },
      { item: 'blade_1', count: 1 },
    ] };
    const truncated = prepareEnhanceInherit(same, 0, 1, 'dragon_blade', 'blade_1');
    expect(typeof truncated).not.toBe('string');
    if (typeof truncated === 'string') return;
    expect(truncated.moved).toBe(5);
    expect(prepareEnhanceInherit({ ...same, slots: [same.slots[0]!, { ...same.slots[1]!, enhance: 1 }] }, 0, 1, 'dragon_blade', 'blade_1')).toBe('item');
    expect(prepareEnhanceInherit({ ...same, slots: [same.slots[0]!, { item: 'blade_1', count: 1, enhance: 0 }] }, 0, 1, 'dragon_blade', 'blade_1')).not.toBe('invalid');
    expect(prepareEnhanceInherit({ gold: 0, slots: [{ item: 'blade_5', count: 1, enhance: 9 }, { item: 'blade_5', count: 1 }] }, 0, 1, 'blade_5', 'blade_5')).toBe('gold');
    expect(prepareEnhanceInherit({ gold: 1000, slots: [{ item: 'blade_5', count: 1, enhance: 1 }, { item: 'blade_5', count: 1 }] }, 0, 1, 'blade_5', 'blade_5')).toBe('item');
    expect(prepareEnhanceInherit({ gold: 1000, slots: [{ item: 'blade_5', count: 1, enhance: 4 }, { item: 'shield_2', count: 1 }] }, 0, 1, 'blade_5', 'shield_2')).toBe('item');
  });
});
