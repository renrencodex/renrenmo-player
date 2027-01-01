import {
  ENHANCE_DOWNGRADE_CHANCE,
  ENHANCE_EARLY_MAX,
  ENHANCE_GOLD_PER_TIER,
  ENHANCE_MAX,
  ENHANCE_SUCCESS_BY_TARGET,
} from './constants';
import { BAG_SIZE, BLESSING_MAX_STACKS, ITEMS, packGemFields, readGemList, sanitizeBlessing, sanitizeEnhance } from './items';
import type { EnhanceMap, Equipment, EquipSlot, ItemId } from './items';
import { takeFromBag, cloneSlots } from './bag';
import type { Bag } from './bag';

export type { EnhanceMap };
export { sanitizeEnhance };

export const ENHANCE_ERRORS = {
  invalid: '强化请求无效。',
  item: '这件物品不能强化。',
  ingots: '锻铁锭不足。',
  max: '已经达到当前品质可强化的最高等级。',
  target: '只能逐级强化，请先完成下一级。',
  gold: '金币不足。',
  range: '请到本村铁匠身边强化。',
  combat: '战斗中不能强化，请先脱战并站定。',
  busy: '上一笔操作还在确认，请稍候。',
  protect: '保护模式需要额外金币，并只能用于金币强化。',
} as const;
export type EnhanceProblem = keyof typeof ENHANCE_ERRORS;

/** 只保留当前实际穿戴部位上的强化等级。 */
export function readEnhanceMap(value: unknown, gear: Equipment): EnhanceMap {
  const map: EnhanceMap = {};
  if (!value || typeof value !== 'object') return map;
  for (const slot of Object.keys(gear) as EquipSlot[]) {
    if (!gear[slot]) continue;
    const level = sanitizeEnhance((value as Record<string, unknown>)[slot]);
    if (level) map[slot] = level;
  }
  return map;
}

export function enhanceChance(target: number): number {
  return Number.isSafeInteger(target) && target >= 1 && target <= ENHANCE_MAX
    ? ENHANCE_SUCCESS_BY_TARGET[target - 1]!
    : 0;
}

/** 失败时固定 50% 降 1 级、50% 保持；+0 不会再降。 */
export function enhanceFailDownChance(target: number): number {
  const chance = enhanceChance(target);
  if (!chance || chance >= 1) return 0;
  return (1 - chance) * ENHANCE_DOWNGRADE_CHANCE;
}

export function enhanceKeepChance(target: number): number {
  const chance = enhanceChance(target);
  if (!chance || chance >= 1) return 0;
  return (1 - chance) * (1 - ENHANCE_DOWNGRADE_CHANCE);
}

/** 每层祝福值让下次强化成功率 +10%，最多 5 层（+50%）。 */
export const ENHANCE_BLESSING_STEP = 0.1;
export function enhanceBlessingBonus(blessing: number): number {
  return sanitizeBlessing(blessing) * ENHANCE_BLESSING_STEP;
}
export function enhanceEffectiveChance(target: number, blessing = 0): number {
  return Math.min(1, enhanceChance(target) + enhanceBlessingBonus(blessing));
}
/** 保护模式预付费：额外支付本次金币费用的 50%，失败时只保持等级不降级。 */
export const ENHANCE_PROTECT_FEE_RATE = 0.5;
export function enhanceProtectFee(item: ItemId, target: number): number {
  return Math.ceil(enhanceCost(item, target) * ENHANCE_PROTECT_FEE_RATE);
}

/** 品质决定可强化上限；旧装备超过上限时保留当前等级但不能继续强化。 */
export function enhanceCap(item: ItemId): number {
  const quality = ITEMS[item]?.quality;
  return quality === 'common' ? 5 : quality === 'fine' ? 8 : quality === 'rare' ? 10 : quality === 'legendary' ? 12 : 5;
}

export function enhanceCost(item: ItemId, target: number): number {
  if (!Number.isSafeInteger(target) || target < 1 || target > ENHANCE_MAX) return 0;
  const def = ITEMS[item];
  const tier = def?.set && def.set !== 'scavenger' ? 6 : def?.tier ?? 1;
  const stage = target <= ENHANCE_EARLY_MAX ? 0 : target <= 10 ? 1 : 2;
  return ENHANCE_GOLD_PER_TIER[stage] * Math.max(1, tier) * target;
}

export function enhanceName(name: string, level: number): string {
  return level > 0 ? `${name} +${Math.min(ENHANCE_MAX, level)}` : name;
}

export function itemLabel(item: ItemId, level = 0): string {
  return enhanceName(ITEMS[item]?.name ?? item, level);
}

export const INGOT_COSTS = [1, 2, 3, 5, 7, 14, 24, 44, 120, 420, 600, 800] as const;
export function ingotCost(item: ItemId, target: number): number {
  const base = INGOT_COSTS[target - 1];
  return ITEMS[item].weapon && base ? Math.ceil(base * ITEMS[item].tier / 7) : 0;
}
export interface EnhanceRoll {
  ingots?: number;
  bag: Bag;
  from: number;
  to: number;
  success: boolean;
  downgraded: boolean;
  protected: boolean;
  gold: number;
  blessingFrom: number;
  blessingTo: number;
}

