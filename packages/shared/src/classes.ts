import type { AttributePoints } from './attributes';

/** 职业与法力的权威参数，客户端只复用计算和展示。 */
export const CHARACTER_CLASSES = ['adventurer', 'knight', 'mage', 'archer'] as const;
export type CharacterClass = typeof CHARACTER_CLASSES[number];
/** adventurer 是旧存档与协议的稳定 ID，对玩家显示为战士。 */
export const CLASS_NAMES: Record<CharacterClass, string> = { adventurer: '战士', knight: '骑士', mage: '法师', archer: '游侠' };
export function isCharacterClass(value: unknown): value is CharacterClass {
  return typeof value === 'string' && CHARACTER_CLASSES.some(id => id === value);
}
export const MAGE_SPELLS = ['fireBolt', 'frostBolt', 'arcaneShield', 'arcaneBurst', 'manaFlow', 'starfall', 'frostStorm', 'frostNova', 'flameStorm', 'blink', 'arcaneEmpower'] as const;
export type MageSpell = typeof MAGE_SPELLS[number];
export function isMageSpell(value: unknown): value is MageSpell {
  return typeof value === 'string' && (MAGE_SPELLS as readonly string[]).includes(value);
}
export const MAGE = {
  globalCooldownMs: 800, cancelRecoveryMs: 500, range: 10,
  fireDamage: 2.1, frostDamage: 1.45, burstDamage: 1.95, pvpDamage: .8,
  burstRadius: 3, burstTargets: 5, shieldFraction: .3,
  frostMonster: .2, frostPlayer: .15, frostMonsterMs: 3000, frostPlayerMs: 2000,
  combatRegen: 2, idleRegen: 8, manaDropChance: .05,
} as const;
export function maxMana(classId: CharacterClass, level: number, points?: AttributePoints): number {
  return classId === 'mage' ? 100 + 3 * (Math.max(1, Math.min(30, Math.floor(level))) - 1) + 2 * (points?.intelligence ?? 0) : 0;
}
export function readMana(value: unknown, classId: CharacterClass, level: number, points?: AttributePoints): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(maxMana(classId, level, points), value)) : 0;
}
export function frostSpeedFactor(player: boolean, until: number | undefined, now: number): number {
  return (until ?? 0) > now ? 1 - (player ? MAGE.frostPlayer : MAGE.frostMonster) : 1;
}

/** 四职业的资源条：战士怒气、骑士圣能、法师法力+奥术充能、游侠专注+弹药。 */
export const RESOURCE_MAX = 100;
export interface ClassResourceInfo {
  readonly kind: 'rage' | 'holy' | 'mana' | 'focus';
  readonly name: string;
  readonly color: string;
  readonly description: string;
  readonly secondary?: { readonly name: string; readonly max: number; readonly color: string };
}
export const CLASS_RESOURCE: Readonly<Record<CharacterClass, ClassResourceInfo>> = {
  adventurer: { kind: 'rage', name: '怒气', color: '#d4573b', description: '普攻命中、受击与部分技能积攒怒气，技能消耗怒气施放。' },
  knight: { kind: 'holy', name: '圣能', color: '#e6c15a', description: '普攻命中、受击与格挡积攒圣能，守护与审判技能消耗圣能。' },
  mage: { kind: 'mana', name: '法力', color: '#5aa7e8', description: '施法消耗法力；交替使用不同元素命中会叠加奥术充能，强化下一次法术。', secondary: { name: '奥术充能', max: 3, color: '#b78bf0' } },
  archer: { kind: 'focus', name: '专注', color: '#57b688', description: '攻击与技能产生专注，强化射击消耗专注；手枪和魔铳需要换弹。', secondary: { name: '弹药', max: 8, color: '#c9b27a' } },
};

export interface MageCast {
  id: number;
  skill: 'arcaneBurst' | 'starfall' | 'frostStorm';
  start: number;
  until: number;
  center: { x: number; z: number };
  /** 读条开始时的法力消耗与初星状态；客户端忽略，服务器完成时沿用。 */
  cost?: number;
  firstStar?: boolean;
}

export const CLASS_INFO = {
  adventurer: { hp: 1, attack: 1, armor: 1, speed: 1, threat: 1, symbol: '⚔', role: '近战爆发 · 锁甲 · 怒气', style: '双手剑、斧和锤。积累怒气近身爆发，破甲、流血与处决制敌，补上投斧作为唯一远程手段。', difficulty: '中等' },
  knight: { hp: 1.3, attack: .8, armor: 1.2, speed: .95, threat: 1.6, symbol: '♜', role: '团队守护 · 板甲 · 圣能', style: '单手剑、锤与盾牌。以圣能开启护盾、治疗与审判，终极技能可复活队友。', difficulty: '中等' },
  mage: { hp: .85, attack: 1, armor: .85, speed: 1, threat: 1, symbol: '✦', role: '元素爆发 · 布甲 · 法力', style: '法杖与元素魔法。冰火交替叠加奥术充能，闪现拉开距离，高爆发但身板最弱。', difficulty: '较高' },
  archer: { hp: .85, attack: 1, armor: .85, speed: 1.08, threat: .85, symbol: '➶', role: '机动远攻 · 皮甲 · 专注', style: '弓、手枪和魔铳。专注与弹药双资源，机动与持续输出最强，被近身时最弱。', difficulty: '较高' },
} as const;

export const PASSIVES = {
  adventurer: [
    { name: '乘胜追击', level: 20, text: '攻击破甲目标后移速提高 15%，持续 3 秒，冷却 8 秒。' },
    { name: '嗜血', level: 25, text: '生命低于 40% 时吸血提高 5%，仍受吸血上限限制。' },
  ],
  knight: [
    { name: '坚毅光环', level: 20, text: '自身和 8 米内的队友护甲提高 8%，同名光环不叠加。' },
    { name: '不屈意志', level: 25, text: '受到怪物致命攻击时保留 1 点生命并减伤 50% 两秒，冷却 90 秒，切磋期间无效。' },
  ],
  mage: [
    { name: '冰火交融', level: 20, text: '寒霜弹命中后 4 秒内，自己的灼焰弹对该目标增伤 20%。' },
    { name: '元素精通', level: 25, text: '法术暴击率提高 5%，法术暴击恢复 5 法力，每次施法最多一次。' },
  ],
  archer: [
    { name: '鹰眼', level: 20, text: '弓、手枪和魔铳的射程增加 1 米，暴击率提高 5%。' },
    { name: '游击本能', level: 25, text: '移动时弓伤害提高至 100%，手枪和魔铳提高至 90%。' },
  ],
} as const;
export const MAX_FOCUS = 100;
export function readFocus(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(MAX_FOCUS, Math.round(value))) : MAX_FOCUS;
}
export function readResource(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(RESOURCE_MAX, Math.round(value))) : RESOURCE_MAX;
}
export function professionSpeed(id: CharacterClass, pursuing: boolean, spinning: boolean): number {
  return CLASS_INFO[id].speed * (pursuing ? 1.15 : 1) * (spinning ? .7 : 1);
}
