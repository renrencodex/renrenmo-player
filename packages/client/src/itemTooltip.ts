import { rankEmblem, rankRequirement } from './militaryBadge';
import {
  affixValue, attackProfile, BONUS_AFFIX_DEFS, bonusValue as bonusAffixValue, EQUIPMENT_TOTAL_CAPS, EQUIPMENT_SETS, meetsRank,
  ATTRIBUTE_KEYS, attributeStats, equipmentAttributes,
  CLASS_NAMES, attackDamage, matchesEquipped, SPARK_MAX_STACKS, SPARK_LIFETIME_MS,
  isNativeClassItem,
  combatStats,
  enhanceBonuses,
  enhanceName,
  equipmentAffixesWithItem,
  equipmentBonusWithItem,
  equipmentWithItem,
  isTwoHanded,
  EQUIP_SLOTS,
  ITEMS,
  PLAYER_ATTACK_DAMAGE,
  levelDamage,
  QUALITY_NAMES,
  setInfoFor,
  sameAffixes, sameGemList, sameBonusList, gemSocketCount, isAwakenable, awakeningDescription, sanitizeAwakening, sanitizeBlessing, sanitizeOpenedSockets, equipmentGemsWithItem,
  SLOT_NAMES,
  threatRuneBonus,
  SKILLS,
} from '@mmo/shared';
import type { Affix, AffixMap, AttributePoints, AwakenMap, BlessingMap, BonusAffix, BonusMap, CharacterClass, EnhanceMap, Equipment, EquipSlot, GemId, GemMap, ItemId, Quality, SocketMap } from '@mmo/shared';
import { ATTRIBUTE_LABELS, itemAttributes, itemIcon, uiText, weaponRangeLabel } from './ui';
import { weaponEnchantment } from './enchantments';

const HOVER_DELAY_MS = 120;
const POINTER_OFFSET = 16;
const EDGE_GAP = 8;
const TOOLTIP_ID = 'item-tooltip';

export type ItemTooltipTone = 'good' | 'bad' | 'muted';

export interface ItemTooltipStat {
  tone?: ItemTooltipTone;
  label: string;
  value: string;
}

export interface ItemTooltipComparison {
  label: string;
  before: string;
  after: string;
  delta: string;
  tone: Exclude<ItemTooltipTone, 'muted'>;
}

export interface ItemTooltipSet {
  name: string;
  pieces: number;
  total: number;
  progress: string;
  bonuses: readonly { pieces: number; name: string; description: string; active: boolean }[];
}

export interface ItemTooltipComparisonSummary {
  current: string;
  /** 当前部位原本穿着的装备；空部位时省略，弹窗只显示两列。 */
  currentItem?: ItemId;
  currentEnhance?: number;
  summary: string;
  tone: ItemTooltipTone;
  note?: string;
}

export interface ItemTooltipModel {
  item: ItemId;
  name: string;
  quality: Quality;
  meta: string;
  count?: string;
  stackSize?: string;
  status?: string;
  set?: ItemTooltipSet;
  stats: ItemTooltipStat[];
  description?: string;
  comparisons: ItemTooltipComparison[];
  comparison?: ItemTooltipComparisonSummary;
  buyPrice?: string;
  sellPrice?: string;
}

export interface ItemTooltipRequest {
  item: ItemId;
  count?: number;
  /** 只有人物纸娃娃和动作栏当前武器才是真正穿在身上的这一件。 */
  equipped?: boolean;
  /** 这件装备携带的随机词条。 */
  affixes?: readonly Affix[];
  /** 这件装备携带的随机特殊属性。 */
  bonus?: readonly BonusAffix[];
  /** 这件装备的铁匠强化等级。 */
  enhance?: number;
  gem?: GemId;
  /** 多个宝石孔内的全部宝石。 */
  gems?: readonly GemId[];
  /** 巨龙传奇觉醒阶数。 */
  awaken?: number;
  /** 强化失败累计的祝福值层数。 */
  blessing?: number;
  /** 已额外开启的符文孔数。 */
  openedSockets?: number;
}

function tooltipGems(request: Pick<ItemTooltipRequest, 'gem' | 'gems'>): GemId[] {
  if (request.gems?.length) return [...request.gems];
  return request.gem ? [request.gem] : [];
}

const AFFIX_LABELS = { critRate: '暴击率', critDamage: '暴击伤害', lifesteal: '吸血', thorns: '反甲', threat: '仇恨',
  pierce: '护甲穿透', cooldown: '冷却缩减', bulwark: '受到伤害降低', bloom: '受治疗与休息回复',
  surge: '资源回复', execute: '低血目标增伤', arcane: '法术伤害' } as const;

