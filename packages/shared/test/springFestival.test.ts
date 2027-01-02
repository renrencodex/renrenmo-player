import { describe, expect, it } from 'vitest';
import {
  SPRING_BLESS_SPOTS, SPRING_RED_PACKET, SPRING_RED_PACKET_LANTERNS, SPRING_RIDDLE_STANDS, SPRING_SHOP,
  activeSpringNianSession, addDateDays, springBeijingDayStart, createSpringState, nextSpringNianSession,
  readSpringState, refreshSpringState, springBeijingDate, springBlessSpotFor, springBuffActive, springDailyRiddles,
  springFestivalAt, springFestivalWindow, springParadePosition, springRedPacketChances, springRedPacketDatesStarted,
  springRiddlePool, SPRING_LANTERNS, SPRING_PILLARS, SPRING_ARENA, SPRING_PARADE, SPRING_NIAN,
  springNianScaleFactor, SPRING_CONTRIBUTION, SPRING_NIAN_REWARDS,
} from '../src/springFestival';
import { backUnlocked, frameUnlocked, mountOwned, titleUnlocked, readMetaState } from '../src/festival';

const HOUR = 3_600_000;

describe('春节活动时间轴与农历换算', () => {
  it('2027 年按农历换算：正月初一 2 月 6 日、除夕 2 月 5 日、元宵 2 月 20 日', () => {
    const info = springFestivalWindow(2027)!;
    expect(info.cny).toBe('2027-02-06');
    expect(info.eve).toBe('2027-02-05');
    expect(info.warmup).toBe('2027-01-30');
    expect(info.lantern).toBe('2027-02-20');
    expect(info.start).toBe(Date.UTC(2027, 0, 29, 16));
    expect(info.end).toBe(Date.UTC(2027, 1, 20, 16));
  });

  it('分为预热、高潮、元宵三阶段，边界严格按北京时间切分', () => {
    const info = springFestivalWindow(2027)!;
    const at = (iso: string) => springFestivalAt(new Date(iso).getTime());
    expect(at('2027-01-29T15:59:59.999Z')).toBeNull();
    expect(at('2027-01-29T16:00:00.000Z')?.phase).toBe('warmup');
    expect(at('2027-02-04T15:59:59.999Z')?.phase).toBe('warmup');
    expect(at('2027-02-04T16:00:00.000Z')?.phase).toBe('climax');
    expect(at('2027-02-11T15:59:59.999Z')?.phase).toBe('climax');
    expect(at('2027-02-11T16:00:00.000Z')?.phase).toBe('ending');
    expect(at('2027-02-20T15:59:59.999Z')?.phase).toBe('ending');
    expect(at('2027-02-20T16:00:00.000Z')).toBeNull();
    expect(info.start).toBe(springBeijingDayStart('2027-01-30'));
    expect(addDateDays(info.cny, 6)).toBe('2027-02-12');
  });

  it('预热期只开庙会与年兽预告，高潮期起每晚 21:15 一场，除夕只开 23:30 守岁场，元宵为收官场', () => {
    const info = springFestivalWindow(2027)!;
    const warmupStart = springBeijingDayStart('2027-02-01') + (21 * 60 + 15) * 60_000;
    expect(activeSpringNianSession(warmupStart + 1000)).toBeNull();
    expect(nextSpringNianSession(warmupStart)?.kind).toBe('eve');
    const normalStart = springBeijingDayStart('2027-02-07') + (21 * 60 + 15) * 60_000;
    const session = activeSpringNianSession(normalStart + 1000)!;
    expect(session).toMatchObject({ date: '2027-02-07', kind: 'normal', start: normalStart, end: normalStart + 12 * 60_000 });
    expect(session.modifier).toBeTruthy();
    expect(nextSpringNianSession(normalStart - 1000)?.start).toBe(normalStart);
    expect(activeSpringNianSession(normalStart + 12 * 60_000)).toBeNull();

    const eve = springBeijingDayStart('2027-02-05');
    expect(activeSpringNianSession(eve + (21 * 60 + 15) * 60_000)).toBeNull();
    const eveSession = activeSpringNianSession(eve + (23 * 60 + 30) * 60_000)!;
    expect(eveSession).toMatchObject({ kind: 'eve', modifier: null });
    expect(eveSession.end - eveSession.start).toBe(15 * 60_000);

    const lantern = springBeijingDayStart('2027-02-20') + (21 * 60 + 15) * 60_000;
    expect(activeSpringNianSession(lantern + 1000)).toMatchObject({ kind: 'lantern', modifier: null });
    expect(info.end).toBeGreaterThan(lantern);
  });

  it('年兽按参与人数缩放，阶段护盾门槛与单次伤害上限写入共享规则', () => {
    expect(springNianScaleFactor(1)).toBe(0.6);
    expect(springNianScaleFactor(4)).toBe(0.6);
    expect(springNianScaleFactor(5)).toBe(1);
    expect(springNianScaleFactor(12)).toBe(1);
    expect(springNianScaleFactor(13)).toBe(1.3);
    expect(SPRING_NIAN.phaseGates).toEqual([0.7, 0.4, 0.1]);
    expect(SPRING_NIAN.maxHitRatio).toBeGreaterThan(0);
    expect(SPRING_NIAN.lanternFinaleMs).toBeGreaterThan(0);
    expect(SPRING_CONTRIBUTION.pillarLure).toBeGreaterThan(0);
    expect(SPRING_CONTRIBUTION.bagPickup).toBeGreaterThan(0);
    expect(SPRING_NIAN_REWARDS.partyBonus).toBeGreaterThan(0);
    expect(SPRING_NIAN_REWARDS.noDamageBonus).toBeGreaterThan(0);
    expect(SPRING_NIAN_REWARDS.lanternBonus).toBeGreaterThan(0);
  });

  it('场地坐标落在标准地图可走空地，四盏灯、两根铜柱与舞台常量完整', () => {
    expect(SPRING_LANTERNS).toHaveLength(4);
    expect(SPRING_PILLARS).toHaveLength(2);
    expect(SPRING_ARENA.radius).toBeGreaterThan(10);
    expect(SPRING_NIAN.truceRadius).toBe(30);
  });
});

