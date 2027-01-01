import { CLASS_INFO, MAGE_SPELLS } from './classes';
import type { CharacterClass } from './classes';
import type { AttributePoints } from './attributes';
import { PLAYER_MAX_HP } from './constants';
import type { Point } from './pathfinding';
import { TAUNT_MS } from './threat';

export const MAX_LEVEL = 30;
/** 新成长曲线：1→30 级总经验约 79,170，比旧版快约 17%。 */
export const MAX_TOTAL_XP = 79_170;
export const CHARGED_STRIKE_DAMAGE_MULTIPLIER = 1.6;
export const GUARD_DAMAGE_MULTIPLIER = 0.65;
export const BATTLE_FURY_DAMAGE_MULTIPLIER = 1.25;
export const BATTLE_FURY_INTERVAL_MULTIPLIER = 0.8;
export const BATTLE_SHOUT_ARMOR_MULTIPLIER = 1.3;
export const BATTLE_SHOUT_DAMAGE_MULTIPLIER = 0.85;
export const CHARGE_MIN_RANGE = 4;
export const CHARGE_MAX_RANGE = 12;
export const CHARGE_STOP_DISTANCE = 1.2;
export const CHARGE_HIT_RANGE = 2.6;
export const CHARGE_DAMAGE_MULTIPLIER = 0.8;
export const CHARGE_STUN_MS = 800;
export const BLOCK_DAMAGE_MULTIPLIER = 0.5;
export const BLOCK_COUNTER_WINDOW_MS = 5_000;
export const COUNTER_RANGE = 2.8;
export const COUNTER_DAMAGE_MULTIPLIER = 1.5;
export const COUNTER_EMPOWERED_MULTIPLIER = 2;
export const COUNTER_COMBO_MULTIPLIER = 1.25;
export const COUNTER_STUN_MS = 800;
// 动态联动：不再要求固定出手顺序，只检查施法时的状态、目标减益与队友增益。
export const WARRIOR_SHIELD_BASH_SHOUT_MULTIPLIER = 1.2;
export const WARRIOR_CHARGE_FOLLOW_MS = 6_000;
export const WARRIOR_CHARGE_SHOUT_BONUS_MS = 2_000;
export const REND_TICK_MS = 2_000;
export const REND_INITIAL_MULTIPLIER = .6;
export const REND_TICK_MULTIPLIER = .25;
export const REND_BLEED_SYNERGY_MULTIPLIER = 1.15;
export const KNIGHT_BLESSING_DAMAGE_MULTIPLIER = 1.15;
export const KNIGHT_BLESSING_DAMAGE_TAKEN_MULTIPLIER = .9;
export const KNIGHT_HOLY_SHOCK_STUN_MULTIPLIER = 1.25;
export const RANGER_CONTROLLED_MULTIPLIER = 1.2;
export const RANGER_HASTE_INTERVAL_MULTIPLIER = .75;
export const RANGER_HASTE_DAMAGE_MULTIPLIER = 1.15;
export const VOLLEY_RANGE = 8;
export const VOLLEY_HALF_ANGLE = Math.PI / 6;
export const VOLLEY_TARGETS = 6;
export const PIERCING_RANGE = 12;
export const PIERCING_HALF_WIDTH = .65;
export const PIERCING_TARGETS = 6;

/** 技能等级上限与每级奖励：30 级共 29 点技能点，全部点满任一技能需要 4 点。 */
export const ARCANE_CHARGE_MAX = 3;
export const SKILL_MAX_RANK = 5;
export const SKILL_POINTS_MAX = MAX_LEVEL - 1;
export const SKILL_MASTERY_POWER = .12;
export const SKILL_MASTERY_COOLDOWN = .08;

export function xpForNextLevel(level: number): number {
  const current = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return current >= MAX_LEVEL ? 0 : 420 + 165 * (current - 1);
}

export function totalXpForLevel(level: number): number {
  const target = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  let total = 0;
  for (let current = 1; current < target; current++) total += xpForNextLevel(current);
  return total;
}

export function sanitizeXp(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value)
    ? Math.max(0, Math.min(MAX_TOTAL_XP, value))
    : 0;
}

export function levelForXp(value: number): number {
  const xp = sanitizeXp(value);
  for (let level = MAX_LEVEL; level > 1; level--) {
    if (xp >= totalXpForLevel(level)) return level;
  }
  return 1;
}

export function levelMultiplier(level: number): number {
  return 1 + 0.018 * (Math.max(1, Math.min(MAX_LEVEL, Math.floor(level))) - 1);
}

export function playerMaxHp(level: number, classId: CharacterClass = 'adventurer', points?: AttributePoints): number {
  return Math.round(PLAYER_MAX_HP * levelMultiplier(level) * CLASS_INFO[classId].hp) + 2 * (points?.strength ?? 0);
}

export function levelDamage(damage: number, level: number): number {
  return Math.max(1, Math.round(damage * levelMultiplier(level)));
}

/**
 * 每个职业的主动技能。
 * 旧技能保留原名与编号，新技能补充职业特色：战士处决/投斧/裂地/战意，
 * 骑士审判/圣光锤/圣光之地/治疗，法师冰霜新星/烈焰风暴/闪现/奥能强化，游侠爆裂箭/鹰隼/疾风步/狙击。
 */