/** 试穿按所选格的强化和符文预览，即使同款也可能改变战斗属性。 */
export function equipmentPreview(equipment: Equipment, affixes: AffixMap, enhances: EnhanceMap,
  candidate?: ItemTooltipRequest, gem?: GemId, bonus: BonusMap = {},
  equippedGems?: GemMap, equippedAwaken?: AwakenMap, equippedBlessing?: BlessingMap, equippedSockets?: SocketMap) {
  const slot = candidate && ITEMS[candidate.item].slot;
  if (!candidate || !slot || candidate.equipped || matchesEquipped(equipment, affixes, enhances, candidate, { gem },
    bonus, equippedBlessing ?? {}, equippedSockets ?? {}, equippedGems, equippedAwaken))
    return { equipment, affixes, enhances, ...(Object.keys(bonus).length ? { bonus } : {}),
      ...(equippedGems ? { gems: equippedGems } : {}), ...(equippedAwaken ? { awaken: equippedAwaken } : {}),
      ...(equippedBlessing ? { blessing: equippedBlessing } : {}), ...(equippedSockets ? { sockets: equippedSockets } : {}),
      gem, slot: undefined };
  const next = equipmentWithItem(equipment, candidate.item);
  const levels = { ...enhances };
  for (const key of EQUIP_SLOTS) if (!next[key]) delete levels[key];
  if (candidate.enhance) levels[slot] = candidate.enhance;
  else delete levels[slot];
  const candidateGems = tooltipGems(candidate);
  const nextGems = equippedGems ? equipmentGemsWithItem(equipment, equippedGems, candidate.item, candidateGems) : undefined;
  let nextAwaken: AwakenMap | undefined;
  if (equippedAwaken) {
    nextAwaken = { ...equippedAwaken };
    for (const key of EQUIP_SLOTS) if (!next[key]) delete nextAwaken[key];
    if (isAwakenable(candidate.item)) {
      const level = sanitizeAwakening(candidate.awaken);
      if (level) nextAwaken[slot] = level; else delete nextAwaken[slot];
    } else delete nextAwaken[slot];
  }
  const nextBonus = equipmentBonusWithItem(equipment, bonus, candidate.item, candidate.bonus ?? []);
  let nextBlessing: BlessingMap | undefined;
  if (equippedBlessing) {
    nextBlessing = { ...equippedBlessing };
    for (const key of EQUIP_SLOTS) if (!next[key]) delete nextBlessing[key];
    const stacks = sanitizeBlessing(candidate.blessing);
    if (stacks) nextBlessing[slot] = stacks; else delete nextBlessing[slot];
  }
  let nextSockets: SocketMap | undefined;
  if (equippedSockets) {
    nextSockets = { ...equippedSockets };
    for (const key of EQUIP_SLOTS) if (!next[key]) delete nextSockets[key];
    const opened = sanitizeOpenedSockets(candidate.openedSockets);
    if (opened) nextSockets[slot] = opened; else delete nextSockets[slot];
  }
  return {
    equipment: next,
    gem: slot === 'mainHand' ? candidate.gem ?? candidateGems[0] : next.mainHand ? nextGems?.mainHand?.[0] ?? gem : undefined,
    ...(nextGems ? { gems: nextGems } : {}),
    ...(nextAwaken ? { awaken: nextAwaken } : {}),
    ...(nextBlessing ? { blessing: nextBlessing } : {}),
    ...(nextSockets ? { sockets: nextSockets } : {}),
    affixes: equipmentAffixesWithItem(equipment, affixes, candidate.item, candidate.affixes),
    ...(Object.keys(nextBonus).length ? { bonus: nextBonus } : {}),
    enhances: levels, slot,
  };
}

export function equipmentSlotTooltipRequest(
  slot: EquipSlot,
  equipment: Equipment,
  candidate?: ItemId,
  affixes: AffixMap = {},
  candidateAffixes?: readonly Affix[],
  enhances: EnhanceMap = {},
  candidateEnhance = 0, equippedGem?: GemId, candidateGem?: GemId,
  bonusMap?: import('@mmo/shared').BonusMap, candidateBonus?: readonly BonusAffix[],
  candidateGems?: readonly GemId[], equippedGems?: GemMap,
  awakenMap?: AwakenMap, candidateAwaken?: number,
  extra?: { equippedBlessing?: number; candidateBlessing?: number; equippedSockets?: number; candidateSockets?: number },
): ItemTooltipRequest | null {
  const blessingMap = extra && (extra.equippedBlessing || extra.candidateBlessing)
    ? { ...(extra.equippedBlessing ? { [slot]: extra.equippedBlessing } : {}) } : undefined;
  const socketMap = extra && (extra.equippedSockets || extra.candidateSockets)
    ? { ...(extra.equippedSockets ? { [slot]: extra.equippedSockets } : {}) } : undefined;
  const preview = equipmentPreview(equipment, affixes, enhances,
    candidate && { item: candidate, affixes: candidateAffixes, enhance: candidateEnhance, gem: candidateGem,
      gems: candidateGems, awaken: candidateAwaken,
      ...(extra?.candidateBlessing ? { blessing: extra.candidateBlessing } : {}),
      ...(extra?.candidateSockets ? { openedSockets: extra.candidateSockets } : {}) },
    equippedGem, bonusMap, equippedGems, awakenMap, blessingMap, socketMap);
  const item = preview.equipment[slot];
  if (!item) return null;
  const itemAffixes = preview.affixes[slot];
  const level = preview.enhances[slot];
  const candidateNow = !!(candidate && preview.slot === slot);
  const listed = candidateNow
    ? candidateGems ?? (candidateGem ? [candidateGem] : [])
    : equippedGems?.[slot] ?? (slot === 'mainHand' && equippedGem ? [equippedGem] : []);
  const gem = listed[0] ?? (candidateNow ? undefined : slot === 'mainHand' ? preview.gem : undefined);
  const itemBonus = candidateNow && candidateBonus?.length ? candidateBonus : bonusMap?.[slot];
  const awaken = candidateNow ? candidateAwaken : awakenMap?.[slot];
  const blessing = candidateNow ? extra?.candidateBlessing : extra?.equippedBlessing;
  const openedSockets = candidateNow ? extra?.candidateSockets : extra?.equippedSockets;
  return { item, ...(gem && { gem }), ...(listed.length ? { gems: [...listed] } : {}),
    equipped: preview.slot !== slot, ...(itemAffixes ? { affixes: itemAffixes } : {}),
    ...(level ? { enhance: level } : {}), ...(itemBonus?.length ? { bonus: itemBonus } : {}),
    ...(awaken && isAwakenable(item) ? { awaken } : {}),
    ...(blessing ? { blessing } : {}), ...(openedSockets ? { openedSockets } : {}) };
}

type TooltipOwner = object | string | number;
type Placement =
  | { kind: 'pointer'; x: number; y: number }
  | { kind: 'element'; element: HTMLElement };

