import type { ItemId } from './items';
import { BEIJING_OFFSET_MS } from './festival';
import { lunarNewYearEntry } from './lunar';

/**
 * 春节限时活动「年兽闹春」的共享规则：农历换算后的三阶段时间轴、
 * 年兽场次与数值、庙会灯谜/福灯/舞狮/红包灯笼、年货商店与角色存档。
 * 服务端与客户端只从这里读取规则，不在任何一端另写一份数值。
 */

export const SPRING_EVENT_NAME = '年兽闹春';
export const SPRING_EVENT_ID = 'spring2027';
export const SPRING_BEIJING_OFFSET_MS = BEIJING_OFFSET_MS;
export const DAY_MS = 86_400_000;

export type SpringPhase = 'warmup' | 'climax' | 'ending';
export const SPRING_PHASE_NAMES: Record<SpringPhase, string> = {
  warmup: '备年',
  climax: '驱年',
  ending: '元宵',
};
export const SPRING_PHASE_TITLES: Record<SpringPhase, string> = {
  warmup: '前期预热 · 备年',
  climax: '中期高潮 · 驱年',
  ending: '后期结尾 · 元宵',
};

export interface SpringFestivalWindowInfo {
  /** 农历新年对应的公历年份（如 2027）。 */
  year: number;
  cny: string;
  warmup: string;
  eve: string;
  lantern: string;
  start: number;
  end: number;
  phase: SpringPhase;
  phaseStart: number;
  phaseEnd: number;
}

function parseDateKey(date: string): { y: number; m: number; d: number } {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return { y, m, d };
}

/** 北京时间某日 00:00 的 UTC 毫秒。 */
export function springBeijingDayStart(date: string): number {
  const { y, m, d } = parseDateKey(date);
  return Date.UTC(y, m - 1, d) - BEIJING_OFFSET_MS;
}

export function addDateDays(date: string, days: number): string {
  const { y, m, d } = parseDateKey(date);
  return new Date(Date.UTC(y, m - 1, d) + days * DAY_MS).toISOString().slice(0, 10);
}