export const CLASS_SKILLS = {
  adventurer: [
    'chargedStrike', 'battleShout', 'repel', 'warTaunt', 'charge', 'block', 'guard', 'counter', 'armorBreak', 'battleFury',
    'whirlwind', 'shieldBash', 'rend', 'earthShatter', 'execute', 'axeThrow', 'bloodlust',
  ],
  knight: ['shieldBash', 'taunt', 'holyGuard', 'holyShock', 'pledge', 'bastion', 'blessing', 'judgment', 'hammerOfLight', 'consecration', 'holyLight'],
  mage: ['fireBolt', 'frostBolt', 'arcaneShield', 'manaFlow', 'arcaneBurst', 'starfall', 'frostStorm', 'frostNova', 'flameStorm', 'blink', 'arcaneEmpower'],
  archer: ['powerShot', 'mark', 'backstep', 'multiShot', 'volleyShot', 'flurry', 'piercingShot', 'arrowRain', 'haste', 'explosiveShot', 'hawkStrike', 'windwalk', 'snipe'],
} as const satisfies Record<CharacterClass, readonly string[]>;
export const SKILL_IDS = [...CLASS_SKILLS.adventurer.filter(id => id !== 'shieldBash'), ...CLASS_SKILLS.knight,
  ...MAGE_SPELLS, ...CLASS_SKILLS.archer, 'dodge', 'jump'] as const;
export type SkillId = (typeof SKILL_IDS)[number];

/** 30 级解锁的终极技能：独立充能条，不占快捷栏也不消耗技能点。 */
export const ULTIMATE_IDS = ['ultWarrior', 'ultKnight', 'ultMage', 'ultRanger'] as const;
export type UltimateId = (typeof ULTIMATE_IDS)[number];
export type ActionSkillId = SkillId | UltimateId;
export const ULTIMATE_LEVEL = 30;
export const ULTIMATE_CHARGE_MAX = 100;
export interface UltimateDefinition {
  readonly classId: CharacterClass;
  readonly name: string;
  readonly description: string;
  readonly level: number;
}
export const ULTIMATES: Readonly<Record<UltimateId, UltimateDefinition>> = {
  ultWarrior: {
    classId: 'adventurer', name: '破军·裂天斩', level: ULTIMATE_LEVEL,
    description: '蓄满战意后挥出裂天一击，对身边 7 米内最多 8 名敌人造成 380% 伤害并眩晕 1.5 秒；对低于 30% 生命的敌人伤害提高 40%。',
  },
  ultKnight: {
    classId: 'knight', name: '圣誓·复生', level: ULTIMATE_LEVEL,
    description: '引导 1.5 秒，复生 8 米内一名已阵亡的队友：原地恢复 50% 生命并获得 2 秒无敌。PvP 阵亡也能复生，掉落结算延后到无法复活之后。',
  },
  ultMage: {
    classId: 'mage', name: '裂隙·星穹冲击', level: ULTIMATE_LEVEL,
    description: '引动裂隙星穹砸向目标区域，对 6 米内最多 8 名敌人造成 420% 法术伤害并减速 3 秒。',
  },
  ultRanger: {
    classId: 'archer', name: '猎影·箭雨风暴', level: ULTIMATE_LEVEL,
    description: '2.5 秒内对目标区域连射 10 波箭雨，每波对 6 米内最多 8 名敌人造成 60% 伤害。',
  },
};
export function ultimateForClass(classId: CharacterClass): UltimateId {
  return classId === 'knight' ? 'ultKnight' : classId === 'mage' ? 'ultMage' : classId === 'archer' ? 'ultRanger' : 'ultWarrior';
}
export function isUltimateId(value: unknown): value is UltimateId {
  return typeof value === 'string' && (ULTIMATE_IDS as readonly string[]).includes(value);
}

export interface SkillDefinition {
  readonly name: string;
  readonly level: number;
  readonly cost: number;
  readonly manaCost?: number;
  readonly focusCost?: number;
  readonly rageCost?: number;
  readonly holyCost?: number;
  readonly castMs?: number;
  readonly cooldownMs: number;
  readonly durationMs: number;
}

