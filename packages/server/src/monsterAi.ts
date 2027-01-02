import { frostSpeedFactor } from '@mmo/shared';
import {
  ATTACK_RANGE, AMBIENT_CANDIDATES, AMBIENT_PATH_BUDGET, AMBIENT_PATH_EXPANSIONS, AMBIENT_PATH_TIMEOUT,
  MAX_MONSTER_PATHFINDS_PER_TICK, MEME_MONSTER_ATTACKS, MEME_MONSTER_TUNING, MONSTER_AMBIENT,
  MONSTER_CORPSE_MS, MONSTER_LEASH_RADIUS, MONSTER_LOSE_RADIUS, MONSTER_RECOVERY, MONSTER_THINK_MS,
  TICK_MS, TICK_RATE, mulberry32, setPath, stepMover, unlockedMonsterSkills,
  addThreat, chooseThreatTarget, THREAT_ENABLED, THREAT_INITIAL, validThreatIds,
} from '@mmo/shared';
import type {
  MemeMonsterTrait, MonsterBuffSpec, MonsterCastInfo, MonsterFxId, MonsterSkillDef,
  MonsterSummonSpec, MonsterZoneSpec, Pathfinder, Point, RegularMonsterKind,
} from '@mmo/shared';
import type { Character, Monster, MonsterAction, MonsterBuff, Player } from './entity';
import { MonsterSeparation } from './separation';
import { MonsterRespawns } from './monsterRespawns';
import { clearThreat, forgetThreat } from './threat';

/** 同一只怪物两次追击寻路的最小间隔。 */
const REPATH_MS = 300;
const REPATH_DISTANCE = 1;
const CHASE_PATH_EXPANSIONS = 1500;
const UNREACHABLE_RETRY_MS = 2000;
const HOME_DISTANCE = 0.6;
const DT = 1 / TICK_RATE;
const THINK_TICKS = Math.max(1, Math.round(MONSTER_THINK_MS / TICK_MS));

/** 怪物 AI 需要世界提供的能力。 */
export interface AiHost {
  readonly pathfinder: Pathfinder;
  playersNear(m: Monster): readonly Player[];
  findPlayer(id: number): Player | undefined;
  inSafeZone(x: number, z: number): boolean;
  dealDamage(attacker: Character, target: Character, amount: number, now: number, fx?: { crit?: true; monsterSkill?: string; interrupted?: true; vulnerable?: true; monsterDot?: 'burn' | 'spore' | 'bleed' }): number | false;
  healed(m: Monster, amount: number): void;
  slowed(p: Player, until: number, now: number): void;
  /** 把技能附带的减速、定身、眩晕、诅咒、破绽与持续伤害交给世界结算。 */
  onSkillHit?(m: Monster, p: Player, skill: MonsterSkillDef, now: number): void;
  moved(m: Monster): void;
  hide(m: Monster): void;
  show(m: Monster): void;
  canRespawn(m: Monster, point: Point): boolean;
  /** 普通怪死亡时按所在栖息地被清空的程度缩短重生等待；缺省不缩放。 */
  respawnDelayScale?(m: Monster): number;
  targetChanged(m: Monster, previousId: number): void;
  rareSpawned?(m: Monster): void;
  memeAggroed?(m: Monster): void;
  memeFled?(m: Monster): void;
  memeStrike?(m: Monster, text: string): void;
  memeReroll?(m: Monster): void;
  /** 广播或清除技能预警。 */
  cast?(m: Monster, cast: MonsterCastInfo | null): void;
  /** 广播护盾、破绽、阶段等状态。 */
  monsterState?(m: Monster): void;
  /** 创建持续地面区域。 */
  createZone?(m: Monster, spec: MonsterZoneSpec, x: number, z: number, now: number): void;
  /** 生成召唤物。 */
  spawnMinion?(m: Monster, spec: MonsterSummonSpec, now: number): void;
  /** 把增益扩散给附近的同类怪物。 */
  buffNearby?(m: Monster, buff: MonsterBuffSpec, now: number): void;
  /** 怪物受到攻击的通知（词缀、破绽等由世界调用）。 */
  effectsChanged?(target: Player | Monster, now: number): void;
}

const MEME_FX: Record<MemeMonsterTrait, MonsterFxId> = {
  enrage: 'aura', flee: 'slash', thorns: 'bone', split: 'summon', explode: 'lava', feast: 'bite',
  wail: 'howl', ambush: 'slash', slack: 'sleep', snub: 'slash', cheer: 'roar', ranged: 'spear',
  grind: 'slash', bounce: 'bone', boast: 'aura', sneeze: 'spore', dodge: 'aura', kpi: 'shell',
  sticky: 'portal', laststand: 'aura', lazy: 'sleep', sleepy: 'roar', clumsy: 'tremor',
  nightowl: 'curse', frosty: 'frost', emo: 'curse',
};

function memeSkillDef(meme: MemeMonsterTrait): MonsterSkillDef {
  const style = MEME_MONSTER_ATTACKS[meme];
  return {
    id: `meme_${meme}`, name: meme, unlockLevel: 1, description: '梗怪专属招式', use: 'basic',
    intervalMs: style.intervalMs, windupMs: style.windupMs, hits: style.hits, gapMs: style.gapMs,
    damageScale: style.damageScale ?? 1, reach: style.reach, lunge: style.lunge, stepBack: style.stepBack,
    lifesteal: style.lifesteal, slowMs: style.slowMs, shape: style.aoe ? 'circle' : undefined,
    radius: style.aoe, at: style.aoeAt === 'target' ? 'target' : style.aoe ? 'self' : undefined,
    heavy: style.heavy, fx: MEME_FX[meme] ?? 'slash',
  };
}
const MEME_SKILLS = Object.fromEntries(
  (Object.keys(MEME_MONSTER_ATTACKS) as MemeMonsterTrait[]).map(meme => [meme, memeSkillDef(meme)]),
) as Record<MemeMonsterTrait, MonsterSkillDef>;
const ENRAGED_SKILL: MonsterSkillDef = {
  ...MEME_SKILLS.enrage, ...(() => {
    const style = MEME_MONSTER_TUNING.enrage.enragedAttack;
    return { intervalMs: style.intervalMs, hits: style.hits, gapMs: style.gapMs, damageScale: style.damageScale };
  })(),
};

/** 破绽与状态倍率，世界结算伤害时直接调用。 */
export function monsterDamageTakenMultiplier(m: Monster, now: number): number {
  let value = 1;
  if ((m.staggerUntil ?? 0) > now) value *= m.staggerDamageMult ?? 1.2;
  for (const buff of m.monsterBuffs ?? []) if (buff.until > now && buff.damageTakenMult !== undefined) value *= buff.damageTakenMult;
  return value;
}

