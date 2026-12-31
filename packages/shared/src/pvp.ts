import type { GameMap } from './map';
import type { ItemId } from './items';
import type { Point } from './pathfinding';
import type { Faction } from './villages';
import { IRON_ISLE } from './riverNetwork';

/**
 * 裂隙前线：每 30 分钟在轮换热点开启 15 分钟，核心携带者可被全图标记。
 * 最后 4 分钟进入余烬狂潮，得分翻倍、复活更快，给落后一方翻盘窗口。
 * 服务端只用世界时钟推进，下一次开启时间按北京时间的整半点和墙钟换算。
 */
export const FRONTLINE = {
  name: '裂隙前线',
  coreName: '裂隙核心',
  intervalMs: 30 * 60_000,
  durationMs: 15 * 60_000,
  frenzyMs: 4 * 60_000,
  warnMs: 2 * 60_000,
  /** 参与贡献、奖励和前线复活的判定半径。 */
  radius: 56,
  /** 携带核心离开热点超过这个距离或进入安全区会掉落。 */
  coreLeash: 76,
  campRadius: 5,
  pickupRadius: 1.8,
  dropPickupDelayMs: 1500,
  coreRespawnMs: 5000,
  carrySpeed: .85,
  respawnMs: 2500,
  frenzyRespawnMs: 1500,
  holdPointsPerSecond: 1,
  deliverPoints: 20,
  frenzyMultiplier: 2,
  damageContribution: .1,
  presenceContributionPerSecond: .2,
  presenceActionMs: 15_000,
  killContribution: 10,
  pickupContribution: 5,
  minContribution: 10,
  topContributors: 3,
  rewardGoldBase: 40,
  rewardGoldWinner: 30,
  rewardGoldTop: 30,
  rewardSigilBase: 1,
  rewardSigilWinner: 1,
  rewardSigilTop: 1,
  dailyRewardLimit: 4,
  campOffset: 18,
  supplyFirstMs: 10_000,
  supplyIntervalMs: 18_000,
  supplyLifetimeMs: 45_000,
  supplyMax: 2,
  supplyRadius: 22,
  supplyPickupRadius: 1.6,
  supplyHeal: 35,
  supplyContribution: 3,
} as const;

export interface FrontlineModifier {
  id: 'standard' | 'swift' | 'frenzy' | 'ember';
  name: string;
  desc: string;
  carrySpeed: number;
  frenzyMs: number;
  frenzyMultiplier: number;
  scoreMultiplier: number;
  respawnMs: number;
  frenzyRespawnMs: number;
  coreRespawnMs: number;
}

/** 每周按北京时间自然周轮换前线异变，影响携带减速、狂潮时间、倍率或重生速度。 */
export const FRONTLINE_MODIFIERS: readonly FrontlineModifier[] = [
  {
    id: 'standard', name: '常规周', desc: '标准规则：最后四分钟进入余烬狂潮，得分 ×2。',
    carrySpeed: FRONTLINE.carrySpeed, frenzyMs: FRONTLINE.frenzyMs, frenzyMultiplier: FRONTLINE.frenzyMultiplier,
    scoreMultiplier: 1, respawnMs: FRONTLINE.respawnMs, frenzyRespawnMs: FRONTLINE.frenzyRespawnMs,
    coreRespawnMs: FRONTLINE.coreRespawnMs,
  },
  {
    id: 'swift', name: '疾风周', desc: '核心携带减速降为 5%，核心重生更快，前线复活更快。',
    carrySpeed: .95, frenzyMs: FRONTLINE.frenzyMs, frenzyMultiplier: FRONTLINE.frenzyMultiplier,
    scoreMultiplier: 1, respawnMs: 2000, frenzyRespawnMs: 1000, coreRespawnMs: 3000,
  },
  {
    id: 'frenzy', name: '狂潮周', desc: '余烬狂潮提前到剩余七分钟，得分 ×3，复活更快。',
    carrySpeed: FRONTLINE.carrySpeed, frenzyMs: 7 * 60_000, frenzyMultiplier: 3,
    scoreMultiplier: 1, respawnMs: 2000, frenzyRespawnMs: 1000, coreRespawnMs: FRONTLINE.coreRespawnMs,
  },
  {
    id: 'ember', name: '余烬周', desc: '全场得分 ×2，最后四分钟再乘 ×2。',
    carrySpeed: FRONTLINE.carrySpeed, frenzyMs: FRONTLINE.frenzyMs, frenzyMultiplier: 2,
    scoreMultiplier: 2, respawnMs: FRONTLINE.respawnMs, frenzyRespawnMs: FRONTLINE.frenzyRespawnMs,
    coreRespawnMs: FRONTLINE.coreRespawnMs,
  },
];