export const SKILLS: Readonly<Record<SkillId, SkillDefinition>> = {
  fireBolt: { name: '灼焰弹', level: 2, cost: 0, manaCost: 15, cooldownMs: 6000, durationMs: 0 },
  frostBolt: { name: '寒霜弹', level: 2, cost: 0, manaCost: 20, cooldownMs: 10000, durationMs: 0 },
  arcaneShield: { name: '奥术护盾', level: 8, cost: 0, manaCost: 25, cooldownMs: 24000, durationMs: 5000 },
  arcaneBurst: { name: '奥术爆破', level: 10, cost: 0, manaCost: 35, castMs: 1200, cooldownMs: 18000, durationMs: 0 },
  chargedStrike: { name: '蓄力重击', level: 2, cost: 0, rageCost: 15, cooldownMs: 8_000, durationMs: 5_000 },
  battleShout: { name: '战吼', level: 2, cost: 0, rageCost: 15, cooldownMs: 20_000, durationMs: 8_000 },
  warTaunt: { name: '嘲讽', level: 5, cost: 0, rageCost: 15, cooldownMs: 12_000, durationMs: TAUNT_MS },
  charge: { name: '冲锋', level: 6, cost: 0, rageCost: 20, cooldownMs: 12_000, durationMs: 350 },
  block: { name: '格挡', level: 7, cost: 0, rageCost: 10, cooldownMs: 12_000, durationMs: 4_000 },
  guard: { name: '坚守', level: 10, cost: 0, rageCost: 15, cooldownMs: 24_000, durationMs: 5_000 },
  counter: { name: '反击', level: 9, cost: 0, rageCost: 10, cooldownMs: 8_000, durationMs: 500 },
  battleFury: { name: '战意爆发', level: 5, cost: 0, rageCost: 15, cooldownMs: 30_000, durationMs: 6_000 },
  dodge: { name: '闪避翻滚', level: 1, cost: 0, cooldownMs: 1_000, durationMs: 450 },
  jump: { name: '跳跃', level: 1, cost: 0, cooldownMs: 1_000, durationMs: 800 },
  armorBreak: { name: '破甲打击', level: 10, cost: 0, rageCost: 10, cooldownMs: 12_000, durationMs: 5_000 },
  repel: { name: '震退', level: 8, cost: 0, rageCost: 10, cooldownMs: 18_000, durationMs: 300 },
  whirlwind: { name: '旋风斩', level: 15, cost: 1, rageCost: 20, cooldownMs: 35000, durationMs: 1500 },
  rend: { name: '割裂', level: 4, cost: 0, rageCost: 15, cooldownMs: 10_000, durationMs: 8_000 },
  shieldBash: { name: '盾击', level: 2, cost: 0, rageCost: 10, holyCost: 10, cooldownMs: 5000, durationMs: 1000 },
  holyGuard: { name: '圣盾防御', level: 8, cost: 0, holyCost: 15, cooldownMs: 24000, durationMs: 5000 },
  holyShock: { name: '圣光冲击', level: 5, cost: 0, holyCost: 20, cooldownMs: 12000, durationMs: 0 },
  pledge: { name: '守护誓言', level: 12, cost: 0, holyCost: 25, cooldownMs: 18000, durationMs: 5000 },
  blessing: { name: '圣光祝福', level: 6, cost: 0, holyCost: 20, cooldownMs: 20_000, durationMs: 10_000 },
  bastion: { name: '神圣壁垒', level: 18, cost: 1, holyCost: 35, cooldownMs: 60000, durationMs: 8000 },
  manaFlow: { name: '魔力回流', level: 5, cost: 0, manaCost: 0, cooldownMs: 35000, durationMs: 5000 },
  starfall: { name: '星辰陨落', level: 18, cost: 0, manaCost: 50, castMs: 1800, cooldownMs: 45000, durationMs: 0 },
  frostStorm: { name: '寒霜风暴', level: 18, cost: 0, manaCost: 50, castMs: 1800, cooldownMs: 45000, durationMs: 0 },
  powerShot: { name: '强力射击', level: 2, cost: 0, focusCost: 15, cooldownMs: 5000, durationMs: 0 },
  mark: { name: '猎人印记', level: 5, cost: 0, cooldownMs: 18000, durationMs: 8000 },
  backstep: { name: '后跃', level: 5, cost: 0, cooldownMs: 12000, durationMs: 400 },
  multiShot: { name: '多重射击', level: 8, cost: 0, focusCost: 25, cooldownMs: 10000, durationMs: 0 },
  volleyShot: { name: '箭雨齐射', level: 8, cost: 0, focusCost: 20, cooldownMs: 12000, durationMs: 0 },
  flurry: { name: '疾风连射', level: 12, cost: 0, focusCost: 30, cooldownMs: 25000, durationMs: 1200 },
  piercingShot: { name: '破空射击', level: 15, cost: 0, focusCost: 30, cooldownMs: 16000, durationMs: 0 },
  arrowRain: { name: '箭雨', level: 12, cost: 0, focusCost: 45, cooldownMs: 45000, durationMs: 3000 },
  haste: { name: '猎手急速', level: 12, cost: 0, cooldownMs: 24_000, durationMs: 6_000 },
  taunt: { name: '群体嘲讽', level: 5, cost: 0, holyCost: 15, cooldownMs: 15000, durationMs: TAUNT_MS },
  // ---- 新增职业专属技能 ----
  earthShatter: { name: '裂地猛击', level: 10, cost: 0, rageCost: 25, cooldownMs: 14_000, durationMs: 900 },
  execute: { name: '处决', level: 12, cost: 0, rageCost: 20, cooldownMs: 12_000, durationMs: 0 },
  axeThrow: { name: '投斧', level: 14, cost: 0, rageCost: 15, cooldownMs: 9_000, durationMs: 2_000 },
  bloodlust: { name: '浴血战意', level: 18, cost: 0, rageCost: 25, cooldownMs: 30_000, durationMs: 8_000 },
  judgment: { name: '圣光审判', level: 10, cost: 0, holyCost: 20, cooldownMs: 10_000, durationMs: 0 },
  hammerOfLight: { name: '圣光之锤', level: 12, cost: 0, holyCost: 25, cooldownMs: 14_000, durationMs: 1_000 },
  consecration: { name: '圣光之地', level: 16, cost: 0, holyCost: 30, cooldownMs: 24_000, durationMs: 5_000 },
  holyLight: { name: '圣光治疗', level: 20, cost: 0, holyCost: 30, cooldownMs: 18_000, durationMs: 0 },
  frostNova: { name: '冰霜新星', level: 6, cost: 0, manaCost: 18, cooldownMs: 16_000, durationMs: 3_000 },
  flameStorm: { name: '烈焰风暴', level: 12, cost: 0, manaCost: 22, cooldownMs: 12_000, durationMs: 4_000 },
  blink: { name: '奥术闪现', level: 10, cost: 0, manaCost: 15, cooldownMs: 12_000, durationMs: 260 },
  arcaneEmpower: { name: '奥能强化', level: 16, cost: 0, manaCost: 20, cooldownMs: 25_000, durationMs: 8_000 },
  explosiveShot: { name: '爆裂箭', level: 10, cost: 0, focusCost: 25, cooldownMs: 12_000, durationMs: 3_000 },
  hawkStrike: { name: '鹰隼三连', level: 14, cost: 0, focusCost: 20, cooldownMs: 14_000, durationMs: 1_050 },
  windwalk: { name: '疾风步', level: 16, cost: 0, cooldownMs: 20_000, durationMs: 4_000 },
  snipe: { name: '精准远射', level: 20, cost: 0, focusCost: 20, cooldownMs: 14_000, durationMs: 0 },
};

