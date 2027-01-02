import { describe, expect, it } from 'vitest';
import {
  NEWYEAR_CITY_END, NEWYEAR_CITY_START, newyearCityActive, newyearCityEndsAt, newyearCityWindow,
} from '../src/newyearCity';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

describe('新年主城限时展示窗口', () => {
  it('今年从北京时间 12 月 31 日 00:00 展示到次年元宵结束（2 月 21 日 00:00）', () => {
    expect(new Date(NEWYEAR_CITY_START).toISOString()).toBe('2026-12-30T16:00:00.000Z');
    expect(new Date(NEWYEAR_CITY_END).toISOString()).toBe('2027-02-20T16:00:00.000Z');
    expect(newyearCityWindow(NEWYEAR_CITY_START + 12 * HOUR)).toEqual({
      start: NEWYEAR_CITY_START, end: NEWYEAR_CITY_END,
    });
    expect(newyearCityEndsAt(NEWYEAR_CITY_START)).toBe(NEWYEAR_CITY_END);
  });

  it('开始前、结束后以及元宵次日不再显示，边界时刻严格按北京时间切分', () => {
    expect(newyearCityActive(NEWYEAR_CITY_START - 1)).toBe(false);
    expect(newyearCityActive(NEWYEAR_CITY_START)).toBe(true);
    // 北京时间 2027-02-20 23:59:59.999 仍属于元宵当天。
    expect(newyearCityActive(NEWYEAR_CITY_END - 1)).toBe(true);
    expect(newyearCityActive(NEWYEAR_CITY_END)).toBe(false);
    expect(newyearCityWindow(NEWYEAR_CITY_END)).toBeNull();
    // 北京时间 2027-02-21 08:00 已结束。
    expect(newyearCityActive(new Date('2027-02-21T00:00:00.000Z').getTime())).toBe(false);
    // 2027 年 12 月 30 日北京时间尚未开始。
    expect(newyearCityActive(new Date('2027-12-30T15:59:59.999Z').getTime())).toBe(false);
  });

  it('跨年后的 1 月和 2 月沿用同一窗口，下一年度按农历元宵自动顺延', () => {
    const january = new Date('2027-01-15T04:00:00.000Z').getTime();
    expect(newyearCityWindow(january)).toEqual({ start: NEWYEAR_CITY_START, end: NEWYEAR_CITY_END });
    expect(newyearCityActive(january + 30 * DAY)).toBe(true);
    const nextStart = Date.UTC(2027, 11, 30, 16);
    const window = newyearCityWindow(nextStart);
    expect(window).not.toBeNull();
    expect(new Date(window!.start).toISOString()).toBe('2027-12-30T16:00:00.000Z');
    expect(new Date(window!.end).toISOString()).toBe('2028-02-09T16:00:00.000Z');
    expect(newyearCityActive(nextStart)).toBe(true);
    expect(newyearCityActive(window!.end)).toBe(false);
  });
});
