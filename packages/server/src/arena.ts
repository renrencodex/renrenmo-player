import { ARENA } from '@mmo/shared';
import type { ArenaRecord, ArenaResult, ArenaView, DuelEndReason, GameMap, Point } from '@mmo/shared';
import type { Player } from './entity';

export interface ArenaHost {
  player(id: number): Player | undefined;
  teleport(p: Player, point: Point, now: number): void;
  startDuel(a: Player, b: Player, now: number): number | null;
  busy(p: Player, now: number): string | null;
  notice(p: Player, text: string): void;
  points(p: Player, amount: number): void;
  record(p: Player, result: 'win' | 'loss' | 'draw'): void;
  recordOf(p: Player): ArenaRecord;
  dayKey(): string;
  walkable(x: number, z: number): boolean;
  safe(x: number, z: number): boolean;
  dirty(): void;
}

interface Queued {
  playerId: number;
  since: number;
}

interface Active {
  opponentId: number;
  opponentName: string;
  opponentLevel: number;
  origin: Point;
  duelId: number;
  startedAt: number;
  until: number;
}

interface Ended {
  result: ArenaResult;
  reason: string;
  opponentName: string;
  endedAt: number;
  until: number;
  rewardPoints: number;
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

/** 1v1 决斗场队列与匹配；对决本身复用 Duels 的切磋保护与血量恢复。 */
export class Arena {
  private readonly queue = new Map<number, Queued>();
  private readonly active = new Map<number, Active>();
  private readonly ended = new Map<number, Ended>();
  private readonly pairDays = new Map<string, string>();
  private readonly spawns: [Point, Point];

  constructor(private readonly map: GameMap, private readonly host: ArenaHost) {
    this.spawns = this.findSpawns();
  }

  request(p: Player, op: 'queue' | 'leave', now: number): void {
    if (op === 'leave') {
      if (this.queue.delete(p.id)) {
        this.host.notice(p, '已取消决斗场排队。');
        this.host.dirty();
      } else if (this.active.has(p.id)) {
        this.host.notice(p, '正在决斗场对战中，可在状态栏认输。');
      }
      return;
    }
    if (this.active.has(p.id)) {
      this.host.notice(p, '你已在决斗场对战中。');
      return;
    }
    if (this.queue.has(p.id)) return;
    if (p.dead || p.disconnectedUntil !== null) {
      this.host.notice(p, '当前无法进入决斗场。');
      return;
    }
    const problem = this.host.busy(p, now);
    if (problem) {
      this.host.notice(p, problem);
      return;
    }
    this.ended.delete(p.id);
    this.queue.set(p.id, { playerId: p.id, since: now });
    this.host.notice(p, '已进入决斗场排队，等待对手。');
    this.host.dirty();
    this.matchmake(now);
  }

  onDisconnect(p: Player): void {
    if (this.queue.delete(p.id)) this.host.dirty();
  }

  onLeave(p: Player): void {
    this.queue.delete(p.id);
    this.active.delete(p.id);
    this.ended.delete(p.id);
  }

  update(now: number): void {
    for (const [id, info] of this.ended) if (now >= info.until) this.ended.delete(id);
    for (const id of [...this.queue.keys()]) {
      const p = this.host.player(id);
      if (!p || p.dead || p.disconnectedUntil !== null) {
        this.queue.delete(id);
        if (p && p.disconnectedUntil === null) this.host.notice(p, '已离开决斗场排队。');
        this.host.dirty();
        continue;
      }
      const problem = this.host.busy(p, now);
      if (problem) {
        this.queue.delete(id);
        this.host.notice(p, problem);
        this.host.dirty();
      }
    }
    this.matchmake(now);
  }

  originOf(playerId: number): Point | undefined {
    return this.active.get(playerId)?.origin;
  }