export const JUMP_HEIGHT = 2.2;
export const JUMP_DISTANCE = 6;
export const RUNNING_JUMP_DISTANCE = JUMP_DISTANCE;
export const JUMP_AIRBORNE_FROM_MS = 100;
export const JUMP_AIRBORNE_UNTIL_MS = 650;
/** 本人等待网络确认时在预览落点额外停留的时间，避免短暂回拉。 */
export const JUMP_REPLY_GRACE_MS = 400;

/** 客户端预览与服务端落点共用逐段阻挡检查，跳跃不能穿过墙或河岸。 */
export function straightMotionDestination(
  from: Point, direction: Point, distance: number,
  lineOfSight: (fromX: number, fromZ: number, toX: number, toZ: number) => boolean,
  blocked?: (point: Point) => boolean,
): Point {
  const length = Math.hypot(direction.x, direction.z);
  let point = { x: from.x, z: from.z };
  if (length < .001) return point;
  const steps = Math.ceil(distance / .15);
  for (let i = 1; i <= steps; i++) {
    const step = Math.min(i * .15, distance);
    const next = { x: from.x + direction.x / length * step, z: from.z + direction.z / length * step };
    if (!lineOfSight(from.x, from.z, next.x, next.z) || blocked?.(next)) break;
    point = next;
  }
  return point;
}