interface TooltipState {
  owner: TooltipOwner;
  request: ItemTooltipRequest;
  placement: Placement;
}

function number(value: number, digits = 1): string {
  return String(Number(value.toFixed(digits)));
}

function signed(value: number, suffix = '', digits = 1): string {
  const rounded = Number(value.toFixed(digits));
  return `${rounded > 0 ? '+' : ''}${number(rounded, digits)}${suffix}`;
}

function reduction(armor: number): number {
  return (100 * armor) / (100 + armor);
}

/** 换装前后分别计算整套装备的有效总值，避免把超出敏捷上限的部分算作收益。 */
function attributeChanges(equipment: Equipment, gem: GemId | undefined, preview: ReturnType<typeof equipmentPreview>,
  level: number, classId?: CharacterClass, allocation?: AttributePoints, gems?: GemMap): ItemTooltipComparison[] {
  if (!preview.slot || !classId || !allocation) return [];
  const totals = (gear: Equipment, socket?: GemId | GemMap) =>
    attributeStats(classId, level, allocation, equipmentAttributes(classId, allocation, gear, socket)).total;
  const before = totals(equipment, gems ?? gem), after = totals(preview.equipment, preview.gems ?? preview.gem);
  return ATTRIBUTE_KEYS.filter(key => before[key] !== after[key]).map(key => ({
    label: ATTRIBUTE_LABELS[key], before: String(before[key]), after: String(after[key]),
    delta: signed(after[key] - before[key]), tone: after[key] > before[key] ? 'good' : 'bad',
  }));
}

function category(item: ItemId): string {
  const def = ITEMS[item];
  if (item === 'gold') return '货币';
  if (def.slot) return SLOT_NAMES[def.slot];
  return def.usable ? '补给' : '战利品';
}

