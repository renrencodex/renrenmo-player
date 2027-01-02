import { describe, expect, it } from 'vitest';
import {
  BONUS_AFFIX_DEFS, BONUS_AFFIX_IDS, BONUS_EXPLORATION_IDS, BONUS_MECHANIC_CAPS, BONUS_MECHANIC_IDS, BONUS_NUMERIC_CAPS,
  BONUS_NUMERIC_IDS, BONUS_SKILL_IDS, BONUS_TIER_CHANCES, attackDamage, bonusCountRange, bonusEffectiveTier,
  bonusInjectCost, bonusMechanicCooldown, bonusPvpFactor, bonusReforgeCost, bonusSkillModifiers, bonusSummary,
  bonusTierMax, bonusValue, combatStats, equipFromBag, readBag, readBonusList,
  readBonusMap, rollBonusList, rollInjectedBonus, rollReforgeBonus, sameBonusList, sortBag,
  takeStackFromBag, unequipToBag, warehouseTransfer,
} from '../src';
import type { AffixMap, Bag, BonusAffix, BonusMap, BonusTier, EnhanceMap, Equipment } from '../src';

const sequence = (...values: number[]) => {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)]!;
};

describe('随机特殊属性定义', () => {
  it('25 个词条家族按 16 数值 / 6 机制 / 3 技能特化划分', () => {
    expect(BONUS_AFFIX_IDS).toHaveLength(25);
    expect(BONUS_NUMERIC_IDS).toHaveLength(16);
    expect(BONUS_MECHANIC_IDS).toHaveLength(6);
    expect(BONUS_SKILL_IDS).toHaveLength(3);
    for (const id of BONUS_AFFIX_IDS) {
      expect(BONUS_AFFIX_DEFS[id].values).toHaveLength(4);
    }
    expect(bonusValue({ family: 'lifePct', tier: 4 })).toBe(.06);
    expect(bonusValue({ family: 'critRate', tier: 1 })).toBe(.01);
    expect(bonusValue({ family: 'attribute', tier: 2 })).toBe(2);
    expect(bonusValue({ family: 'pickupRadius', tier: 4 })).toBe(.8);
    expect(BONUS_NUMERIC_CAPS.lifePct).toBe(.06);
    expect(BONUS_MECHANIC_CAPS.hitShield).toBe(.08);
    expect(BONUS_TIER_CHANCES[4].reduce((a, b) => a + b, 0)).toBe(1);
  });

  it('数量范围与档位上限按品质/军衔决定', () => {
    expect(bonusCountRange('blade_1')).toEqual([0, 1]);
    expect(bonusCountRange('knight_blade_2')).toEqual([1, 2]);
    expect(bonusCountRange('blade_5')).toEqual([1, 3]);
    expect(bonusCountRange('dragon_blade')).toEqual([2, 4]);
    expect(bonusTierMax('blade_1')).toBe(1);
    expect(bonusTierMax('knight_blade_2')).toBe(2);
    expect(bonusTierMax('blade_5')).toBe(3);
    expect(bonusTierMax('dragon_blade')).toBe(4);

    expect(bonusCountRange('mil_adventurer_1_head')).toEqual([1, 2]);
    expect(bonusCountRange('mil_adventurer_3_head')).toEqual([1, 3]);
    expect(bonusCountRange('mil_adventurer_5_head')).toEqual([2, 4]);
    expect(bonusTierMax('mil_adventurer_1_head')).toBe(1);
    expect(bonusTierMax('mil_adventurer_3_head')).toBe(2);
    expect(bonusTierMax('mil_adventurer_5_head')).toBe(3);
    expect(bonusTierMax('mil_adventurer_7_head')).toBe(4);
    expect(bonusEffectiveTier('mil_adventurer_7_head')).toBe(7);
    expect(bonusEffectiveTier('dragon_blade')).toBe(8);
    expect(bonusCountRange('potion')).toEqual([0, 0]);
    expect(bonusTierMax('potion')).toBe(1);
  });
});

