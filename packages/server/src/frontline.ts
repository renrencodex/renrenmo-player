import {
  FACTIONS, FACTION_NAMES, FRONTLINE, frontlineModifierAt, frontlineSiteForSlot, frontlineSites,
  frontlineSlotAt, mulberry32, nextFrontlineAt, pvpWeeklyPoints,
} from '@mmo/shared';
import type {
  BagStack, Faction, FrontlineModifier, FrontlinePhase, FrontlineSite, FrontlineSupplyView, FrontlineView, GameMap, Point,
} from '@mmo/shared';
import type { Player } from './entity';

export interface FrontlineHost {
  players(): Iterable<Player>;
  player(id: number): Player | undefined;
  announce(text: string): void;
  notice(p: Player, text: string): void;
  mail(characterId: number, name: string, text: string, gold: number, items: BagStack[]): void;
  pvpPoints(characterId: number, name: string, amount: number): void;
  healed(p: Player, amount: number): void;
  walkable(x: number, z: number): boolean;
  safe(x: number, z: number): boolean;
  dayKey(wallNow: number): string;
  wake(): void;
  wallNow(): number;
}

interface Participant {
  characterId: number;
  name: string;
  faction: Faction;
  points: number;
  lastActionAt: number;
}

type CoreState =
  | { state: 'ground'; x: number; z: number; pickupReadyAt: number }
  | { state: 'respawning'; until: number };

interface Session {
  slot: number;
  site: FrontlineSite;
  modifier: FrontlineModifier;
  phase: FrontlinePhase;
  startsAt: number;
  endsAt: number;
  frenzyAt: number;
  scores: Record<Faction, number>;
  camps: Record<Faction, Point>;
  core: CoreState;
  supplies: FrontlineSupplyView[];
  nextSupplyAt: number;
  supplySerial: number;
  carrier?: { playerId: number; characterId: number; name: string; faction: Faction; lastX: number; lastZ: number };
  carryAccumMs: number;
  participants: Map<number, Participant>;
}

/** 每名角色每个自然日领取前线奖励的次数，防止全天反复刷奖励邮件。 */
interface RewardDay {
  day: string;
  count: number;
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

/**
 * 裂隙前线事件状态机。只在服务端主线程推进，不等待写库；
 * 奖励通过系统邮箱离线发放，事件本身不落库，重启后从下一个整半点重新开始。
 */
export class Frontline {
  readonly sites: readonly FrontlineSite[];
  private nextAt = 0;
  private nextSlot = 0;
  private warned = false;
  private now = 0;
  private session?: Session;
  private readonly rewardDays = new Map<string, RewardDay>();
  private readonly dailyPairs = new Map<string, string>();

  constructor(private readonly map: GameMap, private readonly host: FrontlineHost) {
    this.sites = frontlineSites(map);
  }

  /** 按墙钟安排下一次开启；只有启动入口调用，测试和单世界对局不调用就不会自动触发。 */
  schedule(wallNow: number, worldNow: number, sites?: readonly FrontlineSite[]): number {
    const nextWall = nextFrontlineAt(wallNow);
    this.now = worldNow;
    this.nextAt = worldNow + (nextWall - wallNow);
    this.nextSlot = frontlineSlotAt(nextWall);
    this.warned = false;
    this.session = undefined;
    if (sites?.length) {
      // 测试与自定义地图可以指定热点，默认使用标准地图的三个热点轮换。
      (this as { sites: readonly FrontlineSite[] }).sites = sites;
    }
    return this.nextAt;
  }

  get active(): boolean { return !!this.session; }
  get nextStartsAt(): number { return this.nextAt; }
  get nextSite(): FrontlineSite { return frontlineSiteForSlot(this.sites, this.nextSlot); }
  get nextModifierAt(): FrontlineModifier {
    const wallAtNext = this.host.wallNow() + Math.max(0, this.nextAt - this.now);
    return frontlineModifierAt(wallAtNext);
  }

  carrying(playerId: number): boolean {
    return this.session?.carrier?.playerId === playerId;
  }

  /** 携带核心时的移动倍率；没有携带或不在事件中为 1。 */
  carrySpeedFactor(playerId: number): number {
    const session = this.session;
    return session?.carrier?.playerId === playerId ? session.modifier.carrySpeed : 1;
  }