/** 只生成可测试的数据，DOM 提示框和背包详情共用相同的权威物品定义。 */
export function buildItemTooltip(
  request: ItemTooltipRequest,
  equipment: Equipment = {},
  level = 1,
  equippedAffixes: AffixMap = {},
  equippedEnhance: EnhanceMap = {},
  classId?: CharacterClass,
  rank?: number,
  equippedGem?: GemId,
  allocation?: AttributePoints,
  equippedBonus: BonusMap = {},
  equippedGems?: GemMap,
  equippedAwaken?: AwakenMap,
  equippedBlessing?: BlessingMap,
  equippedSockets?: SocketMap,
): ItemTooltipModel {
  const { item } = request;
  const def = ITEMS[item];
  const enhance = request.enhance ?? 0;
  const bonus = enhanceBonuses(enhance);
  const crossClass = !!(def.slot && classId && !isNativeClassItem(classId, item));
  const equippedGemMap: GemMap = equippedGems ?? (equippedGem ? { mainHand: [equippedGem] } : {});
  const equippedAwakenMap: AwakenMap = equippedAwaken ?? {};
  const preview = equipmentPreview(equipment, equippedAffixes, equippedEnhance, request, equippedGem, equippedBonus,
    equippedGemMap, equippedAwakenMap, equippedBlessing, equippedSockets);
  const setInfo = setInfoFor(item, preview.equipment);
  const stats: ItemTooltipStat[] = [];
  const gemSlots = gemSocketCount(item), requestGems = tooltipGems(request);
  if (gemSlots > 0) stats.push({ label: '宝石孔', value: requestGems.length ? requestGems.map(g => ITEMS[g].name).join('、') + `（${requestGems.length}/${gemSlots}）` : `空（0/${gemSlots}）` });
  if (def.classOnly) stats.push({label:'职业', value:CLASS_NAMES[def.classOnly]});
  if (crossClass) stats.push({ label: '跨职业', value: '仅基础属性生效，套装/词条/强化效果与职业技能不生效' });
  stats.push(...itemAttributes(item));
  for (const affix of request.affixes ?? []) {
    stats.push({ label: AFFIX_LABELS[affix.kind], value: `+${Math.round(affixValue(affix) * 100)}%` });
  }
  for (const affix of request.bonus ?? []) {
    const def = BONUS_AFFIX_DEFS[affix.family];
    const value = bonusAffixValue(affix);
    const text = def.unit === 'percent' ? `+${number(value * 100, 1)}%`
      : def.unit === 'meters' ? `+${number(value, 2)} 米` : `+${value}`;
    const detail = affix.attribute ? `（${ATTRIBUTE_LABELS[affix.attribute]}）` : affix.skill ? `（${SKILLS[affix.skill]?.name ?? affix.skill}）` : '';
    stats.push({ label: '特殊属性', value: `${def.name}${detail} ${text}` });
  }
  if (request.openedSockets) stats.push({ label: '额外符文孔', value: `+${request.openedSockets}` });
  if (request.blessing) stats.push({ label: '强化祝福', value: `${request.blessing} 层（下次成功率 +${request.blessing * 10}%）` });
  const enchantment = weaponEnchantment(item);
  if (enchantment) stats.push({ label: '附魔', value: enchantment.name });
  if (def.weapon) {
    stats.push({ label: '攻击力', value: `+${attackDamage(item, enhance) - PLAYER_ATTACK_DAMAGE}` });
    stats.push({ label: '攻击间隔', value: `${number(def.weapon.interval / 1000, 2)} 秒` });
    const range = weaponRangeLabel(item, level, classId);
    if (range) stats.push({ label: '射程', value: range });
    if (def.weapon.magazineSize) stats.push({ label: '弹匣', value: `${def.weapon.magazineSize} 发 · 无限备用弹药` });
    if (def.weapon.reloadMs) stats.push({ label: '换弹时间', value: `${def.weapon.reloadMs / 1000} 秒` });
    if (isTwoHanded(def)) {
      const legacy = request.equipped && equipment.mainHand === item && equipment.offHand;
      stats.push({ label: '双手', value: legacy ? '原有盾牌保留，换装后不可再搭配' : '占用主手，装备时清空副手' });
    } else if (def.classOnly === 'knight') {
      stats.push({ label: '单手', value: '可搭配盾牌' });
    }
  }
  if (def.armor) stats.push({ label: '护甲', value: `+${Math.round(def.armor * (1 + bonus.armor))}` });
  if (def.regen) stats.push({ label: '休息加成', value: `+${number(def.regen, 2)}/秒` });
  if (def.sparkBonus) {
    stats.push({ label: '星火过载', value: `普攻造成伤害积 1 层，持续 ${SPARK_LIFETIME_MS / 1000} 秒。满 ${SPARK_MAX_STACKS} 层后下一次射击技能伤害 +${Math.round(def.sparkBonus * 100)}%` });
  }
  if (def.staffWeapon) {
    stats.push({ label: '法术伤害', value: `+${number((def.staffWeapon.spellPower + bonus.spellPower) * 100)}%` });
    stats.push({ label: '法力回复', value: `+${number(def.staffWeapon.manaRegen)}/秒` });
    stats.push({ label: '星穹共鸣', value: `站定 ${number(def.staffWeapon.stillMs / 1000)} 秒后法术伤害 +${Math.round(def.staffWeapon.stillSpellPower * 100)}%` });
    stats.push({ label: '法术射程', value: `+${def.staffWeapon.spellRange} 米` });
  }
  if (def.manaRestore) stats.push({ label: '使用效果', value: `恢复 ${def.manaRestore} 点法力 · 仅法师` });
  if (def.heal) {
    stats.push({
      label: '使用效果',
      value: `${item === 'bandage' ? '脱战站定后' : ''}恢复 ${def.heal} 点生命`,
    });
  }
  if (def.useEffect) stats.push({ label: '使用效果', value: def.description ?? '使用后生效' });
  if (def.requiredLevel) stats.push({ label: '需求等级', value: `${def.requiredLevel} 级`,
    ...(level < def.requiredLevel ? { tone: 'bad' as const } : {}) });
  if (isAwakenable(item)) stats.push({ label: '传奇觉醒', value: awakeningDescription(item, request.awaken ?? 0) });
  if (def.set) stats.push({ label: '军衔', value: rankRequirement(item, rank),
    ...(!meetsRank(item, rank) ? { tone: 'bad' as const } : {}) });
  if (def.weapon?.brokenMonsterBonus) stats.push({ label: '破甲伤害', value: `+${Math.round(def.weapon.brokenMonsterBonus * 100)}%` });

  let status: string | undefined;
  let comparison: ItemTooltipModel['comparison'];
  const comparisons = attributeChanges(equipment, equippedGem, preview, level, classId, allocation, equippedGemMap);
  if (def.slot) {
    if (request.equipped) status = '当前已装备';
    else if (def.set?.startsWith('mil_') && def.classOnly && classId && def.classOnly !== classId) status = '当前职业不可穿戴';
    else if (!preview.slot) status = '已装备同款';
    else {
      const before = combatStats(equipment, equippedAffixes, equippedEnhance, classId, level, 0, equippedBonus, equippedGemMap, equippedAwakenMap);
      const after = combatStats(preview.equipment, preview.affixes, preview.enhances, classId, level, 0,
        preview.bonus ?? {}, preview.gems ?? equippedGemMap, preview.awaken ?? equippedAwakenMap);
      const values = [
        {
          label: '攻击力', before: levelDamage(before.damage, level), after: levelDamage(after.damage, level),
          format: (value: number) => number(value), suffix: '', lowerIsBetter: false,
        },
        {
          label: '攻击间隔', before: before.interval / 1000, after: after.interval / 1000,
          format: (value: number) => `${number(value, 2)}秒`, suffix: '秒', lowerIsBetter: true,
        },
        {
          label: '法术伤害', before: before.mage.spellPower * 100, after: after.mage.spellPower * 100,
          format: (value: number) => `${number(value)}%`, suffix: '%', lowerIsBetter: false,
        },
        {
          label: '护甲', before: before.armor, after: after.armor,
          format: (value: number) => number(value), suffix: '', lowerIsBetter: false,
        },
        {
          label: '减伤', before: reduction(before.armor), after: reduction(after.armor),
          format: (value: number) => `${number(value)}%`, suffix: '%', lowerIsBetter: false,
        },
        {
          label: '休息加成', before: before.campHealBonus, after: after.campHealBonus,
          format: (value: number) => `${number(value, 2)}/秒`, suffix: '/秒', lowerIsBetter: false,
        },
      ];
      for (const [label, key, digits] of [
        ['暴击率', 'critRate', 0], ['暴击伤害', 'critDamage', 0], ['吸血', 'lifesteal', 0], ['反甲', 'thorns', 0],
      ] as const) {
        values.push({
          label,
          before: before[key] * 100, after: after[key] * 100,
          format: (value: number) => `${number(value, digits)}%`, suffix: '%', lowerIsBetter: false,
        });
      }
      const totalCooldown = (stats: typeof before) => Math.min(EQUIPMENT_TOTAL_CAPS.cooldownReduction,
        stats.cooldownReduction + (stats.bonus?.cooldownReduction ?? 0));
      const totalRegen = (stats: typeof before) => Math.min(EQUIPMENT_TOTAL_CAPS.resourceRegen,
        stats.resourceRegen + (stats.bonus?.resourceRegen ?? 0));
      for (const [label, beforeValue, afterValue] of [
        ['技能冷却缩减', totalCooldown(before), totalCooldown(after)],
        ['资源回复', totalRegen(before), totalRegen(after)],
        ['受到伤害降低', before.damageReduction, after.damageReduction],
        ['护甲穿透', before.pierce, after.pierce],
        ['低血目标增伤', before.executeDamage, after.executeDamage],
        ['技能消耗降低', before.skillCostReduction ?? 0, after.skillCostReduction ?? 0],
        ['受治疗加成', before.healingReceived ?? 0, after.healingReceived ?? 0],
        ['低血减伤', before.bonus?.lowHealthReduction ?? 0, after.bonus?.lowHealthReduction ?? 0],
        ['控制抵抗', before.bonus?.controlResistance ?? 0, after.bonus?.controlResistance ?? 0],
        ['移动速度', before.bonus?.moveSpeed ?? 0, after.bonus?.moveSpeed ?? 0],
      ] as const) {
        values.push({
          label, before: beforeValue * 100, after: afterValue * 100,
          format: (value: number) => `${number(value)}%`, suffix: '%', lowerIsBetter: false,
        });
      }
      values.push({
        label: '法力回复', before: before.mage.manaRegen, after: after.mage.manaRegen,
        format: (value: number) => `${number(value, 2)}/秒`, suffix: '/秒', lowerIsBetter: false,
      });
      for (const [label, key] of [
        ['法术暴击率', 'spellCritRate'], ['法术暴击伤害', 'spellCritDamage'],
        ['法力药水加成', 'manaPotionBonus'], ['奥术爆破加成', 'burstPower'],
      ] as const) {
        values.push({
          label, before: before.mage[key] * 100, after: after.mage[key] * 100,
          format: (value: number) => `${number(value)}%`, suffix: '%', lowerIsBetter: false,
        });
      }
      const oldRange = attackProfile(equipment, level, classId).range;
      const nextRange = attackProfile(preview.equipment, level, classId).range;
      if (oldRange !== nextRange) values.push({
        label: '攻击射程', before: oldRange, after: nextRange,
        format: (value: number) => `${number(value)}米`, suffix: '米', lowerIsBetter: false,
      });
      const oldThreat = threatRuneBonus(equippedAffixes) * 100;
      const nextThreat = threatRuneBonus(preview.affixes) * 100;
      if (oldThreat !== nextThreat) values.push({
        label: '仇恨产生', before: oldThreat, after: nextThreat,
        format: (value: number) => `${number(value)}%`, suffix: '%', lowerIsBetter: false,
      });
      const oldStaff = equipment.mainHand ? ITEMS[equipment.mainHand].staffWeapon : undefined;
      const nextStaff = preview.equipment.mainHand ? ITEMS[preview.equipment.mainHand].staffWeapon : undefined;
      const oldStillPower = before.mage.spellPower + (oldStaff?.stillSpellPower ?? 0);
      const nextStillPower = after.mage.spellPower + (nextStaff?.stillSpellPower ?? 0);
      if (oldStillPower !== nextStillPower) values.push({
        label: '站定法术伤害', before: oldStillPower * 100, after: nextStillPower * 100,
        format: (value: number) => `${number(value)}%`, suffix: '%', lowerIsBetter: false,
      });
      const oldSpellRange = oldStaff?.spellRange ?? 0;
      const nextSpellRange = nextStaff?.spellRange ?? 0;
      if (oldSpellRange !== nextSpellRange) values.push({
        label: '法术射程加成', before: oldSpellRange, after: nextSpellRange,
        format: (value: number) => `${number(value)}米`, suffix: '米', lowerIsBetter: false,
      });
      for (const value of values) {
        const delta = value.after - value.before;
        if (Math.abs(delta) < 0.001) continue;
        const better = value.lowerIsBetter ? delta < 0 : delta > 0;
        comparisons.push({
          label: value.label,
          before: value.format(value.before),
          after: value.format(value.after),
          delta: signed(delta, value.suffix, value.suffix.endsWith('秒') ? 2 : 1),
          tone: better ? 'good' : 'bad',
        });
      }
      if (preview.slot) {
        const improved = comparisons.filter(row => row.tone === 'good').length;
        const worsened = comparisons.length - improved;
        const current = equipment[def.slot];
        const removed = EQUIP_SLOTS.filter(slot => slot !== def.slot && equipment[slot] && !preview.equipment[slot]);
        comparison = {
          current: current ? enhanceName(ITEMS[current].name, equippedEnhance[def.slot] ?? 0) : SLOT_NAMES[def.slot] + '未装备',
          ...(current ? { currentItem: current, currentEnhance: equippedEnhance[def.slot] ?? 0 } : {}),
          summary: improved && worsened ? '各有升降' : improved ? '属性提升' : worsened ? '属性下降' : '属性相同',
          tone: improved && worsened ? 'muted' : improved ? 'good' : worsened ? 'bad' : 'muted',
          ...(removed.length ? { note: '同时卸下：' + removed.map(slot =>
            enhanceName(ITEMS[equipment[slot]!].name, equippedEnhance[slot] ?? 0)).join('、') } : {}),
        };
      }
      const beforeGems = equippedGemMap[def.slot] ?? (def.slot === 'mainHand' && equippedGem ? [equippedGem] : []);
      const afterGems = preview.gems?.[def.slot] ?? (preview.gem ? [preview.gem] : []);
      if (!sameGemList(beforeGems, afterGems)) {
        const before = beforeGems.length ? beforeGems.map(gem => ITEMS[gem].name).join('、') : '空';
        const after = afterGems.length ? afterGems.map(gem => ITEMS[gem].name).join('、') : '空';
        status = `宝石孔：${before} → ${after}`;
      } else if (!comparisons.length) status = '战斗属性无变化';
    }
  }

  return {
    item,
    name: enhanceName(def.name, enhance),
    quality: def.quality,
    meta: `${QUALITY_NAMES[def.quality]} · ${def.tier} 阶 · ${category(item)}`,
    ...(request.count === undefined ? {} : { count: request.count.toLocaleString('zh-CN') }),
    ...(def.stackSize <= 1 ? {} : { stackSize: String(def.stackSize) }),
    ...(status ? { status } : {}),
    stats,
    ...(def.description ? { description: def.description } : {}),
    ...(setInfo ? {
      set: {
        name: setInfo.name,
        pieces: setInfo.pieces,
        total: setInfo.total,
        progress: setInfo.progress,
        bonuses: setInfo.bonuses.map(bonus => ({
          pieces: bonus.pieces,
          name: bonus.name,
          description: bonus.description,
          active: bonus.active,
        })),
      },
    } : {}),
    comparisons,
    ...(comparison ? { comparison } : {}),
    ...(def.buyPrice === undefined ? {} : { buyPrice: `${def.buyPrice.toLocaleString('zh-CN')} 金币` }),
    ...(def.sellPrice === undefined ? {} : { sellPrice: `${def.sellPrice.toLocaleString('zh-CN')} 金币` }),
  };
}

