/**
 * 装备随机特殊属性（第二套词条层）的纯规则。
 *
 * 与符文（affixes.ts / runes.ts）不同：随机特殊属性是装备本身携带的先天/洗练结果，
 * 不占符文孔、不能拆下，洗练时按整件重随并可选锁定。这里放不依赖服务端的定义、
 * 随机生成、读写清洗、费用与 PvP 折算规则；掉落、存档与铁匠事务在服务端接入。
 */
import type { AttributeKey } from './attributes';
import type { CharacterClass } from './classes';
import { EQUIP_SLOTS, ITEMS, awakeningSummary, equipmentWithItem, isNativeClassItem } from './items';
import type { AwakenMap, Equipment, EquipSlot, ItemId } from './items';
import type { AttributePoints } from './attributes';
import { CLASS_SKILLS } from './progression';
import type { SkillId } from './progression';
import { EQUIPMENT_SETS } from './sets';

export type BonusTier = 1 | 2 | 3 | 4;
export const BONUS_MAX_COUNT = 4;
export type BonusAffixCategory = 'numeric' | 'mechanic' | 'skill';
export type BonusAffixId =
  | 'lifePct' | 'armorPct' | 'weaponDamagePct' | 'spellDamagePct'
  | 'critRate' | 'critDamage' | 'cooldownReduction' | 'resourceRegen'
  | 'attribute' | 'moveSpeed' | 'pickupRadius' | 'restEfficiency'
  | 'gatherEfficiency' | 'goldMaterialGain' | 'experienceGain' | 'rareDropGain'
  | 'hitShield' | 'hitSplash' | 'skillResourceRefund' | 'lowHealthReduction'
  | 'controlResistance' | 'campPulse'
  | 'skillDamage' | 'skillCooldown' | 'skillEffect';

export interface BonusAffix {
  readonly family: BonusAffixId;
  readonly tier: BonusTier;
  /** 仅技能特化词条记录具体技能。 */
  readonly skill?: SkillId;
  /** 仅基础属性词条记录具体属性。 */
  readonly attribute?: AttributeKey;
}

export type BonusValueUnit = 'percent' | 'flat' | 'meters';

export interface BonusAffixDef {
  readonly id: BonusAffixId;
  readonly name: string;
  readonly category: BonusAffixCategory;
  /** Ⅰ–Ⅳ 档数值；百分比与概率用小数表示，基础属性和拾取半径用点数/米。 */
  readonly values: readonly [number, number, number, number];
  readonly unit: BonusValueUnit;
}

