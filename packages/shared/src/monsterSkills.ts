import type { RegularMonsterKind } from './monsters';

/** 玩家与怪物伤害的粗粒度标签，用于弱点与抗性结算。 */
export type DamageTag = 'melee' | 'ranged' | 'fire' | 'frost' | 'arcane' | 'dot';

/** 怪物新状态：与既有控制、流血、破甲并列。 */
export type MonsterStatusId = 'burn' | 'spore' | 'root' | 'vulnerable' | 'curse';

export type MonsterFxId =
  | 'slash' | 'bite' | 'howl' | 'acid' | 'spore' | 'shell' | 'tremor' | 'charge'
  | 'aura' | 'leech' | 'curse' | 'bone' | 'spear' | 'whirl' | 'lava' | 'portal'
  | 'fire' | 'frost' | 'slam' | 'breath' | 'summon' | 'root' | 'roar' | 'sleep';

export type MonsterTelegraphShape = 'circle' | 'cone' | 'line';
export type MonsterSkillUse = 'basic' | 'special' | 'passive' | 'threshold' | 'death';
export type MonsterSkillPassive =
  | 'bloodHunt' | 'colossus' | 'motherMushroom' | 'demonPhase' | 'boneArmor' | 'guiltPhase';

export interface MonsterDotSpec {
  readonly kind: 'burn' | 'spore' | 'bleed';
  readonly durationMs: number;
  /** 每跳伤害 = 怪物普攻 × 本倍率。 */
  readonly tickScale: number;
  readonly maxStacks?: number;
}

export interface MonsterBuffSpec {
  readonly id: string;
  readonly durationMs: number;
  readonly damageMult?: number;
  readonly speedMult?: number;
  readonly attackSpeedMult?: number;
  readonly damageTakenMult?: number;
  readonly controlImmune?: boolean;
  /** 持续时间结束后进入疲劳破绽（用于霸体）。 */
  readonly fatigueMs?: number;
  readonly auraRadius?: number;
  readonly auraKinds?: readonly RegularMonsterKind[];
}

export interface MonsterZoneSpec {
  readonly radius: number;
  readonly durationMs: number;
  readonly tickMs: number;
  readonly damageScale: number;
  readonly slowMs?: number;
  readonly dot?: MonsterDotSpec;
  readonly fx: MonsterFxId;
  readonly at: 'self' | 'target';
}

export interface MonsterSummonSpec {
  readonly kind: RegularMonsterKind;
  readonly count: number;
  readonly hpRatio: number;
  readonly damageRatio: number;
  readonly radius?: number;
  readonly fx?: MonsterFxId;
}

export interface MonsterSkillDef {
  readonly id: string;
  readonly name: string;
  readonly unlockLevel: number;
  readonly description: string;
  readonly use: MonsterSkillUse;
  readonly cooldownMs?: number;
  readonly intervalMs?: number;
  readonly windupMs?: number;
  readonly hits?: number;
  readonly gapMs?: number;
  readonly damageScale?: number;
  readonly damageTag?: DamageTag;
  readonly reach?: number;
  readonly shape?: MonsterTelegraphShape;
  readonly radius?: number;
  readonly range?: number;
  readonly halfAngle?: number;
  readonly width?: number;
  /** 瞬移到目标身后，最远距离。 */
  readonly spawnBehind?: number;
  /** 远程选择目标时允许的最大距离。 */
  readonly targetRange?: number;
  /** 命中后破坏护甲的时长。 */
  readonly armorBreakMs?: number;
  readonly at?: 'self' | 'target';
  readonly lunge?: number;
  readonly stepBack?: number;
  readonly lifesteal?: number;
  readonly slowMs?: number;
  readonly rootMs?: number;
  readonly stunMs?: number;
  readonly dot?: MonsterDotSpec;
  readonly shieldPct?: number;
  readonly healPct?: number;
  readonly summon?: MonsterSummonSpec;
  readonly buff?: MonsterBuffSpec;
  readonly zone?: MonsterZoneSpec;
  readonly debuff?: { readonly kind: 'curse' | 'vulnerable'; readonly durationMs: number };
  readonly interruptible?: boolean;
  readonly hardOnly?: boolean;
  readonly staggerMs?: number;
  readonly interruptSelfPct?: number;
  readonly thresholdHp?: number;
  readonly passive?: MonsterSkillPassive;
  readonly heavy?: boolean;
  readonly fx: MonsterFxId;
  readonly damagePct?: number;
}