export const SKILL_DESCRIPTIONS: Record<SkillId, string> = {
  fireBolt: '使用法杖造成 210% 法术伤害，消耗 15 法力；命中被寒霜弹标记的目标时额外提高 20%。',
  frostBolt: '造成 145% 法术伤害并减速目标，巨龙免疫减速；为后续火焰法术创造破冰条件。消耗 20 法力。',
  arcaneShield: '吸收相当于最大生命 30% 的伤害，持续 5 秒。消耗 25 法力。',
  arcaneBurst: '站定读条 1.2 秒，在目标原位置爆破，对 3 米内最多 5 个敌人造成 195% 法术伤害。消耗 35 法力。',
  chargedStrike: '5 秒内的下一击伤害提高 60%。',
  battleShout: '持续 8 秒，护甲提高 30%，受到的伤害降低 15%；期间盾击伤害提高 20%。',
  warTaunt: '吸引周围 6 米内最多 5 只普通怪或精锐，持续 3 秒。巨龙和玩家免疫。',
  charge: '冲向 4–12 米内的当前目标，造成 80% 伤害并眩晕普通怪 0.8 秒；巨龙和精锐免疫眩晕。',
  block: '格挡 4 秒，受到的近战与远程伤害降低 50%；5 秒内可接反击，成功格挡会强化下一次反击。',
  counter: '需要先格挡，反击近处敌人造成 150% 伤害；成功格挡后提高到 200% 并眩晕普通怪。',
  guard: '5 秒内受到的伤害降低 35%。',
  battleFury: '6 秒内伤害提高 25%，攻击间隔缩短 20%。',
  dodge: '向面朝方向翻滚最多 3 米，前 0.25 秒免疫伤害。',
  jump: `最高跃起 ${JUMP_HEIGHT} 米，沿面朝或跑动方向前进最多 ${JUMP_DISTANCE} 米。腾空时可躲避近战与巨龙震地。`,
  armorBreak: '5 秒内下一次近战命中破甲 6 秒：玩家护甲降低 35%，怪物受到伤害增加 15%。',
  repel: '近距离攻击当前目标，造成 80% 伤害并推开最多 3 米；巨龙免疫位移。',
  taunt: '吸引周围 6 米内最多 5 只普通怪或精锐，持续 3 秒。巨龙和玩家免疫。',
  whirlwind: '1.5 秒内横扫 3 次，每次对 3 米内最多 5 人造成 75% 伤害，期间移速为 70%；目标带有割裂流血时每次伤害提高 15%。',
  rend: '近战攻击造成 60% 伤害并挂上 8 秒割裂流血，每 2 秒造成 25% 伤害；流血期间盾击与旋风斩伤害提高 15%。',
  shieldBash: '需要盾牌。造成 155% 伤害，普通怪眩晕 1 秒；自身处于战吼期间伤害提高 20%，目标流血时再提高 15%。',
  holyGuard: '需要盾牌。5 秒内减伤 45%。',
  holyShock: '对 4 米内最多 5 名敌人造成 155% 伤害并产生额外仇恨；命中眩晕目标时伤害提高 25%。',
  blessing: '为 8 米内生命比例最低的队友施加 10 秒圣光祝福：其伤害提高 15%，受到的伤害降低 10%；无队友时祝福自己。',
  pledge: '保护 8 米内生命比例最低的队友 5 秒，护盾为其最大生命的 20%。无队友时保护自己。',
  bastion: '自身与 8 米内队友获得最大生命 25% 的护盾，持续 8 秒。',
  manaFlow: '5 秒内累计恢复最大法力的 25%。',
  starfall: '消耗 50 法力，站定读条 1.8 秒，对落点周围 5 米内最多 6 人造成 210% 伤害。',
  frostStorm: '消耗 50 法力，站定读条 1.8 秒，在落点召唤寒霜风暴，对 5 米内最多 6 名敌人造成 155% 法术伤害并减速 3 秒；巨龙免疫减速。',
  powerShot: '造成 150% 远程伤害；命中被眩晕或寒冷减速的目标时伤害提高 20%。',
  mark: '标记目标 8 秒，自己对其伤害提高 15%。只能标记一个目标。',
  backstep: '向后跃出最多 4 米，解除减速，不提供免伤。',
  multiShot: '攻击射程内最多 3 名敌人，各造成 110% 伤害；命中被眩晕或寒冷减速的目标时伤害提高 20%。',
  volleyShot: '向目标方向射出 7 发箭，对前方 8 米内最多 6 名敌人各造成 90% 伤害。消耗 20 专注。',
  flurry: '1.2 秒内对同一目标连续攻击 3 次，每次 75% 伤害；对受控目标及自身急速期间伤害更高。',
  piercingShot: '向目标方向射出一发破空箭，对前方直线 12 米内最多 6 名敌人各造成 150% 伤害。消耗 30 专注。',
  arrowRain: '3 秒内落下 4 波箭雨，每波对落点 4 米内最多 6 人造成 55% 伤害。',
  haste: '6 秒内攻击间隔缩短 25%，所有远程技能伤害提高 15%；与冰法、战士的控制效果配合可集中爆发。',
  earthShatter: '猛击地面，对身边 4 米内最多 6 名敌人造成 130% 伤害并眩晕普通怪 0.8 秒。消耗 25 怒气。',
  execute: '对当前近战目标造成 200% 伤害；目标生命低于 35% 时伤害提高 60%，击杀返还 20 怒气并缩短 4 秒冷却。消耗 20 怒气。',
  axeThrow: '向 8 米内的当前目标投出投斧，造成 110% 远程伤害并减速 2 秒。消耗 15 怒气。',
  bloodlust: '8 秒内伤害提高 18%、吸血提高 5%，普攻额外获得 4 怒气。消耗 25 怒气。',
  judgment: '审判 7 米内的当前目标，造成 215% 伤害；目标处于眩晕或被嘲讽时伤害提高 30%。消耗 20 圣能。',
  hammerOfLight: '掷出圣光之锤，对 8 米内当前目标造成 195% 伤害并眩晕普通怪 1 秒。消耗 25 圣能。',
  consecration: '5 秒内每 1 秒对身边 5 米内最多 5 名敌人造成 70% 伤害并产生额外仇恨。消耗 30 圣能。',
  holyLight: '治疗 8 米内生命比例最低的队友 25% 最大生命；无队友时治疗自己。消耗 30 圣能。',
  frostNova: '释放寒霜新星，对身边 4 米内最多 5 名敌人造成 80% 伤害并减速 3 秒。消耗 18 法力。',
  flameStorm: '在目标区域引爆烈焰，对 3.5 米内最多 5 名敌人造成 125% 火焰伤害并灼烧 4 秒。消耗 22 法力。',
  blink: '向面朝方向闪现最多 5 米并解除减速。消耗 15 法力。',
  arcaneEmpower: '8 秒内所有法术伤害提高 20%。消耗 20 法力。',
  explosiveShot: '向当前目标位置射出爆裂箭，对 3.5 米内最多 5 名敌人造成 130% 伤害并灼烧 3 秒。消耗 25 专注。',
  hawkStrike: '召唤鹰隼 1 秒内对当前目标连续俯冲 3 次，每次造成 60% 伤害。消耗 20 专注。',
  windwalk: '4 秒内移动速度提高 30% 并解除减速。',
  snipe: '远射 14 米内的当前目标，造成 200% 远程伤害。消耗 20 专注。',
};
export const DODGE_DISTANCE = 3;
export const DODGE_IMMUNITY_MS = 250;
export const ARMOR_BREAK_MS = 6_000;
export const ARMOR_BREAK_MULTIPLIER = 0.65;
export const ARMOR_BREAK_MONSTER_MULTIPLIER = 1.15;
export const REPEL_RANGE = 2.8;
export const REPEL_DISTANCE = 3;
export const REPEL_DAMAGE_MULTIPLIER = 0.8;
export type SkillEffectId = SkillId | 'pursuit' | 'stunned' | 'armorBroken' | 'frostSlow' | 'counterReady' | 'bleed' | 'blessing' | 'haste'
  | 'burn' | 'spore' | 'root' | 'vulnerable' | 'curse' | 'stagger' | 'bloodlust' | 'arcaneEmpower' | 'windwalk' | 'bloodThirst' | 'invulnerable';
export type SynergyId =
  | 'chargeShout' | 'shoutShieldBash' | 'rendBleed' | 'rendWhirlwind'
  | 'blessing' | 'holyShockStun' | 'frostFire' | 'rangerControlled' | 'hasteControlled';