export const BONUS_AFFIX_DEFS: Readonly<Record<BonusAffixId, BonusAffixDef>> = {
  lifePct: { id: 'lifePct', name: '生命上限', category: 'numeric', values: [.015, .03, .045, .06], unit: 'percent' },
  armorPct: { id: 'armorPct', name: '护甲', category: 'numeric', values: [.015, .03, .045, .06], unit: 'percent' },
  weaponDamagePct: { id: 'weaponDamagePct', name: '武器/普攻伤害', category: 'numeric', values: [.015, .03, .045, .06], unit: 'percent' },
  spellDamagePct: { id: 'spellDamagePct', name: '法术伤害', category: 'numeric', values: [.015, .03, .045, .06], unit: 'percent' },
  critRate: { id: 'critRate', name: '暴击率', category: 'numeric', values: [.01, .02, .03, .04], unit: 'percent' },
  critDamage: { id: 'critDamage', name: '暴击伤害', category: 'numeric', values: [.04, .08, .12, .16], unit: 'percent' },
  cooldownReduction: { id: 'cooldownReduction', name: '技能冷却缩减', category: 'numeric', values: [.02, .04, .06, .08], unit: 'percent' },
  resourceRegen: { id: 'resourceRegen', name: '资源回复', category: 'numeric', values: [.02, .04, .06, .08], unit: 'percent' },
  attribute: { id: 'attribute', name: '基础属性', category: 'numeric', values: [1, 2, 3, 4], unit: 'flat' },
  moveSpeed: { id: 'moveSpeed', name: '移动速度', category: 'numeric', values: [.02, .04, .06, .08], unit: 'percent' },
  pickupRadius: { id: 'pickupRadius', name: '拾取半径', category: 'numeric', values: [.2, .4, .6, .8], unit: 'meters' },
  restEfficiency: { id: 'restEfficiency', name: '休整效率', category: 'numeric', values: [.03, .06, .09, .12], unit: 'percent' },
  gatherEfficiency: { id: 'gatherEfficiency', name: '采集效率', category: 'numeric', values: [.03, .06, .09, .12], unit: 'percent' },
  goldMaterialGain: { id: 'goldMaterialGain', name: '金币/材料获取', category: 'numeric', values: [.02, .04, .06, .08], unit: 'percent' },
  experienceGain: { id: 'experienceGain', name: '经验获取', category: 'numeric', values: [.01, .02, .03, .04], unit: 'percent' },
  rareDropGain: { id: 'rareDropGain', name: '稀有掉落', category: 'numeric', values: [.01, .02, .03, .04], unit: 'percent' },
  hitShield: { id: 'hitShield', name: '受击护盾', category: 'mechanic', values: [.02, .03, .04, .05], unit: 'percent' },
  hitSplash: { id: 'hitSplash', name: '命中溅射', category: 'mechanic', values: [.05, .07, .09, .11], unit: 'percent' },
  skillResourceRefund: { id: 'skillResourceRefund', name: '技能回流', category: 'mechanic', values: [4, 7, 10, 13], unit: 'flat' },
  lowHealthReduction: { id: 'lowHealthReduction', name: '低血减伤', category: 'mechanic', values: [.03, .05, .07, .09], unit: 'percent' },
  controlResistance: { id: 'controlResistance', name: '控制抵抗', category: 'mechanic', values: [.06, .09, .12, .15], unit: 'percent' },
  campPulse: { id: 'campPulse', name: '营火脉冲', category: 'mechanic', values: [.004, .008, .012, .016], unit: 'percent' },
  skillDamage: { id: 'skillDamage', name: '技能伤害强化', category: 'skill', values: [.04, .07, .10, .13], unit: 'percent' },
  skillCooldown: { id: 'skillCooldown', name: '技能冷却缩短', category: 'skill', values: [.02, .04, .06, .08], unit: 'percent' },
  skillEffect: { id: 'skillEffect', name: '技能效果强化', category: 'skill', values: [.04, .07, .10, .13], unit: 'percent' },
};

export const BONUS_AFFIX_IDS = Object.keys(BONUS_AFFIX_DEFS) as readonly BonusAffixId[];
export const BONUS_NUMERIC_IDS = BONUS_AFFIX_IDS.filter((id) => BONUS_AFFIX_DEFS[id].category === 'numeric');
export const BONUS_MECHANIC_IDS = BONUS_AFFIX_IDS.filter((id) => BONUS_AFFIX_DEFS[id].category === 'mechanic');
export const BONUS_SKILL_IDS = BONUS_AFFIX_IDS.filter((id) => BONUS_AFFIX_DEFS[id].category === 'skill');

/** 每生成一条词条时的类别权重；无职业装备不能出技能特化，剩余权重按 2:1 分给数值/机制。 */
export const BONUS_CATEGORY_WEIGHTS = { numeric: .6, mechanic: .3, skill: .1 } as const;

/** 四档强度概率，下标是品质/军衔允许的最高档位。 */
export const BONUS_TIER_CHANCES: Readonly<Record<BonusTier, readonly [number, number, number, number]>> = {
  1: [1, 0, 0, 0],
  2: [.75, .25, 0, 0],
  3: [.6, .3, .1, 0],
  4: [.6, .25, .1, .05],
};

/** 单件装备自身（随机词条层）的硬上限；跨系统合计上限见 EQUIPMENT_TOTAL_CAPS。 */
export const BONUS_NUMERIC_CAPS = {
  lifePct: .06, armorPct: .06, weaponDamagePct: .06, spellDamagePct: .06,
  critRate: .5, critDamage: 2.5, cooldownReduction: .08, resourceRegen: .08,
  attribute: 4, moveSpeed: .08, pickupRadius: .8, restEfficiency: .12,
  gatherEfficiency: .12, goldMaterialGain: .08, experienceGain: .04, rareDropGain: .04,
} as const;

export const BONUS_MECHANIC_CAPS = {
  hitShield: .08, hitSplash: .15, skillResourceRefund: 20,
  lowHealthReduction: .10, controlResistance: .20, campPulse: .024,
} as const;