/** 每个物种 1/5/10/15/20/25/30 级各解锁一项技能或被动。 */
export const MONSTER_SKILLS: Readonly<Record<RegularMonsterKind, readonly MonsterSkillDef[]>> = {
  wolf: [
    { id: 'wolf_bite', name: '撕咬', unlockLevel: 1, description: '近身撕咬，节奏轻快。', use: 'basic',
      intervalMs: 1350, damageScale: 1, fx: 'bite' },
    { id: 'wolf_double', name: '双连扑', unlockLevel: 5, description: '连续两口快咬。', use: 'basic',
      intervalMs: 1300, hits: 2, gapMs: 350, damageScale: .45, fx: 'bite' },
    { id: 'wolf_leap', name: '跃袭', unlockLevel: 10, description: '蓄力跃向目标，命中附加流血；可打断。', use: 'special',
      cooldownMs: 9000, windupMs: 400, damageScale: 1.4, range: 2.5, lunge: 2.5,
      dot: { kind: 'bleed', durationMs: 4000, tickScale: .18 }, interruptible: true, staggerMs: 1800, fx: 'slash' },
    { id: 'wolf_howl', name: '狼嚎', unlockLevel: 15, description: '蓄力嚎叫强化自身与附近狼群；可打断。', use: 'special',
      cooldownMs: 16000, windupMs: 1000,
      buff: { id: 'howl', durationMs: 6000, damageMult: 1.15, speedMult: 1.3, attackSpeedMult: .85, auraRadius: 8, auraKinds: ['wolf'] },
      interruptible: true, staggerMs: 2000, fx: 'howl' },
    { id: 'wolf_bloodhunt', name: '血腥追猎', unlockLevel: 20, description: '目标生命低于四成时移速提高，擅长追杀。', use: 'passive',
      passive: 'bloodHunt', fx: 'aura' },
    { id: 'wolf_shadowstep', name: '影步', unlockLevel: 25, description: '闪到目标身后并让下一击更痛；可打断。', use: 'special',
      cooldownMs: 14000, windupMs: 500, damageScale: .4, spawnBehind: 2.2, debuff: { kind: 'vulnerable', durationMs: 2000 },
      interruptible: true, staggerMs: 1800, fx: 'slash' } as MonsterSkillDef,
    { id: 'wolf_alpha', name: '头狼', unlockLevel: 30, description: '生命低于三成时狂怒并召来两只幼狼。', use: 'threshold',
      thresholdHp: .3, buff: { id: 'alpha', durationMs: 12000, damageMult: 1.25, speedMult: 1.15 },
      summon: { kind: 'wolf', count: 2, hpRatio: .5, damageRatio: .5 }, fx: 'howl' },
  ],
  slime: [
    { id: 'slime_slap', name: '黏糊拍击', unlockLevel: 1, description: '拍击并减速目标。', use: 'basic',
      intervalMs: 1500, damageScale: 1, slowMs: 1200, fx: 'acid' },
    { id: 'slime_spit', name: '黏液喷射', unlockLevel: 5, description: '前方扇形喷出黏液，减速并造成伤害；可打断。', use: 'special',
      cooldownMs: 8000, windupMs: 400, damageScale: .8, shape: 'cone', range: 5, halfAngle: Math.PI / 4, slowMs: 2000,
      interruptible: true, staggerMs: 1600, fx: 'acid' },
    { id: 'slime_shell', name: '黏液护壳', unlockLevel: 10, description: '蓄力获得护壳，护壳存在时减速自己；可打断。', use: 'special',
      cooldownMs: 14000, windupMs: 700, shieldPct: .15,
      buff: { id: 'shell', durationMs: 6000, speedMult: .8 }, interruptible: true, staggerMs: 1800, fx: 'shell' },
    { id: 'slime_corrode', name: '酸液腐蚀', unlockLevel: 15, description: '命中附加孢子毒，持续掉血。', use: 'special',
      cooldownMs: 9000, windupMs: 300, damageScale: 1.1,
      dot: { kind: 'spore', durationMs: 4000, tickScale: .16, maxStacks: 2 }, interruptible: true, staggerMs: 1500, fx: 'acid' },
    { id: 'slime_split', name: '分裂', unlockLevel: 20, description: '首次低于五成生命时分裂出两只小软泥。', use: 'threshold',
      thresholdHp: .5, summon: { kind: 'slime', count: 2, hpRatio: .35, damageRatio: .4 }, fx: 'acid' },
    { id: 'slime_mire', name: '沼泽泥潭', unlockLevel: 25, description: '在目标脚下留下减速泥潭；可打断。', use: 'special',
      cooldownMs: 12000, windupMs: 600, damageScale: .35,
      zone: { radius: 2.5, durationMs: 4000, tickMs: 1000, damageScale: .35, slowMs: 800, fx: 'acid', at: 'target' },
      interruptible: true, staggerMs: 1800, fx: 'acid' },
    { id: 'slime_colossus', name: '黏液巨像', unlockLevel: 30, description: '体型更大，生命与护盾提高，分裂体更强。', use: 'passive',
      passive: 'colossus', fx: 'shell' },
  ],
  mushroom: [
    { id: 'mush_spit', name: '孢子喷吐', unlockLevel: 1, description: '隔着两米多连喷孢子。', use: 'basic',
      intervalMs: 1300, hits: 2, gapMs: 400, damageScale: .45, reach: 2.5, fx: 'spore' },
    { id: 'mush_cloud', name: '孢子云', unlockLevel: 5, description: '目标位置炸出孢子云，减速并伤害；可打断。', use: 'special',
      cooldownMs: 7000, windupMs: 400, damageScale: .95, reach: 2.5, shape: 'circle', radius: 2.6, at: 'target',
      slowMs: 1800, interruptible: true, staggerMs: 1600, fx: 'spore' },
    { id: 'mush_toxin', name: '毒孢', unlockLevel: 10, description: '命中附加可叠两层的孢子毒。', use: 'basic',
      intervalMs: 1500, damageScale: .9, reach: 2.5, dot: { kind: 'spore', durationMs: 5000, tickScale: .14, maxStacks: 2 }, fx: 'spore' },
    { id: 'mush_mine', name: '孢子地雷', unlockLevel: 15, description: '在目标附近留下持续八秒的孢子囊；可打断。', use: 'special',
      cooldownMs: 10000, windupMs: 300, targetRange: 4,
      zone: { radius: 2.5, durationMs: 8000, tickMs: 1000, damageScale: .4, slowMs: 1000, fx: 'spore', at: 'target' },
      interruptible: true, staggerMs: 1500, fx: 'spore' } as MonsterSkillDef,
    { id: 'mush_summon', name: '菇群滋生', unlockLevel: 20, description: '蓄力召来两只小菇怪；可打断。', use: 'special',
      cooldownMs: 16000, windupMs: 1200, summon: { kind: 'mushroom', count: 2, hpRatio: .4, damageRatio: .45 },
      interruptible: true, staggerMs: 2000, fx: 'summon' },
    { id: 'mush_root', name: '菌丝束缚', unlockLevel: 25, description: '菌丝缠住附近目标并定身；可打断。', use: 'special',
      cooldownMs: 12000, windupMs: 600, damageScale: .6, shape: 'circle', radius: 3, at: 'self', rootMs: 1200,
      interruptible: true, staggerMs: 2000, fx: 'root' },
    { id: 'mush_mother', name: '母菇', unlockLevel: 30, description: '受到伤害降低，召唤物死亡时回复自身生命。', use: 'passive',
      passive: 'motherMushroom', fx: 'spore' },
  ],
  bull: [
    { id: 'bull_gore', name: '顶撞', unlockLevel: 1, description: '低头蓄力重撞目标。', use: 'basic',
      intervalMs: 1800, windupMs: 400, damageScale: 1.25, reach: 1, lunge: 2, heavy: true, fx: 'tremor' },
    { id: 'bull_charge', name: '冲锋', unlockLevel: 5, description: '直线冲锋撞晕目标；可打断。', use: 'special',
      cooldownMs: 9000, windupMs: 500, damageScale: 1.4, lunge: 3, stunMs: 800, interruptible: true, staggerMs: 1600, fx: 'charge' },
    { id: 'bull_quake', name: '震地', unlockLevel: 10, description: '踏地震伤周围并减速；可打断。', use: 'special',
      cooldownMs: 11000, windupMs: 500, damageScale: 1.15, shape: 'circle', radius: 2.5, at: 'self', slowMs: 1500,
      interruptible: true, staggerMs: 1600, fx: 'tremor' },
    { id: 'bull_trample', name: '蛮力践踏', unlockLevel: 15, description: '大范围践踏并留下破绽；可打断。', use: 'special',
      cooldownMs: 14000, windupMs: 700, damageScale: 1.4, shape: 'circle', radius: 3, at: 'self',
      debuff: { kind: 'vulnerable', durationMs: 2000 }, interruptible: true, staggerMs: 2200, fx: 'slam' },
    { id: 'bull_guard', name: '铁角护体', unlockLevel: 20, description: '蓄力进入霸体减伤，结束后疲劳；硬控可打断。', use: 'special',
      cooldownMs: 18000, windupMs: 1000, hardOnly: true,
      buff: { id: 'ironGuard', durationMs: 3000, damageTakenMult: .8, controlImmune: true, fatigueMs: 1500 },
      interruptible: true, staggerMs: 2000, fx: 'aura' },
    { id: 'bull_combo', name: '连环冲撞', unlockLevel: 25, description: '连续两次冲撞；可打断。', use: 'special',
      cooldownMs: 18000, windupMs: 500, damageScale: .9, hits: 2, gapMs: 600, lunge: 3,
      interruptible: true, staggerMs: 1800, fx: 'charge' },
    { id: 'bull_lord', name: '荒原领主', unlockLevel: 30, description: '生命低于三成半时狂怒，攻击与移速提高。', use: 'threshold',
      thresholdHp: .35, buff: { id: 'lord', durationMs: 12000, damageMult: 1.25, speedMult: 1.15 }, fx: 'tremor' },
  ],
  ghost: [
    { id: 'ghost_claw', name: '抓挠', unlockLevel: 1, description: '快速的幽影抓挠。', use: 'basic',
      intervalMs: 1350, damageScale: .9, fx: 'slash' },
    { id: 'ghost_drain', name: '生命虹吸', unlockLevel: 5, description: '前摇后重击并吸取生命。', use: 'basic',
      intervalMs: 1900, windupMs: 650, damageScale: 1.27, lifesteal: .35, heavy: true, fx: 'leech' },
    { id: 'ghost_wail', name: '哀嚎', unlockLevel: 10, description: '范围哀嚎减速并伤害；可打断。', use: 'special',
      cooldownMs: 10000, windupMs: 500, damageScale: .6, shape: 'circle', radius: 5, at: 'self', slowMs: 3000,
      interruptible: true, staggerMs: 1600, fx: 'howl' },
    { id: 'ghost_clone', name: '幽影分身', unlockLevel: 15, description: '首次低于六成生命时生成一个幽影分身。', use: 'threshold',
      thresholdHp: .6, summon: { kind: 'ghost', count: 1, hpRatio: .3, damageRatio: .4 }, fx: 'summon' },
    { id: 'ghost_curse', name: '怨念诅咒', unlockLevel: 20, description: '诅咒目标，使其受到伤害提高；可打断。', use: 'special',
      cooldownMs: 12000, windupMs: 500, damageScale: .9, debuff: { kind: 'curse', durationMs: 6000 },
      interruptible: true, staggerMs: 1800, fx: 'curse' },
    { id: 'ghost_phase', name: '相位', unlockLevel: 25, description: '短暂减伤并闪现到目标身后；可打断。', use: 'special',
      cooldownMs: 14000, windupMs: 500, damageScale: .6, spawnBehind: 2.2,
      buff: { id: 'phase', durationMs: 1500, damageTakenMult: .2 }, interruptible: true, staggerMs: 1800, fx: 'portal' } as MonsterSkillDef,
    { id: 'ghost_siphon', name: '灵魂虹吸', unlockLevel: 30, description: '蓄力两秒吸取大量生命；打断会反噬自身。', use: 'special',
      cooldownMs: 16000, windupMs: 2000, damageScale: 2.2, lifesteal: 1,
      interruptible: true, staggerMs: 2000, interruptSelfPct: .1, fx: 'leech' },
  ],
  skullGhost: [
    { id: 'skull_claw', name: '三连爪', unlockLevel: 1, description: '连续三段爪击。', use: 'basic',
      intervalMs: 1600, hits: 3, gapMs: 400, damageScale: .32, fx: 'slash' },
    { id: 'skull_sweep', name: '横扫骨刃', unlockLevel: 5, description: '横扫周围所有目标。', use: 'basic',
      intervalMs: 1800, windupMs: 450, damageScale: 1.31, shape: 'circle', radius: 2.2, at: 'self', heavy: true, fx: 'bone' },
    { id: 'skull_spear', name: '骨矛投掷', unlockLevel: 10, description: '向前方直线投出骨矛；可打断。', use: 'special',
      cooldownMs: 8000, windupMs: 500, damageScale: 1.3, shape: 'line', range: 8, width: 1.2,
      interruptible: true, staggerMs: 1600, fx: 'spear' },
    { id: 'skull_shield', name: '骨盾', unlockLevel: 15, description: '获得骨盾吸收伤害；可打断。', use: 'special',
      cooldownMs: 12000, windupMs: 500, shieldPct: .2, interruptible: true, staggerMs: 1800, fx: 'shell' },
    { id: 'skull_summon', name: '召唤骸骨兵', unlockLevel: 20, description: '蓄力召来骸骨兵；可打断。', use: 'special',
      cooldownMs: 16000, windupMs: 1000, summon: { kind: 'skullGhost', count: 1, hpRatio: .4, damageRatio: .45 },
      interruptible: true, staggerMs: 2000, fx: 'summon' },
    { id: 'skull_whirl', name: '旋风骨刃', unlockLevel: 25, description: '蓄力旋转骨刃造成三段范围伤害；可打断。', use: 'special',
      cooldownMs: 14000, windupMs: 1500, hits: 3, gapMs: 500, damageScale: .45, shape: 'circle', radius: 2.5, at: 'self',
      interruptible: true, staggerMs: 2000, fx: 'whirl' },
    { id: 'skull_remains', name: '骸骨领主', unlockLevel: 30, description: '死亡后留下持续四秒的骨刺区域。', use: 'death',
      zone: { radius: 2.2, durationMs: 4000, tickMs: 1000, damageScale: .4, fx: 'bone', at: 'self' }, fx: 'bone' },
  ],
  demon: [
    { id: 'demon_combo', name: '裂隙二连', unlockLevel: 1, description: '两段裂隙连击。', use: 'basic',
      intervalMs: 1300, hits: 2, gapMs: 450, damageScale: .45, fx: 'slash' },
    { id: 'demon_slam', name: '裂地重击', unlockLevel: 5, description: '蓄力砸地波及周围；可打断。', use: 'special',
      cooldownMs: 9000, windupMs: 600, damageScale: 1.43, shape: 'circle', radius: 2.6, at: 'self',
      interruptible: true, staggerMs: 1800, fx: 'lava' },
    { id: 'demon_eruption', name: '熔火喷发', unlockLevel: 10, description: '目标脚下喷发并留下灼烧地面；可打断。', use: 'special',
      cooldownMs: 11000, windupMs: 900, damageScale: .5,
      zone: { radius: 2.5, durationMs: 3000, tickMs: 1000, damageScale: .5, fx: 'lava', at: 'target' },
      dot: { kind: 'burn', durationMs: 3000, tickScale: .14 }, interruptible: true, staggerMs: 1800, fx: 'lava' },
    { id: 'demon_burn', name: '灼烧诅咒', unlockLevel: 15, description: '命中附加灼烧持续伤害；可打断。', use: 'special',
      cooldownMs: 10000, windupMs: 400, damageScale: 1.0,
      dot: { kind: 'burn', durationMs: 5000, tickScale: .16 }, interruptible: true, staggerMs: 1600, fx: 'fire' },
    { id: 'demon_gate', name: '裂隙之门', unlockLevel: 20, description: '蓄力召来两只小恶魔；可打断。', use: 'special',
      cooldownMs: 17000, windupMs: 1200, summon: { kind: 'demon', count: 2, hpRatio: .3, damageRatio: .4 },
      interruptible: true, staggerMs: 2000, fx: 'portal' },
    { id: 'demon_charge', name: '深渊冲撞', unlockLevel: 25, description: '直线冲撞并破坏护甲；可打断。', use: 'special',
      cooldownMs: 15000, windupMs: 600, damageScale: 1.5, lunge: 4, armorBreakMs: 4000,
      interruptible: true, staggerMs: 1800, fx: 'charge' } as MonsterSkillDef,
    { id: 'demon_phase', name: '裂隙领主', unlockLevel: 30, description: '生命低于四成时进入第二阶段，伤害与速度提高。', use: 'threshold',
      thresholdHp: .4, buff: { id: 'riftLord', durationMs: 15000, damageMult: 1.15, speedMult: 1.1, attackSpeedMult: .85 }, fx: 'lava' },
  ],
};