describe('庙会玩法配置', () => {
  it('每天三题取自正确题池，三选一答案合法，收尾阶段换元宵题池', () => {
    const springDay = springBeijingDayStart('2027-02-01') + 12 * HOUR;
    const endingDay = springBeijingDayStart('2027-02-15') + 12 * HOUR;
    const springRiddles = springDailyRiddles(springDay);
    const lanternRiddles = springDailyRiddles(endingDay);
    expect(springRiddles).toHaveLength(3);
    expect(lanternRiddles).toHaveLength(3);
    for (const riddle of [...springRiddles, ...lanternRiddles]) {
      expect(riddle.options).toHaveLength(3);
      expect([0, 1, 2]).toContain(riddle.answer);
      expect(new Set(riddle.options).size).toBe(3);
    }
    expect(springRiddlePool(springFestivalAt(springDay)!).map((r) => r.id)).not.toContain(lanternRiddles[0]!.id);
    expect(springRiddlePool(springFestivalAt(endingDay)!).map((r) => r.id)).toContain(lanternRiddles[0]!.id);
    expect(SPRING_RIDDLE_STANDS).toHaveLength(3);
    for (const stand of SPRING_RIDDLE_STANDS) expect(stand.lanterns).toHaveLength(3);
  });

  it('每日福灯按日期在十处地标中确定，舞狮按巡游时刻沿路线移动', () => {
    expect(SPRING_BLESS_SPOTS).toHaveLength(10);
    const day = springBeijingDayStart('2027-02-03') + 10 * HOUR;
    expect(springBlessSpotFor(day)).toBe(springBlessSpotFor(day + HOUR));
    expect(springBlessSpotFor(day)).not.toBe(springBlessSpotFor(day + 24 * HOUR));
    const paradeStart = springBeijingDayStart('2027-02-03') + (19 * 60 + 50) * 60_000;
    const p1 = springParadePosition(paradeStart + 1000)!;
    const p2 = springParadePosition(paradeStart + 3000)!;
    expect(Math.hypot(p2.x - p1.x, p2.z - p1.z)).toBeGreaterThan(0.5);
    expect(springParadePosition(paradeStart - 1000)).toBeNull();
    expect(springParadePosition(paradeStart + 16 * 60_000)).toBeNull();
    const noon = springBeijingDayStart('2027-02-06') + (12 * 60 + 30) * 60_000;
    expect(springParadePosition(noon + 1000)?.show.kind).toBe('noon');
    expect(SPRING_PARADE.dailyCap).toBe(20);
  });

  it('红包灯笼 12 盏，除夕/初一/元宵各给 3 次机会，累计不超过 9 次', () => {
    expect(SPRING_RED_PACKET_LANTERNS).toHaveLength(12);
    const state = createSpringState();
    const info = springFestivalWindow(2027)!;
    const eve = springBeijingDayStart('2027-02-05');
    expect(springRedPacketDatesStarted(info, eve - 1)).toHaveLength(0);
    refreshSpringState(state, eve + 1000);
    expect(springRedPacketChances(state)).toBe(3);
    refreshSpringState(state, springBeijingDayStart('2027-02-06') + 1000);
    expect(springRedPacketChances(state)).toBe(6);
    refreshSpringState(state, springBeijingDayStart('2027-02-20') + 1000);
    expect(springRedPacketChances(state)).toBe(9);
    refreshSpringState(state, springBeijingDayStart('2027-02-20') + 2 * HOUR);
    expect(springRedPacketChances(state)).toBe(9);
    expect(SPRING_RED_PACKET.maxChances).toBe(9);
  });
});