/** 装备新系统（随机词条 + 符文 + 宝石 + 强化节点）合计上限，供后续战斗结算统一夹取。 */
export const EQUIPMENT_TOTAL_CAPS = {
  lifePct: .10, armorPct: .12, outgoingDamage: .10, spellDamage: .10,
  cooldownReduction: .12, resourceRegen: .12, damageReduction: .12,
  healingRest: .25, moveSpeed: .08, pickupRadius: .8, experienceGain: .04, rareDropGain: .04,
} as const;

/** 机制词条的触发参数；重复同类词条只叠加数值，不叠加触发概率，共享一个内置冷却。 */
export const BONUS_MECHANIC_RULES = {
  hitShield: { trigger: .10, durationMs: 5_000, cooldownMs: 12_000 },
  hitSplash: { trigger: .08, radius: 3, cooldownMs: 5_000 },
  skillResourceRefund: { trigger: .12, cooldownMs: 8_000 },
  lowHealthReduction: { threshold: .40 },
  campPulse: { intervalMs: 5_000 },
} as const;

/** PvP 中随机词条数值按一半生效，机制内置冷却延长到 1.5 倍；已单独减半的吸血/反甲不在此重复处理。 */
export const BONUS_PVP_VALUE_FACTOR = 0.5;
export const BONUS_PVP_COOLDOWN_FACTOR = 1.5;
/** 探索类词条只在探索与休整中生效，不参与 PvP 战斗属性。 */
export const BONUS_EXPLORATION_IDS: readonly BonusAffixId[] = [
  'pickupRadius', 'restEfficiency', 'gatherEfficiency', 'goldMaterialGain', 'experienceGain', 'rareDropGain', 'campPulse',
];
const BONUS_EXPLORATION_SET = new Set<string>(BONUS_EXPLORATION_IDS);
export function isExplorationBonus(family: BonusAffixId): boolean {
  return BONUS_EXPLORATION_SET.has(family);
}
/** PvP 场景下某条词条数值的倍率；探索类归零，其余减半，非 PvP 保持原值。 */
export function bonusPvpFactor(family: BonusAffixId, pvp: boolean): number {
  if (!pvp) return 1;
  return isExplorationBonus(family) ? 0 : BONUS_PVP_VALUE_FACTOR;
}
/** 机制词条在 PvP 中的内置冷却；非 PvP 按原值。 */
export function bonusMechanicCooldown(ms: number, pvp: boolean): number {
  return pvp ? Math.round(ms * BONUS_PVP_COOLDOWN_FACTOR) : ms;
}

/** 与 attributes.ts 的顺序保持一致；这里不运行时导入以避免 items ↔ bonusAffixes 循环。 */
const ATTRIBUTE_KEYS: readonly AttributeKey[] = ['strength', 'dexterity', 'intelligence'];
const ATTRIBUTE_SET = new Set<string>(ATTRIBUTE_KEYS);
const SKILL_SET = new Set<string>(Object.values(CLASS_SKILLS).flat());

function itemDef(item: ItemId) {
  return ITEMS[item];
}

/** 军装按军衔档位而非品质决定随机词条范围；其他装备按品质。 */
function isMilitary(item: ItemId): boolean {
  const set = itemDef(item).set;
  return !!set && set !== 'scavenger';
}

function militaryTier(item: ItemId): number {
  const set = itemDef(item).set;
  return set && set !== 'scavenger' ? EQUIPMENT_SETS[set].tier : 0;
}

/** 随机特殊属性的件数范围：[最小条数, 最大条数]。 */
export function bonusCountRange(item: ItemId): readonly [number, number] {
  if (!itemDef(item).slot) return [0, 0];
  if (isMilitary(item)) {
    const tier = militaryTier(item);
    if (tier <= 2) return [1, 2];
    if (tier <= 4) return [1, 3];
    return [2, 4];
  }
  switch (itemDef(item).quality) {
    case 'common': return [0, 1];
    case 'fine': return [1, 2];
    case 'rare': return [1, 3];
    case 'legendary': return [2, 4];
  }
}

/** 装备允许的最高词条档位：普通Ⅰ、精良Ⅱ、稀有Ⅲ、传奇Ⅳ；军装按军衔段映射。 */
export function bonusTierMax(item: ItemId): BonusTier {
  if (isMilitary(item)) {
    const tier = militaryTier(item);
    if (tier <= 2) return 1;
    if (tier <= 4) return 2;
    if (tier <= 6) return 3;
    return 4;
  }
  switch (itemDef(item).quality) {
    case 'common': return 1;
    case 'fine': return 2;
    case 'rare': return 3;
    case 'legendary': return 4;
  }
}