export function unlockedMonsterSkills(kind: RegularMonsterKind, level: number): readonly MonsterSkillDef[] {
  return MONSTER_SKILLS[kind].filter(skill => level >= skill.unlockLevel);
}

/** 精英词缀：改变玩法的优点同时自带可针对的缺点。 */
export type MonsterAffixId = 'berserk' | 'armored' | 'swift' | 'elemental' | 'shielded' | 'summoner' | 'thorns' | 'vampiric';
export const MONSTER_AFFIXES: Readonly<Record<MonsterAffixId, {
  readonly name: string;
  readonly description: string;
  readonly strengths: readonly string[];
  readonly weaknesses: readonly string[];
  readonly resist?: Partial<Record<DamageTag, number>>;
  readonly hpMult?: number;
  readonly damageMult?: number;
  readonly speedMult?: number;
  readonly controlResist?: number;
}>> = {
  berserk: { name: '狂暴', description: '生命低于三成时进入狂怒，伤害与攻速提高。', strengths: ['低血狂怒'], weaknesses: ['狂怒前摇可打断', '寒霜易伤'],
    resist: { frost: .2 }, hpMult: 1.05, damageMult: 1.1 },
  armored: { name: '铁甲', description: '物理减伤明显，行动较慢。', strengths: ['物理减伤'], weaknesses: ['火焰易伤', '持续伤害易伤', '移速降低'],
    resist: { melee: -.3, ranged: -.2, fire: .25, dot: .2 }, speedMult: .85 },
  swift: { name: '迅捷', description: '移速与出手更快，但生命较低。', strengths: ['高速高攻速'], weaknesses: ['生命较低', '寒霜易伤'],
    resist: { frost: .4 }, hpMult: .85, speedMult: 1.2, controlResist: -.3 },
  elemental: { name: '元素', description: '攻击附带灼烧，畏惧寒霜。', strengths: ['灼烧伤害'], weaknesses: ['寒霜易伤'],
    resist: { fire: -.4, frost: .3 }, damageMult: 1.1 },
  shielded: { name: '护盾', description: '周期获得护盾。', strengths: ['周期护盾'], weaknesses: ['破盾后防御降低'] },
  summoner: { name: '召唤', description: '战斗一段时间后召来小怪。', strengths: ['持续召唤'], weaknesses: ['火焰易伤', '本体较弱'],
    resist: { fire: .2 }, hpMult: .9 },
  thorns: { name: '反伤', description: '近战攻击会反弹伤害。', strengths: ['近战反伤'], weaknesses: ['生命较低', '远程与法术不触发'],
    hpMult: .85 },
  vampiric: { name: '吸血', description: '命中时吸取生命。', strengths: ['吸血续航'], weaknesses: ['火焰易伤'] },
};
