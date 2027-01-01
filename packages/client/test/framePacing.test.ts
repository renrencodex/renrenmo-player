import { describe, expect, it } from 'vitest';
import { FramePacer, frameIntervalMs } from '../src/framePacing';

/** 以固定刷新间隔喂给节拍器，返回实际放行的时刻。 */
function emit(pacer: FramePacer, refreshMs: number, intervalMs: number, durationMs: number): number[] {
  const due: number[] = [];
  for (let now = 0; now <= durationMs; now += refreshMs) if (pacer.due(now, intervalMs)) due.push(now);
  return due;
}

describe('FramePacer', () => {
  it('跟随屏幕不限制帧率，按浏览器刷新逐帧执行', () => {
    expect(frameIntervalMs('display')).toBe(0);
    expect(emit(new FramePacer(), 1000 / 60, frameIntervalMs('display'), 100)).toHaveLength(6);
  });

  it.each([['120', 1000 / 120], ['60', 1000 / 60], ['30', 1000 / 30]] as const)('帧率上限 %s 换算为目标帧间隔', (rate, expected) => {
    expect(frameIntervalMs(rate)).toBeCloseTo(expected);
  });

  it('60 Hz 屏幕选择 30 帧时每两次刷新执行一次', () => {
    const due = emit(new FramePacer(), 1000 / 60, frameIntervalMs('30'), 500);
    expect(due.slice(0, 6).map(value => Math.round(value))).toEqual([0, 33, 67, 100, 133, 167]);
  });

  it('120 Hz 屏幕选择 30 帧和 60 帧时分别每四帧与每两帧执行一次', () => {
    const thirty = emit(new FramePacer(), 1000 / 120, frameIntervalMs('30'), 300);
    const sixty = emit(new FramePacer(), 1000 / 120, frameIntervalMs('60'), 300);
    expect(thirty).toHaveLength(10);
    expect(sixty).toHaveLength(19);
    expect(thirty[1]).toBeCloseTo(33.34, 1);
    expect(sixty[1]).toBeCloseTo(16.67, 1);
  });

  it('144 Hz 屏幕选择 60 帧上限时仍维持平均 60 帧', () => {
    const due = emit(new FramePacer(), 1000 / 144, frameIntervalMs('60'), 1000);
    expect(due.length).toBeGreaterThanOrEqual(59);
    expect(due.length).toBeLessThanOrEqual(61);
  });

  it('切换帧率上限时立即放行，长停顿后不补发积压帧', () => {
    const pacer = new FramePacer();
    expect(pacer.due(0, frameIntervalMs('30'))).toBe(true);
    expect(pacer.due(16, frameIntervalMs('30'))).toBe(false);
    // 从 30 帧调到 60 帧，立即放行一次。
    expect(pacer.due(20, frameIntervalMs('60'))).toBe(true);
    expect(pacer.due(32, frameIntervalMs('60'))).toBe(false);
    expect(pacer.due(37, frameIntervalMs('60'))).toBe(true);
    // 长时间停顿后恢复只放行当前帧。
    expect(pacer.due(10000, frameIntervalMs('30'))).toBe(true);
    expect(pacer.due(10016, frameIntervalMs('30'))).toBe(false);
    expect(pacer.due(10033, frameIntervalMs('30'))).toBe(true);
    expect(pacer.due(10050, frameIntervalMs('30'))).toBe(false);
  });

  it('reset 后下一次调用立即生效', () => {
    const pacer = new FramePacer();
    expect(pacer.due(0, 100)).toBe(true);
    expect(pacer.due(10, 100)).toBe(false);
    pacer.reset();
    expect(pacer.due(10, 100)).toBe(true);
  });
});
