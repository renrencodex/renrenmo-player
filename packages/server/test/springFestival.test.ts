import { describe, expect, it } from 'vitest';
import {
  SPRING_ARENA, SPRING_BLESS_REWARD, SPRING_BLESS_SPOTS, SPRING_CONTRIBUTION, SPRING_CRACKER,
  SPRING_LANTERNS, SPRING_NIAN, SPRING_NIAN_REWARDS, SPRING_PILLARS, SPRING_RED_PACKET_LANTERNS, SPRING_RIDDLE_STANDS,
  SPRING_SHOP, defaultAppearance, generateMap, readQuestState,
  springBeijingDayStart, springBlessSpotFor, springDailyRiddles, springRedPacketChances,
  totalXpForLevel,
} from '@mmo/shared';
import type { Faction, ServerMsg } from '@mmo/shared';
import type { Player } from '../src/entity';
import { World } from '../src/world';

function setup(wallStart: number, x: number = SPRING_ARENA.center.x, z: number = SPRING_ARENA.center.z) {
  let wall = wallStart;
  let now = 0;
  const world = new World(generateMap(20261127), () => .5, undefined, undefined, undefined, () => .5, () => .5, () => wall);
  let characterId = 1;
  const join = (name: string, px: number = x, pz: number = z, faction: Faction = 'stonewatch', quests?: ReturnType<typeof readQuestState>) => {
    const messages: ServerMsg[] = [];
    const id = world.join(name, { send: (msg) => { messages.push(msg); } }, now, { x: px, z: pz }, undefined, undefined, null, {
      characterId: characterId++, faction, appearance: defaultAppearance('male'), xp: totalXpForLevel(25), classId: 'adventurer',
      ...(quests ? { quests } : {}),
    });
    return { id, p: world['players'].get(id)! as Player, messages };
  };
  const advance = (ms: number) => {
    const target = now + ms;
    while (now < target) {
      const step = Math.min(50, target - now);
      now += step; wall += step;
      world.tick(now);
    }
  };
  const latest = <T extends ServerMsg['t']>(messages: ServerMsg[], t: T) =>
    messages.filter((msg): msg is Extract<ServerMsg, { t: T }> => msg.t === t).at(-1);
  return { world, join, advance, latest, get wall() { return wall; }, set wall(v: number) { wall = v; }, get now() { return now; } };
}

const EVE_DAY = springBeijingDayStart('2027-02-05');
const DAY1 = springBeijingDayStart('2027-02-01');
const NIAN_DAY = springBeijingDayStart('2027-02-07');
const NORMAL_START = NIAN_DAY + (21 * 60 + 15) * 60_000;
const LANTERN_DAY = springBeijingDayStart('2027-02-20');
const LANTERN_START = LANTERN_DAY + (21 * 60 + 15) * 60_000;

