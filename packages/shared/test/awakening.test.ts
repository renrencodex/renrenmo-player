import { describe, expect, it } from 'vitest';
import {
  AWAKENING_COSTS, AWAKENING_DEFS, AWAKENING_MAX_LEVEL, DRAGON_LEGENDARIES, awakeningDescription, awakeningSummary,
  bonusSummary, combatStats, decodeClientMsg, decodeServerPacket, equipFromBag, putInBag, readBag, readAwakenMap,
  unequipToBag,
} from '../src';
import type { BagStack } from '../src';

const seq = (...values: number[]) => () => values.shift() ?? 0;

describe('巨龙传奇觉醒', () => {
  it('20 件巨龙传奇都有 1–3 阶觉醒定义，0 阶不生效且各阶递增', () => {
    expect(DRAGON_LEGENDARIES).toHaveLength(20);
    for (const item of DRAGON_LEGENDARIES) {
      expect(AWAKENING_DEFS[item]).toBeDefined();
      expect(awakeningDescription(item, 0)).toContain('未觉醒');
      const one = awakeningSummary({ mainHand: item as never }, { mainHand: 1 });
      const two = awakeningSummary({ mainHand: item as never }, { mainHand: 2 });
      const three = awakeningSummary({ mainHand: item as never }, { mainHand: 3 });
      const sum = (v: Record<string, number>) => Object.values(v).reduce((a, b) => a + b, 0);
      expect(sum(one)).toBeGreaterThan(0);
      expect(sum(two)).toBeGreaterThan(sum(one));
      expect(sum(three)).toBeGreaterThan(sum(two));
      expect(AWAKENING_COSTS).toHaveLength(AWAKENING_MAX_LEVEL);
    }
  });

  it('觉醒副效果计入战斗属性与随机词条汇总，跨职业不生效，满 3 阶封顶', () => {
    const gear = { mainHand: 'dragon_blade' } as const;
    const base = combatStats(gear, {}, {}, 'adventurer', 30);
    const awake = combatStats(gear, {}, {}, 'adventurer', 30, 0, {}, {}, { mainHand: 1 });
    expect(awake.critRate).toBeCloseTo(base.critRate + .01);
    expect(awake.lifesteal).toBeCloseTo(base.lifesteal + .005);
    const three = combatStats(gear, {}, {}, 'adventurer', 30, 0, {}, {}, { mainHand: 3 });
    expect(three.critRate).toBeCloseTo(base.critRate + .03);
    expect(combatStats(gear, {}, {}, 'mage', 30, 0, {}, {}, { mainHand: 3 })).toMatchObject({
      critRate: base.critRate, lifesteal: base.lifesteal,
    });
    expect(bonusSummary({}, { chest: 'dragon_plate' }, 'knight', { chest: 3 }).lifePct).toBeCloseTo(.03);
    expect(bonusSummary({}, { chest: 'dragon_plate' }, 'knight', { chest: 3 }).armorPct).toBeCloseTo(.03);
  });

  it('觉醒阶数随背包与穿戴搬运，读档只保留合法巨龙传奇', () => {
    const bag = readBag({});
    putInBag(bag, 'dragon_blade', 1, undefined, 0, undefined, undefined, 0, 0, 2);
    expect(bag.slots[0]?.awaken).toBe(2);
    putInBag(bag, 'blade_1', 1, undefined, 0, undefined, undefined, 0, 0, 3);
    expect(bag.slots[1]?.awaken).toBeUndefined();
    const gear: Record<string, string> = {}, affixes = {}, enhance = {}, bonus = {}, blessing = {}, sockets = {}, gems = {}, awaken = {};
    expect(equipFromBag(bag, gear as never, affixes, 'dragon_blade', 0, enhance, {}, bonus, blessing, sockets, gems, awaken)).toBe(true);
    expect(readAwakenMap(awaken, gear as never)).toEqual({ mainHand: 2 });
    expect(gear).toMatchObject({ mainHand: 'dragon_blade' });
    expect(unequipToBag(bag, gear as never, affixes, 'mainHand', undefined, enhance, {}, bonus, blessing, sockets, gems, awaken)).toBe(true);
    expect((bag.slots.find(s => s?.item === 'dragon_blade') as BagStack | undefined)?.awaken).toBe(2);
  });

  it('觉醒协议严格校验目标与结果', () => {
    const msg = { t: 'awakenItem', id: 'forge_test', target: { item: 'dragon_blade', index: 0 } };
    expect(decodeClientMsg(JSON.stringify(msg))).toEqual(msg);
    expect(decodeClientMsg(JSON.stringify({ ...msg, extra: 1 }))).toBeNull();
    expect(decodeClientMsg(JSON.stringify({ ...msg, target: { item: 'potion', index: 0 } }))).toBeNull();
    expect(decodeServerPacket(JSON.stringify({ t: 'awakenResult', ok: true, text: '觉醒成功', item: 'dragon_blade', level: 2 })))
      .toEqual([{ t: 'awakenResult', ok: true, text: '觉醒成功', item: 'dragon_blade', level: 2 }]);
    expect(decodeServerPacket(JSON.stringify({ t: 'awakenResult', ok: true, text: '坏', level: 9 }))).toEqual([]);
    expect(typeof seq).toBe('function');
  });
});