/** 悬停提示与背包弹窗共用同一张对比卡：空部位两列（要装备的物品 / 提升属性），替换三列（原装备 / 替换装备 / 提升属性）。 */
export function renderItemComparison(model: ItemTooltipModel): HTMLElement | null {
  const comparison = model.comparison;
  if (!comparison) return null;
  const replacing = !!comparison.currentItem;
  const section = document.createElement('section');
  section.className = 'item-tooltip-comparison';
  section.ariaLabel = '装备属性对比';
  const heading = document.createElement('div');
  heading.className = 'item-tooltip-comparison-heading';
  const title = document.createElement('h4');
  title.textContent = replacing ? '替换属性对比' : '装备属性对比';
  const summary = uiText('item-tooltip-comparison-summary', comparison.summary);
  summary.dataset.tone = comparison.tone;
  heading.append(title, summary);
  section.append(heading);

  const table = document.createElement('table');
  table.className = 'equip-compare-table';
  table.dataset.columns = replacing ? '3' : '2';
  table.ariaLabel = replacing ? '原装备、替换装备与提升属性' : '要装备的物品与提升属性';
  const head = table.createTHead().insertRow();
  for (const label of replacing ? ['原装备', '要替换的装备', '提升属性'] : ['要装备的物品', '提升属性']) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = label;
    head.append(cell);
  }
  const row = table.createTBody().insertRow();
  const itemCell = (item: ItemId, name: string): HTMLTableCellElement => {
    const cell = document.createElement('td');
    cell.className = 'equip-compare-item';
    cell.dataset.quality = ITEMS[item].quality;
    const card = document.createElement('div');
    card.className = 'equip-compare-item-card';
    card.append(itemIcon(item), uiText('equip-compare-item-name', name));
    cell.append(card);
    return cell;
  };
  if (replacing && comparison.currentItem) row.append(itemCell(comparison.currentItem, comparison.current));
  row.append(itemCell(model.item, model.name));
  const changes = row.insertCell();
  changes.className = 'equip-compare-changes';
  if (model.comparisons.length) {
    const list = document.createElement('ul');
    list.className = 'equip-compare-change-list';
    for (const comparisonRow of model.comparisons) {
      const entry = document.createElement('li');
      entry.dataset.tone = comparisonRow.tone;
      entry.title = `${comparisonRow.label}：${comparisonRow.before} → ${comparisonRow.after}`;
      const change = comparisonRow.delta.startsWith('-') ? '减少 ' : '增加 ';
      entry.ariaLabel = `${comparisonRow.label}，${comparisonRow.tone === 'good' ? '有利变化，' : '不利变化，'}${change}${comparisonRow.delta.replace(/^[+-]/, '')}`;
      entry.append(
        uiText('equip-compare-change-name', comparisonRow.label),
        uiText('equip-compare-change-value', comparisonRow.delta),
      );
      list.append(entry);
    }
    changes.append(list);
  } else {
    changes.append(uiText('equip-compare-empty', model.status ?? '战斗属性无变化'));
  }
  section.append(table);
  if (model.comparisons.length) {
    const improved = model.comparisons.filter(item => item.tone === 'good').length;
    section.append(uiText('item-tooltip-comparison-count', [
      improved ? '提升 ' + improved + ' 项' : '',
      improved < model.comparisons.length ? '下降 ' + (model.comparisons.length - improved) + ' 项' : '',
    ].filter(Boolean).join(' · ')));
  }
  if (comparison.note) section.append(uiText('item-tooltip-comparison-note', comparison.note));
  return section;
}