describe('春节活动服务端', () => {
  it('灯谜走灯阵：答错锁定、答对给年货，三题全对触发连中三元并刷新增益，跨日重置', () => {
    const wall = DAY1 + 10 * 3_600_000;
    const s = setup(wall);
    const a = s.join('甲');
    const riddles = springDailyRiddles(wall);
    const stand0 = SPRING_RIDDLE_STANDS[0]!;
    // 先站到第 1 题的错误答案灯柱：错误会锁定该题且不给年货。
    const wrong = (riddles[0]!.answer + 1) % 3;
    const wrongPos = stand0.lanterns[wrong]!;
    a.p.x = wrongPos[0]; a.p.z = wrongPos[1];
    expect(s.world.springAction(a.id, 'riddle', 0, wrong)).toBe(false);
    expect(a.p.quests.spring.riddleFailed).toEqual([0]);
    expect(a.p.quests.spring.currency).toBe(0);
    expect(s.latest(a.messages, 'springError')?.reason).toBe('wrong');
    // 已锁定的题当天不能再答。
    const rightPos = stand0.lanterns[riddles[0]!.answer]!;
    a.p.x = rightPos[0]; a.p.z = rightPos[1];
    expect(s.world.springAction(a.id, 'riddle', 0, riddles[0]!.answer)).toBe(false);
    expect(s.latest(a.messages, 'springError')?.reason).toBe('claimed');

    // 换一名玩家三题全对。
    const b = s.join('乙');
    for (let board = 0; board < 3; board++) {
      const stand = SPRING_RIDDLE_STANDS[board]!;
      const pos = stand.lanterns[riddles[board]!.answer]!;
      b.p.x = pos[0]; b.p.z = pos[1];
      expect(s.world.springAction(b.id, 'riddle', board, riddles[board]!.answer)).toBe(true);
    }
    expect(b.p.quests.spring.riddleSolved).toEqual([0, 1, 2]);
    expect(b.p.quests.spring.riddleBonus).toBe(true);
    expect(b.p.quests.spring.currency).toBe(80);
    expect(b.p.quests.spring.buffUntil).toBeGreaterThan(wall);
    expect(b.p.springBuffActive).toBe(true);
    expect(b.p.maxHp).toBeGreaterThan(100);
    // 站在远处不能作答下一题。
    b.p.x = 0; b.p.z = 0;
    const c = s.join('丙', 0, 0);
    expect(s.world.springAction(c.id, 'riddle', 0, 0)).toBe(false);
    expect(s.latest(c.messages, 'springError')?.reason).toBe('outOfRange');
  });

  it('寻福灯与红包灯笼：按距离和每日次数校验，节庆日累计次数且随机 18–88 年货', () => {
    const wall = EVE_DAY + 10 * 3_600_000;
    const s = setup(wall);
    const a = s.join('甲', 0, 0);
    const spot = springBlessSpotFor(wall);
    expect(SPRING_BLESS_SPOTS.map((x) => x.id)).toContain(spot.id);
    a.p.x = spot.x; a.p.z = spot.z;
    expect(s.world.springAction(a.id, 'bless')).toBe(true);
    expect(a.p.quests.spring.currency).toBe(SPRING_BLESS_REWARD);
    expect(a.p.quests.spring.blessed).toBe(true);
    expect(a.p.quests.spring.buffUntil).toBeGreaterThan(wall);
    expect(s.world.springAction(a.id, 'bless')).toBe(false);
    expect(s.latest(a.messages, 'springError')?.reason).toBe('claimed');

    // 除夕已有 3 次红包灯笼机会。
    expect(springRedPacketChances(a.p.quests.spring)).toBe(3);
    for (let i = 0; i < 3; i++) {
      const lantern = SPRING_RED_PACKET_LANTERNS[i]!;
      a.p.x = lantern.x; a.p.z = lantern.z;
      const before = a.p.quests.spring.currency;
      expect(s.world.springAction(a.id, 'redPacket', i)).toBe(true);
      const gain = a.p.quests.spring.currency - before;
      expect(gain).toBeGreaterThanOrEqual(18);
      expect(gain).toBeLessThanOrEqual(88);
    }
    const lantern3 = SPRING_RED_PACKET_LANTERNS[3]!;
    a.p.x = lantern3.x; a.p.z = lantern3.z;
    expect(s.world.springAction(a.id, 'redPacket', 3)).toBe(false);
    expect(s.latest(a.messages, 'springError')?.reason).toBe('notEnough');
    // 同一盏灯笼不能重复拆。
    a.p.x = SPRING_RED_PACKET_LANTERNS[0]!.x; a.p.z = SPRING_RED_PACKET_LANTERNS[0]!.z;
    expect(s.world.springAction(a.id, 'redPacket', 0)).toBe(false);
    expect(s.latest(a.messages, 'springError')?.reason).toBe('claimed');
    // 远距离拆红包被拒绝。
    a.p.x = 0; a.p.z = 0;
    expect(s.world.springAction(a.id, 'redPacket', 4)).toBe(false);
    expect(s.latest(a.messages, 'springError')?.reason).toBe('outOfRange');
  });

  it('年货商店：外观、称号升级、坐骑、背饰、两张图纸、烟花与材料按价格扣费，前置与佩戴可用', () => {
    const wall = DAY1 + 10 * 3_600_000;
    const s = setup(wall);
    const a = s.join('甲', 0, 0);
    a.p.quests.spring.currency = 5000;
    const index = (id: string) => SPRING_SHOP.findIndex((item) => item.id === id);
    // 称号升级需要先拥有原称号。
    expect(s.world.springAction(a.id, 'shop', index('titleUpgrade'))).toBe(false);
    expect(s.latest(a.messages, 'springError')?.reason).toBe('requires');

    expect(s.world.springAction(a.id, 'shop', index('frame'))).toBe(true);
    expect(a.p.quests.meta.frame).toBe('spring');
    expect(a.p.quests.meta.frames).toContain('spring');
    expect(s.latest(a.messages, 'styleState')?.frame).toBe('spring');
    expect(s.world.springAction(a.id, 'shop', index('frame'))).toBe(false);
    expect(s.latest(a.messages, 'springError')?.reason).toBe('claimed');

    expect(s.world.springAction(a.id, 'shop', index('title'))).toBe(true);
    expect(a.p.quests.meta.title).toBe('spring');
    expect(s.world.springAction(a.id, 'shop', index('titleUpgrade'))).toBe(true);
    expect(a.p.quests.meta.title).toBe('springMaster');
    expect(a.p.quests.meta.titles).toContain('springMaster');
    expect(s.world.festivalAction(a.id, 'selectTitle', 4)).toBe(true);
    expect(a.p.quests.meta.title).toBe('springMaster');
    expect(s.world.festivalAction(a.id, 'selectFrame', 0)).toBe(true);
    expect(a.p.quests.meta.frame).toBeNull();
    expect(s.world.festivalAction(a.id, 'selectFrame', 2)).toBe(true);
    expect(a.p.quests.meta.frame).toBe('spring');

    expect(s.world.springAction(a.id, 'shop', index('mount'))).toBe(true);
    expect(a.p.quests.meta.mounts).toContain('spring');
    expect(s.world.mountAction(a.id, true, s.now, 'spring')).toBe(true);
    expect(a.p.mount).toBe('spring');
    expect(s.world.mountAction(a.id, false, s.now)).toBe(true);
    expect(a.p.mount).toBeUndefined();

    expect(s.world.springAction(a.id, 'shop', index('back'))).toBe(true);
    expect(a.p.quests.meta.back).toBe('springLantern');
    expect(s.latest(a.messages, 'styleState')?.back).toBe('springLantern');
    expect(s.world.festivalAction(a.id, 'selectBack', 0)).toBe(true);
    expect(a.p.quests.meta.back).toBeNull();
    expect(s.world.festivalAction(a.id, 'selectBack', 1)).toBe(true);
    expect(a.p.quests.meta.back).toBe('springLantern');

    expect(s.world.springAction(a.id, 'shop', index('blueprint'))).toBe(true);
    expect(a.p.bag.slots.some((stack) => stack?.item === 'blueprint_spring' && stack.count === 1)).toBe(true);
    expect(s.world.springAction(a.id, 'shop', index('blueprintGarden'))).toBe(true);
    expect(a.p.bag.slots.some((stack) => stack?.item === 'blueprint_spring_garden' && stack.count === 1)).toBe(true);

    const currency = a.p.quests.spring.currency;
    expect(s.world.springAction(a.id, 'shop', index('dinner'))).toBe(true);
    expect(a.p.quests.spring.currency).toBe(currency - 20);
    expect(a.p.springBuffActive).toBe(true);
    expect(a.p.quests.spring.buffUntil).toBeGreaterThan(wall);
    const ironBefore = a.p.bag.slots.reduce((sum, stack) => sum + (stack?.item === 'refined_iron' ? stack.count : 0), 0);
    expect(s.world.springAction(a.id, 'shop', index('refinedIron'))).toBe(true);
    const ironAfter = a.p.bag.slots.reduce((sum, stack) => sum + (stack?.item === 'refined_iron' ? stack.count : 0), 0);
    expect(ironAfter).toBe(ironBefore + 3);

    // 春节烟花：兑换后可使用，1.5 秒内不能连放。
    expect(s.world.springAction(a.id, 'shop', index('firework'))).toBe(true);
    const fireworks = a.p.bag.slots.find((stack) => stack?.item === 'spring_firework');
    expect(fireworks?.count).toBe(3);
    expect(s.world.useItem(a.id, 'spring_firework', s.now)).toBe(true);
    expect(a.messages.some((msg) => msg.t === 'springFx' && msg.fx.kind === 'firework')).toBe(true);
    expect(a.p.bag.slots.find((stack) => stack?.item === 'spring_firework')?.count).toBe(2);
    expect(s.world.useItem(a.id, 'spring_firework', s.now + 500)).toBe(false);
    expect(s.latest(a.messages, 'useError')?.reason).toBe('cooldown');
    expect(s.world.useItem(a.id, 'spring_firework', s.now + 2000)).toBe(true);
  });

  it('年兽闹春：缩放、护盾门槛、爆竹破盾与连续打断、祟抢灯芯、引撞铜柱、四灯奖励与结算同步', () => {
    const s = setup(NORMAL_START - 5000);
    const a = s.join('甲');
    const b = s.join('乙', SPRING_ARENA.center.x + 2, SPRING_ARENA.center.z, 'tidebound');
    s.advance(5500);
    s.advance(5500);
    const run = s.world['spring']!;
    expect(run).toBeTruthy();
    const nian = s.world['monstersById'].get(run.nianId)!;
    expect(nian.eventKind).toBe('nian');
    expect(nian.name).toBe('年兽');
    // 两名参与者按 60% 缩放生命与护盾。
    expect(run.scaleFactor).toBe(0.6);
    expect(nian.maxHp).toBe(Math.round(SPRING_NIAN.maxHp * 0.6));
    expect(run.maxShield).toBe(Math.round(SPRING_NIAN.shields[0] * 0.6));
    expect(s.latest(a.messages, 'springEvent')?.event.active).toBe(true);
    expect(a.p.springCharges).toBe(SPRING_CRACKER.maxCharges);

    // 年兽在场时 30 米内敌对玩家停战。
    expect(s.world['dealDamage'](b.p, a.p, 20, s.now)).toBe(false);

    // 爆竹破盾与消耗次数。
    expect(s.world.springAction(a.id, 'cracker', nian.id)).toBe(true);
    expect(run.shield).toBe(run.maxShield - SPRING_CRACKER.shieldBreak);
    expect(a.p.springCharges).toBe(SPRING_CRACKER.maxCharges - 1);
    expect(run.contributions.get(a.id)?.shield).toBe(SPRING_CRACKER.shieldBreak);
    // 用完爆竹后不能继续投掷。
    a.p.springCharges = 0;
    expect(s.world.springAction(a.id, 'cracker', nian.id)).toBe(false);
    expect(s.latest(a.messages, 'springError')?.reason).toBe('noCharges');

    // 吞福读条期间用爆竹打断，记打断贡献并避免回血；连续打断额外加贡献。
    run.swallowEndsAt = s.now + 2000;
    const hpBefore = nian.hp;
    a.p.springCharges = 2;
    expect(s.world.springAction(a.id, 'cracker', nian.id)).toBe(true);
    expect(run.swallowEndsAt).toBe(0);
    expect(run.contributions.get(a.id)?.swallow).toBeGreaterThan(0);
    expect(nian.hp).toBe(hpBefore);
    run.swallowEndsAt = s.now + 2000;
    a.p.springCharges = 2;
    expect(s.world.springAction(a.id, 'cracker', nian.id)).toBe(true);
    expect(run.contributions.get(a.id)?.roleBonus).toBe(SPRING_CONTRIBUTION.consecutiveInterruptBonus);

    // 破盾后进入硬直，伤害提高；护盾未破时生命不会低于 70% 阶段门槛，单次伤害有上限。
    run.shield = 12;
    a.p.springCharges = 2;
    expect(s.world.springAction(a.id, 'cracker', nian.id)).toBe(true);
    expect(run.shield).toBe(0);
    expect(run.staggerUntil - s.now).toBeGreaterThanOrEqual(SPRING_NIAN.staggerMs - 50);
    const hp1 = nian.hp;
    const dealt = s.world['dealDamage'](a.p, nian, 1_000_000, s.now);
    expect(dealt).toBe(Math.ceil(nian.maxHp * SPRING_NIAN.maxHitRatio));
    expect(hp1 - nian.hp).toBe(dealt);
    expect(dealt).toBeGreaterThan(1000);
    // 停战范围外仍可正常 PvP 伤害（移到远处）。
    b.p.x = 250; b.p.z = 500; a.p.x = 251; a.p.z = 500;
    expect(s.world['dealDamage'](b.p, a.p, 20, s.now)).toBeGreaterThan(0);
    a.p.x = SPRING_ARENA.center.x; a.p.z = SPRING_ARENA.center.z;

    // 推进到第二阶段刷出祟，击杀祟掉落灯芯并自动拾取，再点亮熄灭的长明灯。
    nian.hp = Math.floor(nian.maxHp * 0.69);
    s.advance(100);
    expect(run.phase).toBe(2);
    expect(run.suIds.size).toBeGreaterThan(0);
    const suId = [...run.suIds][0]!;
    const su = s.world['monstersById'].get(suId)!;
    expect(su.eventKind).toBe('su');
    const wickBefore = run.wicks.length;
    s.world['dealDamage'](a.p, su, 9999, s.now);
    expect(run.wicks.length).toBe(wickBefore + 1);
    const wick = run.wicks.at(-1)!;
    a.p.x = wick.x; a.p.z = wick.z;
    s.advance(600);
    expect(a.p.springWick).toBe(true);
    expect(run.wicks.length).toBe(wickBefore);
    // 熄灭一盏灯后走到灯旁点亮，四灯全亮额外贡献。
    run.lanterns = [false, true, true, true];
    const lamp = SPRING_LANTERNS[0]!;
    a.p.x = lamp.x; a.p.z = lamp.z;
    const relightBefore = run.contributions.get(a.id)?.relight ?? 0;
    const roleBefore = run.contributions.get(a.id)?.roleBonus ?? 0;
    expect(s.world.springAction(a.id, 'lantern', 0)).toBe(true);
    expect(run.lanterns[0]).toBe(true);
    expect(a.p.springWick).toBe(false);
    expect(run.contributions.get(a.id)?.relight).toBe(relightBefore + 1);
    expect(run.contributions.get(a.id)?.roleBonus).toBe(roleBefore + SPRING_CONTRIBUTION.allLanternsBonus);

    // 引撞铜柱：让年兽冲撞目标为甲，并撞上铜柱，甲获得引怪贡献。
    run.phase = 3;
    run.shield = 0;
    nian.hp = Math.floor(nian.maxHp * 0.39);
    s.advance(50);
    const pillar = SPRING_PILLARS[0]!;
    nian.x = pillar.x + 10; nian.z = pillar.z;
    a.p.x = pillar.x - 2; a.p.z = pillar.z;
    run.chargeCast = { fromX: nian.x, fromZ: nian.z, toX: pillar.x, toZ: pillar.z, resolveAt: s.now, pillar: 0, luredBy: a.id };
    const pillarBefore = run.contributions.get(a.id)?.pillar ?? 0;
    s.advance(100);
    expect(run.contributions.get(a.id)?.pillar).toBe(pillarBefore + 1);
    expect(s.latest(a.messages, 'springNotice')?.text).toContain('引撞铜柱');

    // 残血逃跑后击退年兽：达标玩家获得年货、金币、经验、升级同步与驱年榜。
    run.shield = 0;
    nian.hp = Math.ceil(nian.maxHp * 0.1);
    s.advance(100);
    expect(run.escaping).toBe(true);
    const currencyBefore = a.p.quests.spring.currency;
    const goldBefore = a.p.bag.gold;
    const xpBefore = a.p.xp;
    // 清掉测试推进过程中年兽普攻造成的承伤，验证无伤奖励分支。
    if (run.contributions.has(a.id)) run.contributions.get(a.id)!.taken = 0;
    a.p.x = nian.x; a.p.z = nian.z;
    nian.hp = Math.min(nian.hp, 2000);
    s.world['dealDamage'](a.p, nian, 999999, s.now);
    expect(s.world['spring']).toBeNull();
    expect(s.world['monstersById'].has(nian.id)).toBe(false);
    // 基础 80 + 大捷 20 + 前三 40 + 无伤 10（未承伤年兽伤害）。
    expect(a.p.quests.spring.currency).toBeGreaterThanOrEqual(currencyBefore + SPRING_NIAN_REWARDS.success.currency + SPRING_NIAN_REWARDS.greatVictoryBonus + SPRING_NIAN_REWARDS.top.currency + SPRING_NIAN_REWARDS.noDamageBonus);
    expect(a.p.bag.gold).toBeGreaterThanOrEqual(goldBefore + SPRING_NIAN_REWARDS.success.gold);
    expect(a.p.xp).toBeGreaterThanOrEqual(xpBefore + SPRING_NIAN_REWARDS.success.xp);
    expect(s.latest(a.messages, 'progression')?.xp).toBe(a.p.xp);
    expect(a.p.springBuffActive).toBe(true);
    expect(s.latest(a.messages, 'springEvent')?.event.active).toBe(false);
    expect(s.latest(a.messages, 'systemNotice')?.text).toContain('贡献前三');
    expect(s.latest(a.messages, 'springBoard')?.entries[0]).toMatchObject({ characterId: a.p.characterId, name: '甲' });
  });

  it('动态缩放、阶段护盾门槛与单次伤害上限：低人数 60%，人数增加后按比例上调并阻止跳阶段', () => {
    const s = setup(NORMAL_START - 5000);
    const a = s.join('甲');
    s.join('乙');
    s.advance(5500);
    const run = s.world['spring']!;
    const nian = s.world['monstersById'].get(run.nianId)!;
    expect(run.scaleFactor).toBe(0.6);
    expect(nian.maxHp).toBe(72_000);
    // 再进 3 人达到 5 人档，5 秒内重新评估为 100%。
    s.join('丙');
    s.join('丁');
    s.join('戊');
    s.advance(5100);
    expect(run.participantCount).toBe(5);
    expect(run.scaleFactor).toBe(1);
    expect(nian.maxHp).toBe(SPRING_NIAN.maxHp);
    expect(run.maxShield).toBe(SPRING_NIAN.shields[0]);
    // 护盾未破时生命被 70% 门槛挡住。
    run.shield = 10;
    const gate70 = Math.ceil(nian.maxHp * 0.7);
    nian.hp = gate70 + 100;
    const hit = s.world['dealDamage'](a.p, nian, 999999, s.now);
    expect(hit).toBe(100);
    expect(nian.hp).toBe(gate70);
    // 护盾还在时再打不掉血。
    expect(s.world['dealDamage'](a.p, nian, 999999, s.now)).toBe(false);
    // 破盾后越过 70% 立刻进入第二阶段并重置护盾，不能同一击跳到第三阶段。
    run.shield = 0;
    nian.hp = gate70 + 10;
    s.world['dealDamage'](a.p, nian, 999999, s.now);
    expect(run.phase).toBe(2);
    expect(run.shield).toBeGreaterThan(0);
    expect(nian.hp).toBeGreaterThanOrEqual(Math.ceil(nian.maxHp * 0.4));
    // 单次伤害上限：第三阶段破盾后从 50% 起跳，一击不超过 4%。
    run.phase = 3;
    run.shield = 0;
    nian.hp = Math.ceil(nian.maxHp * 0.5);
    const before = nian.hp;
    const cap = Math.ceil(nian.maxHp * SPRING_NIAN.maxHitRatio);
    expect(s.world['dealDamage'](a.p, nian, 999999, s.now)).toBe(cap);
    expect(before - nian.hp).toBe(cap);
  });

  it('夜间特性：贪食吞福吐福袋可抢回，多祟刷出盗火祟，厚皮破盾硬直延长 50%', () => {
    const s = setup(NORMAL_START - 5000);
    const a = s.join('甲');
    s.advance(5500);
    const run = s.world['spring']!;
    const nian = s.world['monstersById'].get(run.nianId)!;
    // 贪食：吞福完成后吐出福袋，靠近自动拾取补爆竹并给贡献。
    run.session = { ...run.session, modifier: 'greedy' };
    a.p.x = nian.x + 3.5; a.p.z = nian.z;
    s.world['springCompleteSwallow'](run, nian, s.now);
    expect(run.bags).toHaveLength(1);
    expect(run.wicks.length).toBe(0);
    const bag = run.bags[0]!;
    a.p.x = bag.x; a.p.z = bag.z;
    a.p.springCharges = 0;
    const before = run.contributions.get(a.id)?.bag ?? 0;
    s.advance(600);
    expect(run.bags).toHaveLength(0);
    expect(run.contributions.get(a.id)?.bag).toBe(before + 1);
    expect(a.p.springCharges).toBeGreaterThanOrEqual(1);

    // 多祟：下一波包含 1 只盗火祟，名字和变体同步到投影。
    run.session = { ...run.session, modifier: 'manySu' };
    run.phase = 2;
    run.nextSuWaveAt = s.now;
    s.world['spawnSpringSuWave'](run, s.now);
    const thief = [...run.suIds].map((id) => s.world['monstersById'].get(id)).find((m) => m?.eventVariant === 'thief');
    expect(thief).toBeTruthy();
    expect(thief?.name).toBe('盗火祟');
    expect(run.suStates.get(thief!.id)?.thief).toBe(true);

    // 厚皮：护盾 25% 提高，破盾硬直 1.5 倍。
    run.session = { ...run.session, modifier: 'thickHide' };
    run.phase = 1;
    run.shield = 12;
    a.p.x = nian.x; a.p.z = nian.z;
    a.p.springCharges = 2;
    expect(s.world.springAction(a.id, 'cracker', nian.id)).toBe(true);
    expect(run.staggerUntil - s.now).toBeGreaterThanOrEqual(SPRING_NIAN.staggerMs * SPRING_NIAN.thickHideStaggerFactor - 50);
  });

  it('元宵收官场：残血开启灯阵，四灯全亮触发烟花终结并给元宵奖励；超时则年兽逃跑', () => {
    const s = setup(LANTERN_START - 5000);
    const a = s.join('甲');
    s.advance(5500);
    const run = s.world['spring']!;
    const nian = s.world['monstersById'].get(run.nianId)!;
    expect(run.session.kind).toBe('lantern');
    run.phase = 3;
    run.shield = 0;
    run.lanterns[0] = false;
    nian.hp = Math.ceil(nian.maxHp * SPRING_NIAN.escapeThreshold);
    s.advance(100);
    expect(run.escaping).toBe(false);
    expect(run.finaleUntil).toBeGreaterThan(s.now);
    expect(s.latest(a.messages, 'springEvent')?.event.finaleInMs).toBeGreaterThan(0);
    // 灯阵期间年兽受灯火护持，普通伤害无效。
    expect(s.world['dealDamage'](a.p, nian, 999999, s.now)).toBe(false);
    // 四灯全亮后自动烟花终结。
    run.lanterns = [true, true, true, true];
    s.world['addSpringContribution'](a.id, 'damage', SPRING_CONTRIBUTION.threshold + 50, s.now);
    if (run.contributions.has(a.id)) run.contributions.get(a.id)!.taken = 0;
    const currencyBefore = a.p.quests.spring.currency;
    s.advance(100);
    expect(s.world['spring']).toBeNull();
    expect(a.p.quests.spring.currency).toBeGreaterThanOrEqual(currencyBefore + SPRING_NIAN_REWARDS.success.currency + SPRING_NIAN_REWARDS.greatVictoryBonus + SPRING_NIAN_REWARDS.lanternBonus);
    expect(a.messages.some((msg) => msg.t === 'springFx' && msg.fx.kind === 'firework')).toBe(true);

    // 另一场灯阵超时后转为逃跑。
    const s2 = setup(LANTERN_START - 5000);
    s2.join('乙');
    s2.advance(5500);
    const run2 = s2.world['spring']!;
    const nian2 = s2.world['monstersById'].get(run2.nianId)!;
    run2.phase = 3;
    run2.shield = 0;
    run2.lanterns[0] = false;
    nian2.hp = Math.ceil(nian2.maxHp * SPRING_NIAN.escapeThreshold);
    s2.advance(100);
    expect(run2.finaleUntil).toBeGreaterThan(s2.now);
    run2.finaleUntil = s2.now + 1;
    s2.advance(100);
    expect(run2.escaping).toBe(true);
  });

  it('组队达标额外年货；年兽超时遁走只发保底奖励，除夕只开守岁场', () => {
    const s = setup(NORMAL_START - 1000);
    const a = s.join('甲');
    const b = s.join('乙', SPRING_ARENA.center.x + 1, SPRING_ARENA.center.z);
    s.advance(1200);
    const run = s.world['spring']!;
    // 组队：甲创建队伍并邀请乙。
    s.world.party(a.id, { t: 'partyCreate' }, s.now);
    s.world.party(a.id, { t: 'partyInvite', targetId: b.p.characterId }, s.now);
    const invite = s.latest(b.messages, 'partyInvite');
    expect(invite).toBeTruthy();
    expect(s.world.party(b.id, { t: 'partyReply', inviteId: invite!.invitation.inviteId, accept: true }, s.now)).toBeUndefined();
    // 两人都达到贡献门槛后让场次超时结束。
    s.world['addSpringContribution'](a.id, 'damage', SPRING_CONTRIBUTION.threshold + 10, s.now);
    s.world['addSpringContribution'](b.id, 'damage', SPRING_CONTRIBUTION.threshold + 10, s.now);
    run.nowEnd = s.now + 1;
    s.advance(100);
    expect(s.world['spring']).toBeNull();
    expect(a.p.quests.spring.currency).toBeGreaterThanOrEqual(SPRING_NIAN_REWARDS.escape.currency + SPRING_NIAN_REWARDS.partyBonus);
    expect(b.p.quests.spring.currency).toBeGreaterThanOrEqual(SPRING_NIAN_REWARDS.escape.currency + SPRING_NIAN_REWARDS.partyBonus);
    expect(a.p.quests.spring.currency).toBeLessThan(SPRING_NIAN_REWARDS.success.currency + SPRING_NIAN_REWARDS.greatVictoryBonus);
    expect(s.latest(a.messages, 'springNotice')?.text).toContain('年兽遁走');
    expect(s.latest(a.messages, 'springNotice')?.text).toContain('组队 +20 年货');

    const eve = setup(EVE_DAY + (21 * 60 + 15) * 60_000 - 1000);
    eve.join('丙');
    eve.advance(2000);
    expect(eve.world['spring']).toBeNull();
    const eveStart = EVE_DAY + (23 * 60 + 30) * 60_000;
    const eve2 = setup(eveStart - 1000);
    eve2.join('丁');
    eve2.advance(2000);
    expect(eve2.world['spring']).not.toBeNull();
    expect(eve2.world['spring']!.session.kind).toBe('eve');
  });


  it('初火台驱年榜：启动恢复、按贡献排序并随欢迎包下发给玩家', () => {
    const s = setup(DAY1 + 10 * 3_600_000);
    s.world.restoreSpringLeaderboard(2027, [
      { characterId: 11, name: '乙', score: 900 },
      { characterId: 12, name: '丙', score: 1500 },
      { characterId: 13, name: '甲', score: 1200 },
    ]);
    const a = s.join('甲', 0, 0);
    expect(s.latest(a.messages, 'springBoard')?.entries.map((entry) => entry.name)).toEqual(['丙', '甲', '乙']);
  });

  it('除夕守岁：23:55 起全服倒计时，00:00 在线玩家获得一次 20 年货并刷新 60 分钟增益，重启不重复', () => {
    const wall = EVE_DAY + (23 * 60 + 59) * 60_000 + 55_000;
    const s = setup(wall);
    const a = s.join('甲');
    s.advance(6000);
    expect(a.p.quests.spring.currency).toBe(20);
    expect(a.p.quests.spring.newYearGiftYear).toBe(2027);
    expect(a.p.quests.spring.buffUntil - s.wall).toBeGreaterThan(55 * 60_000);
    expect(a.p.quests.spring.buffUntil - s.wall).toBeLessThanOrEqual(60 * 60_000);
    expect(a.messages.some((msg) => msg.t === 'springFx' && msg.fx.kind === 'countdown')).toBe(true);
    expect(a.messages.some((msg) => msg.t === 'springFx' && msg.fx.kind === 'newYear')).toBe(true);
    expect(s.latest(a.messages, 'systemNotice')?.text).toContain('守岁礼');

    // 服务器在初一 00:00 后重启：同一角色存档已记 newYearGiftYear，不会再次发放。
    const restarted = setup(s.wall + 1000);
    const savedQuests = readQuestState(a.p.quests, 25, restarted.wall);
    const again = restarted.join('甲', SPRING_ARENA.center.x, SPRING_ARENA.center.z, 'stonewatch', savedQuests);
    restarted.advance(500);
    expect(again.p.quests.spring.currency).toBe(20);
    expect(again.p.quests.spring.newYearGiftYear).toBe(2027);
    // 同一窗口内新上线的角色仍可领一次。
    const fresh = restarted.join('乙');
    restarted.advance(500);
    expect(fresh.p.quests.spring.currency).toBe(20);
    expect(fresh.p.quests.spring.newYearGiftYear).toBe(2027);
  });
});