  view(): FrontlineView | null {
    const session = this.session;
    if (!session) return null;
    let core: FrontlineView['core'];
    if (session.carrier) {
      const carrier = session.carrier;
      const p = this.host.player(carrier.playerId);
      core = {
        state: 'carried', carrierId: carrier.playerId, carrierName: carrier.name,
        carrierFaction: carrier.faction, x: p ? p.x : carrier.lastX, z: p ? p.z : carrier.lastZ,
      };
    } else if (session.core.state === 'ground') {
      core = { state: 'ground', x: session.core.x, z: session.core.z };
    } else {
      core = { state: 'respawning', until: session.core.until };
    }
    return {
      site: { ...session.site }, modifier: session.modifier, phase: session.phase,
      startsAt: session.startsAt, endsAt: session.endsAt,
      score: { ...session.scores }, multiplier: this.multiplier(session),
      core, supplies: session.supplies.map(supply => ({ ...supply })),
      camps: { stonewatch: { ...session.camps.stonewatch }, tidebound: { ...session.camps.tidebound } },
      radius: FRONTLINE.radius, campRadius: FRONTLINE.campRadius,
    };
  }

  /** 所有玩家每步推进时调用；phase 切换、核心重生、补给与事件结束也在这里处理。 */
  update(now: number): void {
    this.now = now;
    if (!this.session) {
      if (!(this.nextAt > 0)) return;
      if (now >= this.nextAt) {
        this.start(now);
        return;
      }
      if (!this.warned && now >= this.nextAt - FRONTLINE.warnMs) {
        this.warned = true;
        const site = this.nextSite;
        const modifier = this.nextModifierAt;
        this.host.announce(`${FRONTLINE.name}（${modifier.name}）将在 ${Math.round(FRONTLINE.warnMs / 60_000)} 分钟后在${site.name}开启，双方前往争夺${FRONTLINE.coreName}。`);
      }
      return;
    }
    const session = this.session;
    if (session.phase === 'active' && now >= session.frenzyAt) {
      session.phase = 'frenzy';
      this.host.announce(`${session.site.name}进入余烬狂潮：得分 ×${this.multiplier(session)}，复活加速！`);
      this.host.wake();
    }
    if (session.core.state === 'respawning' && now >= session.core.until) {
      const spot = this.findSpot(session.site.x, session.site.z, 10, true);
      session.core = { state: 'ground', x: spot.x, z: spot.z, pickupReadyAt: now + 500 };
      this.notifyNear(session.site.x, session.site.z, FRONTLINE.radius + 24, `${FRONTLINE.coreName}已在${session.site.name}重新出现。`);
      this.host.wake();
    }
    for (let i = session.supplies.length - 1; i >= 0; i--) {
      if (session.supplies[i]!.expiresAt <= now) session.supplies.splice(i, 1);
    }
    if (now >= session.nextSupplyAt) {
      session.nextSupplyAt = now + FRONTLINE.supplyIntervalMs;
      if (session.supplies.length < FRONTLINE.supplyMax) this.spawnSupply(session, now);
    }
    if (now >= session.endsAt) this.finish();
  }

  /** 存活玩家每步调用；检查拾取、占分、脱手与交付。 */
  tickPlayer(p: Player, now: number, dtSeconds: number): void {
    const session = this.session;
    if (!session || !p.faction || p.dead || p.disconnectedUntil !== null) return;
    this.trySupplyPickup(p, session, now);
    if (session.carrier?.playerId === p.id) {
      const site = session.site;
      if (this.host.safe(p.x, p.z) || Math.hypot(p.x - site.x, p.z - site.z) > FRONTLINE.coreLeash) {
        this.dropCore(now, session.carrier.lastX, session.carrier.lastZ,
          `${p.name}离开了争夺区域，${FRONTLINE.coreName}脱手！`);
        return;
      }
      session.carrier.lastX = p.x;
      session.carrier.lastZ = p.z;
      const entry = this.participant(p, now);
      entry.lastActionAt = now;
      session.carryAccumMs += dtSeconds * 1000;
      while (session.carryAccumMs >= 1000) {
        session.carryAccumMs -= 1000;
        const points = FRONTLINE.holdPointsPerSecond * this.multiplier(session);
        session.scores[p.faction] += points;
        entry.points += points;
        this.host.wake();
      }
      const camp = session.camps[p.faction];
      if (Math.hypot(p.x - camp.x, p.z - camp.z) <= FRONTLINE.campRadius) {
        const delivered = FRONTLINE.deliverPoints * this.multiplier(session);
        session.scores[p.faction] += delivered;
        entry.points += delivered;
        session.carrier = undefined;
        session.core = { state: 'respawning', until: now + session.modifier.coreRespawnMs };
        this.host.announce(`${FACTION_NAMES[p.faction]}的「${p.name}」把${FRONTLINE.coreName}送回${site.name}营地，${FACTION_NAMES[p.faction]} +${delivered} 分！`);
        this.host.wake();
      }
      return;
    }
    const site = session.site;
    const distance = Math.hypot(p.x - site.x, p.z - site.z);
    const entry = session.participants.get(p.characterId);
    if (entry && distance <= FRONTLINE.radius && !this.host.safe(p.x, p.z) && now - entry.lastActionAt <= FRONTLINE.presenceActionMs) {
      entry.points += FRONTLINE.presenceContributionPerSecond * dtSeconds;
    }
    if (session.core.state !== 'ground' || now < session.core.pickupReadyAt) return;
    if (Math.hypot(p.x - session.core.x, p.z - session.core.z) > FRONTLINE.pickupRadius || this.host.safe(p.x, p.z)) return;
    session.carrier = {
      playerId: p.id, characterId: p.characterId, name: p.name, faction: p.faction,
      lastX: p.x, lastZ: p.z,
    };
    session.core = { state: 'respawning', until: Infinity };
    const picked = this.participant(p, now);
    picked.lastActionAt = now;
    picked.points += FRONTLINE.pickupContribution;
    this.notifyNear(site.x, site.z, FRONTLINE.radius + 24,
      `「${p.name}」拾取了${FRONTLINE.coreName}，携带时会被全图标记！`);
    this.host.wake();
  }