function naturallyFocusable(element: HTMLElement): boolean {
  return element.matches('button, a[href], input, select, textarea, summary, [tabindex]');
}

/** 全游戏共用一个提示框，避免面板与场景各自留下互相遮挡的浮层。 */
export class ItemTooltip {
  readonly element = document.createElement('aside');
  private equipment: Equipment = {};
  private affixes: AffixMap = {};
  private bonusMap: BonusMap = {};
  private gem?: GemId;
  private gems: GemMap = {};
  private awakenMap: AwakenMap = {};
  private blessingMap: BlessingMap = {};
  private socketMap: SocketMap = {};
  private allocation?: AttributePoints;
  private enhances: EnhanceMap = {};
  private classId?: CharacterClass;
  private level = 1;
  private rank?: number;

  setRank(rank?: number): void { this.rank = rank; this.hide(); }
  private active?: TooltipState;
  private pending?: TooltipState;
  private timer?: number;
  private describedElement?: HTMLElement;
  private readonly boundRequests = new WeakMap<HTMLElement, () => ItemTooltipRequest | null>();

  constructor() {
    this.element.id = TOOLTIP_ID;
    this.element.className = 'item-tooltip';
    this.element.setAttribute('role', 'tooltip');
    this.element.hidden = true;
    document.body.append(this.element);
    document.fonts?.addEventListener('loadingdone', () => {
      if (this.active) this.position(this.active.placement);
    });
    window.addEventListener('resize', this.hideAll);
    window.addEventListener('scroll', this.hideAll, true);
    document.addEventListener('keydown', this.onKeyDown, true);
  }

