/**
 * 春节相关农历日期表：以北京时间（UTC+8）的公历换算日期为准。
 * 春节按农历正月初一定义，这里只保存经过历法核对的换算结果，避免运行时依赖
 * 浏览器或 Node 的 ICU 中国农历实现（例如 2027 年 ICU 会把正月初一算成 2 月 7 日）。
 */
export const LUNAR_NEW_YEAR_DATES = [
  { cny: '2025-01-29', warmup: '2025-01-22' },
  { cny: '2026-02-17', warmup: '2026-02-10' },
  { cny: '2027-02-06', warmup: '2027-01-30' },
  { cny: '2028-01-26', warmup: '2028-01-19' },
  { cny: '2029-02-13', warmup: '2029-02-06' },
  { cny: '2030-02-03', warmup: '2030-01-26' },
  { cny: '2031-01-23', warmup: '2031-01-16' },
  { cny: '2032-02-11', warmup: '2032-02-04' },
  { cny: '2033-01-31', warmup: '2033-01-23' },
  { cny: '2034-02-19', warmup: '2034-02-11' },
  { cny: '2035-02-08', warmup: '2035-01-31' },
  { cny: '2036-01-28', warmup: '2036-01-20' },
  { cny: '2037-02-15', warmup: '2037-02-07' },
  { cny: '2038-02-04', warmup: '2038-01-27' },
  { cny: '2039-01-24', warmup: '2039-01-17' },
  { cny: '2040-02-12', warmup: '2040-02-05' },
] as const;

export interface LunarNewYearEntry {
  /** 农历正月初一对应的公历日期（北京时间）。 */
  cny: string;
  /** 农历腊月廿三（小年）对应的公历日期（北京时间）。 */
  warmup: string;
}

export type LunarNewYearYear = number;

export function lunarNewYearEntry(year: number): LunarNewYearEntry | null {
  const found = LUNAR_NEW_YEAR_DATES.find((entry) => entry.cny.startsWith(`${year}-`));
  return found ? { cny: found.cny, warmup: found.warmup } : null;
}
