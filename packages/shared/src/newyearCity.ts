import { BEIJING_OFFSET_MS } from './festival';

/**
 * 新年主城限时展示窗口：北京时间每年 12 月 31 日 00:00 至次年 2 月 15 日 00:00，
 * 即 12 月 31 日至次年 2 月 14 日（含 2 月 14 日全天）。跨年自然衔接，纯表现规则。
 */
export interface NewyearCityWindow {
  /** 开始时刻（UTC 毫秒）：开始年份的 12 月 31 日 00:00（北京时间）。 */
  start: number;
  /** 结束时刻（UTC 毫秒）：次年 2 月 15 日 00:00（北京时间）。 */
  end: number;
}

/** 当前这一季（2026 年 12 月 31 日至 2027 年 2 月 14 日）的完整展示窗口。 */
export const NEWYEAR_CITY_START = Date.UTC(2026, 11, 30, 16, 0, 0);
export const NEWYEAR_CITY_END = Date.UTC(2027, 1, 14, 16, 0, 0);

function beijingDate(now: number): { year: number; month: number; day: number } {
  const date = new Date((Number.isFinite(now) ? now : Date.now()) + BEIJING_OFFSET_MS);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

function seasonStart(year: number): number {
  // 北京时间 year 年 12 月 31 日 00:00 = UTC year 年 12 月 30 日 16:00。
  return Date.UTC(year, 11, 30, 16, 0, 0);
}

function seasonEnd(year: number): number {
  // 北京时间 year 年 2 月 15 日 00:00 = UTC year 年 2 月 14 日 16:00。
  return Date.UTC(year, 1, 14, 16, 0, 0);
}

/** 返回包含 now 的展示窗口；不在窗口内返回 null。 */
export function newyearCityWindow(now = Date.now()): NewyearCityWindow | null {
  const { year, month, day } = beijingDate(now);
  if (month === 12 && day >= 31) return { start: seasonStart(year), end: seasonEnd(year + 1) };
  if (month === 1 || (month === 2 && day <= 14)) return { start: seasonStart(year - 1), end: seasonEnd(year) };
  return null;
}

/** 新年主城是否正在限时展示。 */
export function newyearCityActive(now = Date.now()): boolean {
  return newyearCityWindow(now) !== null;
}

/** 距离下一次展示窗口开启或当前窗口结束的毫秒数；仅用于文档和调试。 */
export function newyearCityEndsAt(now = Date.now()): number | null {
  return newyearCityWindow(now)?.end ?? null;
}