  setEquipment(equipment: Equipment, affixes: AffixMap = {}, enhances: EnhanceMap = {}, gem?: GemId,
    bonus: BonusMap = {}, gems?: GemMap, awaken?: AwakenMap,
    blessing?: BlessingMap, sockets?: SocketMap): void {
    const nextGems: GemMap = {};
    if (gems) {
      for (const [slot, list] of Object.entries(gems) as [EquipSlot, readonly GemId[]][])
        if (list?.length) nextGems[slot] = [...list];
    } else if (gem) nextGems.mainHand = [gem];
    this.gems = nextGems;
    this.gem = nextGems.mainHand?.[0] ?? gem;
    this.awakenMap = { ...(awaken ?? {}) };
    this.blessingMap = { ...(blessing ?? {}) };
    this.socketMap = { ...(sockets ?? {}) };
    this.equipment = { ...equipment };
    this.affixes = { ...affixes };
    this.bonusMap = { ...bonus };
    this.enhances = { ...enhances };
    this.refresh();
  }

  setPlayer(level: number, classId: CharacterClass): void {
    this.level = level;
    this.classId = classId;
    this.refresh();
  }

  setAllocation(allocation?: AttributePoints): void {
    this.allocation = allocation;
    this.refresh();
  }

  attributeChanges(preview: ReturnType<typeof equipmentPreview>): ItemTooltipComparison[] {
    return attributeChanges(this.equipment, this.gem, preview, this.level, this.classId, this.allocation, this.gems);
  }

  createComparison(request: ItemTooltipRequest): HTMLElement | null {
    return renderItemComparison(buildItemTooltip(request, this.equipment, this.level, this.affixes, this.enhances,
      this.classId, this.rank, this.gem, this.allocation, this.bonusMap, this.gems, this.awakenMap, this.blessingMap, this.socketMap));
  }

  /** 只有确实发生试穿替换（含空部位首次装备）时才返回对比数据，供弹窗展示。 */
  comparisonModel(request: ItemTooltipRequest): ItemTooltipModel | null {
    const model = buildItemTooltip(request, this.equipment, this.level, this.affixes, this.enhances,
      this.classId, this.rank, this.gem, this.allocation, this.bonusMap, this.gems, this.awakenMap, this.blessingMap, this.socketMap);
    return model.comparison ? model : null;
  }

  /** 给 DOM 物品入口接入鼠标悬停与键盘焦点；触摸产生的焦点不会弹提示。 */
  bind(element: HTMLElement, request: () => ItemTooltipRequest | null, focusable = true): void {
    this.boundRequests.set(element, request);
    if (focusable && !naturallyFocusable(element)) element.tabIndex = 0;
    element.addEventListener('pointerenter', event => {
      if (!this.finePointer(event)) return;
      const value = request();
      if (value) this.hover(element, value, event.clientX, event.clientY);
    });
    element.addEventListener('pointermove', event => {
      if (!this.finePointer(event)) return;
      const value = request();
      if (value) this.hover(element, value, event.clientX, event.clientY);
    });
    element.addEventListener('pointerleave', () => this.hide(element));
    element.addEventListener('pointerdown', () => this.hide(element));
    element.addEventListener('contextmenu', () => this.hide(element));
    element.addEventListener('dragstart', () => this.hide(element));
    element.addEventListener('focus', () => {
      // 鼠标和触摸点击也会聚焦按钮，只有键盘焦点环出现时才补一份焦点提示。
      queueMicrotask(() => {
        if (!element.matches(':focus-visible')) return;
        const value = request();
        if (value) this.show({ owner: element, request: value, placement: { kind: 'element', element } });
      });
    });
    element.addEventListener('blur', () => this.hide(element));
  }

  hover(owner: TooltipOwner, request: ItemTooltipRequest, x: number, y: number): void {
    const placement: Placement = { kind: 'pointer', x, y };
    if (this.active?.owner === owner) {
      const changed = this.active.request.item !== request.item ||
        this.active.request.count !== request.count || this.active.request.equipped !== request.equipped ||
        this.active.request.enhance !== request.enhance || this.active.request.gem !== request.gem ||
        this.active.request.awaken !== request.awaken || this.active.request.blessing !== request.blessing ||
        this.active.request.openedSockets !== request.openedSockets ||
        !sameGemList(tooltipGems(this.active.request), tooltipGems(request)) ||
        !sameAffixes(this.active.request.affixes, request.affixes) ||
        !sameBonusList(this.active.request.bonus, request.bonus);
      this.active = { owner, request, placement };
      if (changed) this.render(request);
      this.position(placement);
      return;
    }
    if (this.pending?.owner === owner) {
      this.pending = { owner, request, placement };
      return;
    }
    this.hide();
    this.pending = { owner, request, placement };
    this.timer = window.setTimeout(() => {
      const pending = this.pending;
      this.pending = undefined;
      this.timer = undefined;
      if (pending) this.show(pending);
    }, HOVER_DELAY_MS);
  }

  hide(owner?: TooltipOwner): void {
    if (owner !== undefined && this.pending?.owner !== owner && this.active?.owner !== owner) return;
    if (this.timer !== undefined) window.clearTimeout(this.timer);
    this.timer = undefined;
    this.pending = undefined;
    this.active = undefined;
    this.element.hidden = true;
    this.removeDescription();
  }

  readonly hideAll = (): void => this.hide();

  private finePointer(event: PointerEvent): boolean {
    return event.buttons === 0 && (event.pointerType === 'mouse' || event.pointerType === 'pen');
  }