  /** 敌对玩家互相造成实际伤害时记贡献，避免只有最后一击的人有收益。 */
  onDamage(attacker: Player, victim: Player, amount: number, now: number): void {
    const session = this.session;
    if (!session || amount <= 0) return;
    if (!attacker.faction || !victim.faction || attacker.faction === victim.faction) return;
    const site = session.site;
    if (Math.hypot(attacker.x - site.x, attacker.z - site.z) > FRONTLINE.radius + 16) return;
    const gain = amount * FRONTLINE.damageContribution;
    const a = this.participant(attacker, now);
    a.lastActionAt = now; a.points += gain;
    const v = this.participant(victim, now);
    v.lastActionAt = now; v.points += gain * .5;
  }

  onKill(attacker: Player, victim: Player, now: number): void {
    const session = this.session;
    if (!session) return;
    const site = session.site;
    if (Math.hypot(attacker.x - site.x, attacker.z - site.z) > FRONTLINE.radius + 24) return;
    const entry = this.participant(attacker, now);
    entry.lastActionAt = now;
    entry.points += FRONTLINE.killContribution;
    const victimEntry = session.participants.get(victim.characterId);
    if (victimEntry) victimEntry.lastActionAt = now;
  }

  /** 倒地时若携带核心则立刻掉落，并返回前线营地复活方案。 */
  onDeath(victim: Player, playerKill: boolean, now: number): { point: Point; ms: number } | undefined {
    const session = this.session;
    if (!session) return undefined;
    const wasCarrier = session.carrier?.playerId === victim.id;
    if (wasCarrier) {
      this.dropCore(now, session.carrier!.lastX, session.carrier!.lastZ,
        `「${victim.name}」倒下了，${FRONTLINE.coreName}掉落！`);
    }
    if (!victim.faction) return undefined;
    const site = session.site;
    const near = Math.hypot(victim.x - site.x, victim.z - site.z) <= FRONTLINE.radius;
    const entry = session.participants.get(victim.characterId);
    const recent = !!entry && now - entry.lastActionAt <= FRONTLINE.presenceActionMs * 2;
    if (!wasCarrier && (!playerKill || (!near && !recent))) return undefined;
    return {
      point: { ...session.camps[victim.faction] },
      ms: session.phase === 'frenzy' ? session.modifier.frenzyRespawnMs : session.modifier.respawnMs,
    };
  }

  dropCarrier(p: Player, now: number): void {
    const session = this.session;
    if (!session || session.carrier?.playerId !== p.id) return;
    this.dropCore(now, session.carrier.lastX, session.carrier.lastZ,
      `「${p.name}」离开了战场，${FRONTLINE.coreName}掉落！`);
  }

  /** 同一对角色每天只结算一次悬赏与对战积分，返回是否当天首次。 */
  claimDailyPair(killerCharId: number, victimCharId: number, wallNow: number): boolean {
    if (!killerCharId || !victimCharId || killerCharId === victimCharId) return false;
    const day = this.host.dayKey(wallNow);
    if (this.dailyPairs.size > 512) {
      for (const key of this.dailyPairs.keys()) this.dailyPairs.delete(key);
    }
    const key = `${day}:${killerCharId}:${victimCharId}`;
    if (this.dailyPairs.has(key)) return false;
    this.dailyPairs.set(key, day);
    return true;
  }