export class MonsterAi {
  pathfinds = 0;
  private pathBudget = 0;
  private readonly separation = new MonsterSeparation();
  private readonly respawns: MonsterRespawns;
  private readonly unreachableUntil = new WeakMap<Monster, WeakMap<Player, number>>();
  private readonly ambient = new WeakMap<Monster, { random: () => number; next: number; started: number; points: Point[]; index: number }>();
  private cursor = 0;

  constructor(private readonly host: AiHost, private readonly seed = 0) {
    this.respawns = new MonsterRespawns(seed);
  }

  private activity(m: Monster, now: number) {
    let state = this.ambient.get(m);
    if (!state) {
      const random = mulberry32(this.seed ^ Math.imul(m.id, 0x9e3779b9) ^ Math.imul(Math.floor(m.homeX * 100), 31) ^ Math.floor(m.homeZ * 100));
      state = { random, next: now + 1000 + random() * 4000, started: now, points: [], index: 0 };
      this.ambient.set(m, state);
    }
    return state;
  }

  private rest(m: Monster, now: number): void {
    if (m.monsterKind === 'ancientDragon') return;
    const state = this.activity(m, now), config = MONSTER_AMBIENT[m.monsterKind];
    m.ai = 'idle'; m.path = null; m.moving = false;
    m.fleeing = false;
    state.next = now + config.pause[0] + state.random() * (config.pause[1] - config.pause[0]);
  }

  private updateAmbient(monsters: readonly Monster[], now: number): void {
    let budget = Math.min(AMBIENT_PATH_BUDGET, this.pathBudget);
    for (let offset = 0; offset < monsters.length; offset++) {
      const i = (this.cursor + offset) % monsters.length, m = monsters[i]!;
      if (m.eventKind || m.action || m.motion || m.dead || !m.inWorld || m.relicGuard || m.monsterKind === 'ancientDragon' || m.ai !== 'idle') continue;
      const observed = this.host.playersNear(m).length > 0;
      if (!observed && m.x === m.homeX && m.z === m.homeZ) continue;
      const state = this.activity(m, now), config = MONSTER_AMBIENT[m.monsterKind];
      if (now < state.next) continue;
      if (budget <= 0) { this.cursor = i; return; }
      let target: Point | undefined = observed ? undefined : { x: m.homeX, z: m.homeZ };
      if (observed && config.mode === 'patrol' && state.points.length >= 2 && !(state.points.length === 2 && state.index % 2 === 0)) target = state.points[state.index % state.points.length];
      for (let attempt = 0; !target && attempt < AMBIENT_CANDIDATES; attempt++) {
        const angle = state.random() * Math.PI * 2, radius = Math.sqrt(state.random()) * config.radius;
        const candidate = { x: m.homeX + Math.cos(angle) * radius, z: m.homeZ + Math.sin(angle) * radius };
        if (distance(m.x, m.z, candidate.x, candidate.z) >= 1 && this.host.pathfinder.lineOfSight(candidate.x, candidate.z, candidate.x, candidate.z)) target = candidate;
      }
      state.next = now + 2000 + state.random() * 2000;
      if (!target) {
        if (observed && config.mode === 'patrol' && state.points.length === 2) { state.points.push(...state.points); state.index = 0; }
        continue;
      }
      budget--; this.pathBudget--; this.pathfinds++;
      const path = this.host.pathfinder.findPath(m.x, m.z, target.x, target.z, AMBIENT_PATH_EXPANSIONS);
      if (!path || path.some(p => distance(p.x, p.z, m.homeX, m.homeZ) > config.radius)) {
        if (observed && config.mode === 'patrol' && state.points.length === 2) { state.points.push(...state.points); state.index = 0; }
        continue;
      }
      if (observed && config.mode === 'patrol' && state.points.length < 2) {
        state.points = [target, { x: m.homeX, z: m.homeZ }]; state.index = 0;
      } else if (observed && config.mode === 'patrol' && state.points.length === 2 && state.index % 2 === 0) {
        state.points.push(target, { x: m.homeX, z: m.homeZ }); state.index = 2;
      }
      if (observed) state.index++;
      state.started = now; m.ai = config.mode; setPath(m, path);
    }
    this.cursor = monsters.length ? (this.cursor + 1) % monsters.length : 0;
  }

  update(monsters: readonly Monster[], now: number): void {
    this.pathBudget = MAX_MONSTER_PATHFINDS_PER_TICK;
    for (const m of monsters) {
      if (m.eventKind) continue;
      if (m.dead) { this.updateDead(m, now); continue; }
      this.tickMonsterState(m, now);
      if (m.motion || m.monsterKind === 'ancientDragon') continue;
      if ((m.slackUntil ?? 0) > now) { m.moving = false; continue; }
      if ((m.stunnedUntil ?? 0) > now) { m.moving = false; this.cancelAction(m, now); continue; }
      if ((m.staggerUntil ?? 0) > now) {
        m.moving = false;
        this.cancelAction(m, now);
        // 破绽期间仍继续脱战恢复计时与返家寻路。
        if (m.recovery && now >= m.recovery.nextAt) this.recover(m, now);
        continue;
      }
      if (m.slacked && !m.revived) {
        m.revived = true;
        m.reviveReady = true;
        m.memeLineAt = 0;
      }
      if (m.tauntBy !== null) {
        if (!this.chaseable(m, m.tauntBy)) forgetThreat(m, m.tauntBy);
        else if (now >= m.tauntUntil) {
          m.tauntBy = null; m.tauntUntil = 0; m.nextThinkAt = 0;
        }
      }
      if (now >= m.nextThinkAt) {
        const stagger = m.nextThinkAt < 0 ? (m.id % THINK_TICKS) * TICK_MS : 0;
        m.nextThinkAt = now + MONSTER_THINK_MS + stagger;
        this.think(m, now);
      }
      if (m.ai === 'chase') this.fight(m, now);
      if (m.action) {
        // 蓄力/连击期间站定，由技能结算处理扑咬与伤害。
        m.moving = false;
      } else if (m.path) {
        const ambient = m.ai === 'wander' || m.ai === 'patrol';
        const scale = this.speedScale(m, now) * (ambient ? MONSTER_AMBIENT[m.monsterKind].speed : 1);
        m.moving = stepMover(m, m.moveSpeed * scale * frostSpeedFactor(false, m.frostUntil, now) * DT);
        this.host.moved(m);
        if (m.ai === 'chase' && this.host.inSafeZone(m.x, m.z)) this.startReturn(m, now);
      } else {
        m.moving = false;
      }
      if ((m.ai === 'wander' || m.ai === 'patrol') && (!m.path || now - this.activity(m, now).started >= AMBIENT_PATH_TIMEOUT)) this.rest(m, now);
      if (m.ai === 'return' && !m.path && distance(m.x, m.z, m.homeX, m.homeZ) < HOME_DISTANCE) this.rest(m, now);
      if (m.recovery && now >= m.recovery.nextAt) this.recover(m, now);
    }
    this.respawns.update(monsters, now, (m, point) => this.host.canRespawn(m, point), (m, point, at) => this.respawn(m, point, at));
    this.updateAmbient(monsters, now);
    this.separation.update(monsters, this.host);
  }