  private show(state: TooltipState): void {
    this.hide();
    this.active = state;
    this.render(state.request);
    if (state.owner instanceof HTMLElement) this.addDescription(state.owner);
    this.element.style.visibility = 'hidden';
    this.element.hidden = false;
    this.position(state.placement);
    this.element.style.visibility = '';
  }

  private refresh(): void {
    if (!this.active) return;
    if (this.active.owner instanceof HTMLElement) {
      const request = this.boundRequests.get(this.active.owner)?.();
      if (!request) {
        this.hide();
        return;
      }
      this.active = { ...this.active, request };
    }
    this.render(this.active.request);
    this.position(this.active.placement);
  }

  private render(request: ItemTooltipRequest): void {
    if (request.equipped && ITEMS[request.item].weapon) {
      const gems = this.gems.mainHand ?? (this.gem ? [this.gem] : []);
      request = { ...request, ...(gems.length ? { gems: [...gems], gem: gems[0] } : { gem: this.gem }) };
    }
    const model = buildItemTooltip(request, this.equipment, this.level, this.affixes, this.enhances,
      this.classId, this.rank, this.gem, this.allocation, this.bonusMap, this.gems, this.awakenMap, this.blessingMap, this.socketMap);
    this.element.dataset.quality = model.quality;
    if (model.set) this.element.dataset.set = 'true';
    else delete this.element.dataset.set;
    this.element.classList.toggle('has-comparison', !!model.comparison);
    const header = document.createElement('header');
    const heading = document.createElement('div');
    heading.className = 'item-tooltip-heading';
    heading.append(uiText('item-tooltip-name', model.name), uiText('item-tooltip-meta', model.meta));
    header.append(itemIcon(model.item), heading);

    const facts = document.createElement('dl');
    facts.className = 'item-tooltip-facts';
    const fact = (label: string, value: string, tone?: ItemTooltipTone) => {
      const row = document.createElement('div');
      if (tone) row.dataset.tone = tone;
      const term = document.createElement('dt');
      term.textContent = label;
      const description = document.createElement('dd');
      description.textContent = value;
      row.append(term, description);
      facts.append(row);
    };
    if (model.count !== undefined) fact('数量', model.count);
    if (model.stackSize !== undefined) fact('堆叠上限', model.stackSize);
    for (const stat of model.stats) fact(stat.label, stat.value, stat.tone);
    if (model.status) fact('装备状态', model.status, 'muted');

    const content: Node[] = [header];
    if (facts.childElementCount) content.push(facts);
    if (model.description) content.push(uiText('item-tooltip-description', model.description));
    if (model.set) {
      const section = document.createElement('section');
      section.className = 'item-tooltip-set';
      const title = document.createElement('h4');
      title.textContent = `${model.set.name}套装 · ${model.set.progress}`;
      const set = ITEMS[request.item].set;
      if (set) title.prepend(rankEmblem(EQUIPMENT_SETS[set].requiredRank));
      section.append(title);
      for (const bonus of model.set.bonuses) {
        const row = document.createElement('div');
        row.dataset.active = bonus.active ? 'true' : 'false';
        row.append(
          uiText('item-tooltip-set-label', `${bonus.pieces} 件 · ${bonus.name}`),
          uiText('item-tooltip-set-desc', bonus.description),
        );
        section.append(row);
      }
      content.push(section);
    }
    const comparison = renderItemComparison(model);
    if (comparison) content.push(comparison);
    if (model.buyPrice || model.sellPrice) {
      const prices = document.createElement('footer');
      prices.className = 'item-tooltip-prices';
      if (model.buyPrice) prices.append(uiText('item-tooltip-price', `商店买价 ${model.buyPrice}`));
      if (model.sellPrice) prices.append(uiText('item-tooltip-price', `系统回收 ${model.sellPrice}`));
      content.push(prices);
    }
    this.element.replaceChildren(...content);
  }

  private position(placement: Placement): void {
    if (this.element.hidden) return;
    const bounds = this.element.getBoundingClientRect();
    let left: number;
    let top: number;
    if (placement.kind === 'pointer') {
      left = placement.x + POINTER_OFFSET;
      top = placement.y + POINTER_OFFSET;
      if (left + bounds.width > window.innerWidth - EDGE_GAP) left = placement.x - bounds.width - POINTER_OFFSET;
      if (top + bounds.height > window.innerHeight - EDGE_GAP) top = placement.y - bounds.height - POINTER_OFFSET;
    } else {
      const anchor = placement.element.getBoundingClientRect();
      left = anchor.right + EDGE_GAP;
      top = anchor.top;
      if (left + bounds.width > window.innerWidth - EDGE_GAP) left = anchor.left - bounds.width - EDGE_GAP;
      if (top + bounds.height > window.innerHeight - EDGE_GAP) top = anchor.bottom - bounds.height;
    }
    const maxLeft = Math.max(EDGE_GAP, window.innerWidth - bounds.width - EDGE_GAP);
    const maxTop = Math.max(EDGE_GAP, window.innerHeight - bounds.height - EDGE_GAP);
    this.element.style.left = `${Math.max(EDGE_GAP, Math.min(left, maxLeft))}px`;
    this.element.style.top = `${Math.max(EDGE_GAP, Math.min(top, maxTop))}px`;
  }

  private addDescription(element: HTMLElement): void {
    this.removeDescription();
    const ids = new Set((element.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean));
    ids.add(TOOLTIP_ID);
    element.setAttribute('aria-describedby', [...ids].join(' '));
    this.describedElement = element;
  }

  private removeDescription(): void {
    const element = this.describedElement;
    this.describedElement = undefined;
    if (!element) return;
    const ids = (element.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(id => id && id !== TOOLTIP_ID);
    if (ids.length) element.setAttribute('aria-describedby', ids.join(' '));
    else element.removeAttribute('aria-describedby');
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !this.active) return;
    event.preventDefault();
    event.stopPropagation();
    this.hide();
  };
}