/** 洗练/注入费用所参考的装备阶位：军装按军衔档位 1–7，其他装备用物品阶位（传奇 8）。 */
export function bonusEffectiveTier(item: ItemId): number {
  if (isMilitary(item)) return militaryTier(item);
  return Math.max(1, itemDef(item).tier);
}

/** 洗练费用：基础材料 ceil(阶位/2) 与 50×阶位 金币，每锁 1 条加 1 砂并让金币增加 50%。 */
export function bonusReforgeCost(item: ItemId, lockCount = 0): { sand: number; gold: number } | null {
  if (!itemDef(item).slot || !Number.isSafeInteger(lockCount) || lockCount < 0 || lockCount >= BONUS_MAX_COUNT) return null;
  const tier = bonusEffectiveTier(item);
  const baseSand = Math.ceil(tier / 2);
  const baseGold = 50 * tier;
  return {
    sand: baseSand + lockCount,
    gold: Math.round(baseGold * (1 + lockCount * .5)),
  };
}

/** 旧装备/白板装备注入：按品质随机整套并至少 1 条，费用为基础洗练费用 ×2。 */
export function bonusInjectCost(item: ItemId): { sand: number; gold: number } | null {
  if (!itemDef(item).slot) return null;
  const tier = bonusEffectiveTier(item);
  return { sand: Math.ceil(tier / 2) * 2, gold: 50 * tier * 2 };
}

function randomIndex(random: () => number, length: number): number {
  if (length <= 0) return 0;
  return Math.min(length - 1, Math.floor(random() * length));
}

function pickTier(maxTier: BonusTier, random: () => number): BonusTier {
  const chances = BONUS_TIER_CHANCES[maxTier];
  let roll = random();
  for (let i = 0; i < 4; i++) {
    roll -= chances[i]!;
    if (roll < 0) return (i + 1) as BonusTier;
  }
  return maxTier;
}

function rollCount(item: ItemId, random: () => number, minOverride = 0): number {
  const [rangeMin, rangeMax] = bonusCountRange(item);
  const min = Math.max(rangeMin, minOverride);
  if (rangeMax <= 0) return 0;
  return min + randomIndex(random, rangeMax - min + 1);
}

function skillPool(item: ItemId): readonly SkillId[] {
  const role = itemDef(item).classOnly;
  return role ? CLASS_SKILLS[role] as readonly SkillId[] : [];
}

/** 生成一条随机特殊属性。读取随机数的顺序固定：类别 → 词条种类 → 档位 → 技能/属性细项。 */
function rollSingleBonus(item: ItemId, maxTier: BonusTier, random: () => number): BonusAffix | null {
  const role: CharacterClass | undefined = itemDef(item).classOnly;
  const skills = role ? skillPool(item) : [];
  const categoryRoll = random();
  let category: BonusAffixCategory;
  if (categoryRoll < BONUS_CATEGORY_WEIGHTS.numeric) category = 'numeric';
  else if (categoryRoll < BONUS_CATEGORY_WEIGHTS.numeric + BONUS_CATEGORY_WEIGHTS.mechanic) category = 'mechanic';
  else if (skills.length) category = 'skill';
  else category = random() < 2 / 3 ? 'numeric' : 'mechanic';

  const pool = category === 'numeric' ? BONUS_NUMERIC_IDS
    : category === 'mechanic' ? BONUS_MECHANIC_IDS : BONUS_SKILL_IDS;
  const family = pool[randomIndex(random, pool.length)]!;
  const tier = pickTier(maxTier, random);
  if (category === 'skill') {
    if (!skills.length) return null;
    return { family, tier, skill: skills[randomIndex(random, skills.length)]! };
  }
  if (family === 'attribute') {
    const attribute = ATTRIBUTE_KEYS[randomIndex(random, ATTRIBUTE_KEYS.length)]!;
    return { family, tier, attribute };
  }
  return { family, tier };
}

function canCarryBonus(item: ItemId): boolean {
  return !!itemDef(item).slot;
}