export interface SynergyHint {
  readonly id: SynergyId;
  readonly name: string;
  readonly description: string;
  readonly skills: readonly SkillId[];
}
/** 各职业的联动提示：只列条件与增益，不规定固定出手顺序。 */
export function classSynergies(classId: CharacterClass): readonly SynergyHint[] {
  if (classId === 'adventurer') return [
    { id: 'chargeShout', name: '冲锋号令', description: '冲锋命中后 6 秒内施放战吼，持续时间延长 2 秒', skills: ['charge', 'battleShout'] },
    { id: 'shoutShieldBash', name: '战吼盾击', description: '战吼持续期间盾击伤害 +20%', skills: ['battleShout', 'shieldBash'] },
    { id: 'rendBleed', name: '撕裂血流', description: '割裂使目标流血 8 秒，盾击与旋风斩对流血目标 +15%', skills: ['rend', 'shieldBash', 'whirlwind'] },
  ];
  if (classId === 'knight') return [
    { id: 'blessing', name: '圣光祝福', description: '祝福队友伤害 +15%、承伤 -10%，持续 10 秒', skills: ['blessing'] },
    { id: 'holyShockStun', name: '圣光破绽', description: '圣光冲击命中眩晕目标时伤害 +25%', skills: ['shieldBash', 'taunt', 'holyShock'] },
  ];
  if (classId === 'mage') return [
    { id: 'frostFire', name: '寒霜破冰', description: '灼焰弹命中寒霜弹标记的目标时伤害 +20%', skills: ['frostBolt', 'fireBolt'] },
  ];
  if (classId === 'archer') return [
    { id: 'rangerControlled', name: '猎杀控制', description: '目标被眩晕或寒冷减速时，游侠技能伤害 +20%', skills: ['mark', 'powerShot', 'multiShot', 'flurry', 'piercingShot', 'arrowRain'] },
    { id: 'hasteControlled', name: '急速集火', description: '开启猎手急速后攻速 +25%、伤害 +15%，与控制链叠加', skills: ['haste', 'flurry'] },
  ];
  return [];
}
export function isRangerShot(skill: SkillId): boolean {
  return skill === 'powerShot' || skill === 'multiShot' || skill === 'volleyShot' ||
    skill === 'flurry' || skill === 'piercingShot' || skill === 'arrowRain' ||
    skill === 'explosiveShot' || skill === 'hawkStrike' || skill === 'snipe';
}

// ---- 技能等级与专属专精 ----
export interface SkillRankModifier {
  readonly power?: number;
  readonly radius?: number;
  readonly targets?: number;
  readonly durationFactor?: number;
  readonly cooldownFactor?: number;
  readonly costDelta?: number;
}
export interface SkillRankUpgrade {
  readonly text: string;
  readonly mod?: SkillRankModifier;
}
interface SkillRankRule {
  readonly rank3: SkillRankUpgrade;
  readonly rank5: SkillRankUpgrade;
}
const rankRule = (r3: string, r5: string, m3?: SkillRankModifier, m5?: SkillRankModifier): SkillRankRule => ({
  rank3: { text: r3, ...(m3 && { mod: m3 }) }, rank5: { text: r5, ...(m5 && { mod: m5 }) },
});
const DAMAGE_RULE = rankRule('范围或目标数提升。', '冷却缩短 10%。', { targets: 1, radius: 1 }, { cooldownFactor: -.1 });
const CONTROL_RULE = rankRule('控制或持续时间延长 20%。', '持续时间再延长 20%，冷却缩短 10%。', { durationFactor: .2 }, { durationFactor: .2, cooldownFactor: -.1 });
const SELF_RULE = rankRule('效果与持续时间提高，冷却缩短。', '效果再强化一档并追加更强效果。', { durationFactor: .15 }, { power: .1, cooldownFactor: -.1 });
/** 技能 3 级与 5 级的质变说明和额外参数；1–2 级每级提高 12% 效果、4–5 级冷却缩短。 */
export const SKILL_RANK_RULES: Readonly<Record<SkillId, SkillRankRule>> = {
  fireBolt: rankRule('灼焰弹威力继续提高。', '冷却缩短 10%。', undefined, { cooldownFactor: -.1 }),
  frostBolt: rankRule('寒霜弹威力继续提高。', '冷却缩短 10%。', undefined, { cooldownFactor: -.1 }),
  arcaneShield: rankRule('持续时间延长 20%。', '护盾量额外提高 15%，持续时间再延长 15%。', { durationFactor: .2 }, { power: .15, durationFactor: .15 }),
  arcaneBurst: DAMAGE_RULE, chargedStrike: rankRule('蓄力时长延长 20%。', '蓄力重击额外获得 10% 伤害。', { durationFactor: .2 }, { power: .1 }),
  battleShout: CONTROL_RULE, warTaunt: CONTROL_RULE, charge: CONTROL_RULE, block: CONTROL_RULE, counter: DAMAGE_RULE,
  guard: CONTROL_RULE, battleFury: CONTROL_RULE, dodge: rankRule('翻滚距离提高一点。', '翻滚后获得短暂加速。'), jump: rankRule('跳跃距离提高一点。', '腾空时间延长。'),
  armorBreak: CONTROL_RULE, repel: DAMAGE_RULE, whirlwind: DAMAGE_RULE, rend: rankRule('流血持续延长 20%。', '伤害额外提高 10%。', { durationFactor: .2 }, { power: .1 }),
  shieldBash: DAMAGE_RULE, holyGuard: CONTROL_RULE, holyShock: DAMAGE_RULE, blessing: CONTROL_RULE, pledge: CONTROL_RULE, bastion: SELF_RULE,
  manaFlow: rankRule('冷却缩短。', '冷却进一步缩短。'),
  starfall: DAMAGE_RULE, frostStorm: DAMAGE_RULE, powerShot: DAMAGE_RULE, mark: CONTROL_RULE, backstep: rankRule('后跃距离提高。', '冷却缩短 10%。', { radius: 1 }, { cooldownFactor: -.1 }),
  multiShot: DAMAGE_RULE, volleyShot: DAMAGE_RULE, flurry: DAMAGE_RULE, piercingShot: DAMAGE_RULE, arrowRain: DAMAGE_RULE, haste: CONTROL_RULE, taunt: CONTROL_RULE,
  earthShatter: DAMAGE_RULE, execute: rankRule('斩杀门槛提高到 40%。', '冷却缩短 15%。', { power: .1 }, { cooldownFactor: -.15 }),
  axeThrow: rankRule('射程与减速效果提高。', '投斧额外弹射一名敌人。', { radius: 1, durationFactor: .25 }, { targets: 1 }),
  bloodlust: CONTROL_RULE,
  judgment: DAMAGE_RULE, hammerOfLight: DAMAGE_RULE,
  consecration: rankRule('范围扩大 1 米。', '冷却缩短 10%。', { radius: 1 }, { cooldownFactor: -.1 }),
  holyLight: rankRule('治疗量提高 15%，并给予目标 8% 减伤 4 秒。', '治疗量额外提高 15%，并解除目标减速。', { power: .15, durationFactor: .2 }, { power: .15 }),
  frostNova: CONTROL_RULE, flameStorm: DAMAGE_RULE, blink: rankRule('闪现距离提高 1 米。', '闪现距离再提高 1 米。', { radius: 1 }, { radius: 1 }),
  arcaneEmpower: CONTROL_RULE, explosiveShot: DAMAGE_RULE, hawkStrike: DAMAGE_RULE, windwalk: CONTROL_RULE, snipe: DAMAGE_RULE,
};