export function dayNumber(date: string): number {
  const { y, m, d } = parseDateKey(date);
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function springBeijingDate(now = Date.now()): string {
  const date = new Date((Number.isFinite(now) ? now : Date.now()) + BEIJING_OFFSET_MS);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

interface SpringYearDefinition {
  year: number;
  cny: string;
  warmup: string;
  eve: string;
  lantern: string;
  start: number;
  end: number;
  climaxStart: number;
  endingStart: number;
}

function springYearDefinition(year: number): SpringYearDefinition | null {
  const entry = lunarNewYearEntry(year);
  if (!entry) return null;
  const eve = addDateDays(entry.cny, -1);
  const lantern = addDateDays(entry.cny, 14);
  return {
    year,
    cny: entry.cny,
    warmup: entry.warmup,
    eve,
    lantern,
    start: springBeijingDayStart(entry.warmup),
    climaxStart: springBeijingDayStart(eve),
    endingStart: springBeijingDayStart(addDateDays(entry.cny, 6)),
    end: springBeijingDayStart(addDateDays(lantern, 1)),
  };
}

/** 返回包含 now 的活动窗口与当前阶段；不在任何已配置春节窗口内返回 null。 */
export function springFestivalAt(now = Date.now()): SpringFestivalWindowInfo | null {
  if (!Number.isFinite(now)) return null;
  for (let year = 2025; year <= 2040; year++) {
    const def = springYearDefinition(year);
    if (!def || now < def.start || now >= def.end) continue;
    const phase: SpringPhase = now < def.climaxStart ? 'warmup' : now < def.endingStart ? 'climax' : 'ending';
    const phaseStart = phase === 'warmup' ? def.start : phase === 'climax' ? def.climaxStart : def.endingStart;
    const phaseEnd = phase === 'warmup' ? def.climaxStart : phase === 'climax' ? def.endingStart : def.end;
    return { ...def, phase, phaseStart, phaseEnd };
  }
  return null;
}

/** 指定农历年（正月初一所在的公历年份）的活动窗口；没有配置时返回 null。 */
export function springFestivalWindow(year: number): SpringFestivalWindowInfo | null {
  const def = springYearDefinition(year);
  if (!def) return null;
  return { ...def, phase: 'warmup', phaseStart: def.start, phaseEnd: def.climaxStart };
}

export function springFestivalActive(now = Date.now()): boolean {
  return springFestivalAt(now) !== null;
}

export function springFestivalEndsAt(now = Date.now()): number | null {
  return springFestivalAt(now)?.end ?? null;
}

// ---------- 年兽场次与机制 ----------

export type SpringNianModifierId = 'greedy' | 'manySu' | 'thickHide';
export type SpringNianSessionKind = 'normal' | 'eve' | 'lantern';

export interface SpringNianModifierDef {
  id: SpringNianModifierId;
  name: string;
  desc: string;
}

export const SPRING_NIAN_MODIFIERS: Readonly<Record<SpringNianModifierId, SpringNianModifierDef>> = {
  greedy: { id: 'greedy', name: '贪食', desc: '吞福间隔缩短 25%，吞福后会吐出福袋；打断吞福贡献 +50%，抢回福袋可补爆竹与贡献。' },
  manySu: { id: 'manySu', name: '多祟', desc: '每波祟多 1 只并混入抢灯更快的盗火祟；击杀祟贡献 +50%。' },
  thickHide: { id: 'thickHide', name: '厚皮', desc: '护盾提高 25%，破气贡献 +50%，破盾后年兽硬直延长 50%。' },
};
export const SPRING_NIAN_MODIFIER_ORDER: readonly SpringNianModifierId[] = ['greedy', 'manySu', 'thickHide'];

export interface SpringNianSession {
  date: string;
  kind: SpringNianSessionKind;
  start: number;
  end: number;
  modifier: SpringNianModifierId | null;
}

function nianSessionOnDate(info: SpringFestivalWindowInfo, date: string): SpringNianSession | null {
  const dayStart = springBeijingDayStart(date);
  if (date === info.eve) {
    return { date, kind: 'eve', start: dayStart + 23.5 * 3_600_000, end: dayStart + 23.75 * 3_600_000, modifier: null };
  }
  if (date === info.lantern) {
    return { date, kind: 'lantern', start: dayStart + 21.25 * 3_600_000, end: dayStart + 21.45 * 3_600_000, modifier: null };
  }
  const modifier = SPRING_NIAN_MODIFIER_ORDER[dayNumber(date) % SPRING_NIAN_MODIFIER_ORDER.length] ?? null;
  return { date, kind: 'normal', start: dayStart + 21.25 * 3_600_000, end: dayStart + 21.45 * 3_600_000, modifier };
}

/** 活动期间的所有自然日（庙会、舞狮与红包灯笼使用）。 */
function festivalDates(info: SpringFestivalWindowInfo): string[] {
  const dates: string[] = [];
  let date = info.warmup;
  while (date !== addDateDays(info.lantern, 1)) {
    dates.push(date);
    date = addDateDays(date, 1);
  }
  return dates;
}

/** 年兽场次从除夕高潮阶段开始；预热期只开放庙会与年兽预告。 */
function nianSessionDates(info: SpringFestivalWindowInfo): string[] {
  return festivalDates(info).filter((date) => date >= info.eve);
}

export function activeSpringNianSession(now = Date.now()): SpringNianSession | null {
  const info = springFestivalAt(now);
  if (!info) return null;
  if (info.phase === 'warmup') return null;
  const session = nianSessionOnDate(info, springBeijingDate(now));
  return session && now >= session.start && now < session.end ? session : null;
}

export function nextSpringNianSession(now = Date.now()): SpringNianSession | null {
  const info = springFestivalAt(now);
  if (!info) return null;
  for (const date of nianSessionDates(info)) {
    const session = nianSessionOnDate(info, date);
    if (session && session.start > now && session.start < info.end) return session;
  }
  return null;
}

/** 年兽场地：迎炬门外、南一桥北侧空地。 */
export const SPRING_ARENA = {
  center: { x: 342, z: 428 },
  radius: 26,
  spawnRadius: 20,
  /** 四盏长明灯相对场心的位置。 */
  lanternOffsets: [
    [-10, -8], [10, -8], [-10, 8], [10, 8],
  ] as const,
  /** 两根可引诱年兽撞晕的铜柱。 */
  pillarOffsets: [[-16, 0], [16, 0]] as const,
  lanternLitRadius: 4.5,
  wickPickupRadius: 2.2,
} as const;

export const SPRING_LANTERNS = SPRING_ARENA.lanternOffsets.map(([dx, dz], index) => ({
  index,
  x: SPRING_ARENA.center.x + dx,
  z: SPRING_ARENA.center.z + dz,
}));

export const SPRING_PILLARS = SPRING_ARENA.pillarOffsets.map(([dx, dz], index) => ({
  index,
  x: SPRING_ARENA.center.x + dx,
  z: SPRING_ARENA.center.z + dz,
}));

export const SPRING_NIAN = {
  name: '年兽',
  level: 25,
  maxHp: 120_000,
  /** 三个阶段护盾上限。 */
  shields: [80, 100, 120] as const,
  attackDamage: 34,
  attackIntervalMs: 1_600,
  moveSpeed: 3.2,
  combatRadius: 2.4,
  /** 未破盾时的承伤比例。 */
  shieldDamageFactor: 0.3,
  staggerMs: 15_000,
  staggerDamageFactor: 1.25,
  swallowFirstMs: 20_000,
  swallowIntervalMs: 28_000,
  swallowIntervalP3Ms: 22_000,
  swallowCastMs: 3_000,
  swallowHealRatio: 0.08,
  swallowKnockback: 5,
  groundFirstMs: 8_000,
  groundIntervalMs: 18_000,
  groundRadius: 3,
  groundDamage: 55,
  groundTelegraphMs: 1_200,
  groundTargets: 3,
  chargeFirstMs: 20_000,
  chargeIntervalMs: 28_000,
  chargeDamage: 80,
  chargeTelegraphMs: 1_200,
  chargeRange: 16,
  chargeHalfWidth: 2,
  pillarStunMs: 4_000,
  pillarShieldLoss: 30,
  pillarHpLoss: 2_000,
  escapeThreshold: 0.1,
  escapeMs: 20_000,
  escapeSlowMs: 2_000,
  escapeSlowFactor: 0.65,
  escapePulseDamage: 45,
  truceRadius: 30,
  truceAfterMs: 30_000,
  arenaVisibleRadius: 80,
  /** 进入场地后允许开始/恢复爆竹充能的范围。 */
  fieldRadius: 40,
  /** 按场地附近参与人数缩放生命与护盾：1–4 人 60%，5–12 人 100%，13 人以上 130%。 */
  scaleSmallMax: 4,
  scaleSmallFactor: 0.6,
  scaleNormalMax: 12,
  scaleLargeFactor: 1.3,
  /** 三阶段生命门槛；对应阶段护盾未破时生命不会低于该比例。 */
  phaseGates: [0.7, 0.4, 0.1] as const,
  /** 单次受击伤害上限（最大生命比例），防止高爆发一跳跨过阶段机制。 */
  maxHitRatio: 0.04,
  /** 厚皮特性下破盾硬直倍率。 */
  thickHideStaggerFactor: 1.5,
  /** 元宵收官场残血后开启灯阵、等待四灯全亮的时限。 */
  lanternFinaleMs: 30_000,
  /** 贪食特性吞福后吐出的福袋存在时间。 */
  bagLifetimeMs: 20_000,
  bagPickupRadius: 2.4,
  /** 每次重新评估附近参与人数的最小间隔。 */
  scaleIntervalMs: 5_000,
} as const;

/** 按年兽场地附近参与人数取缩放倍率。 */
export function springNianScaleFactor(participants: number): number {
  if (participants <= SPRING_NIAN.scaleSmallMax) return SPRING_NIAN.scaleSmallFactor;
  if (participants <= SPRING_NIAN.scaleNormalMax) return 1;
  return SPRING_NIAN.scaleLargeFactor;
}

export const SPRING_CRACKER = {
  maxCharges: 3,
  rechargeMs: 5_000,
  range: 10,
  shieldBreak: 12,
  suDamage: 300,
} as const;

export const SPRING_SU = {
  name: '祟',
  level: 25,
  maxHp: 700,
  attackDamage: 18,
  attackIntervalMs: 1_500,
  speed: 4.8,
  stealMs: 1_500,
  fleeTimeoutMs: 15_000,
  wickReturnMs: 8_000,
  maxAlive: 8,
  phase2Wave: 3,
  phase3Wave: 4,
  phase2WaveIntervalMs: 35_000,
  phase3WaveIntervalMs: 30_000,
} as const;

export const SPRING_TRUCE_TEXT = '年兽在场，此间暂息干戈。';

// ---------- 贡献与奖励 ----------

export const SPRING_CONTRIBUTION = {
  damage: 1,
  shieldBreakPoint: 25,
  swallowInterrupt: 200,
  suKill: 200,
  wickPickup: 50,
  relightLantern: 250,
  takenFactor: 0.5,
  takenCap: Math.round(SPRING_NIAN.maxHp * 0.05),
  /** 把年兽引到铜柱上的贡献。 */
  pillarLure: 300,
  /** 抢回贪食福袋的贡献。 */
  bagPickup: 150,
  /** 四盏长明灯同时亮起的额外贡献（带冷却，防止反复刷取）。 */
  allLanternsBonus: 150,
  allLanternsCooldownMs: 30_000,
  /** 连续打断两次吞福的额外贡献。 */
  consecutiveInterruptBonus: 150,
  threshold: 600,
  windowMs: 60_000,
} as const;

export const SPRING_NIAN_REWARDS = {
  success: { currency: 80, gold: 60, xp: 120 },
  escape: { currency: 48, gold: 60, xp: 120 },
  greatVictoryBonus: 20,
  top: { count: 3, currency: 40, refinedIron: 2 },
  /** 至少两名达标队员组队驱年的额外年货。 */
  partyBonus: 20,
  /** 驱年大捷且未承伤年兽伤害的额外年货。 */
  noDamageBonus: 10,
  /** 元宵收官场成功击退的额外年货。 */
  lanternBonus: 20,
  buffMinutes: 30,
} as const;

// ---------- 增益与年代币 ----------

export const SPRING_NEW_YEAR_GIFT_WINDOW_MS = 60_000;

export const SPRING_BUFF = {
  id: 'springBlessing' as const,
  name: '新春纳福',
  desc: '最大生命 +15、对怪物伤害 +1%',
  maxHp: 15,
  monsterDamagePct: 0.01,
  durationMs: 30 * 60_000,
  keepDurationMs: 60 * 60_000,
} as const;

export const SPRING_CURRENCY_NAME = '年货';

// ---------- 灯谜 ----------

export interface SpringRiddle {
  id: string;
  question: string;
  options: readonly [string, string, string];
  /** 正确答案在 options 中的下标。 */
  answer: 0 | 1 | 2;
}

/** 春节题池（预热与高潮使用），每天 3 题，按日期顺序轮换。 */
export const SPRING_RIDDLES: readonly SpringRiddle[] = [
  { id: 's01', question: '除夕守岁不睡觉，打一习俗。', options: ['守岁', '踏青', '祭月'], answer: 0 },
  { id: 's02', question: '倒贴福字为哪般？', options: ['省纸', '福到了', '防风吹'], answer: 1 },
  { id: 's03', question: '爆竹声中一岁除，下一句是？', options: ['春风送暖入屠苏', '总把新桃换旧符', '千门万户曈曈日'], answer: 0 },
  { id: 's04', question: '春节贴的红色长方形纸叫？', options: ['窗花', '春联', '年画'], answer: 1 },
  { id: 's05', question: '年兽最怕什么？', options: ['红色、火光和巨响', '冷水', '青草'], answer: 0 },
  { id: 's06', question: '正月十五是什么节？', options: ['龙抬头', '元宵节', '寒食节'], answer: 1 },
  { id: 's07', question: '年夜饭常吃鱼，寓意是？', options: ['年年有余', '年年有鱼干', '鱼跃龙门'], answer: 0 },
  { id: 's08', question: '压岁钱最初是用来做什么的？', options: ['买糖葫芦', '压祟驱邪', '交学费'], answer: 1 },
  { id: 's09', question: '“小年”北方通常在腊月哪一天？', options: ['廿三', '廿五', '三十'], answer: 0 },
  { id: 's10', question: '舞狮采青时，“青”通常指？', options: ['青草', '生菜等青绿吉祥物', '青色绸带'], answer: 1 },
  { id: 's11', question: '春节前大扫除又叫？', options: ['扫尘', '扫雪', '扫地出门'], answer: 0 },
  { id: 's12', question: '十二生肖中，排在第一的是？', options: ['牛', '鼠', '龙'], answer: 1 },
  { id: 's13', question: '“福”字一般贴在什么地方？', options: ['门或墙上', '鞋底', '水井盖'], answer: 0 },
  { id: 's14', question: '守岁到零点后说的第一句吉利话常是？', options: ['新年好', '晚安', '辛苦了'], answer: 0 },
  { id: 's15', question: '年糕的“糕”谐音什么？', options: ['高', '告', '好'], answer: 0 },
  { id: 's16', question: '饺子形似什么？', options: ['元宝', '铜钱', '灯笼'], answer: 0 },
  { id: 's17', question: '正月里走亲访友通常叫？', options: ['串门拜年', '踏春', '赶集'], answer: 0 },
  { id: 's18', question: '以下哪项是春节传统装饰？', options: ['窗花', '风铃草', '仙人掌'], answer: 0 },
  { id: 's19', question: '“岁岁平安”常和什么联系在一起？', options: ['打碎器物后说句吉利话', '放风筝', '吃粽子'], answer: 0 },
  { id: 's20', question: '门神通常会贴在哪里？', options: ['大门两侧', '床头', '灶台'], answer: 0 },
  { id: 's21', question: '元宵节常吃什么？', options: ['月饼', '汤圆', '粽子'], answer: 1 },
  { id: 's22', question: '鞭炮古时也写作？', options: ['爆竹', '竹笛', '竹筏'], answer: 0 },
  { id: 's23', question: '“恭喜发财”的下句常接？', options: ['红包拿来', '万事如意', '一路顺风'], answer: 0 },
  { id: 's24', question: '春节是农历的哪一天？', options: ['正月初一', '腊月廿三', '正月十五'], answer: 0 },
] as const;

/** 元宵题池（收尾阶段使用）。 */
export const SPRING_LANTERN_RIDDLES: readonly SpringRiddle[] = [
  { id: 'l01', question: '元宵节又称什么节？', options: ['上元节', '中元节', '下元节'], answer: 0 },
  { id: 'l02', question: '“火树银花合”描写的是哪个节日？', options: ['元宵节', '端午节', '中秋节'], answer: 0 },
  { id: 'l03', question: '猜灯谜时，谜面“一口咬掉牛尾巴”打一字？', options: ['告', '牛', '口'], answer: 0 },
  { id: 'l04', question: '元宵节看花灯，灯谜一般挂在哪里？', options: ['灯笼下', '井里', '树上'], answer: 0 },
  { id: 'l05', question: '“月上柳梢头，人约黄昏后”写的是？', options: ['元宵', '七夕', '中秋'], answer: 0 },
  { id: 'l06', question: '汤圆和元宵的区别主要在于？', options: ['做法不同', '颜色不同', '一个是水果'], answer: 0 },
  { id: 'l07', question: '灯谜“十五天”打一字？', options: ['胖', '朋', '明'], answer: 0 },
  { id: 'l08', question: '元宵节的“宵”指什么？', options: ['夜晚', '早晨', '中午'], answer: 0 },
  { id: 'l09', question: '舞龙舞狮常在什么时候最热闹？', options: ['春节与元宵', '清明', '冬至'], answer: 0 },
  { id: 'l10', question: '猜灯谜“画时圆，写时方，冬时短，夏时长”打一字？', options: ['日', '月', '田'], answer: 0 },
  { id: 'l11', question: '“正月十五雪打灯”描述的是？', options: ['元宵下雪', '除夕打雷', '中秋落雨'], answer: 0 },
  { id: 'l12', question: '闹元宵的“闹”体现了什么？', options: ['热闹欢庆', '争吵', '安静'], answer: 0 },
] as const;

export function springRiddlePool(info: Pick<SpringFestivalWindowInfo, 'phase'>): readonly SpringRiddle[] {
  return info.phase === 'ending' ? SPRING_LANTERN_RIDDLES : SPRING_RIDDLES;
}

/** 当天三块灯谜牌各自对应的谜题。 */
export function springDailyRiddles(now = Date.now(), info = springFestivalAt(now)): SpringRiddle[] {
  if (!info) return [];
  const pool = springRiddlePool(info);
  if (!pool.length) return [];
  const date = springBeijingDate(now);
  const start = (dayNumber(date) * 3) % pool.length;
  return [0, 1, 2].map((i) => pool[(start + i) % pool.length]!).slice(0, 3);
}

/** 三块灯谜牌的灯柱位置：每块牌旁三根答案灯柱。 */
export const SPRING_RIDDLE_STANDS = [
  { x: 386, z: 336, lanterns: [[384, 338], [388, 338], [386, 340]] },
  { x: 392, z: 342, lanterns: [[390, 344], [394, 344], [392, 346]] },
  { x: 387, z: 348, lanterns: [[385, 350], [389, 350], [387, 352]] },
] as const;

export const SPRING_RIDDLE_RANGE = 4.5;
export const SPRING_RIDDLE_REWARDS = { perRiddle: 20, allThreeBonus: 20 } as const;

// ---------- 祈福福灯 ----------

export interface SpringLandmark {
  id: string;
  name: string;
  x: number;
  z: number;
}

/** 每日福灯出现的 10 处候选地标。 */
export const SPRING_BLESS_SPOTS: readonly SpringLandmark[] = [
  { id: 'hearth', name: '初火台', x: 362, z: 362 },
  { id: 'gate_north', name: '望河门牌楼', x: 362, z: 336 },
  { id: 'gate_south', name: '迎炬门牌楼', x: 362, z: 386 },
  { id: 'gate_west', name: '石溪门牌楼', x: 320, z: 357 },
  { id: 'gate_east', name: '晨渡门牌楼', x: 403, z: 357 },
  { id: 'koi', name: '锦鲤灯组', x: 326, z: 340 },
  { id: 'peony', name: '牡丹灯组', x: 396, z: 340 },
  { id: 'dragon', name: '盘龙灯', x: 327, z: 382 },
  { id: 'wheel', name: '走马宫灯', x: 396, z: 382 },
  { id: 'prayer', name: '祈福墙', x: 362, z: 388 },
] as const;

export const SPRING_BLESS_RANGE = 5.5;
export const SPRING_BLESS_REWARD = 10;

export function springBlessSpotFor(now = Date.now()): SpringLandmark {
  const date = springBeijingDate(now);
  return SPRING_BLESS_SPOTS[Math.abs(dayNumber(date)) % SPRING_BLESS_SPOTS.length]!;
}

// ---------- 舞狮巡游 ----------

/** 围绕城心初火台一圈的巡游路线（世界坐标）。 */
export const SPRING_PARADE_ROUTE: readonly { x: number; z: number }[] = [
  { x: 340, z: 357 }, { x: 362, z: 351 }, { x: 362, z: 378 }, { x: 384, z: 357 }, { x: 362, z: 363 },
];
export const SPRING_PARADE = {
  nightStartMs: 19 * 3_600_000 + 50 * 60_000,
  nightEndMs: 20 * 3_600_000 + 5 * 60_000,
  noonStartMs: 12 * 3_600_000 + 30 * 60_000,
  noonEndMs: 12 * 3_600_000 + 45 * 60_000,
  speed: 3.2,
  pickRadius: 10,
  pickupValue: 2,
  dailyCap: 20,
  pickupIntervalMs: 6_000,
} as const;

export interface SpringParadeShow {
  date: string;
  kind: 'night' | 'noon';
  start: number;
  end: number;
}

export interface SpringParadePosition {
  show: SpringParadeShow;
  x: number;
  z: number;
  yaw: number;
}

function paradeShowOnDate(info: SpringFestivalWindowInfo, date: string): SpringParadeShow[] {
  const dayStart = springBeijingDayStart(date);
  const shows: SpringParadeShow[] = [{
    date, kind: 'night', start: dayStart + SPRING_PARADE.nightStartMs, end: dayStart + SPRING_PARADE.nightEndMs,
  }];
  if (date === info.cny || date === info.lantern) {
    shows.push({ date, kind: 'noon', start: dayStart + SPRING_PARADE.noonStartMs, end: dayStart + SPRING_PARADE.noonEndMs });
  }
  return shows;
}

export function activeSpringParadeShow(now = Date.now()): SpringParadeShow | null {
  const info = springFestivalAt(now);
  if (!info) return null;
  for (const show of paradeShowOnDate(info, springBeijingDate(now))) {
    if (now >= show.start && now < show.end) return show;
  }
  return null;
}

export function nextSpringParadeShow(now = Date.now()): SpringParadeShow | null {
  const info = springFestivalAt(now);
  if (!info) return null;
  for (const date of festivalDates(info)) {
    for (const show of paradeShowOnDate(info, date)) {
      if (show.start > now && show.start < info.end) return show;
    }
  }
  return null;
}

/** 当前舞狮在路线上的位置；不在巡游时间内返回 null。 */
export function springParadePosition(now = Date.now()): SpringParadePosition | null {
  const show = activeSpringParadeShow(now);
  if (!show) return null;
  const route = SPRING_PARADE_ROUTE;
  const segmentLengths: number[] = [];
  let total = 0;
  for (let i = 0; i < route.length; i++) {
    const a = route[i]!, b = route[(i + 1) % route.length]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    segmentLengths.push(len);
    total += len;
  }
  let distance = ((now - show.start) / 1000 * SPRING_PARADE.speed) % total;
  for (let i = 0; i < route.length; i++) {
    const len = segmentLengths[i]!;
    if (distance <= len) {
      const a = route[i]!, b = route[(i + 1) % route.length]!;
      const t = len > 0 ? distance / len : 0;
      return {
        show,
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        yaw: Math.atan2(b.x - a.x, b.z - a.z),
      };
    }
    distance -= len;
  }
  return null;
}

// ---------- 红包灯笼 ----------

export interface SpringRedPacketLantern {
  index: number;
  x: number;
  z: number;
  name: string;
}

export const SPRING_RED_PACKET_LANTERNS: readonly SpringRedPacketLantern[] = [
  { index: 0, x: 362, z: 344, name: '初火台北灯' },
  { index: 1, x: 362, z: 378, name: '初火台南灯' },
  { index: 2, x: 332, z: 357, name: '西街灯笼' },
  { index: 3, x: 392, z: 357, name: '东街灯笼' },
  { index: 4, x: 322, z: 345, name: '河市灯笼' },
  { index: 5, x: 401, z: 345, name: '仓廪灯笼' },
  { index: 6, x: 322, z: 382, name: '药铺灯笼' },
  { index: 7, x: 401, z: 382, name: '酒馆灯笼' },
  { index: 8, x: 350, z: 340, name: '训练所灯笼' },
  { index: 9, x: 374, z: 340, name: '悬赏所灯笼' },
  { index: 10, x: 350, z: 384, name: '铁匠铺灯笼' },
  { index: 11, x: 374, z: 384, name: '仓廪南灯' },
] as const;

export const SPRING_RED_PACKET = {
  min: 18,
  max: 88,
  perFestival: 3,
  maxChances: 9,
  range: 5.5,
  luckyRoll: 88,
} as const;

export function springRedPacketDates(info: Pick<SpringFestivalWindowInfo, 'eve' | 'cny' | 'lantern'>): string[] {
  return [info.eve, info.cny, info.lantern];
}

/** 当前已到开启时刻的节庆日（除夕、初一、元宵）。 */
export function springRedPacketDatesStarted(info: Pick<SpringFestivalWindowInfo, 'eve' | 'cny' | 'lantern'>, now: number): string[] {
  return springRedPacketDates(info).filter((date) => springBeijingDayStart(date) <= now);
}

// ---------- 商店 ----------

export interface SpringShopItem {
  id: string;
  name: string;
  desc: string;
  cost: number;
  icon: string;
  unique: boolean;
  kind: 'frame' | 'title' | 'titleUpgrade' | 'mount' | 'back' | 'blueprint' | 'buff' | 'item';
  item?: ItemId;
  count?: number;
  /** 需要先拥有的商店项（例如称号升级需要先有原称号）。 */
  requires?: string;
}

export const SPRING_SHOP: readonly SpringShopItem[] = [
  { id: 'frame', name: '瑞狮迎春', desc: '头像框 · 瑞狮与红灯笼，永不过期', cost: 300, icon: '框', unique: true, kind: 'frame' },
  { id: 'title', name: '驱年人', desc: '称号 · 金红书法字，永不过期', cost: 300, icon: '号', unique: true, kind: 'title' },
  { id: 'titleUpgrade', name: '驱年宗师', desc: '称号升级 · 驱年人·鎏金，需先拥有「驱年人」', cost: 150, icon: '金', unique: true, kind: 'titleUpgrade', requires: 'title' },
  { id: 'mount', name: '瑞狮踏春', desc: '春节限定坐骑 · 瑞狮造型，骑乘移速 +20%，永不过期', cost: 500, icon: '狮', unique: true, kind: 'mount' },
  { id: 'back', name: '福灯锦囊', desc: '背饰 · 金灯锦囊，永不过期', cost: 350, icon: '囊', unique: true, kind: 'back' },
  { id: 'blueprint', name: '灯火归桥图纸', desc: '使用后永久解锁账号的春节营建部件，可交易', cost: 600, icon: '图', unique: true, kind: 'blueprint', item: 'blueprint_spring', count: 1 },
  { id: 'blueprintGarden', name: '花灯庭院图纸', desc: '使用后永久解锁花灯拱门、灯影屏风与烟花架，可交易', cost: 500, icon: '庭', unique: true, kind: 'blueprint', item: 'blueprint_spring_garden', count: 1 },
  { id: 'firework', name: '春节烟花', desc: '春节烟花 × 3 · 使用后在本机位置绽放，可在元宵灯阵助威', cost: 18, icon: '烟', unique: false, kind: 'item', item: 'spring_firework', count: 3 },
  { id: 'dinner', name: '年夜饭', desc: '立即获得 30 分钟「新春纳福」：最大生命 +15、对怪物伤害 +1%', cost: 20, icon: '饭', unique: false, kind: 'buff' },
  { id: 'refinedIron', name: '精铁矿', desc: '精铁矿 × 3', cost: 40, icon: '铁', unique: false, kind: 'item', item: 'refined_iron', count: 3 },
  { id: 'riftCrystal', name: '裂隙结晶', desc: '裂隙结晶 × 3', cost: 50, icon: '晶', unique: false, kind: 'item', item: 'rift_crystal', count: 3 },
  { id: 'ember', name: '龙心余烬', desc: '龙心余烬 × 1', cost: 100, icon: '烬', unique: false, kind: 'item', item: 'dragon_ember', count: 1 },
  { id: 'goldKey', name: '镀金秘钥', desc: '镀金秘钥 × 1', cost: 80, icon: '钥', unique: false, kind: 'item', item: 'gold_key', count: 1 },
  { id: 'greaterPotion', name: '强效治疗药水', desc: '强效治疗药水 × 3', cost: 30, icon: '药', unique: false, kind: 'item', item: 'greater_potion', count: 3 },
] as const;

export function springShopItem(id: string): SpringShopItem | undefined {
  return SPRING_SHOP.find((item) => item.id === id);
}

// ---------- 活动存档 ----------

export interface SpringFestivalState {
  version: 1;
  currency: number;
  owned: string[];
  /** 新春纳福到期时间（墙钟毫秒）。 */
  buffUntil: number;
  /** 最近一次同步的红包灯笼活动年份（农历正月初一公历年份）。 */
  eventYear: number;
  /** 每日进度所属的北京时间自然日。 */
  day: string;
  riddleSolved: number[];
  riddleFailed: number[];
  riddleBonus: boolean;
  blessed: boolean;
  paradeClaimed: number;
  paradeAt: number;
  redPacketDates: string[];
  redPacketOpened: number[];
  /** 已领取守岁礼的农历年；落库防止服务器在初一后重启时重复发放。 */
  newYearGiftYear: number;
}

export function createSpringState(): SpringFestivalState {
  return {
    version: 1, currency: 0, owned: [], buffUntil: 0, eventYear: 0, day: '',
    riddleSolved: [], riddleFailed: [], riddleBonus: false, blessed: false,
    paradeClaimed: 0, paradeAt: 0, redPacketDates: [], redPacketOpened: [], newYearGiftYear: 0,
  };
}

function safeInt(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isSafeInteger(value) ? Math.max(min, Math.min(max, value)) : fallback;
}

function uniqueSortedInts(value: unknown, min: number, max: number): number[] {
  if (!Array.isArray(value)) return [];
  const out = new Set<number>();
  for (const entry of value) {
    if (typeof entry === 'number' && Number.isSafeInteger(entry) && entry >= min && entry <= max) out.add(entry);
  }
  return [...out].sort((a, b) => a - b);
}

export function readSpringState(value: unknown, now = Date.now()): SpringFestivalState {
  const fresh = createSpringState();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fresh;
  const input = value as Partial<SpringFestivalState>;
  const owned = Array.isArray(input.owned)
    ? [...new Set(input.owned.filter((id): id is string => typeof id === 'string' && !!springShopItem(id)))]
    : [];
  const redPacketDates = Array.isArray(input.redPacketDates)
    ? [...new Set(input.redPacketDates.filter((date): date is string => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)))].slice(0, 9)
    : [];
  const state: SpringFestivalState = {
    version: 1,
    currency: safeInt(input.currency, 0, 10_000_000, 0),
    owned,
    buffUntil: safeInt(input.buffUntil, 0, 9_999_999_999_999, 0),
    eventYear: safeInt(input.eventYear, 0, 9999, 0),
    day: typeof input.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.day) ? input.day : '',
    riddleSolved: uniqueSortedInts(input.riddleSolved, 0, 2),
    riddleFailed: uniqueSortedInts(input.riddleFailed, 0, 2),
    riddleBonus: input.riddleBonus === true,
    blessed: input.blessed === true,
    paradeClaimed: safeInt(input.paradeClaimed, 0, SPRING_PARADE.dailyCap, 0),
    paradeAt: safeInt(input.paradeAt, 0, 9_999_999_999_999, 0),
    redPacketDates,
    redPacketOpened: uniqueSortedInts(input.redPacketOpened, 0, SPRING_RED_PACKET_LANTERNS.length - 1).slice(0, SPRING_RED_PACKET.maxChances),
    newYearGiftYear: safeInt(input.newYearGiftYear, 0, 9999, 0),
  };
  refreshSpringState(state, now);
  return state;
}