  private multiplier(session: Session): number {
    return session.modifier.scoreMultiplier * (session.phase === 'frenzy' ? session.modifier.frenzyMultiplier : 1);
  }

  private participant(p: Player, now: number): Participant {
    const session = this.session!;
    let entry = session.participants.get(p.characterId);
    if (!entry) {
      entry = { characterId: p.characterId, name: p.name, faction: p.faction!, points: 0, lastActionAt: now };
      session.participants.set(p.characterId, entry);
    }
    return entry;
  }

  private start(now: number): void {
    const site = this.nextSite;
    const slot = this.nextSlot;
    const modifier = frontlineModifierAt(this.host.wallNow());
    this.nextSlot++;
    this.nextAt = now + FRONTLINE.intervalMs;
    this.warned = false;
    const center = this.findSpot(site.x, site.z, 12, true);
    const camps: Record<Faction, Point> = {
      stonewatch: this.campSpot(site, 'stonewatch'),
      tidebound: this.campSpot(site, 'tidebound'),
    };
    this.session = {
      slot, site: { ...site, x: center.x, z: center.z }, modifier, phase: 'active', startsAt: now,
      endsAt: now + FRONTLINE.durationMs, frenzyAt: now + FRONTLINE.durationMs - modifier.frenzyMs,
      scores: { stonewatch: 0, tidebound: 0 }, camps,
      core: { state: 'ground', x: center.x, z: center.z, pickupReadyAt: now + 1000 },
      supplies: [], nextSupplyAt: now + FRONTLINE.supplyFirstMs, supplySerial: 0,
      carryAccumMs: 0, participants: new Map(),
    };
    this.host.announce(`${FRONTLINE.name}（${modifier.name}）在${site.name}开启！${modifier.desc}`);
    this.notifyNear(center.x, center.z, FRONTLINE.radius + 80,
      `${FRONTLINE.name}（${modifier.name}）开启：前往${site.name}争夺${FRONTLINE.coreName}！`);
    this.host.wake();
  }

  private finish(): void {
    const session = this.session;
    if (!session) return;
    this.session = undefined;
    const [a, b] = FACTIONS;
    const scoreA = session.scores[a], scoreB = session.scores[b];
    const winner: Faction | null = scoreA === scoreB ? null : scoreA > scoreB ? a : b;
    const result = winner
      ? `${FACTION_NAMES[winner]}获胜！`
      : '双方战平！';
    this.host.announce(`${FRONTLINE.name}·${session.site.name}结束：石溪守望 ${scoreA} : ${scoreB} 晨潮同盟，${result}`);

    const top = new Set<number>();
    for (const faction of FACTIONS) {
      [...session.participants.values()].filter(p => p.faction === faction)
        .sort((x, y) => y.points - x.points || x.characterId - y.characterId)
        .slice(0, FRONTLINE.topContributors)
        .forEach(p => top.add(p.characterId));
    }
    const wallNow = this.host.wallNow();
    const day = this.host.dayKey(wallNow);
    if (session.participants.size) {
      for (const key of this.rewardDays.keys()) {
        if (!key.startsWith(day + ':')) this.rewardDays.delete(key);
      }
    }
    for (const entry of [...session.participants.values()].sort((x, y) => x.characterId - y.characterId)) {
      if (entry.points < FRONTLINE.minContribution) continue;
      this.host.pvpPoints(entry.characterId, entry.name, pvpWeeklyPoints(entry.points));
      const key = `${day}:${entry.characterId}`;
      const used = this.rewardDays.get(key) ?? { day, count: 0 };
      if (used.count >= FRONTLINE.dailyRewardLimit) continue;
      used.count++;
      this.rewardDays.set(key, used);
      const topBonus = top.has(entry.characterId);
      const gold = FRONTLINE.rewardGoldBase + (winner === entry.faction ? FRONTLINE.rewardGoldWinner : 0)
        + (topBonus ? FRONTLINE.rewardGoldTop : 0);
      const sigils = FRONTLINE.rewardSigilBase + (winner === entry.faction ? FRONTLINE.rewardSigilWinner : 0)
        + (topBonus ? FRONTLINE.rewardSigilTop : 0);
      const text = `${FRONTLINE.name}·${session.site.name}：石溪守望 ${scoreA} : ${scoreB} 晨潮同盟。`
        + `你的贡献 ${Math.round(entry.points)}${topBonus ? '（本阵营前列）' : ''}，奖励已随邮件发放。`
        + `今日已领取 ${used.count}/${FRONTLINE.dailyRewardLimit} 次前线奖励。`;
      this.host.mail(entry.characterId, entry.name, text, gold,
        sigils > 0 ? [{ item: 'battle_sigil', count: sigils }] : []);
    }
    this.host.wake();
  }