  /** 经验与移速倍率：逃跑、破防、熬夜、姿态、精英词缀、技能增益与血腥追猎。 */
  private speedScale(m: Monster, now: number): number {
    let scale = (m.fleeing ? MEME_MONSTER_TUNING.flee.speedMultiplier : 1) *
      (m.enraged ? MEME_MONSTER_TUNING.enrage.speedMultiplier : 1) *
      (this.excited(m) ? MEME_MONSTER_TUNING.nightowl.speedMultiplier : 1) *
      (m.meme === 'sticky' && m.ai === 'chase' ? MEME_MONSTER_TUNING.sticky.speedMultiplier : 1);
    for (const buff of m.monsterBuffs ?? []) if (buff.until > now && buff.speedMult !== undefined) scale *= buff.speedMult;
    if (this.hasPassive(m, 'bloodHunt')) {
      const target = this.host.findPlayer(m.targetId);
      if (target && !target.dead && target.hp / target.maxHp <= .4) scale *= 1.2;
    }
    return scale;
  }

  private buffValue(m: Monster, key: 'damageMult' | 'attackSpeedMult' | 'damageTakenMult', now: number): number {
    let value = 1;
    for (const buff of m.monsterBuffs ?? []) if (buff.until > now && buff[key] !== undefined) value *= buff[key]!;
    return value;
  }


  private hasPassive(m: Monster, passive: string): boolean {
    if (m.meme || m.monsterKind === 'ancientDragon') return false;
    return unlockedMonsterSkills(m.monsterKind as RegularMonsterKind, m.level).some(skill => skill.passive === passive);
  }

  private tickMonsterState(m: Monster, now: number): void {
    if (m.monsterBuffs?.length) {
      const before = m.monsterBuffs.length;
      const expired = m.monsterBuffs.filter(buff => buff.until <= now);
      m.monsterBuffs = m.monsterBuffs.filter(buff => buff.until > now);
      for (const buff of expired) {
        if (buff.fatigueMs) {
          m.staggerUntil = Math.max(m.staggerUntil ?? 0, now + buff.fatigueMs);
          m.staggerDamageMult = 1.2;
          this.host.monsterState?.(m);
        }
      }
      if (m.monsterBuffs.length !== before) this.host.effectsChanged?.(m, now);
    }
    if (m.shieldUntil && m.shieldUntil <= now) {
      m.shield = 0; m.shieldUntil = undefined;
      this.host.monsterState?.(m);
    }
    if (m.staggerUntil && m.staggerUntil <= now) {
      m.staggerUntil = undefined; m.staggerDamageMult = undefined;
      this.host.monsterState?.(m);
    }
    if (m.affixes?.includes('shielded') && !m.dead && (m.ai === 'chase' || m.action)) {
      if (!m.nextAffixAt) m.nextAffixAt = now + 6000;
      else if (now >= m.nextAffixAt) {
        m.nextAffixAt = now + 10000;
        m.shield = Math.max(m.shield ?? 0, Math.round(m.maxHp * .1));
        m.shieldUntil = now + 6000;
        this.host.monsterState?.(m);
      }
    }
    if (m.affixes?.includes('summoner') && !m.dead && m.ai === 'chase') {
      if (!m.nextAffixAt) m.nextAffixAt = now + 8000;
      else if (now >= m.nextAffixAt) {
        m.nextAffixAt = now + 16000;
        this.host.spawnMinion?.(m, { kind: m.monsterKind as RegularMonsterKind, count: 1, hpRatio: .3, damageRatio: .4, fx: 'summon' }, now);
      }
    }
  }

  onDamaged(m: Monster, attacker: Player, now: number): void {
    if (m.dead || m.fleeing) return;
    m.receivedHits = (m.receivedHits ?? 0) + 1;
    if (m.meme === 'sleepy' && !m.woken) {
      m.woken = true;
      m.nextAttackAt = 0;
      this.host.memeStrike?.(m, '「谁啊……大早上的，吵死了。」');
    }
    if (m.meme === 'flee' && m.hp > 0 && m.hp <= m.maxHp * MEME_MONSTER_TUNING.flee.hpRatio) {
      m.fleeing = true;
      this.startReturn(m, now);
      this.host.memeFled?.(m);
      return;
    }
    if (m.affixes?.includes('berserk') && !m.passiveUsed?.berserk && m.hp > 0 && m.hp <= m.maxHp * .3) {
      m.passiveUsed = { ...(m.passiveUsed ?? {}), berserk: true };
      this.addBuff(m, { id: 'affixBerserk', durationMs: 12000, damageMult: 1.3, speedMult: 1.2 }, now);
      this.host.memeStrike?.(m, `「${m.name}」进入狂暴！`);
    }
    // 新物种生命阈值技能。
    this.checkThresholds(m, now);
    if ((m.ai !== 'idle' && m.ai !== 'wander' && m.ai !== 'patrol' && m.ai !== 'return') ||
      (m.ai === 'return' && distance(m.x, m.z, m.homeX, m.homeZ) > MONSTER_LEASH_RADIUS)) return;
    this.startChase(m, attacker, now);
    m.nextThinkAt = 0;
  }

  private checkThresholds(m: Monster, now: number): void {
    if (m.meme || m.clone || m.dead || m.hp <= 0 || m.monsterKind === 'ancientDragon') return;
    const skills = unlockedMonsterSkills(m.monsterKind as RegularMonsterKind, m.level);
    for (const skill of skills) {
      if (skill.use !== 'threshold' || !skill.thresholdHp) continue;
      if (m.passiveUsed?.[skill.id]) continue;
      if (m.hp / m.maxHp > skill.thresholdHp) continue;
      m.passiveUsed = { ...(m.passiveUsed ?? {}), [skill.id]: true };
      this.resolveSkillEffects(m, skill, m, now, 0);
      this.host.memeStrike?.(m, `「${m.name}」触发了「${skill.name}」。`);
    }
  }

  onDeath(m: Monster, now: number): void {
    this.ambient.delete(m);
    this.unreachableUntil.delete(m);
    m.recovery = undefined;
    m.ai = 'idle';
    m.action = undefined;
    m.castInfo = undefined;
    m.riposteAt = 0;
    m.strikes = 0;
    m.reviveReady = false;
    m.attackStep = 0;
    m.monsterBuffs = undefined;
    m.shield = 0;
    m.shieldUntil = undefined;
    if (m.targetId) { const previous = m.targetId; m.targetId = 0; this.host.targetChanged(m, previous); }
    m.path = null;
    m.moving = false;
    m.hideAt = now + MONSTER_CORPSE_MS;
    clearThreat(m);
    this.respawns.onDeath(m, now, this.host.respawnDelayScale?.(m));
  }