  onDuelFinished(players: [Player, Player], reason: DuelEndReason, winnerId: number | undefined, now: number): void {
    if (!this.active.has(players[0].id) && !this.active.has(players[1].id)) return;
    let base: 'cancelled' | 'draw' | 'decided' = 'cancelled';
    let effectiveWinner = winnerId;
    let leaverId = 0;
    if (reason === 'defeated' || reason === 'surrender') {
      base = effectiveWinner === undefined ? 'cancelled' : 'decided';
    } else if (reason === 'timeout') {
      base = 'draw';
    } else if (reason === 'disconnected') {
      const gone = players.find(p => p.disconnectedUntil !== null);
      if (gone) {
        effectiveWinner = players.find(p => p !== gone)!.id;
        leaverId = gone.id;
        base = 'decided';
      }
    }
    const pairFresh = (base === 'decided' || base === 'draw') && this.claimPair(players[0], players[1]);
    for (const p of players) {
      const info = this.active.get(p.id);
      if (!info) continue;
      this.active.delete(p.id);
      let result: ArenaResult = base === 'decided' ? (effectiveWinner === p.id ? 'win' : 'loss') : base;
      const rewardPoints = !pairFresh || p.id === leaverId ? 0
        : result === 'win' ? ARENA.winPoints : result === 'loss' ? ARENA.lossPoints
        : result === 'draw' ? ARENA.drawPoints : 0;
      if (result === 'win' || result === 'loss' || result === 'draw') {
        this.host.record(p, result);
        if (rewardPoints > 0) this.host.points(p, rewardPoints);
      }
      if (this.host.player(p.id)) this.host.teleport(p, info.origin, now);
      this.ended.set(p.id, {
        result, reason, opponentName: info.opponentName, endedAt: now,
        until: now + ARENA.endedShowMs, rewardPoints,
      });
      const label = result === 'win' ? '决斗场胜利' : result === 'loss' ? '决斗场失败'
        : result === 'draw' ? '决斗场平局' : '决斗场对决已取消';
      const text = rewardPoints > 0 ? `${label}，对战积分 +${rewardPoints}。` : `${label}。`;
      this.host.notice(p, text);
    }
    this.host.dirty();
  }

  view(p: Player, now: number): ArenaView | null {
    const record = this.host.recordOf(p);
    const active = this.active.get(p.id);
    if (active) {
      return {
        phase: 'active', record, duelId: active.duelId, until: active.until,
        opponentId: active.opponentId, opponentName: active.opponentName, opponentLevel: active.opponentLevel,
      };
    }
    const ended = this.ended.get(p.id);
    if (ended && now < ended.until) {
      return {
        phase: 'ended', record, result: ended.result, reason: ended.reason, opponentName: ended.opponentName,
        endedAt: ended.endedAt, until: ended.until, rewardPoints: ended.rewardPoints,
      };
    }
    const queued = this.queue.get(p.id);
    if (queued) {
      return { phase: 'queued', record, queuedSince: queued.since, queueSize: this.queue.size };
    }
    return null;
  }