  private trySupplyPickup(p: Player, session: Session, now: number): void {
    if (p.hp >= p.maxHp) return;
    for (let i = 0; i < session.supplies.length; i++) {
      const supply = session.supplies[i]!;
      if (Math.hypot(p.x - supply.x, p.z - supply.z) > FRONTLINE.supplyPickupRadius) continue;
      const amount = Math.min(FRONTLINE.supplyHeal, p.maxHp - p.hp);
      if (amount <= 0) return;
      p.hp += amount;
      session.supplies.splice(i, 1);
      const entry = this.participant(p, now);
      entry.lastActionAt = now;
      entry.points += FRONTLINE.supplyContribution;
      this.host.healed(p, amount);
      this.host.notice(p, `生命 +${amount}`);
      this.host.wake();
      return;
    }
  }

  private spawnSupply(session: Session, now: number): void {
    const rand = mulberry32((this.map.seed ^ Math.imul(session.slot + 1, 0x9e3779b1)
      ^ Math.imul(session.supplySerial + 1, 0x85ebca6b)) >>> 0);
    let spot: Point = { x: session.site.x, z: session.site.z };
    for (let attempt = 0; attempt < 12; attempt++) {
      const angle = rand() * Math.PI * 2;
      const radius = 8 + rand() * (FRONTLINE.supplyRadius - 8);
      const candidate = this.findSpot(session.site.x + Math.cos(angle) * radius,
        session.site.z + Math.sin(angle) * radius, 5, true);
      if (Math.hypot(candidate.x - session.site.x, candidate.z - session.site.z) > FRONTLINE.supplyRadius + 2) continue;
      if (session.supplies.some(s => Math.hypot(s.x - candidate.x, s.z - candidate.z) < 4)) continue;
      spot = candidate;
      break;
    }
    session.supplySerial++;
    session.supplies.push({
      id: session.supplySerial, kind: 'heal', x: spot.x, z: spot.z,
      expiresAt: now + FRONTLINE.supplyLifetimeMs,
    });
    this.host.wake();
  }

  private dropCore(now: number, x: number, z: number, text: string): void {
    const session = this.session!;
    session.carrier = undefined;
    session.carryAccumMs = 0;
    const preferred = !this.host.safe(x, z) && this.host.walkable(x, z)
      ? { x: round2(x), z: round2(z) }
      : this.findSpot(session.site.x, session.site.z, 8, false);
    const spot = this.findSpot(preferred.x, preferred.z, 4, true);
    session.core = { state: 'ground', x: spot.x, z: spot.z, pickupReadyAt: now + FRONTLINE.dropPickupDelayMs };
    this.notifyNear(session.site.x, session.site.z, FRONTLINE.radius + 24, text);
    this.host.wake();
  }

  private notifyNear(x: number, z: number, radius: number, text: string): void {
    for (const p of this.host.players()) {
      if (p.disconnectedUntil !== null) continue;
      if (Math.hypot(p.x - x, p.z - z) <= radius) this.host.notice(p, text);
    }
  }

  private campSpot(site: FrontlineSite, faction: Faction): Point {
    const sign = faction === 'stonewatch' ? -1 : 1;
    const preferred = this.findSpot(site.x + sign * FRONTLINE.campOffset, site.z, 12, true);
    return this.findSpot(preferred.x, preferred.z, 8, true);
  }

  /** 就近寻找可走且不在安全区内的落点；优先保留原坐标。 */
  private findSpot(x: number, z: number, radius: number, avoidSafe: boolean): Point {
    const ok = (px: number, pz: number): boolean => {
      if (px < 1 || pz < 1 || px > this.map.size - 1 || pz > this.map.size - 1) return false;
      if (!this.host.walkable(px, pz)) return false;
      return !avoidSafe || !this.host.safe(px, pz);
    };
    if (ok(x, z)) return { x: round2(x), z: round2(z) };
    const step = Math.max(1, Math.floor(radius / 8));
    for (let r = step; r <= radius; r += step) {
      for (let i = 0; i < 16; i++) {
        const angle = i * Math.PI / 8;
        const px = x + Math.cos(angle) * r, pz = z + Math.sin(angle) * r;
        if (ok(px, pz)) return { x: round2(px), z: round2(pz) };
      }
    }
    // 极端情况下退回地图中心的可走点，避免把核心或营地放到墙里。
    const cx = this.map.size * .5, cz = this.map.size * .75;
    return { x: round2(cx), z: round2(cz) };
  }
}

export type { Participant as FrontlineParticipant };