  private startChase(m: Monster, target: Player, now: number): void {
    this.unreachableUntil.get(m)?.delete(target);
    m.recovery = undefined;
    m.ai = 'chase';
    m.path = null; m.moving = false; m.nextPathAt = 0;
    this.setTarget(m, target.id, now);
    if (!m.threat.has(target.id)) addThreat(m.threat, target.id, THREAT_INITIAL, now);
    if (m.memeTaunt && !m.memeTaunted) {
      m.memeTaunted = true;
      this.host.memeAggroed?.(m);
    }
    if (!m.meme && !m.memeTaunted) {
      m.memeTaunted = true;
      this.host.memeAggroed?.(m);
    }
  }

  private setTarget(m: Monster, targetId: number, now: number): void {
    if (m.targetId === targetId) return;
    const previous = m.targetId;
    m.targetId = targetId;
    m.threatSwitchAt = now;
    m.path = null;
    m.nextPathAt = 0;
    this.host.targetChanged(m, previous);
  }

  private think(m: Monster, now: number): void {
    if (m.fleeing) { if (!m.path) this.pathHome(m); return; }
    const taunt = this.tauntTarget(m, now);
    if (taunt && m.ai !== 'chase') this.startChase(m, taunt, now);
    if (m.ai === 'chase') {
      this.thinkChase(m, now);
    } else if (m.ai === 'return') {
      if (!m.path) this.pathHome(m);
    } else {
      if (m.meme === 'snub') return;
      const target = this.findTarget(m, now);
      if (!target) return;
      if (this.closeEnough(m, target)) this.startChase(m, target, now);
      else this.pathToTarget(m, target, now);
    }
  }

  private findTarget(m: Monster, now: number): Player | null {
    let best: Player | null = null;
    let bestDistance = Infinity;
    const retries = this.unreachableUntil.get(m);
    for (const p of this.host.playersNear(m)) {
      if (p.disconnectedUntil !== null) continue;
      const d = distance(m.x, m.z, p.x, p.z);
      if (d <= bestDistance && d <= m.aggroRadius && !this.host.inSafeZone(p.x, p.z)) {
        if ((retries?.get(p) ?? 0) > now && !this.host.pathfinder.lineOfSight(m.x, m.z, p.x, p.z)) continue;
        best = p;
        bestDistance = d;
      }
    }
    return best;
  }

  private thinkChase(m: Monster, now: number): void {
    if (distance(m.x, m.z, m.homeX, m.homeZ) > MONSTER_LEASH_RADIUS) { this.startReturn(m, now); return; }
    const target = THREAT_ENABLED ? this.threatTarget(m, now) : this.heldTarget(m);
    if (!target) { this.startReturn(m, now); return; }
    if (this.closeEnough(m, target)) return;
    const needPath = !m.path || distance(target.x, target.z, m.chaseX, m.chaseZ) > REPATH_DISTANCE;
    if (!needPath || now < m.nextPathAt) return;
    this.pathToTarget(m, target, now);
  }

  private pathToTarget(m: Monster, target: Player, now: number): void {
    if (this.pathBudget === 0) { m.nextThinkAt = now; return; }
    this.pathBudget--;
    this.pathfinds++;
    const path = this.host.pathfinder.findPath(m.x, m.z, target.x, target.z, CHASE_PATH_EXPANSIONS);
    const acquiring = m.ai !== 'chase';
    if (!path || (acquiring && path.some(p => distance(p.x, p.z, m.homeX, m.homeZ) > MONSTER_LEASH_RADIUS))) {
      let retries = this.unreachableUntil.get(m);
      if (!retries) { retries = new WeakMap(); this.unreachableUntil.set(m, retries); }
      retries.set(target, now + UNREACHABLE_RETRY_MS);
      if (!acquiring) this.startReturn(m, now);
      return;
    }
    if (acquiring) this.startChase(m, target, now);
    m.nextPathAt = now + REPATH_MS;
    setPath(m, path);
    m.chaseX = target.x;
    m.chaseZ = target.z;
  }

  private heldTarget(m: Monster): Player | null {
    const target = this.host.findPlayer(m.targetId);
    return target && !target.dead && target.disconnectedUntil === null && !this.host.inSafeZone(target.x, target.z) &&
      distance(m.x, m.z, target.x, target.z) <= MONSTER_LOSE_RADIUS ? target : null;
  }

  private threatTarget(m: Monster, now: number): Player | null {
    const taunt = this.tauntTarget(m, now);
    if (taunt) { this.setTarget(m, taunt.id, now); return taunt; }
    const id = chooseThreatTarget(m.threat, validThreatIds(m.threat, playerId => this.chaseable(m, playerId)), now, m.targetId, m.threatSwitchAt);
    const target = id ? this.host.findPlayer(id) : undefined;
    if (!target) return null;
    this.setTarget(m, id, now);
    return target;
  }

  private chaseable(m: Monster, playerId: number): boolean {
    const p = this.host.findPlayer(playerId);
    return !!p && !p.dead && p.disconnectedUntil === null && !this.host.inSafeZone(p.x, p.z) &&
      distance(m.x, m.z, p.x, p.z) <= MONSTER_LOSE_RADIUS;
  }

  private tauntTarget(m: Monster, now: number): Player | null {
    if (m.tauntBy === null || m.tauntUntil <= now) return null;
    return this.host.findPlayer(m.tauntBy) ?? null;
  }