export interface EffectiveSkill extends SkillDefinition {
  readonly skill: SkillId;
  readonly rank: number;
  readonly power: number;
  readonly radiusBonus: number;
  readonly targetsBonus: number;
  readonly masteryPower: number;
  readonly masteryCooldown: number;
}

/** 技能实级、大师专精与 3/5 级质变的统一计算；所有伤害与冷却都走这里。 */
export function effectiveSkill(skill: SkillId, rank = 1, masteryPower = 0, masteryCooldown = 0, bonusCooldown = 0): EffectiveSkill {
  const base = SKILLS[skill];
  const r = Math.max(1, Math.min(SKILL_MAX_RANK, Math.floor(rank)));
  const rule = SKILL_RANK_RULES[skill];
  const mods = [r >= 3 ? rule.rank3.mod : undefined, r >= 5 ? rule.rank5.mod : undefined].filter(Boolean) as SkillRankModifier[];
  let power = 1 + .12 * (r - 1) + masteryPower;
  let cooldownFactor = 1 - .04 * (r - 1) - masteryCooldown - Math.max(0, bonusCooldown);
  let durationFactor = 1;
  let radiusBonus = 0;
  let targetsBonus = 0;
  let costDelta = 0;
  for (const mod of mods) {
    power += mod.power ?? 0;
    cooldownFactor += mod.cooldownFactor ?? 0;
    durationFactor += mod.durationFactor ?? 0;
    radiusBonus += mod.radius ?? 0;
    targetsBonus += mod.targets ?? 0;
    costDelta += mod.costDelta ?? 0;
  }
  cooldownFactor = Math.max(.5, cooldownFactor);
  durationFactor = Math.max(.5, durationFactor);
  const scaleCost = (cost: number | undefined) => cost === undefined ? undefined
    : Math.max(0, Math.round(cost * Math.max(.5, 1 - .03 * (r - 1))) + costDelta);
  return {
    ...base,
    skill, rank: r, power,
    manaCost: scaleCost(base.manaCost), focusCost: scaleCost(base.focusCost),
    rageCost: scaleCost(base.rageCost), holyCost: scaleCost(base.holyCost),
    cooldownMs: Math.max(500, Math.round(base.cooldownMs * cooldownFactor)),
    durationMs: Math.round(base.durationMs * durationFactor),
    radiusBonus, targetsBonus, masteryPower, masteryCooldown,
  };
}

export function skillRankRuleText(skill: SkillId): { rank3: string; rank5: string } {
  return { rank3: SKILL_RANK_RULES[skill].rank3.text, rank5: SKILL_RANK_RULES[skill].rank5.text };
}

export type SkillRanks = Readonly<Partial<Record<SkillId, number>>>;

export function skillPointsForLevel(level: number): number {
  return Math.max(0, Math.min(MAX_LEVEL, Math.floor(level)) - 1);
}

export function isClassSkill(classId: CharacterClass, skill: SkillId): boolean {
  return (CLASS_SKILLS[classId] as readonly string[]).includes(skill);
}