/** 跨日、跨年同步：重置每日进度，累计已到来节庆日的红包灯笼次数。返回是否有变化。 */
export function refreshSpringState(state: SpringFestivalState, now = Date.now()): boolean {
  const info = springFestivalAt(now);
  if (!info) return false;
  let changed = false;
  if (state.eventYear !== info.year) {
    state.eventYear = info.year;
    state.redPacketDates = [];
    state.redPacketOpened = [];
    changed = true;
  }
  const day = springBeijingDate(now);
  if (state.day !== day) {
    state.day = day;
    state.riddleSolved = [];
    state.riddleFailed = [];
    state.riddleBonus = false;
    state.blessed = false;
    state.paradeClaimed = 0;
    state.paradeAt = 0;
    changed = true;
  }
  for (const date of springRedPacketDatesStarted(info, now)) {
    if (!state.redPacketDates.includes(date)) {
      state.redPacketDates.push(date);
      state.redPacketDates.sort();
      changed = true;
    }
  }
  return changed;
}

export function springRedPacketChances(state: Pick<SpringFestivalState, 'redPacketDates'>): number {
  return Math.min(SPRING_RED_PACKET.maxChances, state.redPacketDates.length * SPRING_RED_PACKET.perFestival);
}

export function springBuffActive(state: Pick<SpringFestivalState, 'buffUntil'>, now = Date.now()): boolean {
  return state.buffUntil > now;
}