describe('随机生成', () => {
  it('按固定随机读取顺序生成数值词条，档位受品质上限约束', () => {
    // 数量 0 → 1 条；类别 0 数值；种类 0 生命上限；档位 0 Ⅰ。
    expect(rollBonusList('knight_blade_2', sequence(0, 0, 0, 0))).toEqual([{ family: 'lifePct', tier: 1 }]);
    // 普通装备 0–1 条：数量随机读取 0 → 0 条。
    expect(rollBonusList('blade_1', sequence(0))).toEqual([]);
    // 普通装备数量为 1 时档位只能是Ⅰ，即使随机序列给出更高档位的阈值。
    expect(rollBonusList('blade_1', sequence(.99, 0, 0, .99))).toEqual([{ family: 'lifePct', tier: 1 }]);
    // 稀有装备允许Ⅲ档：0.6 + 0.3 + 0.05 → 落在Ⅲ档区间。
    expect(rollBonusList('blade_5', sequence(0, 0, 0, .95))[0]).toMatchObject({ tier: 3 });
  });

  it('基础属性词条会随机到具体力量/敏捷/智慧', () => {
    // 16 个数值词条中 attribute 下标为 8；随后随机属性下标 1 = 敏捷。
    const list = rollBonusList('knight_blade_2', sequence(0, 0, .55, 0, .4));
    expect(list).toHaveLength(1);
    expect(list[0]!.family).toBe('attribute');
    expect(list[0]!.attribute).toBe('dexterity');
  });

  it('技能特化只对带职业装备生成并落到本职业技能，无职业装备回退数值/机制', () => {
    const list = rollBonusList('knight_blade_2', sequence(0, .95, 0, 0, 0));
    expect(list).toHaveLength(1);
    expect(list[0]!.family).toBe('skillDamage');
    expect(list[0]!.skill).toBe('shieldBash');
    // 无职业的拾荒者套装没有技能池：类别回退读取第二个随机数决定数值/机制。
    const scavenger = rollBonusList('scavenger_head', sequence(0, .95, 0, 0, 0, 0));
    expect(scavenger.some((entry) => BONUS_AFFIX_DEFS[entry.family].category === 'skill')).toBe(false);
  });

  it('同一件装备允许重复同类词条', () => {
    const list = rollBonusList('dragon_blade', sequence(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0));
    expect(list).toHaveLength(2);
    expect(list[0]).toEqual(list[1]);
  });

  it('注入至少生成 1 条，普通品质也一样', () => {
    const list = rollInjectedBonus('blade_1', sequence(0, 0, 0, 0));
    expect(list).toHaveLength(1);
    expect(BONUS_AFFIX_DEFS[list[0]!.family].category).not.toBe('skill');
  });
});

describe('词条读取与比较', () => {
  it('读取时丢弃非法项、夹档并限制条数', () => {
    expect(readBonusList(undefined, 'blade_5')).toEqual([]);
    expect(readBonusList('lifePct', 'blade_5')).toEqual([]);
    expect(readBonusList([{ family: 'nope', tier: 1 }], 'blade_5')).toEqual([]);
    expect(readBonusList([{ family: 'lifePct', tier: 5 }], 'blade_5')).toEqual([]);
    expect(readBonusList([{ family: 'lifePct', tier: 4, extra: 1 }], 'blade_5')).toEqual([]);
    expect(readBonusList([{ family: 'lifePct', tier: 4 }], 'blade_5')).toEqual([{ family: 'lifePct', tier: 3 }]);
    expect(readBonusList([{ family: 'lifePct', tier: 1 }], 'blade_1'))
      .toEqual([{ family: 'lifePct', tier: 1 }]);
    expect(readBonusList([
      { family: 'lifePct', tier: 1 }, { family: 'lifePct', tier: 2 },
      { family: 'armorPct', tier: 1 }, { family: 'critRate', tier: 1 },
    ], 'blade_5')).toHaveLength(3);
    expect(readBonusList([{ family: 'attribute', tier: 2, attribute: 'strength' }], 'blade_5'))
      .toEqual([{ family: 'attribute', tier: 2, attribute: 'strength' }]);
    expect(readBonusList([{ family: 'attribute', tier: 2, attribute: 'luck' }], 'blade_5')).toEqual([]);
    expect(readBonusList([{ family: 'attribute', tier: 2, skill: 'charge' }], 'blade_5')).toEqual([]);
    expect(readBonusList([{ family: 'skillDamage', tier: 1, skill: 'charge' }], 'blade_5'))
      .toEqual([{ family: 'skillDamage', tier: 1, skill: 'charge' }]);
    // 职业不匹配或对非装备读取时丢弃。
    expect(readBonusList([{ family: 'skillDamage', tier: 1, skill: 'fireBolt' }], 'blade_5')).toEqual([]);
    expect(readBonusList([{ family: 'skillDamage', tier: 1, skill: 'charge' }], 'potion')).toEqual([]);
  });

  it('比较会识别技能与属性细项差异', () => {
    const a: BonusAffix[] = [
      { family: 'attribute', tier: 2, attribute: 'strength' },
      { family: 'skillDamage', tier: 1, skill: 'charge' },
    ];
    const b: BonusAffix[] = [
      { family: 'attribute', tier: 2, attribute: 'strength' },
      { family: 'skillDamage', tier: 1, skill: 'charge' },
    ];
    expect(sameBonusList(a, b)).toBe(true);
    expect(sameBonusList(a, [{ ...b[0]!, attribute: 'dexterity' }, b[1]!])).toBe(false);
    expect(sameBonusList(a, [b[0]!, { ...b[1]!, skill: 'execute' }])).toBe(false);
    expect(sameBonusList(undefined, [])).toBe(true);
  });
});