/** 清洗存档里的技能等级：只保留本职业技能、合法等级与不超过总点数的投入。 */
export function readSkillRanks(value: unknown, classId: CharacterClass, level: number): SkillRanks {
  const out: Partial<Record<SkillId, number>> = {};
  if (!value || typeof value !== 'object') return out;
  let remaining = skillPointsForLevel(level);
  for (const skill of CLASS_SKILLS[classId]) {
    const raw = (value as Record<string, unknown>)[skill];
    if (!Number.isSafeInteger(raw)) continue;
    if (SKILLS[skill].level > level) continue;
    const rank = Math.max(1, Math.min(SKILL_MAX_RANK, raw as number));
    const cost = rank - 1;
    if (cost > remaining) continue;
    remaining -= cost;
    if (rank > 1) out[skill] = rank;
  }
  return out;
}

export function skillRankOf(ranks: SkillRanks, skill: SkillId): number {
  if (skill === 'dodge' || skill === 'jump') return 1;
  return Math.max(1, Math.min(SKILL_MAX_RANK, ranks[skill] ?? 1));
}

export function skillPointsSpent(classId: CharacterClass, ranks: SkillRanks): number {
  let total = 0;
  for (const skill of CLASS_SKILLS[classId]) total += skillRankOf(ranks, skill) - 1;
  return total;
}

export function skillPointsAvailable(classId: CharacterClass, level: number, ranks: SkillRanks): number {
  return Math.max(0, skillPointsForLevel(level) - skillPointsSpent(classId, ranks));
}

/** 规范化草稿或存档加点：只保留本职业技能中 2 级及以上的项。 */
export function normalizeSkillRanks(classId: CharacterClass, ranks: SkillRanks): SkillRanks {
  const out: Partial<Record<SkillId, number>> = {};
  for (const skill of CLASS_SKILLS[classId]) {
    const rank = ranks[skill];
    if (typeof rank === 'number' && Number.isSafeInteger(rank) && rank > 1) out[skill] = Math.min(SKILL_MAX_RANK, rank);
  }
  return out;
}

/** 草稿加点相对已保存加点是否有变化。 */
export function skillPlanChanged(classId: CharacterClass, current: SkillRanks, next: SkillRanks): boolean {
  return CLASS_SKILLS[classId].some(skill => skillRankOf(current, skill) !== skillRankOf(next, skill));
}

/** 新加点是否降低了任一已保存的技能；降低时确认需要一次性重置金币。 */
export function skillPlanLowered(classId: CharacterClass, current: SkillRanks, next: SkillRanks): boolean {
  return CLASS_SKILLS[classId].some(skill => skillRankOf(next, skill) < skillRankOf(current, skill));
}

/** 服务端校验整份技能分配：职业、解锁等级、等级上限、总点数和是否真的有变化。 */
export function skillPlanProblem(classId: CharacterClass, level: number, current: SkillRanks, next: SkillRanks): string | undefined {
  for (const [key, raw] of Object.entries(next)) {
    if (!isSkillId(key) || !isClassSkill(classId, key)) return '技能分配包含无效技能。';
    if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < 1 || raw > SKILL_MAX_RANK) return '技能等级无效。';
    if (raw > 1 && SKILLS[key].level > level) return `${SKILLS[key].name}需要 ${SKILLS[key].level} 级解锁。`;
  }
  if (skillPointsSpent(classId, next) > skillPointsForLevel(level)) return '技能点不足。';
  if (!skillPlanChanged(classId, current, next)) return '技能分配没有变化。';
  return undefined;
}

/** 主动重置技能点的金币费用，随等级递增。 */
export function skillResetCost(level: number): number {
  return 150 + 25 * Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
}

export type SkillErrorReason = 'ammo' | 'reloading' | 'locked' | 'unlearned' | 'cooldown' | 'missingItem' | 'dead' | 'busy' | 'target' | 'weapon' | 'blocked' | 'range' | 'close' | 'obstructed' | 'class' | 'focus' | 'mana' | 'manaFull' | 'moving' | 'combo'
  | 'rage' | 'holy' | 'charge' | 'ultimateLevel' | 'reviveTarget';
export type SkillBusyReason = 'saving' | 'delayed' | 'motion' | 'casting' | 'item' | 'interaction';

export interface CombatMotion {
  skill: 'dodge' | 'repel' | 'jump' | 'backstep' | 'charge' | 'blink';
  from: { x: number; z: number };
  to: { x: number; z: number };
  start: number;
  until: number;
}

/** 两端使用相同的短距离位移曲线，避免服务端技能移动和本地预测相互纠正。 */
export function sampleCombatMotion(motion: CombatMotion, now: number): { x: number; z: number } {
  const t = Math.max(0, Math.min(1, (now - motion.start) / (motion.until - motion.start)));
  return { x: motion.from.x + (motion.to.x - motion.from.x) * t, z: motion.from.z + (motion.to.z - motion.from.z) * t };
}

export function isSkillId(value: unknown): value is SkillId {
  return typeof value === 'string' && SKILL_IDS.some((id) => id === value);
}

export interface ActiveEffect {
  amount?: number;
  id: SkillEffectId;
  until: number;
}

export interface SkillState {
  spellReadyAt?: number;
  cooldowns: Partial<Record<SkillId, number>>;
  effects: ActiveEffect[];
}

export function skillForClass(classId: CharacterClass, skill: SkillId): boolean {
  return skill === 'jump' || skill === 'dodge' || CLASS_SKILLS[classId].some(id => id === skill);
}