/** 北京时间自然周序号，周一为起点。 */
export function frontlineWeekIndex(wallNow: number): number {
  const day = Math.floor((wallNow + 8 * 60 * 60 * 1000) / 86_400_000);
  const weekday = ((day + 3) % 7 + 7) % 7;
  return Math.floor((day - weekday) / 7);
}

export function frontlineModifierForWeek(weekIndex: number): FrontlineModifier {
  return FRONTLINE_MODIFIERS[((weekIndex % FRONTLINE_MODIFIERS.length) + FRONTLINE_MODIFIERS.length) % FRONTLINE_MODIFIERS.length]!;
}

export function frontlineModifierAt(wallNow: number): FrontlineModifier {
  return frontlineModifierForWeek(frontlineWeekIndex(wallNow));
}

/** 每周对战积分：野外有效击杀和前线贡献按北京时间自然周累计，达到门槛自动发邮件奖励。 */
export const PVP_WEEKLY = {
  killPoints: 2,
  wantedKillPoints: 10,
  frontlineShare: .5,
  frontlineMax: 30,
  thresholds: [
    { points: 30, gold: 80, sigils: 2, potions: 0 },
    { points: 80, gold: 150, sigils: 3, potions: 1 },
    { points: 160, gold: 300, sigils: 5, potions: 2 },
  ] as const,
} as const;

export interface PvpWeeklyView {
  week: string;
  points: number;
  /** 本周可消费的战功余额；积分门槛按本周累计积分计算。 */
  balance: number;
  /** 下一个未达到的门槛；已达到全部门槛时为 null。 */
  next: number | null;
  nextGold?: number;
}

export function pvpWeekKey(wallNow: number): string {
  return String(frontlineWeekIndex(wallNow));
}

/** 竞技场 1v1：在线匹配后传送到独立决斗点，外人无法介入，胜负计入战绩和每周战功。 */
export const ARENA = {
  durationMs: 3 * 60_000,
  waitExpandMs: 15_000,
  maxLevelGap: 8,
  winPoints: 12,
  lossPoints: 4,
  drawPoints: 6,
  endedShowMs: 8000,
  spawnGap: 8,
} as const;

export interface ArenaRecord {
  wins: number;
  losses: number;
  draws: number;
}

export type ArenaResult = 'win' | 'loss' | 'draw' | 'cancelled';

export interface ArenaView {
  phase: 'queued' | 'active' | 'ended';
  record: ArenaRecord;
  queuedSince?: number;
  queueSize?: number;
  duelId?: number;
  until?: number;
  opponentId?: number;
  opponentName?: string;
  opponentLevel?: number;
  result?: ArenaResult;
  reason?: string;
  endedAt?: number;
  rewardPoints?: number;
}

export interface PvpShopOffer {
  id: string;
  item: ItemId;
  count: number;
  cost: number;
}

export const PVP_SHOP_OFFERS: readonly PvpShopOffer[] = [
  { id: 'potion5', item: 'potion', count: 5, cost: 15 },
  { id: 'greater2', item: 'greater_potion', count: 2, cost: 25 },
  { id: 'sigil5', item: 'battle_sigil', count: 5, cost: 30 },
  { id: 'teleport1', item: 'teleport_sigil', count: 1, cost: 40 },
];

export function pvpShopOffer(id: string): PvpShopOffer | undefined {
  return PVP_SHOP_OFFERS.find(offer => offer.id === id);
}

export function pvpWeeklyPoints(contribution: number): number {
  if (!(contribution > 0)) return 0;
  return Math.min(PVP_WEEKLY.frontlineMax, Math.max(1, Math.round(contribution * PVP_WEEKLY.frontlineShare)));
}