function rollAffixes(item: ItemId, maxTier: BonusTier, count: number, random: () => number): BonusAffix[] {
  const list: BonusAffix[] = [];
  for (let i = 0; i < count; i++) {
    const affix = rollSingleBonus(item, maxTier, random);
    if (affix) list.push(affix);
  }
  return list;
}

/** 新掉落/制作装备的随机特殊属性。军装制作时同样调用，至少 1 条由品质/军衔范围保证。 */
export function rollBonusList(item: ItemId, random: () => number = Math.random): BonusAffix[] {
  if (!canCarryBonus(item)) return [];
  const count = rollCount(item, random);
  return rollAffixes(item, bonusTierMax(item), count, random);
}

/** 旧装备/白板装备付费注入：按品质随机整套，普通品质也至少给 1 条。 */
export function rollInjectedBonus(item: ItemId, random: () => number = Math.random): BonusAffix[] {
  if (!canCarryBonus(item)) return [];
  const [min, max] = bonusCountRange(item);
  const count = Math.max(1, min) + randomIndex(random, Math.max(0, max - Math.max(1, min)) + 1);
  return rollAffixes(item, bonusTierMax(item), Math.min(max, count), random);
}

/** 洗练：保留锁定词条，其余连同数量一起重随；锁定后至少保留一条可重随的位置。 */
export function rollReforgeBonus(
  item: ItemId, current: readonly BonusAffix[], lockedIndices: readonly number[],
  random: () => number = Math.random,
): BonusAffix[] | null {
  if (!canCarryBonus(item)) return null;
  const [rangeMin, rangeMax] = bonusCountRange(item);
  const maxTier = bonusTierMax(item);
  const lockedSet = new Set<number>();
  for (const index of lockedIndices) {
    if (!Number.isSafeInteger(index) || index < 0 || index >= current.length || lockedSet.has(index)) return null;
    const affix = current[index]!;
    if (!BONUS_AFFIX_DEFS[affix.family] || affix.tier > maxTier) return null;
    lockedSet.add(index);
  }
  if (rangeMax <= 0 || lockedSet.size >= rangeMax) return null;
  const locked = [...lockedSet].sort((a, b) => a - b).map((index) => current[index]!);
  const rawCount = rollCount(item, random);
  const minCount = Math.max(rangeMin, locked.length + 1);
  const count = Math.min(rangeMax, Math.max(minCount, rawCount));
  const freshlyRolled = rollAffixes(item, maxTier, count - locked.length, random);
  return [...locked, ...freshlyRolled];
}

function readBonusAffix(value: unknown, maxTier: BonusTier): BonusAffix | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  const family = record.family;
  if (typeof family !== 'string' || !Object.hasOwn(BONUS_AFFIX_DEFS, family)) return null;
  const id = family as BonusAffixId;
  const def = BONUS_AFFIX_DEFS[id];
  const tier = record.tier;
  if (tier !== 1 && tier !== 2 && tier !== 3 && tier !== 4) return null;
  const hasSkill = record.skill !== undefined;
  const hasAttribute = record.attribute !== undefined;
  if (def.category === 'skill') {
    if (!hasSkill || hasAttribute || typeof record.skill !== 'string' || !SKILL_SET.has(record.skill)) return null;
    if (keys.length !== 3) return null;
    return { family: id, tier: Math.min(tier, maxTier) as BonusTier, skill: record.skill as SkillId };
  }
  if (id === 'attribute') {
    if (!hasAttribute || hasSkill || typeof record.attribute !== 'string' || !ATTRIBUTE_SET.has(record.attribute)) return null;
    if (keys.length !== 3) return null;
    return { family: id, tier: Math.min(tier, maxTier) as BonusTier, attribute: record.attribute as AttributeKey };
  }
  if (hasSkill || hasAttribute || keys.length !== 2) return null;
  return { family: id, tier: Math.min(tier, maxTier) as BonusTier };
}

/** 读存档/协议的自然词条列表：丢弃非法项，按装备品质/军衔夹档并限制条数。 */
export function readBonusList(value: unknown, item: ItemId): BonusAffix[] {
  if (!canCarryBonus(item) || !Array.isArray(value)) return [];
  const maxTier = bonusTierMax(item);
  const maxCount = bonusCountRange(item)[1];
  const result: BonusAffix[] = [];
  for (const entry of value) {
    if (result.length >= maxCount) break;
    const parsed = readBonusAffix(entry, maxTier);
    if (!parsed) continue;
    if (parsed.skill) {
      const skills = skillPool(item);
      if (!skills.includes(parsed.skill)) continue;
    }
    result.push(parsed);
  }
  return result;
}