  private matchmake(now: number): void {
    for (;;) {
      const list = [...this.queue.values()]
        .map(q => ({ q, p: this.host.player(q.playerId) }))
        .filter((entry): entry is { q: Queued; p: Player } =>
          !!entry.p && !entry.p.dead && entry.p.disconnectedUntil === null && !this.active.has(entry.p.id)
          && !this.host.busy(entry.p, now));
      let best: { a: { q: Queued; p: Player }; b: { q: Queued; p: Player }; diff: number } | null = null;
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!, b = list[j]!;
        const diff = Math.abs(a.p.level - b.p.level);
        const expanded = now - a.q.since >= ARENA.waitExpandMs && now - b.q.since >= ARENA.waitExpandMs;
        if (diff > ARENA.maxLevelGap && !expanded) continue;
        if (!best || diff < best.diff || (diff === best.diff && Math.max(a.q.since, b.q.since) < Math.max(best.a.q.since, best.b.q.since))) {
          best = { a, b, diff };
        }
      }
      if (!best) return;
      this.queue.delete(best.a.p.id);
      this.queue.delete(best.b.p.id);
      const a = best.a.p, b = best.b.p;
      a.conn.send({ t: 'pvpNotice', text: `决斗场匹配成功，对手：${b.name}。` });
      b.conn.send({ t: 'pvpNotice', text: `决斗场匹配成功，对手：${a.name}。` });
      const gameMap = this.spawns;
      const originA = { x: a.x, z: a.z }, originB = { x: b.x, z: b.z };
      this.host.teleport(a, gameMap[0], now);
      this.host.teleport(b, gameMap[1], now);
      const duelId = this.host.startDuel(a, b, now);
      if (duelId === null) {
        this.host.teleport(a, originA, now);
        this.host.teleport(b, originB, now);
        this.queue.set(a.id, { playerId: a.id, since: best.a.q.since });
        this.queue.set(b.id, { playerId: b.id, since: best.b.q.since });
        this.host.notice(a, '决斗场匹配失败，已重新排队。');
        this.host.notice(b, '决斗场匹配失败，已重新排队。');
        return;
      }
      const until = now + ARENA.durationMs;
      this.active.set(a.id, {
        opponentId: b.id, opponentName: b.name, opponentLevel: b.level,
        origin: originA, duelId, startedAt: now, until,
      });
      this.active.set(b.id, {
        opponentId: a.id, opponentName: a.name, opponentLevel: a.level,
        origin: originB, duelId, startedAt: now, until,
      });
      this.ended.delete(a.id); this.ended.delete(b.id);
      this.host.dirty();
    }
  }

  /** 同一对角色每天只结算一次决斗场战功，和野外悬赏/对战积分的每日配对互不影响。 */
  private claimPair(a: Player, b: Player): boolean {
    const day = this.host.dayKey();
    if (this.pairDays.size > 512) this.pairDays.clear();
    const key = `${day}:${Math.min(a.characterId, b.characterId)}:${Math.max(a.characterId, b.characterId)}`;
    if (this.pairDays.has(key)) return false;
    this.pairDays.set(key, day);
    return true;
  }

  private findSpawns(): [Point, Point] {
    const anchor = this.map.landmarks.find(site => site.kind === 'ruins')
      ?? this.map.landmarks.find(site => site.kind === 'outpost')
      ?? { x: this.map.size * .25, z: this.map.size * .75 };
    const first = this.findSpot(anchor.x, anchor.z, 24) ?? { x: round2(anchor.x), z: round2(anchor.z) };
    const directions = 16;
    for (const radius of [ARENA.spawnGap, ARENA.spawnGap + 2, ARENA.spawnGap - 2, ARENA.spawnGap + 4]) {
      for (let i = 0; i < directions; i++) {
        const angle = i * Math.PI * 2 / directions;
        const cand = this.findSpot(first.x + Math.cos(angle) * radius, first.z + Math.sin(angle) * radius, 3);
        if (cand && Math.hypot(cand.x - first.x, cand.z - first.z) >= ARENA.spawnGap - 1) return [first, cand];
      }
    }
    return [first, this.findSpot(first.x + ARENA.spawnGap, first.z, 6) ?? first];
  }

  private findSpot(x: number, z: number, radius: number): Point | null {
    const ok = (px: number, pz: number): boolean => px >= 1 && pz >= 1 && px <= this.map.size - 1 && pz <= this.map.size - 1
      && this.host.walkable(px, pz) && !this.host.safe(px, pz);
    if (ok(x, z)) return { x: round2(x), z: round2(z) };
    for (let r = 1; r <= radius; r++) {
      for (let i = 0; i < 16; i++) {
        const angle = i * Math.PI / 8;
        const px = x + Math.cos(angle) * r, pz = z + Math.sin(angle) * r;
        if (ok(px, pz)) return { x: round2(px), z: round2(pz) };
      }
    }
    return null;
  }
}