describe('春节存档、增益与外观', () => {
  it('跨日重置每日进度，跨年保留年货与已购外观，农历年份按 2027 计算', () => {
    const day1 = springBeijingDayStart('2027-02-02') + 10 * HOUR;
    const state = readSpringState({
      currency: 520, owned: ['frame', 'title'], buffUntil: day1 + 60_000,
      eventYear: 2027, day: springBeijingDate(day1), riddleSolved: [0, 1], riddleFailed: [2],
      riddleBonus: false, blessed: true, paradeClaimed: 10, redPacketOpened: [0],
    }, day1);
    expect(state.currency).toBe(520);
    expect(state.owned).toEqual(['frame', 'title']);
    expect(springBuffActive(state, day1)).toBe(true);
    expect(springBuffActive(state, day1 + 61_000)).toBe(false);
    expect(springRedPacketChances(state)).toBe(0);
    refreshSpringState(state, day1 + 24 * HOUR);
    expect(state.riddleSolved).toEqual([]);
    expect(state.riddleFailed).toEqual([]);
    expect(state.blessed).toBe(false);
    expect(state.paradeClaimed).toBe(0);
    expect(state.currency).toBe(520);
    // 下一年春节窗口开启时重置年度红包进度但保留年货与外观。
    refreshSpringState(state, springFestivalWindow(2028)!.start + HOUR);
    expect(state.eventYear).toBe(2028);
    expect(state.currency).toBe(520);
    expect(state.owned).toEqual(['frame', 'title']);
    expect(state.redPacketOpened).toEqual([]);
  });

  it('商店包含头像框、称号与升级、坐骑、背饰、两张图纸、烟花、年夜饭与材料，永久外观可佩戴', () => {
    expect(SPRING_SHOP.map((item) => item.id)).toEqual([
      'frame', 'title', 'titleUpgrade', 'mount', 'back', 'blueprint', 'blueprintGarden', 'firework',
      'dinner', 'refinedIron', 'riftCrystal', 'ember', 'goldKey', 'greaterPotion',
    ]);
    const meta = readMetaState({
      frames: ['spring'], titles: ['spring', 'springMaster'], frame: 'spring', title: 'springMaster',
      mounts: ['newyear', 'spring'], mount: 'spring', backs: ['springLantern'], back: 'springLantern',
    }, Date.now());
    expect(frameUnlocked(meta, 'spring')).toBe(true);
    expect(titleUnlocked(meta, 'spring')).toBe(true);
    expect(titleUnlocked(meta, 'springMaster')).toBe(true);
    expect(mountOwned(meta, 'newyear')).toBe(true);
    expect(mountOwned(meta, 'spring')).toBe(true);
    expect(backUnlocked(meta, 'springLantern')).toBe(true);
    expect(meta.frame).toBe('spring');
    expect(meta.title).toBe('springMaster');
    expect(meta.mount).toBe('spring');
    expect(meta.back).toBe('springLantern');
    // 未解锁的外观与背饰会被清洗掉。
    const clean = readMetaState({ titles: ['springMaster'], title: 'springMaster', backs: ['springLantern'], back: 'springLantern' }, Date.now());
    expect(clean.title).toBe('springMaster');
    expect(clean.back).toBe('springLantern');
    const forged = readMetaState({ title: 'springMaster', back: 'springLantern', mount: 'spring' }, Date.now());
    expect(forged.title).toBeNull();
    expect(forged.back).toBeNull();
    expect(forged.mount).toBeNull();
  });

  it('守岁礼年份随存档保留，防止服务器重启重复领取', () => {
    const day = springBeijingDayStart('2027-02-06') + HOUR;
    const state = readSpringState({ newYearGiftYear: 2027, currency: 20 }, day);
    expect(state.newYearGiftYear).toBe(2027);
    expect(state.currency).toBe(20);
    const legacy = readSpringState({ currency: 0 }, day);
    expect(legacy.newYearGiftYear).toBe(0);
  });
});