export type BonusMap = Partial<Record<EquipSlot, readonly BonusAffix[]>>;

/** 读整份装备位随机词条：只保留当前穿着的装备位，非法内容丢弃。 */
export function readBonusMap(value: unknown, gear: Equipment): BonusMap {
  const map: BonusMap = {};
  if (!value || typeof value !== 'object') return map;
  for (const slot of EQUIP_SLOTS) {
    const item = gear[slot];
    if (!item) continue;
    const list = readBonusList((value as Record<string, unknown>)[slot], item);
    if (list.length) map[slot] = list;
  }
  return map;
}

/** 词条跟随装备位搬运：换上的装备带入自身词条，被替下或互斥清掉的部位词条一并清掉。 */
export function equipmentBonusWithItem(
  gear: Equipment, bonus: BonusMap, item: ItemId, itemBonus: readonly BonusAffix[] = [],
): BonusMap {
  const result: BonusMap = { ...bonus };
  const slot = ITEMS[item].slot;
  if (!slot) return result;
  const next = equipmentWithItem(gear, item);
  for (const key of EQUIP_SLOTS) if (!next[key]) delete result[key];
  if (itemBonus.length) result[slot] = [...itemBonus];
  else delete result[slot];
  return result;
}

export function sameBonusList(left: readonly BonusAffix[] | undefined, right: readonly BonusAffix[] | undefined): boolean {
  const a = left ?? [], b = right ?? [];
  return a.length === b.length && a.every((entry, index) => {
    const other = b[index];
    return !!other && entry.family === other.family && entry.tier === other.tier
      && entry.skill === other.skill && entry.attribute === other.attribute;
  });
}

/** 某条词条在当前档位的具体数值；后续战斗/经济结算都从这里取值，不在各处硬编码。 */
export function bonusValue(affix: Pick<BonusAffix, 'family' | 'tier'>): number {
  return BONUS_AFFIX_DEFS[affix.family].values[affix.tier - 1]!;
}

export function sameBonusAffix(left: BonusAffix, right: BonusAffix): boolean {
  return left.family === right.family && left.tier === right.tier
    && left.skill === right.skill && left.attribute === right.attribute;
}

export interface BonusSummary {
  lifePct: number; armorPct: number; weaponDamagePct: number; spellDamagePct: number;
  critRate: number; critDamage: number; cooldownReduction: number; resourceRegen: number;
  moveSpeed: number; pickupRadius: number; restEfficiency: number; gatherEfficiency: number;
  goldMaterialGain: number; experienceGain: number; rareDropGain: number;
  hitShield: number; hitSplash: number; skillResourceRefund: number; lowHealthReduction: number;
  controlResistance: number; campPulse: number; skillDamage: number; skillCooldown: number; skillEffect: number;
  attributes: AttributePoints;
}