/**
 * 在背包副本上完成整笔强化。随机顺序固定为「成功率 → 失败降级」，
 * 数据库重试时沿用已经算好的结果。距离、职业、战斗状态由世界层再校验。
 * 祝福值失败 +1 层（最高 5 层），成功后清零；保护模式预付额外 50% 金币，失败不降级。
 */
export function prepareEnhance(
  bag: Bag,
  index: number,
  expected: ItemId,
  target: number,
  random: () => number = Math.random,
  mode: 'gold' | 'ingot' = 'gold',
  protect = false,
): EnhanceRoll | EnhanceProblem {
  if (!Number.isSafeInteger(index) || index < 0 || index >= BAG_SIZE) return 'invalid';
  const stack = bag.slots[index];
  if (!stack || stack.item !== expected || stack.count !== 1) return 'item';
  if (!ITEMS[expected]?.slot) return 'item';
  if (protect && mode !== 'gold') return 'protect';
  const from = sanitizeEnhance(stack.enhance);
  const blessingFrom = sanitizeBlessing(stack.blessing);
  const cap = enhanceCap(expected);
  if (from >= cap) return 'max';
  const targetCap = Math.min(cap, ENHANCE_MAX);
  if (!Number.isSafeInteger(target) || target !== from + 1 || target > targetCap) return 'target';
  if (mode === 'ingot') {
    const ingots = ingotCost(expected, target);
    if (!ingots) return 'item';
    const next = { ...bag, slots: cloneSlots(bag.slots) };
    if (!takeFromBag(next, 'forge_ingot', ingots)) return 'ingots';
    const updated = next.slots[index]!;
    updated.enhance = target;
    delete updated.blessing;
    return { bag: next, from, to: target, success: true, downgraded: false, protected: false,
      gold: 0, ingots, blessingFrom, blessingTo: 0 };
  }
  const baseGold = enhanceCost(expected, target);
  const gold = baseGold + (protect ? enhanceProtectFee(expected, target) : 0);
  if (bag.gold < gold) return 'gold';
  const effective = enhanceEffectiveChance(target, blessingFrom);
  const success = effective >= 1 || random() < effective;
  const downgraded = !success && !protect && target > 1 && random() < ENHANCE_DOWNGRADE_CHANCE;
  const to = success ? target : downgraded ? Math.max(0, from - 1) : from;
  const blessingTo = success ? 0 : Math.min(BLESSING_MAX_STACKS, blessingFrom + 1);
  const slots = cloneSlots(bag.slots);
  const next = {
    item: stack.item,
    ...packGemFields(readGemList(stack.gems?.length ? stack.gems : stack.gem, stack.item)),
    count: 1,
    ...(stack.affixes?.length ? { affixes: [...stack.affixes] } : {}),
    ...(stack.bonus?.length ? { bonus: [...stack.bonus] } : {}),
    ...(to > 0 ? { enhance: to } : {}),
    ...(blessingTo > 0 ? { blessing: blessingTo } : {}),
    ...(stack.openedSockets ? { openedSockets: stack.openedSockets } : {}),
    ...(stack.awaken ? { awaken: stack.awaken } : {}),
  };
  slots[index] = next;
  return { bag: { ...bag, gold: bag.gold - gold, slots }, from, to, success, downgraded,
    protected: protect, gold, blessingFrom, blessingTo };
}

export const ENHANCE_INHERIT_MIN_LEVEL = 1;
/** 强化继承：同部位、新装备 +0；转移旧等级的一半向下取整，受新装备品质上限截断；旧装备清零。 */
export function prepareEnhanceInherit(bag: Bag, fromIndex: number, toIndex: number,
  fromItem: ItemId, toItem: ItemId): { bag: Bag; moved: number; cost: number } | string {
  if (!Number.isSafeInteger(fromIndex) || !Number.isSafeInteger(toIndex) || fromIndex === toIndex ||
    fromIndex < 0 || toIndex < 0 || fromIndex >= BAG_SIZE || toIndex >= BAG_SIZE) return 'invalid';
  const from = bag.slots[fromIndex], to = bag.slots[toIndex];
  if (!from || !to || from.item !== fromItem || to.item !== toItem || from.count !== 1 || to.count !== 1) return 'item';
  const fromDef = ITEMS[fromItem], toDef = ITEMS[toItem];
  if (!fromDef.slot || !toDef.slot || fromDef.slot !== toDef.slot) return 'item';
  const oldLevel = sanitizeEnhance(from.enhance);
  if (oldLevel < 1) return 'item';
  if (sanitizeEnhance(to.enhance) > 0) return 'item';
  const moved = Math.min(Math.floor(oldLevel / 2), enhanceCap(toItem));
  if (moved < 1) return 'item';
  const tier = fromDef.set && fromDef.set !== 'scavenger' ? 6 : Math.max(1, fromDef.tier);
  const cost = 100 * tier * moved;
  if (bag.gold < cost) return 'gold';
  const next = { ...bag, slots: cloneSlots(bag.slots), gold: bag.gold - cost };
  const oldStack = next.slots[fromIndex]!; delete oldStack.enhance; delete oldStack.blessing;
  next.slots[toIndex] = { ...next.slots[toIndex]!, enhance: moved };
  return { bag: next, moved, cost };
}