describe('洗练与费用', () => {
  const current: BonusAffix[] = [
    { family: 'lifePct', tier: 2 },
    { family: 'critRate', tier: 1 },
    { family: 'armorPct', tier: 1 },
  ];

  it('锁定项保留且至少留一条重随位置，数量受品质范围约束', () => {
    // 稀有装备 3 条，锁 2 条：数量下限被抬到 3，新词条只填 1 条。
    const reforged = rollReforgeBonus('blade_5', current, [0, 1], sequence(0, 0, 0, 0, 0, 0))!;
    expect(reforged).toHaveLength(3);
    expect(reforged.slice(0, 2)).toEqual([current[0], current[1]]);
    expect(reforged[2]).toEqual({ family: 'lifePct', tier: 1 });
    // 无锁定时整件重随数量；非法锁定索引或全锁直接拒绝。
    const free = rollReforgeBonus('blade_5', current, [], sequence(0, 0, 0, 0, .8))!;
    expect(free).toHaveLength(1);
    expect(rollReforgeBonus('blade_5', current, [3], sequence(0))).toBeNull();
    expect(rollReforgeBonus('blade_5', current, [0, 0], sequence(0))).toBeNull();
    expect(rollReforgeBonus('blade_1', [{ family: 'lifePct', tier: 1 }], [0], sequence(0))).toBeNull();
    expect(rollReforgeBonus('potion', current, [], sequence(0))).toBeNull();
  });

  it('洗练与注入费用按阶位计算，锁定递增', () => {
    expect(bonusReforgeCost('blade_1')).toEqual({ sand: 1, gold: 50 });
    expect(bonusReforgeCost('blade_5', 1)).toEqual({ sand: 4, gold: 375 });
    expect(bonusReforgeCost('mil_adventurer_7_head', 2)).toEqual({ sand: 6, gold: 700 });
    expect(bonusReforgeCost('dragon_blade')).toEqual({ sand: 4, gold: 400 });
    expect(bonusReforgeCost('dragon_blade', 4)).toBeNull();
    expect(bonusInjectCost('blade_1')).toEqual({ sand: 2, gold: 100 });
    expect(bonusInjectCost('dragon_blade')).toEqual({ sand: 8, gold: 800 });
    expect(bonusInjectCost('potion')).toBeNull();
  });
});