/** 汇总已穿戴装备的随机特殊属性；跨职业装备不生效，数值按词条层硬上限夹取。 */
export function bonusSummary(bonus: BonusMap, gear: Equipment, classId?: CharacterClass, awaken?: AwakenMap, pvp = false): BonusSummary {
  const summary: BonusSummary = {
    lifePct: 0, armorPct: 0, weaponDamagePct: 0, spellDamagePct: 0,
    critRate: 0, critDamage: 0, cooldownReduction: 0, resourceRegen: 0,
    moveSpeed: 0, pickupRadius: 0, restEfficiency: 0, gatherEfficiency: 0,
    goldMaterialGain: 0, experienceGain: 0, rareDropGain: 0,
    hitShield: 0, hitSplash: 0, skillResourceRefund: 0, lowHealthReduction: 0,
    controlResistance: 0, campPulse: 0, skillDamage: 0, skillCooldown: 0, skillEffect: 0,
    attributes: { strength: 0, dexterity: 0, intelligence: 0 },
  };
  for (const slot of EQUIP_SLOTS) {
    const item = gear[slot];
    if (!item) continue;
    if (classId && !isNativeClassItem(classId, item)) continue;
    for (const affix of bonus[slot] ?? []) {
      if (pvp && isExplorationBonus(affix.family)) continue;
      const value = bonusValue(affix);
      switch (affix.family) {
        case 'attribute':
          if (affix.attribute) summary.attributes[affix.attribute] += value;
          break;
        case 'skillDamage': case 'skillCooldown': case 'skillEffect':
          summary[affix.family] += value;
          break;
        default:
          (summary as unknown as Record<string, number>)[affix.family] += value;
      }
    }
  }
  for (const key of Object.keys(BONUS_NUMERIC_CAPS) as (keyof typeof BONUS_NUMERIC_CAPS)[]) {
    if (key === 'attribute' || key === 'critRate' || key === 'critDamage') continue;
    (summary as unknown as Record<string, number>)[key] = Math.min(BONUS_NUMERIC_CAPS[key], (summary as unknown as Record<string, number>)[key]!);
  }
  for (const key of Object.keys(BONUS_MECHANIC_CAPS) as (keyof typeof BONUS_MECHANIC_CAPS)[]) {
    summary[key] = Math.min(BONUS_MECHANIC_CAPS[key], summary[key]);
  }
  for (const key of Object.keys(summary.attributes) as (keyof AttributePoints)[]) {
    summary.attributes[key] = Math.min(BONUS_NUMERIC_CAPS.attribute, summary.attributes[key]);
  }
  if (pvp) {
    // 先按原规则封顶，再把随机词条的整份数值折半；觉醒是独立系统，不随随机词条一起折半。
    for (const key of Object.keys(BONUS_AFFIX_DEFS) as BonusAffixId[]) {
      if (key === 'attribute' || key === 'skillDamage' || key === 'skillCooldown' || key === 'skillEffect') continue;
      if (isExplorationBonus(key)) continue;
      (summary as unknown as Record<string, number>)[key]! *= BONUS_PVP_VALUE_FACTOR;
    }
    for (const key of ['skillDamage', 'skillCooldown', 'skillEffect'] as const) summary[key] *= BONUS_PVP_VALUE_FACTOR;
    for (const key of Object.keys(summary.attributes) as (keyof AttributePoints)[]) summary.attributes[key] *= BONUS_PVP_VALUE_FACTOR;
    for (const key of BONUS_EXPLORATION_IDS) (summary as unknown as Record<string, number>)[key] = 0;
  }
  if (awaken) {
    const aw = awakeningSummary(gear, awaken, classId);
    for (const key of Object.keys(BONUS_AFFIX_DEFS) as BonusAffixId[]) {
      if (key === 'attribute' || key === 'skillDamage' || key === 'skillCooldown' || key === 'skillEffect') continue;
      const target = key === 'cooldownReduction' ? 'cooldownReduction' : key;
      const add = aw[target as keyof typeof aw];
      if (typeof add === 'number' && add > 0) (summary as unknown as Record<string, number>)[key] =
        Math.min(EQUIPMENT_TOTAL_CAPS[key as keyof typeof EQUIPMENT_TOTAL_CAPS] ?? BONUS_NUMERIC_CAPS[key as keyof typeof BONUS_NUMERIC_CAPS] ?? Infinity,
          (summary as unknown as Record<string, number>)[key]! + add);
    }
  }
  return summary;
}

/** 指定技能的特化加成（只统计当前职业可用的已穿戴装备）。 */
export function bonusSkillModifiers(bonus: BonusMap, gear: Equipment, classId: CharacterClass | undefined, skill: SkillId, maxTier: BonusTier = 4, pvp = false) {
  let damage = 0, cooldown = 0, effect = 0;
  for (const slot of EQUIP_SLOTS) {
    const item = gear[slot];
    if (!item) continue;
    if (classId && !isNativeClassItem(classId, item)) continue;
    for (const affix of bonus[slot] ?? []) {
      if (affix.skill !== skill || affix.tier > maxTier) continue;
      const value = bonusValue(affix);
      if (affix.family === 'skillDamage') damage += value;
      else if (affix.family === 'skillCooldown') cooldown += value;
      else if (affix.family === 'skillEffect') effect += value;
    }
  }
  const factor = pvp ? BONUS_PVP_VALUE_FACTOR : 1;
  return { damage: Math.min(.15, damage) * factor, cooldown: Math.min(.12, cooldown) * factor, effect: Math.min(.15, effect) * factor };
}