export function springPhaseTimeLeft(now = Date.now()): number {
  const info = springFestivalAt(now);
  return info ? Math.max(0, info.end - now) : 0;
}

export function springEventTimeLeft(now = Date.now()): number {
  return springPhaseTimeLeft(now);
}

export const SPRING_FESTIVAL_NAME = SPRING_EVENT_NAME;

// ---------- 协议视图与错误 ----------

export const SPRING_OPS = ['riddle', 'bless', 'redPacket', 'shop', 'cracker', 'lantern'] as const;
export type SpringOp = (typeof SPRING_OPS)[number];

export type SpringErrorReason =
  | 'unavailable' | 'notActive' | 'wrong' | 'claimed' | 'notEnough' | 'bagFull' | 'dead' | 'busy'
  | 'outOfRange' | 'cooldown' | 'noCharges' | 'noTarget' | 'noWick' | 'alreadyLit' | 'requires' | 'finale';

export const SPRING_ERRORS: Record<SpringErrorReason, string> = {
  unavailable: '当前无法进行这项春节活动操作。',
  notActive: '「年兽闹春」活动尚未开始或已经结束。',
  wrong: '灯谜答案不对，这块谜牌今天已经熄灭，明天再来试试。',
  claimed: '这份奖励已经领取过了。',
  notEnough: '年货不够，多去庙会和年兽场攒一攒。',
  bagFull: '背包放不下奖励，请先腾出空间。',
  dead: '倒下时无法操作，请复活后再试。',
  busy: '正在结算物品，请稍等片刻。',
  outOfRange: '距离太远了，靠近一些再操作。',
  cooldown: '还在冷却中，稍等片刻。',
  noCharges: '爆竹用完了，等它再充能一会儿。',
  noTarget: '附近没有可以投掷爆竹的目标。',
  noWick: '需要先捡起一份灯芯，才能点亮长明灯。',
  alreadyLit: '这盏长明灯正亮着呢。',
  requires: '需要先兑换前置奖励，才能升级这一项。',
  finale: '元宵灯阵期间年兽受灯火护持，先点亮四盏长明灯。',
};