  /** 每个 tick 检查：贴近目标就站住，够得着就选招出手。 */
  private fight(m: Monster, now: number): void {
    const current = this.host.findPlayer(m.targetId);
    const valid = current && !current.dead && current.disconnectedUntil === null && !this.host.inSafeZone(current.x, current.z);
    if (!valid) { this.cancelAction(m, now); return; }
    const foe = current!;
    if (m.action) { this.tickAction(m, foe, now); return; }
    if (this.riposte(m, foe, now)) return;
    if (m.meme === 'kpi') {
      const tuning = MEME_MONSTER_TUNING.kpi;
      if (!m.kpiAt) m.kpiAt = now + tuning.everyMs;
      else if (now >= m.kpiAt) {
        m.kpiAt = now + tuning.everyMs;
        const heal = Math.min(m.maxHp - m.hp, Math.round(m.maxHp * tuning.healRatio));
        if (heal > 0) { m.hp += heal; this.host.healed(m, heal); }
      }
    }
    if (m.meme === 'nightowl' && !m.nightowlAt && m.hp <= m.maxHp * MEME_MONSTER_TUNING.nightowl.hpRatio) {
      m.nightowlAt = now;
      m.intervalScale = Math.min(m.intervalScale ?? 1, MEME_MONSTER_TUNING.nightowl.intervalScale);
      this.host.memeStrike?.(m, '「这个点还不睡？那正好，我也不困。」');
    }
    if (m.meme === 'lazy') {
      const tuning = MEME_MONSTER_TUNING.lazy;
      if (!m.lazyAt) m.lazyAt = now + tuning.everyMs;
      else if (now >= m.lazyAt) {
        m.lazyUntil = now + tuning.slackMs;
        m.lazyAt = m.lazyUntil + tuning.everyMs;
        this.cancelAction(m, now);
        this.host.memeStrike?.(m, '「先歇会儿，摸会儿鱼……」');
      }
      if (now < (m.lazyUntil ?? 0)) { m.moving = false; return; }
    }
    const skills = this.availableSkills(m);
    const basics = skills.filter(skill => skill.use === 'basic');
    const basic = basics.length ? basics[(m.attackStep ?? 0) % basics.length]! : undefined;
    const basicReady = !!basic && this.inRangeFor(m, foe, basic) &&
      this.host.pathfinder.lineOfSight(m.x, m.z, foe.x, foe.z);
    if (basicReady && this.closeEnough(m, foe)) m.path = null;
    if (now < m.nextAttackAt) return;
    // 起手先用一次基础攻击，之后优先尝试可用的特殊技能（包括远程与地面技能）。
    const openBasic = basics.length > 0 && (m.attackStep ?? 0) === 0;
    for (const skill of openBasic ? [] : skills) {
      if (skill.use !== 'special') continue;
      if (!this.skillReady(m, skill, now)) continue;
      if (!this.skillStartable(m, foe, skill, now)) continue;
      if (skill.hardOnly && !this.host.pathfinder.lineOfSight(m.x, m.z, foe.x, foe.z)) continue;
      this.startSkill(m, foe, skill, now);
      return;
    }
    if (!basicReady) return;
    this.startSkill(m, foe, basic, now);
    m.attackStep = ((m.attackStep ?? 0) + 1) % basics.length;
  }

  private availableSkills(m: Monster): readonly MonsterSkillDef[] {
    if (m.meme) {
      if (m.meme === 'enrage' && m.enraged) return [ENRAGED_SKILL];
      return [MEME_SKILLS[m.meme]];
    }
    if (m.monsterKind === 'ancientDragon') return [];
    return unlockedMonsterSkills(m.monsterKind as RegularMonsterKind, m.level);
  }

  private skillReady(m: Monster, skill: MonsterSkillDef, now: number): boolean {
    if (!skill.cooldownMs) return true;
    return (m.skillReady?.[skill.id] ?? 0) <= now;
  }

  private skillStartable(m: Monster, target: Player, skill: MonsterSkillDef, now: number): boolean {
    void now;
    const d = distance(m.x, m.z, target.x, target.z);
    const base = ATTACK_RANGE + m.combatRadius;
    const reach = Math.max(skill.reach ?? 0, skill.range ?? 0);
    const extra = skill.targetRange ?? 0;
    if (d > base + reach + extra) return false;
    if (!this.host.pathfinder.lineOfSight(m.x, m.z, target.x, target.z)) return false;
    return true;
  }

  private startSkill(m: Monster, target: Player, skill: MonsterSkillDef, now: number): void {
    const interval = (skill.intervalMs ?? m.attackIntervalMs) * (m.intervalScale ?? 1) * this.buffValue(m, 'attackSpeedMult', now);
    m.nextAttackAt = now + interval;
    if (skill.cooldownMs) {
      m.skillReady = { ...(m.skillReady ?? {}), [skill.id]: now + skill.cooldownMs * (m.intervalScale ?? 1) };
    }
    // 梗怪的旧计数/喊话保持原样。
    if (m.meme === 'sneeze' && (m.sneezes = (m.sneezes ?? 0) + 1) % MEME_MONSTER_TUNING.sneeze.everyStrikes === 0) {
      this.host.memeStrike?.(m, '「啊嚏！」这一下打偏了。');
      return;
    }
    if (m.meme === 'clumsy' && (m.clumsyStrikes = (m.clumsyStrikes ?? 0) + 1) % MEME_MONSTER_TUNING.clumsy.everyStrikes === 0) {
      const loss = Math.max(1, Math.round(m.maxHp * MEME_MONSTER_TUNING.clumsy.selfDamageRatio));
      m.hp = Math.max(1, m.hp - loss);
      this.host.memeStrike?.(m, '「哎哟，手滑了，这一下抡到自己了。」');
      return;
    }
    const hasDamage = skill.damageScale !== undefined;
    let damage = hasDamage ? Math.max(1, Math.round(m.attackDamage * (skill.damageScale ?? 1) * this.buffValue(m, 'damageMult', now))) : 0;
    if (m.meme === 'emo') {
      const floor = MEME_MONSTER_TUNING.emo.minDamageRatio;
      damage = Math.max(1, Math.round(damage * (floor + (1 - floor) * m.hp / m.maxHp)));
    }
    const fx: { crit?: true } = {};
    if (m.meme === 'ambush') {
      const tuning = MEME_MONSTER_TUNING.ambush;
      if (m.ambushReady) { m.ambushReady = false; damage = Math.max(1, Math.round(damage * tuning.firstHitMultiplier)); fx.crit = true; }
      else if ((m.strikes = (m.strikes ?? 0) + 1) % tuning.repeatEvery === 0) {
        damage = Math.max(1, Math.round(damage * tuning.repeatMultiplier)); fx.crit = true;
        this.host.memeStrike?.(m, '老六又摸到你身后了。');
      }
    }
    if (m.meme === 'slack' && m.reviveReady) {
      m.reviveReady = false;
      damage = Math.max(1, Math.round(damage * (MEME_MONSTER_TUNING.slack.reviveAttack.damageScale ?? 1)));
      fx.crit = true;
      this.host.memeStrike?.(m, '「我不装了，摊牌了。」');
    }
    if (skill.heavy) fx.crit = true;
    const yaw = Math.atan2(target.x - m.x, target.z - m.z);
    const atTarget = skill.at === 'target';
    const centerX = atTarget ? target.x : m.x;
    const centerZ = atTarget ? target.z : m.z;
    const castId = (m.castSeq = (m.castSeq ?? 0) + 1);
    const windup = skill.windupMs ?? 0;
    const action: MonsterAction = {
      skill, skillId: skill.id, startAt: now, nextHitAt: now + windup, hitsLeft: Math.max(1, skill.hits ?? 1),
      gapMs: skill.gapMs ?? 0, targetId: target.id, centerX, centerZ, yaw, lunged: false, damage, fx, castId,
      telegraphUntil: now + windup,
    };
    m.action = action;
    m.moving = false;
    if (windup > 0 || skill.shape || skill.zone) {
      const cast = this.castInfoFor(m, action, now, windup);
      m.castInfo = cast;
      this.host.cast?.(m, cast);
    }
    if (windup === 0) this.tickAction(m, target, now);
  }