/** 通缉热度：野外有效击杀累积，越高越容易被敌人在地图上看到，击败可得悬赏。 */
export const PVP_HEAT = {
  max: 5,
  wantedAt: 3,
  decayMs: 5 * 60_000,
  killGain: 1,
  /** 击杀者高出目标超过这个等级时不计热度，避免大号反复欺负新手。 */
  levelGap: 5,
  bountyGoldBase: 30,
  bountyGoldPerHeat: 10,
  bountySigil: 1,
} as const;

export function isWantedHeat(heat: number): boolean {
  return heat >= PVP_HEAT.wantedAt;
}

export function wantedBountyGold(heat: number): number {
  return heat >= PVP_HEAT.wantedAt ? PVP_HEAT.bountyGoldBase + heat * PVP_HEAT.bountyGoldPerHeat : 0;
}

/** 热度按最近一次获得热度的时刻每 5 分钟降 1 点；离线、倒地不保留。 */
export function decayedHeat(heat: number, heatAt: number, now: number): { heat: number; heatAt: number } {
  if (heat <= 0) return { heat: 0, heatAt: 0 };
  const steps = Math.floor(Math.max(0, now - heatAt) / PVP_HEAT.decayMs);
  if (steps <= 0) return { heat, heatAt };
  const next = Math.max(0, heat - steps);
  return next === 0 ? { heat: 0, heatAt: 0 } : { heat: next, heatAt: heatAt + steps * PVP_HEAT.decayMs };
}

export function frontlineSlotAt(wallNow: number): number {
  return Math.floor(wallNow / FRONTLINE.intervalMs);
}

export function frontlineStartAt(wallNow: number): number {
  return frontlineSlotAt(wallNow) * FRONTLINE.intervalMs;
}

/** 严格晚于当前时间的下一次开启时刻。 */
export function nextFrontlineAt(wallNow: number): number {
  return frontlineStartAt(wallNow) + FRONTLINE.intervalMs;
}

export interface FrontlineSite extends Point {
  id: string;
  name: string;
}

/** 标准地图轮换北二桥、铁心洲和南风草甸；旧地图和无地标测试地图使用地图中轴南侧的训练场。 */
export function frontlineSites(map: GameMap): FrontlineSite[] {
  const sites: FrontlineSite[] = [];
  if (map.expansion?.relic) sites.push({ id: 'north2', name: '北二桥', ...map.expansion.relic });
  if (map.expansion?.riverSpans) sites.push({ id: 'iron', name: '铁心洲', x: IRON_ISLE.x, z: IRON_ISLE.z });
  const meadow = map.landmarks.find(site => site.kind === 'meadow');
  if (meadow) sites.push({ id: 'meadow', name: meadow.name, x: meadow.x, z: meadow.z });
  if (!sites.length) sites.push({ id: 'trial', name: '试炼场', x: map.size * .5, z: map.size * .75 });
  return sites;
}

export function frontlineSiteForSlot(sites: readonly FrontlineSite[], slot: number): FrontlineSite {
  return sites[((slot % sites.length) + sites.length) % sites.length]!;
}

export type FrontlinePhase = 'active' | 'frenzy';
export type FrontlineCoreView =
  | ({ state: 'ground' } & Point)
  | ({ state: 'carried'; carrierId: number; carrierName: string; carrierFaction: Faction } & Point)
  | { state: 'respawning'; until: number };

export interface FrontlineSupplyView extends Point {
  id: number;
  kind: 'heal';
  expiresAt: number;
}

export interface FrontlineView {
  site: FrontlineSite;
  modifier: FrontlineModifier;
  phase: FrontlinePhase;
  startsAt: number;
  endsAt: number;
  score: Record<Faction, number>;
  multiplier: number;
  core: FrontlineCoreView;
  supplies: FrontlineSupplyView[];
  camps: Record<Faction, Point>;
  radius: number;
  campRadius: number;
}

export interface PvpWantedMark extends Point {
  id: number;
  name: string;
  faction: Faction;
  heat: number;
}

export interface PvpStateView {
  heat: number;
  wanted: PvpWantedMark[];
  frontline: FrontlineView | null;
  nextFrontlineAt: number;
  nextSite: FrontlineSite;
  nextModifier: FrontlineModifier;
  weekly: PvpWeeklyView;
  arena: ArenaView | null;
  arenaRecord: ArenaRecord;
}