describe('档位概率表', () => {
  it('概率表合法且随品质上限递增', () => {
    for (const maxTier of [1, 2, 3, 4] as BonusTier[]) {
      const chances = BONUS_TIER_CHANCES[maxTier];
      expect(chances.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
      for (let i = maxTier; i < 4; i++) expect((chances as readonly number[])[i]).toBe(0);
      for (let i = 0; i < maxTier; i++) expect(chances[i]).toBeGreaterThan(0);
    }
  });
});

describe('随机词条随装备搬运', () => {
  const bonus: BonusAffix[] = [
    { family: 'lifePct', tier: 2 },
    { family: 'attribute', tier: 1, attribute: 'strength' },
  ];

  it('背包读取、整理与整格取出都保留随机词条', () => {
    const bag: Bag = { gold: 0, slots: [
      { item: 'knight_blade_2', count: 1, bonus },
      { item: 'knight_blade_2', count: 1, bonus: [bonus[0]!] },
      { item: 'knight_blade_2', count: 1 },
      null,
    ] };
    sortBag(bag);
    const stacks = bag.slots.filter((stack) => stack?.item === 'knight_blade_2');
    expect(stacks).toHaveLength(3);
    expect(stacks.find((stack) => stack?.bonus?.length === 2)!.bonus).toEqual(bonus);
    expect(stacks.filter((stack) => stack?.bonus?.length).length).toBe(2);
    const fullIndex = bag.slots.findIndex((stack) => stack?.bonus?.length === 2);
    const taken = takeStackFromBag(bag, fullIndex);
    expect(taken?.bonus).toEqual(bonus);
    expect(bag.slots[fullIndex]).toBeNull();

    const restored = readBag({}, [{
      item: 'knight_blade_2', count: 1,
      bonus: [{ family: 'lifePct', tier: 2 }, { family: 'nope', tier: 1 }],
    }]);
    expect(restored.slots[0]?.bonus).toEqual([{ family: 'lifePct', tier: 2 }]);
    const without = readBag({}, [{ item: 'knight_blade_2', count: 1 }]);
    expect(without.slots[0]?.bonus).toBeUndefined();
  });

  it('穿戴、替换、卸下与双手互斥时随机词条跟随对应装备', () => {
    const bag: Bag = { gold: 0, slots: [
      { item: 'knight_blade_2', count: 1, bonus },
      { item: 'knight_blade_4', count: 1, bonus: [{ family: 'armorPct', tier: 1 }] },
      null,
      null,
    ] };
    const gear: Equipment = {};
    const affixes: AffixMap = {};
    const enhance: EnhanceMap = {};
    const map: BonusMap = {};
    expect(equipFromBag(bag, gear, affixes, 'knight_blade_2', 0, enhance, {}, map)).toBe(true);
    expect(map.mainHand).toEqual(bonus);
    expect(gear.mainHand).toBe('knight_blade_2');
    // 换同款不同随机词条的武器：旧装备连同词条回到所选格。
    expect(equipFromBag(bag, gear, affixes, 'knight_blade_4', 1, enhance, {}, map)).toBe(true);
    expect(map.mainHand).toEqual([{ family: 'armorPct', tier: 1 }]);
    expect(bag.slots[1]?.item).toBe('knight_blade_2');
    expect(bag.slots[1]?.bonus).toEqual(bonus);
    // 卸下后装备位词条清空，回到背包格。
    expect(unequipToBag(bag, gear, affixes, 'mainHand', undefined, enhance, {}, map)).toBe(true);
    expect(gear.mainHand).toBeUndefined();
    expect(map.mainHand).toBeUndefined();
    expect(bag.slots.find((stack) => stack?.item === 'knight_blade_4')?.bonus)
      .toEqual([{ family: 'armorPct', tier: 1 }]);
  });

  it('替换双手武器时被互斥卸下的副手连同随机词条回到背包', () => {
    const bag: Bag = { gold: 0, slots: [
      { item: 'blade_2', count: 1, bonus: [{ family: 'lifePct', tier: 1 }] },
      null,
    ] };
    const gear: Equipment = { offHand: 'shield_2' };
    const affixes: AffixMap = {};
    const enhance: EnhanceMap = {};
    const bonus: BonusMap = { offHand: [{ family: 'critRate', tier: 1 }] };
    expect(equipFromBag(bag, gear, affixes, 'blade_2', 0, enhance, {}, bonus)).toBe(true);
    expect(gear).toEqual({ mainHand: 'blade_2' });
    expect(bonus.mainHand).toEqual([{ family: 'lifePct', tier: 1 }]);
    expect(bonus.offHand).toBeUndefined();
    expect(bag.slots.find((stack) => stack?.item === 'shield_2')?.bonus).toEqual([{ family: 'critRate', tier: 1 }]);
  });

  it('仓库转移与读档保留随机词条', () => {
    const bag: Bag = { gold: 0, slots: [{ item: 'knight_blade_2', count: 1, bonus }] };
    const bank: Bag = { gold: 0, slots: [], capacity: 60 };
    const moved = warehouseTransfer(bag, bank, {
      t: 'warehouse', direction: 'deposit', item: 'knight_blade_2', count: 1, index: 0, expectedEnhance: 0,
    })!;
    expect(moved).not.toBeNull();
    expect(moved.bank.slots[0]?.bonus).toEqual(bonus);
    expect(moved.bag.slots[0]).toBeNull();
    const back = warehouseTransfer(moved.bag, moved.bank, {
      t: 'warehouse', direction: 'withdraw', item: 'knight_blade_2', count: 1, index: 0, expectedEnhance: 0,
    })!;
    expect(back.bag.slots[0]?.bonus).toEqual(bonus);
  });

  it('装备位词条映射只保留当前穿着的部位', () => {
    const gear: Equipment = { mainHand: 'knight_blade_2' };
    expect(readBonusMap({
      mainHand: [{ family: 'lifePct', tier: 1 }],
      chest: [{ family: 'armorPct', tier: 1 }],
    }, gear)).toEqual({ mainHand: [{ family: 'lifePct', tier: 1 }] });
  });
});


describe('PvP 折算', () => {
  it('PvP 中随机词条数值先封顶再折半，探索类归零，机制冷却延长到 1.5 倍', () => {
    const gear: Equipment = { mainHand: 'knight_blade_2' };
    const bonus: BonusMap = { mainHand: [
      { family: 'lifePct', tier: 2 },
      { family: 'hitShield', tier: 2 },
      { family: 'pickupRadius', tier: 2 },
      { family: 'weaponDamagePct', tier: 2 },
      { family: 'skillDamage', tier: 2, skill: 'shieldBash' },
    ] };
    const normal = bonusSummary(bonus, gear, 'knight');
    const pvp = bonusSummary(bonus, gear, 'knight', undefined, true);
    expect(normal.lifePct).toBeCloseTo(.03);
    expect(pvp.lifePct).toBeCloseTo(.015);
    expect(normal.hitShield).toBeCloseTo(.03);
    expect(pvp.hitShield).toBeCloseTo(.015);
    expect(normal.pickupRadius).toBeCloseTo(.4);
    expect(pvp.pickupRadius).toBe(0);
    expect(bonusSkillModifiers(bonus, gear, 'knight', 'shieldBash').damage).toBeCloseTo(.07);
    expect(bonusSkillModifiers(bonus, gear, 'knight', 'shieldBash', 4, true).damage).toBeCloseTo(.035);
    for (const id of BONUS_EXPLORATION_IDS) expect(bonusPvpFactor(id, true)).toBe(0);
    expect(bonusPvpFactor('lifePct', true)).toBe(.5);
    expect(bonusMechanicCooldown(12_000, false)).toBe(12_000);
    expect(bonusMechanicCooldown(12_000, true)).toBe(18_000);
    expect(bonusMechanicCooldown(5_000, true)).toBe(7_500);
    expect(bonusMechanicCooldown(8_000, true)).toBe(12_000);

    // 觉醒结算不受随机词条 PvP 折半影响。
    expect(bonusSummary({}, { chest: 'dragon_plate' }, 'knight', { chest: 3 }, true).lifePct).toBeCloseTo(.03);
  });

  it('combatStats 的 PvP 快照只折半随机词条贡献，不改动基础攻击与其他系统', () => {
    const gear: Equipment = { mainHand: 'knight_blade_2' };
    const bonus: BonusMap = { mainHand: [
      { family: 'weaponDamagePct', tier: 2 },
      { family: 'critRate', tier: 2 },
    ] };
    const normal = combatStats(gear, {}, {}, 'knight', 1, 0, bonus);
    const pvp = combatStats(gear, {}, {}, 'knight', 1, 0, bonus, undefined, undefined, true);
    expect(normal.damage).toBe(Math.round(attackDamage('knight_blade_2', 0, 'knight') * 1.03));
    expect(pvp.damage).toBe(Math.round(attackDamage('knight_blade_2', 0, 'knight') * 1.015));
    expect(pvp.damage).toBeLessThan(normal.damage);
    expect(normal.critRate).toBeCloseTo(.05 + .02);
    expect(pvp.critRate).toBeCloseTo(.05 + .01);
  });
});
