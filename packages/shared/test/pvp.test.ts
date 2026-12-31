import { describe, expect, it } from 'vitest';
import {
  FRONTLINE, FRONTLINE_MODIFIERS, PVP_HEAT, PVP_WEEKLY, decodeClientMsg, decayedHeat,
  frontlineModifierAt, frontlineModifierForWeek, frontlineSites, frontlineWeekIndex, nextFrontlineAt,
  wantedBountyGold, isWantedHeat, pvpWeekKey, pvpWeeklyPoints, emptyMap, generateMap,
} from '../src';

describe('裂隙前线与通缉热度规则', () => {
  it('下一次前线严格落在下一个半小时整点，热点按既定地图提供', () => {
    const interval = FRONTLINE.intervalMs;
    expect(nextFrontlineAt(interval * 4 + 1234)).toBe(interval * 5);
    expect(nextFrontlineAt(interval * 4)).toBe(interval * 5);
    expect(frontlineSites(emptyMap(256)).map(s => s.name)).toEqual(['试炼场']);
    const standard = generateMap(20261127);
    expect(frontlineSites(standard).map(s => s.name)).toEqual(['北二桥', '铁心洲', '南风草甸']);
  });

  it('前线异变按北京时间自然周轮换，周一零点切周', () => {
    expect(FRONTLINE_MODIFIERS.map(m => m.name)).toEqual(['常规周', '疾风周', '狂潮周', '余烬周']);
    expect(frontlineModifierForWeek(0).id).toBe('standard');
    expect(frontlineModifierForWeek(1).id).toBe('swift');
    expect(frontlineModifierForWeek(2).id).toBe('frenzy');
    expect(frontlineModifierForWeek(3).id).toBe('ember');
    expect(frontlineModifierForWeek(4).id).toBe('standard');
    const monday = Date.UTC(2026, 11, 27, 16, 0, 0); // 北京时间 2026-12-28 周一 00:00
    expect(frontlineWeekIndex(monday)).toBe(frontlineWeekIndex(monday - 1) + 1);
    expect(frontlineModifierAt(monday - 1).id).not.toBe(frontlineModifierAt(monday).id);
    expect(frontlineModifierForWeek(0)).toMatchObject({
      carrySpeed: FRONTLINE.carrySpeed, frenzyMs: FRONTLINE.frenzyMs,
      frenzyMultiplier: FRONTLINE.frenzyMultiplier, scoreMultiplier: 1,
      respawnMs: FRONTLINE.respawnMs, frenzyRespawnMs: FRONTLINE.frenzyRespawnMs,
      coreRespawnMs: FRONTLINE.coreRespawnMs,
    });
    expect(frontlineModifierForWeek(3).scoreMultiplier).toBe(2);
  });

  it('每周对战积分按自然周归组，前线贡献按比例折算并封顶', () => {
    const monday = Date.UTC(2026, 11, 27, 16, 0, 0);
    expect(pvpWeekKey(monday)).toBe(pvpWeekKey(monday + 6 * 86_400_000));
    expect(pvpWeekKey(monday)).not.toBe(pvpWeekKey(monday - 1));
    expect(pvpWeeklyPoints(0)).toBe(0);
    expect(pvpWeeklyPoints(10)).toBe(5);
    expect(pvpWeeklyPoints(1000)).toBe(PVP_WEEKLY.frontlineMax);
    expect(PVP_WEEKLY.thresholds.map(t => t.points)).toEqual([30, 80, 160]);
  });

  it('决斗场与战功商店客户端消息严格校验字段', () => {
    expect(decodeClientMsg(JSON.stringify({ t: 'arena', op: 'queue' }))).toEqual({ t: 'arena', op: 'queue' });
    expect(decodeClientMsg(JSON.stringify({ t: 'arena', op: 'leave' }))).toEqual({ t: 'arena', op: 'leave' });
    expect(decodeClientMsg(JSON.stringify({ t: 'arena', op: 'fight' }))).toBeNull();
    expect(decodeClientMsg(JSON.stringify({ t: 'arena', op: 'queue', extra: 1 }))).toBeNull();
    expect(decodeClientMsg(JSON.stringify({ t: 'pvpShop', offer: 'potion5' }))).toEqual({ t: 'pvpShop', offer: 'potion5' });
    expect(decodeClientMsg(JSON.stringify({ t: 'pvpShop', offer: 'free_gold' }))).toBeNull();
    expect(decodeClientMsg(JSON.stringify({ t: 'pvpShop', offer: 'potion5', extra: 1 }))).toBeNull();
  });

  it('热度门槛、悬赏和衰减都只由共享常量推导', () => {
    expect(isWantedHeat(PVP_HEAT.wantedAt - 1)).toBe(false);
    expect(isWantedHeat(PVP_HEAT.wantedAt)).toBe(true);
    expect(wantedBountyGold(PVP_HEAT.wantedAt - 1)).toBe(0);
    expect(wantedBountyGold(PVP_HEAT.wantedAt)).toBe(PVP_HEAT.bountyGoldBase + PVP_HEAT.wantedAt * PVP_HEAT.bountyGoldPerHeat);
    expect(decayedHeat(3, 1000, 1000 + PVP_HEAT.decayMs - 1)).toEqual({ heat: 3, heatAt: 1000 });
    expect(decayedHeat(3, 1000, 1000 + PVP_HEAT.decayMs)).toEqual({ heat: 2, heatAt: 1000 + PVP_HEAT.decayMs });
    expect(decayedHeat(1, 1000, 1000 + PVP_HEAT.decayMs * 3)).toEqual({ heat: 0, heatAt: 0 });
    expect(decayedHeat(0, 500, 99999)).toEqual({ heat: 0, heatAt: 0 });
  });
});