export interface SpringWickView {
  id: number;
  x: number;
  z: number;
}

export interface SpringBagView {
  id: number;
  x: number;
  z: number;
}

export interface SpringSuView {
  id: number;
  x: number;
  z: number;
  carrying: boolean;
  thief: boolean;
}

/** 年兽场地当前状态；时间为相对当前时刻的剩余毫秒，客户端用本地时钟倒计时。 */
export interface SpringEventView {
  active: boolean;
  kind: SpringNianSessionKind | null;
  modifier: SpringNianModifierId | null;
  nianId: number | null;
  nianX: number;
  nianZ: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  phase: 1 | 2 | 3;
  lanterns: boolean[];
  wicks: SpringWickView[];
  bags: SpringBagView[];
  su: SpringSuView[];
  /** 场地附近参与人数与生命/护盾缩放百分比。 */
  participants: number;
  scalePct: number;
  endsInMs: number;
  staggerInMs: number;
  swallowInMs: number;
  escaping: boolean;
  escapeInMs: number;
  /** 元宵灯阵剩余时间；大于 0 表示正在等待四灯全亮。 */
  finaleInMs: number;
}

export interface SpringLeaderboardEntry {
  characterId: number;
  name: string;
  score: number;
}

/** 发给单个玩家的自身活动状态。 */
export interface SpringSelfView {
  charges: number;
  maxCharges: number;
  nextChargeInMs: number;
  carryingWick: boolean;
  buffRemainingMs: number;
  inArena: boolean;
}

export type SpringFxKind =
  | 'cracker' | 'shieldBreak' | 'swallow' | 'swallowBreak' | 'ground' | 'charge' | 'pillar' | 'relight'
  | 'suSteal' | 'nianDefeat' | 'nianEscape' | 'redPacketLucky' | 'bless' | 'riddleOk' | 'riddleWrong'
  | 'countdown' | 'newYear' | 'bag' | 'finale' | 'firework';

export interface SpringFxMessage {
  kind: SpringFxKind;
  x: number;
  z: number;
  x2?: number;
  z2?: number;
  durationMs?: number;
  radius?: number;
  text?: string;
}
