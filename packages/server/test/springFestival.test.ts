import { describe, expect, it } from 'vitest';
import {
  SPRING_ARENA, SPRING_BLESS_REWARD, SPRING_BLESS_SPOTS, SPRING_CONTRIBUTION, SPRING_CRACKER,
  SPRING_LANTERNS, SPRING_NIAN, SPRING_NIAN_REWARDS, SPRING_RED_PACKET_LANTERNS, SPRING_RIDDLE_STANDS,
  SPRING_SHOP, defaultAppearance, generateMap,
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
  const join = (name: string, px: number = x, pz: number = z, faction: Faction = 'stonewatch') => {
    const messages: ServerMsg[] = [];
    const id = world.join(name, { send: (msg) => { messages.push(msg); } }, now, { x: px, z: pz }, undefined, undefined, null, {
      characterId: characterId++, faction, appearance: defaultAppearance('male'), xp: totalXpForLevel(25), classId: 'adventurer',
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
const NORMAL_START = DAY1 + (21 * 60 + 15) * 60_000;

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

  it('年货商店：永久外观、图纸、年夜饭与材料按价格扣费，限购与佩戴可用', () => {
    const wall = DAY1 + 10 * 3_600_000;
    const s = setup(wall);
    const a = s.join('甲', 0, 0);
    a.p.quests.spring.currency = 2000;
    const index = (id: string) => SPRING_SHOP.findIndex((item) => item.id === id);
    expect(s.world.springAction(a.id, 'shop', index('frame'))).toBe(true);
    expect(a.p.quests.meta.frame).toBe('spring');
    expect(a.p.quests.meta.frames).toContain('spring');
    expect(s.latest(a.messages, 'styleState')?.frame).toBe('spring');
    expect(s.world.springAction(a.id, 'shop', index('frame'))).toBe(false);
    expect(s.latest(a.messages, 'springError')?.reason).toBe('claimed');
    expect(s.world.springAction(a.id, 'shop', index('title'))).toBe(true);
    expect(a.p.quests.meta.title).toBe('spring');
    expect(s.world.festivalAction(a.id, 'selectFrame', 0)).toBe(true);
    expect(a.p.quests.meta.frame).toBeNull();
    expect(s.world.festivalAction(a.id, 'selectFrame', 2)).toBe(true);
    expect(a.p.quests.meta.frame).toBe('spring');
    expect(s.world.festivalAction(a.id, 'selectTitle', 3)).toBe(true);
    expect(a.p.quests.meta.title).toBe('spring');
    expect(s.world.springAction(a.id, 'shop', index('blueprint'))).toBe(true);
    expect(a.p.bag.slots.some((stack) => stack?.item === 'blueprint_spring' && stack.count === 1)).toBe(true);
    const currency = a.p.quests.spring.currency;
    expect(s.world.springAction(a.id, 'shop', index('dinner'))).toBe(true);
    expect(a.p.quests.spring.currency).toBe(currency - 20);
    expect(a.p.springBuffActive).toBe(true);
    expect(a.p.quests.spring.buffUntil).toBeGreaterThan(wall);
    const ironBefore = a.p.bag.slots.reduce((sum, stack) => sum + (stack?.item === 'refined_iron' ? stack.count : 0), 0);
    expect(s.world.springAction(a.id, 'shop', index('refinedIron'))).toBe(true);
    const ironAfter = a.p.bag.slots.reduce((sum, stack) => sum + (stack?.item === 'refined_iron' ? stack.count : 0), 0);
    expect(ironAfter).toBe(ironBefore + 3);
  });

  it('年兽闹春：开场刷出年兽、爆竹破盾与硬直、吞福打断、祟抢灯芯与重新点灯、停战与结算', () => {
    const s = setup(NORMAL_START - 5000);
    const a = s.join('甲');
    const b = s.join('乙', SPRING_ARENA.center.x + 2, SPRING_ARENA.center.z, 'tidebound');
    s.advance(5500);
    const run = s.world['spring']!;
    expect(run).toBeTruthy();
    const nian = s.world['monstersById'].get(run.nianId)!;
    expect(nian.eventKind).toBe('nian');
    expect(nian.name).toBe('年兽');
    expect(s.latest(a.messages, 'springEvent')?.event.active).toBe(true);
    expect(a.p.springCharges).toBe(SPRING_CRACKER.maxCharges);

    // 年兽在场时 30 米内敌对玩家停战。
    expect(s.world['dealDamage'](b.p, a.p, 20, s.now)).toBe(false);

    // 爆竹破盾与消耗次数。
    expect(s.world.springAction(a.id, 'cracker', nian.id)).toBe(true);
    expect(run.shield).toBe(SPRING_NIAN.shields[0] - SPRING_CRACKER.shieldBreak);
    expect(a.p.springCharges).toBe(SPRING_CRACKER.maxCharges - 1);
    expect(run.contributions.get(a.id)?.shield).toBe(SPRING_CRACKER.shieldBreak);
    // 用完爆竹后不能继续投掷。
    a.p.springCharges = 0;
    expect(s.world.springAction(a.id, 'cracker', nian.id)).toBe(false);
    expect(s.latest(a.messages, 'springError')?.reason).toBe('noCharges');
    a.p.springCharges = 1;

    // 吞福读条期间用爆竹打断，记打断贡献并避免回血。
    run.swallowEndsAt = s.now + 2000;
    const hpBefore = nian.hp;
    expect(s.world.springAction(a.id, 'cracker', nian.id)).toBe(true);
    expect(run.swallowEndsAt).toBe(0);
    expect(run.contributions.get(a.id)?.swallow).toBeGreaterThan(0);
    expect(nian.hp).toBe(hpBefore);

    // 破盾后进入硬直，伤害提高；护盾未破时伤害降低。
    run.shield = 12;
    a.p.springCharges = 2;
    expect(s.world.springAction(a.id, 'cracker', nian.id)).toBe(true);
    expect(run.shield).toBe(0);
    expect(run.staggerUntil).toBeGreaterThan(s.now);
    const hp1 = nian.hp;
    s.world['dealDamage'](a.p, nian, 1000, s.now);
    const staggerDamage = hp1 - nian.hp;
    expect(staggerDamage).toBeGreaterThan(1000);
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
    // 熄灭一盏灯后走到灯旁点亮。
    run.lanterns[0] = false;
    const lamp = SPRING_LANTERNS[0]!;
    a.p.x = lamp.x; a.p.z = lamp.z;
    const relightBefore = run.contributions.get(a.id)?.relight ?? 0;
    expect(s.world.springAction(a.id, 'lantern', 0)).toBe(true);
    expect(run.lanterns[0]).toBe(true);
    expect(a.p.springWick).toBe(false);
    expect(run.contributions.get(a.id)?.relight).toBe(relightBefore + 1);

    // 击退年兽：达标玩家获得年货、金币、经验与年夜饭增益，活动结束并清理实体。
    const currencyBefore = a.p.quests.spring.currency;
    const goldBefore = a.p.bag.gold;
    const xpBefore = a.p.xp;
    a.p.x = nian.x; a.p.z = nian.z;
    s.world['dealDamage'](a.p, nian, 999999, s.now);
    expect(s.world['spring']).toBeNull();
    expect(s.world['monstersById'].has(nian.id)).toBe(false);
    expect(a.p.quests.spring.currency).toBeGreaterThanOrEqual(currencyBefore + SPRING_NIAN_REWARDS.success.currency + SPRING_NIAN_REWARDS.greatVictoryBonus);
    expect(a.p.bag.gold).toBeGreaterThanOrEqual(goldBefore + SPRING_NIAN_REWARDS.success.gold);
    expect(a.p.xp).toBeGreaterThanOrEqual(xpBefore + SPRING_NIAN_REWARDS.success.xp);
    expect(a.p.springBuffActive).toBe(true);
    expect(s.latest(a.messages, 'springEvent')?.event.active).toBe(false);
    expect(a.p.quests.spring.currency).toBeGreaterThan(0);
  });

  it('年兽超时遁走只发保底奖励，除夕只开守岁场', () => {
    const s = setup(NORMAL_START - 1000);
    const a = s.join('甲');
    s.advance(1200);
    const run = s.world['spring']!;
    // 贡献达到门槛后直接让场次结束。
    s.world['addSpringContribution'](a.id, 'damage', SPRING_CONTRIBUTION.threshold + 10, s.now);
    run.nowEnd = s.now + 1;
    s.advance(100);
    expect(s.world['spring']).toBeNull();
    expect(a.p.quests.spring.currency).toBeGreaterThanOrEqual(SPRING_NIAN_REWARDS.escape.currency);
    expect(a.p.quests.spring.currency).toBeLessThan(SPRING_NIAN_REWARDS.success.currency + SPRING_NIAN_REWARDS.greatVictoryBonus);
    expect(s.latest(a.messages, 'springNotice')?.text).toContain('年兽遁走');

    const eve = setup(EVE_DAY + (21 * 60 + 15) * 60_000 - 1000);
    eve.join('乙');
    eve.advance(2000);
    expect(eve.world['spring']).toBeNull();
    const eveStart = EVE_DAY + (23 * 60 + 30) * 60_000;
    const eve2 = setup(eveStart - 1000);
    eve2.join('乙');
    eve2.advance(2000);
    expect(eve2.world['spring']).not.toBeNull();
    expect(eve2.world['spring']!.session.kind).toBe('eve');
  });

  it('除夕守岁：23:55 起全服倒计时，00:00 在线玩家获得 20 年货并刷新 60 分钟增益', () => {
    const wall = EVE_DAY + (23 * 60 + 59) * 60_000 + 55_000;
    const s = setup(wall);
    const a = s.join('甲');
    s.advance(6000);
    expect(a.p.quests.spring.currency).toBe(20);
    expect(a.p.quests.spring.buffUntil - s.wall).toBeGreaterThan(55 * 60_000);
    expect(a.p.quests.spring.buffUntil - s.wall).toBeLessThanOrEqual(60 * 60_000);
    expect(a.messages.some((msg) => msg.t === 'springFx' && msg.fx.kind === 'countdown')).toBe(true);
    expect(a.messages.some((msg) => msg.t === 'springFx' && msg.fx.kind === 'newYear')).toBe(true);
    expect(s.latest(a.messages, 'systemNotice')?.text).toContain('守岁礼');
  });
});