  private castInfoFor(m: Monster, action: MonsterAction, now: number, windup: number): MonsterCastInfo {
    const skill = action.skill;
    const shape = skill.shape === 'cone' ? 'cone' : skill.shape === 'line' ? 'line' : 'circle';
    const radius = skill.shape === 'circle' || skill.zone ? (skill.radius ?? skill.zone?.radius ?? 2.5) : 0;
    const range = skill.shape === 'cone' || skill.shape === 'line' ? (skill.range ?? 6) : 0;
    return {
      id: m.id, castId: action.castId, skill: skill.id, name: skill.name, x: action.centerX, z: action.centerZ,
      yaw: action.yaw, shape, radius, range, halfAngle: skill.halfAngle ?? Math.PI / 4, width: skill.width ?? 1.2,
      resolvesAt: now + windup, windupMs: windup, interruptible: skill.interruptible === true,
      staggerMs: skill.staggerMs ?? 1500, fx: skill.fx,
    };
  }

  /** 处理进行中的技能：前摇到点结算、连击、扑咬、范围效果与收尾。 */
  private tickAction(m: Monster, target: Player, now: number): boolean {
    const action = m.action;
    if (!action) return false;
    if (now < action.nextHitAt) return true;
    const skill = action.skill;
    if (target.dead || target.disconnectedUntil !== null || this.host.inSafeZone(target.x, target.z)) {
      this.cancelAction(m, now);
      return true;
    }
    if (skill.lunge && skill.lunge > 0 && !action.lunged) {
      action.lunged = true;
      if (!this.inRangeFor(m, target, skill) && !this.reachedSkillArea(action, target)) this.lunge(m, target, skill.lunge);
    }
    const area = skill.shape === 'circle' || skill.shape === 'cone' || skill.shape === 'line';
    const singleValid = area ? (action.skill.zone?.at === 'target' || skill.at === 'target' || true)
      : this.inRangeFor(m, target, skill) && this.host.pathfinder.lineOfSight(m.x, m.z, target.x, target.z);
    if (!singleValid) { this.cancelAction(m, now); return true; }
    if (!area && !this.host.pathfinder.lineOfSight(m.x, m.z, target.x, target.z)) {
      this.cancelAction(m, now);
      return true;
    }
    // 影步/相位：闪现到目标身后再结算。
    if (skill.spawnBehind && action.hitsLeft === Math.max(1, skill.hits ?? 1)) {
      this.spawnBehind(m, target, skill.spawnBehind, now);
    }
    action.hitsLeft--;
    this.resolveSkillHit(m, target, action, now);
    if (action.hitsLeft > 0) {
      action.nextHitAt = now + action.gapMs;
    } else {
      const castId = action.castId;
      m.action = undefined;
      if (m.castInfo?.castId === castId) { m.castInfo = undefined; this.host.cast?.(m, null); }
      if (skill.stepBack && skill.stepBack > 0) this.stepBack(m, target, skill.stepBack);
    }
    return true;
  }

  private reachedSkillArea(action: MonsterAction, target: Player): boolean {
    const skill = action.skill;
    if (skill.shape === 'circle') {
      const cx = skill.at === 'target' ? action.centerX : action.centerX;
      return distance(target.x, target.z, cx, action.centerZ) <= (skill.radius ?? 2.5) + .5;
    }
    if (skill.shape === 'cone' || skill.shape === 'line') return this.inShape(target, action, 0);
    return false;
  }

  private inShape(p: Player, action: MonsterAction, extra: number): boolean {
    const skill = action.skill;
    const cx = action.centerX, cz = action.centerZ;
    if (skill.shape === 'circle') return distance(p.x, p.z, cx, cz) <= (skill.radius ?? 2.5) + extra;
    const dx = p.x - cx, dz = p.z - cz;
    const along = dx * Math.sin(action.yaw) + dz * Math.cos(action.yaw);
    const side = dx * Math.cos(action.yaw) - dz * Math.sin(action.yaw);
    if (skill.shape === 'cone') {
      const d = Math.hypot(dx, dz);
      if (d > (skill.range ?? 6) + extra) return false;
      if (d < .01) return true;
      const angle = Math.abs(Math.atan2(side, along));
      return angle <= (skill.halfAngle ?? Math.PI / 4);
    }
    const width = (skill.width ?? 1.2) / 2 + extra;
    return along >= -0.5 && along <= (skill.range ?? 8) + extra && Math.abs(side) <= width;
  }

  private resolveSkillHit(m: Monster, target: Player, action: MonsterAction, now: number): void {
    const skill = action.skill;
    const fx = skill.use !== 'basic'
      ? (Object.keys(action.fx).length ? { ...action.fx, monsterSkill: skill.id } : { monsterSkill: skill.id })
      : action.fx;
    if (skill.shape === 'circle' || skill.shape === 'cone' || skill.shape === 'line') {
      if (action.damage > 0) {
        const originX = skill.shape === 'circle' && skill.at === 'target' ? action.centerX : m.x;
        const originZ = skill.shape === 'circle' && skill.at === 'target' ? action.centerZ : m.z;
        for (const p of [...this.host.playersNear(m)]) {
          if (p.dead || p.disconnectedUntil !== null || this.host.inSafeZone(p.x, p.z)) continue;
          if (!this.inShape(p, action, 0)) continue;
          const losFromX = skill.shape === 'line' || skill.shape === 'cone' ? m.x : originX;
          const losFromZ = skill.shape === 'line' || skill.shape === 'cone' ? m.z : originZ;
          if (!this.host.pathfinder.lineOfSight(losFromX, losFromZ, p.x, p.z)) continue;
          const dealt = this.host.dealDamage(m, p, action.damage, now, fx);
          if (dealt !== false) this.applySkillStatus(m, p, skill, now);
          if (typeof dealt === 'number' && dealt > 0) this.afterLand(m, dealt, skill, now);
        }
      }
      // 范围技能在首段结算时触发一次非伤害效果。
      if (skill.hits === undefined || skill.hits <= 1 || action.hitsLeft === 0) {
        this.resolveSkillEffects(m, skill, target, now, action.damage);
      }
      return;
    }
    if (action.damage > 0) {
      const dealt = this.host.dealDamage(m, target, action.damage, now, fx);
      if (dealt !== false) this.applySkillStatus(m, target, skill, now);
      if (typeof dealt === 'number' && dealt > 0) this.afterLand(m, dealt, skill, now);
    }
    if (skill.hits === undefined || skill.hits <= 1 || action.hitsLeft === 0) {
      this.resolveSkillEffects(m, skill, target, now, action.damage);
    }
  }

  private applySkillStatus(m: Monster, p: Player, skill: MonsterSkillDef, now: number): void {
    if (this.host.onSkillHit) { this.host.onSkillHit(m, p, skill, now); return; }
    if (skill.slowMs && skill.slowMs > 0) this.host.slowed(p, now + skill.slowMs, now);
  }

