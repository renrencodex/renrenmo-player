import type { DragonLegendary } from './items';

/** 传奇觉醒最高 3 阶：0→1 解锁副效果，2/3 继续强化。 */
export const AWAKENING_MAX_LEVEL = 3;
export type AwakeningLevel = 0 | 1 | 2 | 3;

export type AwakeningStat =
  | 'lifePct' | 'armorPct' | 'weaponDamagePct' | 'spellDamagePct'
  | 'critRate' | 'critDamage' | 'lifesteal' | 'thorns' | 'pierce'
  | 'cooldownReduction' | 'damageReduction' | 'healingRest' | 'resourceRegen'
  | 'executeDamage' | 'arcane' | 'skillCostReduction' | 'moveSpeed'
  | 'pickupRadius' | 'goldMaterialGain' | 'experienceGain' | 'rareDropGain';

export interface AwakeningDef {
  readonly name: string;
  /** 每个属性一阶、二阶、三阶的数值。 */
  readonly stats: Partial<Record<AwakeningStat, readonly [number, number, number]>>;
}

/** 20 件巨龙传奇各自独立的觉醒副效果。 */
export const AWAKENING_DEFS: Readonly<Record<DragonLegendary, AwakeningDef>> = {
  dragon_blade: { name: '烬冠余威', stats: { critRate: [.01, .02, .03], lifesteal: [.005, .01, .015] } },
  dragon_axe: { name: '断翼追斩', stats: { executeDamage: [.02, .04, .06], critDamage: [.04, .08, .12] } },
  dragon_hammer: { name: '封印震荡', stats: { pierce: [.02, .04, .06], thorns: [.03, .06, .09] } },
  dragon_pistol: { name: '龙息过载', stats: { weaponDamagePct: [.01, .02, .03], cooldownReduction: [.01, .02, .03] } },
  dragon_shield: { name: '南境屏障', stats: { damageReduction: [.01, .02, .03], lifePct: [.01, .02, .03] } },
  dragon_plate: { name: '余烬龙鳞', stats: { lifePct: [.01, .02, .03], armorPct: [.01, .02, .03] } },
  dragon_bow: { name: '龙魂疾射', stats: { critDamage: [.04, .08, .12], moveSpeed: [.01, .02, .03] } },
  dragon_mace: { name: '龙誓护佑', stats: { healingRest: [.04, .08, .12], damageReduction: [.01, .02, .03] } },
  dragon_staff: { name: '龙星共鸣', stats: { spellDamagePct: [.015, .03, .045], arcane: [.01, .02, .03] } },
  dragon_mail: { name: '龙环棘刺', stats: { thorns: [.02, .04, .06], armorPct: [.01, .02, .03] } },
  dragon_cloth: { name: '龙纹回响', stats: { resourceRegen: [.02, .04, .06], lifePct: [.01, .02, .03] } },
  dragon_leather: { name: '龙影轻身', stats: { moveSpeed: [.01, .02, .03], critRate: [.005, .01, .015] } },
  dragon_mail_shoulders: { name: '余烬肩甲', stats: { weaponDamagePct: [.01, .02, .03], critRate: [.005, .01, .015] } },
  dragon_plate_shoulders: { name: '龙鳞壁垒', stats: { damageReduction: [.01, .02, .03], armorPct: [.01, .02, .03] } },
  dragon_cloth_shoulders: { name: '龙纹灵光', stats: { spellDamagePct: [.01, .02, .03], cooldownReduction: [.01, .02, .03] } },
  dragon_leather_shoulders: { name: '龙影迅捷', stats: { critRate: [.005, .01, .015], cooldownReduction: [.01, .02, .03] } },
  dragon_mail_belt: { name: '龙环磁吸', stats: { pickupRadius: [.15, .3, .45], moveSpeed: [.01, .02, .03] } },
  dragon_plate_belt: { name: '龙鳞聚财', stats: { goldMaterialGain: [.01, .02, .03], armorPct: [.01, .02, .03] } },
  dragon_cloth_belt: { name: '龙纹悟性', stats: { experienceGain: [.01, .02, .03], resourceRegen: [.01, .02, .03] } },
  dragon_leather_belt: { name: '龙影寻珍', stats: { rareDropGain: [.01, .02, .03], pickupRadius: [.15, .3, .45] } },
};

export const AWAKENING_STAT_LABELS: Readonly<Record<AwakeningStat, string>> = {
  lifePct: '生命上限', armorPct: '护甲', weaponDamagePct: '武器/普攻伤害', spellDamagePct: '法术伤害',
  critRate: '暴击率', critDamage: '暴击伤害', lifesteal: '吸血', thorns: '反甲', pierce: '护甲穿透',
  cooldownReduction: '技能冷却缩减', damageReduction: '受到伤害降低', healingRest: '受治疗与休息回复',
  resourceRegen: '资源回复', executeDamage: '低血目标增伤', arcane: '法术伤害', skillCostReduction: '技能消耗降低',
  moveSpeed: '移动速度', pickupRadius: '拾取半径', goldMaterialGain: '金币/材料获取',
  experienceGain: '经验获取', rareDropGain: '稀有掉落',
};

export function isAwakenable(item: string): item is DragonLegendary {
  return Object.hasOwn(AWAKENING_DEFS, item);
}

export function sanitizeAwakening(value: unknown): AwakeningLevel {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(AWAKENING_MAX_LEVEL, Math.trunc(value))) as AwakeningLevel;
}

/** 州阶觉醒消耗：龙心余烬、龙魂结晶与金币随目标阶数增加。 */
export const AWAKENING_COSTS: readonly { readonly ember: number; readonly crystal: number; readonly gold: number }[] = [
  { ember: 2, crystal: 1, gold: 500 },
  { ember: 4, crystal: 2, gold: 1000 },
  { ember: 6, crystal: 3, gold: 1500 },
];

export interface AwakeningEffectValue { stat: AwakeningStat; value: number }
export function awakeningEffects(item: DragonLegendary, level: number): AwakeningEffectValue[] {
  const lv = sanitizeAwakening(level);
  if (!lv) return [];
  const def = AWAKENING_DEFS[item];
  return (Object.entries(def.stats) as [AwakeningStat, readonly [number, number, number]][]).map(([stat, values]) => ({
    stat, value: values[lv - 1]!,
  }));
}

function formatValue(stat: AwakeningStat, value: number): string {
  if (stat === 'pickupRadius') return `${Number(value.toFixed(2))} 米`;
  return `+${Number((value * 100).toFixed(1))}%`;
}

export function awakeningDescription(item: DragonLegendary, level: number): string {
  const lv = sanitizeAwakening(level);
  if (!lv) return '未觉醒：在铁匠处消耗龙心余烬、龙魂结晶与金币解锁副效果。';
  const effects = awakeningEffects(item, lv)
    .map(({ stat, value }) => `${AWAKENING_STAT_LABELS[stat]} ${formatValue(stat, value)}`)
    .join('、');
  return `${AWAKENING_DEFS[item].name} ${lv} 阶：${effects}`;
}