  /** 测试与旧内部调用：立即按物种/梗怪当前技能出手一次。 */
  swing(m: Monster, target: Player, now: number): void {
    const skill = this.availableSkills(m)[0];
    if (!skill) return;
    m.nextAttackAt = 0;
    this.startSkill(m, target, skill, now);
  }

  private afterLand(m: Monster, dealt: number, skill: MonsterSkillDef, now: number): void {
    void now;
    if (m.meme === 'grind' && dealt > 0) {
      const tuning = MEME_MONSTER_TUNING.grind;
      m.intervalScale = Math.max(1 - tuning.maxReduction, (m.intervalScale ?? 1) - tuning.perHit);
    }
    if (skill.lifesteal && skill.lifesteal > 0) {
      const heal = Math.min(m.maxHp - m.hp, Math.round(dealt * skill.lifesteal));
      if (heal > 0) { m.hp += heal; this.host.healed(m, heal); }
    }
  }

  /** 非伤害技能效果：护盾、治疗、增益、召唤、地面区域与词缀破绽。 */
  private resolveSkillEffects(m: Monster, skill: MonsterSkillDef, target: Player | Monster | undefined, now: number, damage: number): void {
    void target; void damage;
    if (skill.shieldPct) {
      let pct = skill.shieldPct;
      if (this.hasPassive(m, 'colossus')) pct *= 1.5;
      m.shield = Math.max(m.shield ?? 0, Math.round(m.maxHp * pct));
      m.shieldUntil = now + (skill.buff?.durationMs ?? 6000);
      this.host.monsterState?.(m);
    }
    if (skill.healPct) {
      const heal = Math.min(m.maxHp - m.hp, Math.round(m.maxHp * skill.healPct));
      if (heal > 0) { m.hp += heal; this.host.healed(m, heal); }
    }
    if (skill.buff) {
      this.addBuff(m, skill.buff, now);
      if (skill.buff.auraRadius) this.host.buffNearby?.(m, skill.buff, now);
    }
    if (skill.summon) this.host.spawnMinion?.(m, skill.summon, now);
    if (skill.zone && (target === m || skill.zone.at === 'self' || !target)) {
      this.host.createZone?.(m, skill.zone, m.x, m.z, now);
    } else if (skill.zone) {
      // 目标区域使用开招时锁定的落点。
      const action = m.action;
      const cx = action?.centerX ?? (target && 'x' in target ? target.x : m.x);
      const cz = action?.centerZ ?? (target && 'z' in target ? target.z : m.z);
      this.host.createZone?.(m, skill.zone, cx, cz, now);
    }
    if (skill.debuff && target && 'kind' in target && target.kind === 'player') {
      if (this.host.onSkillHit) this.host.onSkillHit(m, target, skill, now);
      else {
        if (skill.debuff.kind === 'curse') target.curseUntil = Math.max(target.curseUntil ?? 0, now + skill.debuff.durationMs);
        else target.vulnerableUntil = Math.max(target.vulnerableUntil ?? 0, now + skill.debuff.durationMs);
        this.host.effectsChanged?.(target, now);
      }
    }
  }

  /** 供光环把同类增益加给附近怪物。 */
  applyBuff(m: Monster, spec: MonsterBuffSpec, now: number): void { this.addBuff(m, spec, now); }

  private addBuff(m: Monster, spec: MonsterBuffSpec, now: number): void {
    const buff: MonsterBuff = { ...spec, until: now + spec.durationMs };
    m.monsterBuffs = [...(m.monsterBuffs ?? []).filter(existing => existing.id !== (spec.id ?? '')).slice(-3), buff];
    this.host.monsterState?.(m);
  }

  private cancelAction(m: Monster, now: number): void {
    void now;
    const action = m.action;
    if (!action) return;
    m.action = undefined;
    const castId = action.castId;
    if (m.castInfo?.castId === castId) { m.castInfo = undefined; this.host.cast?.(m, null); }
  }

  /** 玩家打断或硬控：进入破绽并中止可打断技能。 */
  interruptCast(m: Monster, now: number, hard: boolean, damage: number, fx?: { crit?: true }): boolean {
    const action = m.action;
    if (!action) return false;
    const skill = action.skill;
    if (!skill.interruptible || now >= action.nextHitAt) return false;
    if (skill.hardOnly && !hard) return false;
    const threshold = (m.elite || m.rare ? .08 : .12) * m.maxHp;
    if (!hard && damage < threshold) return false;
    const stagger = skill.staggerMs ?? 1500;
    m.action = undefined;
    const cast = m.castInfo;
    m.castInfo = undefined;
    if (cast) {
      const castId = cast.castId;
      void castId;
      this.host.cast?.(m, null);
    }
    m.staggerUntil = Math.max(m.staggerUntil ?? 0, now + stagger);
    m.staggerDamageMult = 1.2;
    m.monsterBuffs = undefined;
    if (skill.interruptSelfPct) {
      const loss = Math.max(1, Math.round(m.maxHp * skill.interruptSelfPct));
      m.hp = Math.max(1, m.hp - loss);
      this.host.healed(m, 0);
    }
    this.host.monsterState?.(m);
    this.host.memeStrike?.(m, `「${m.name}」的「${skill.name}」被打断了！`);
    void fx;
    return true;
  }

  private riposte(m: Monster, target: Player, now: number): boolean {
    if (m.meme !== 'thorns' || !m.riposteAt || now < m.riposteAt) return false;
    m.riposteAt = 0;
    if (!this.inRange(m, target) || !this.host.pathfinder.lineOfSight(m.x, m.z, target.x, target.z)) return true;
    const tuning = MEME_MONSTER_TUNING.thorns.riposte;
    const dealt = this.host.dealDamage(m, target, Math.max(1, Math.round(m.attackDamage * tuning.multiplier)), now, { crit: true });
    void dealt;
    this.host.memeStrike?.(m, '你说的都对，但我还是要杠你。');
    return true;
  }

  private stepBack(m: Monster, target: Player, stepBack: number): void {
    if (stepBack <= 0) return;
    const angle = Math.atan2(m.z - target.z, m.x - target.x);
    const x = m.x + Math.cos(angle) * stepBack, z = m.z + Math.sin(angle) * stepBack;
    if (distance(x, z, m.homeX, m.homeZ) > MONSTER_LEASH_RADIUS) return;
    if (!this.host.pathfinder.lineOfSight(x, z, x, z) || this.host.inSafeZone(x, z)) return;
    m.x = x; m.z = z;
    this.host.moved(m);
  }

  private lunge(m: Monster, target: Player, amount: number): void {
    const reach = ATTACK_RANGE + m.combatRadius;
    const gap = distance(m.x, m.z, target.x, target.z) - reach;
    if (gap <= .2) return;
    const step = Math.min(amount, gap), angle = Math.atan2(target.z - m.z, target.x - m.x);
    const x = m.x + Math.cos(angle) * step, z = m.z + Math.sin(angle) * step;
    if (distance(x, z, m.homeX, m.homeZ) > MONSTER_LEASH_RADIUS) return;
    if (!this.host.pathfinder.lineOfSight(m.x, m.z, x, z) || !this.host.pathfinder.lineOfSight(x, z, x, z)) return;
    if (this.host.inSafeZone(x, z)) return;
    m.x = x; m.z = z;
    this.host.moved(m);
  }

  private spawnBehind(m: Monster, target: Player, behind: number, now: number): void {
    void now;
    const dx = target.x - m.x, dz = target.z - m.z;
    const len = Math.hypot(dx, dz);
    if (len < .1) return;
    const x = target.x + dx / len * behind, z = target.z + dz / len * behind;
    if (distance(x, z, m.homeX, m.homeZ) > MONSTER_LEASH_RADIUS) return;
    if (!this.host.pathfinder.lineOfSight(x, z, x, z) || this.host.inSafeZone(x, z)) return;
    m.x = x; m.z = z;
    this.host.moved(m);
  }

  private inRange(m: Monster, target: Player): boolean {
    const reach = Math.max(m.reach ?? 0, 0);
    return distance(m.x, m.z, target.x, target.z) <= ATTACK_RANGE + m.combatRadius + reach;
  }

  private inRangeFor(m: Monster, target: Player, skill: MonsterSkillDef): boolean {
    const reach = Math.max(skill.reach ?? 0, m.reach ?? 0) + (skill.targetRange ?? 0);
    return distance(m.x, m.z, target.x, target.z) <= ATTACK_RANGE + m.combatRadius + reach;
  }

  private excited(m: Monster): boolean {
    return m.meme === 'nightowl' && m.hp <= m.maxHp * MEME_MONSTER_TUNING.nightowl.hpRatio;
  }

  private closeEnough(m: Monster, target: Player): boolean {
    return distance(m.x, m.z, target.x, target.z) <= m.stopDistance &&
      this.host.pathfinder.lineOfSight(m.x, m.z, target.x, target.z);
  }

  private startReturn(m: Monster, now: number): void {
    m.ai = 'return';
    this.cancelAction(m, now);
    if (m.targetId) { const previous = m.targetId; m.targetId = 0; this.host.targetChanged(m, previous); }
    clearThreat(m);
    if (m.hp < m.maxHp) {
      const rule = m.elite ? MONSTER_RECOVERY.elite : MONSTER_RECOVERY.regular;
      m.recovery = { nextAt: now + rule.delayMs, ticks: 0 };
    } else this.finishRecovery(m);
    m.path = null;
    this.pathHome(m);
  }

  private recover(m: Monster, now: number): void {
    const recovery = m.recovery!;
    const rule = m.elite ? MONSTER_RECOVERY.elite : MONSTER_RECOVERY.regular;
    const steps = 1 + Math.floor((now - recovery.nextAt) / 1000);
    const total = (ticks: number) => Math.round(m.maxHp * rule.percent * ticks / 100);
    const amount = Math.min(m.maxHp - m.hp, total(recovery.ticks + steps) - total(recovery.ticks));
    recovery.ticks += steps;
    recovery.nextAt += steps * 1000;
    if (amount > 0) { m.hp += amount; this.host.healed(m, amount); }
    if (m.hp === m.maxHp) this.finishRecovery(m);
  }

  private finishRecovery(m: Monster): void {
    m.recovery = undefined;
    m.contributions.clear();
    m.rewards?.clear();
  }

  private pathHome(m: Monster): void {
    if (distance(m.x, m.z, m.homeX, m.homeZ) < HOME_DISTANCE) return;
    if (this.pathBudget === 0) { m.nextThinkAt = 0; return; }
    this.pathBudget--;
    this.pathfinds++;
    const path = this.host.pathfinder.findPath(m.x, m.z, m.homeX, m.homeZ);
    if (path) { setPath(m, path); return; }
    this.host.hide(m);
    m.x = m.homeX; m.z = m.homeZ;
    this.host.show(m);
  }

  /** 死亡被动：骸骨领主的骨刺等。 */
  triggerDeathSkills(m: Monster, now: number): void {
    if (m.clone || m.meme || m.monsterKind === 'ancientDragon') return;
    for (const skill of unlockedMonsterSkills(m.monsterKind as RegularMonsterKind, m.level)) {
      if (skill.use === 'death') this.resolveSkillEffects(m, skill, m, now, 0);
    }
  }

  private updateDead(m: Monster, now: number): void {
    if (m.inWorld && now >= m.hideAt) this.host.hide(m);
  }

  private respawn(m: Monster, point: Point, now: number): void {
    if (m.inWorld) this.host.hide(m);
    m.x = m.homeX = point.x;
    m.z = m.homeZ = point.z;
    m.hp = m.maxHp;
    m.attackDamage = m.baseDamage ?? m.attackDamage;
    m.enraged = false; m.feasted = false; m.wailed = false; m.cheered = false;
    m.ambushReady = m.meme === 'ambush';
    m.boasting = m.meme === 'boast';
    m.intervalScale = undefined; m.taps = 0; m.dodges = 0; m.sneezes = 0; m.kpiAt = 0;
    m.laststandUntil = undefined; m.laststood = false; m.slackUntil = undefined; m.slacked = false;
    m.revived = false; m.reviveReady = false; m.lazyAt = 0; m.lazyUntil = undefined; m.woken = false;
    m.clumsyStrikes = 0; m.nightowlAt = undefined; m.attackStep = 0; m.action = undefined;
    m.castInfo = undefined; m.skillReady = {}; m.shield = 0; m.shieldUntil = undefined;
    m.monsterBuffs = undefined; m.passiveUsed = undefined; m.staggerUntil = undefined;
    m.staggerDamageMult = undefined; m.phase = 0; m.receivedHits = 0; m.nextAffixAt = 0;
    m.riposteAt = 0; m.nextRiposteAt = 0; m.strikes = 0; m.memeLineAt = 0; m.fleeing = false;
    m.memeTaunted = false; m.dead = false; m.respawnAt = 0; m.ai = 'idle'; m.targetId = 0;
    m.path = null; m.pathIndex = 0; m.moving = false; m.nextThinkAt = now + MONSTER_THINK_MS;
    m.nextPathAt = 0; m.nextAttackAt = 0; m.chaseX = point.x; m.chaseZ = point.z;
    if (m.castInfo) this.host.cast?.(m, null);
    this.finishRecovery(m);
    clearThreat(m);
    this.host.memeReroll?.(m);
    this.host.show(m);
    if (m.rare) this.host.rareSpawned?.(m);
  }
}

function distance(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

