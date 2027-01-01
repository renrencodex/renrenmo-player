import type { FrameRate } from './settings';

/** 用户选择的帧率上限换算成帧间隔；跟随屏幕时不限制，按浏览器刷新回调执行。 */
export function frameIntervalMs(rate: FrameRate): number {
  return rate === 'display' ? 0 : 1000 / Number(rate);
}

let activeFrameInterval = 0;

/** 同步当前帧率上限，人物预览等独立渲染循环共用同一设置。 */
export function applyFrameRate(rate: FrameRate): void {
  activeFrameInterval = frameIntervalMs(rate);
}

export function currentFrameIntervalMs(): number {
  return activeFrameInterval;
}

/** 把浏览器按刷新率调度的回调限制到用户选择的帧率。按计划时间推进，避免慢帧后连续补帧。 */
export class FramePacer {
  private interval = 0;
  private nextAt = -Infinity;

  /** 返回 true 时执行这一帧。帧率上限改变或调用 reset 后立即放行一帧。 */
  due(now: number, interval: number): boolean {
    if (!(interval > 0)) {
      this.interval = 0;
      this.nextAt = -Infinity;
      return true;
    }
    if (interval !== this.interval) {
      this.interval = interval;
      this.nextAt = now;
    }
    // 允许 1.5 毫秒的刷新抖动，避免 60 Hz 的两次刷新恰好因取整被跳过一整拍。
    if (now + 1.5 < this.nextAt) return false;
    // 后台恢复或长卡顿后不追补一大串积压帧。
    if (now - this.nextAt > interval) this.nextAt = now;
    this.nextAt += interval;
    return true;
  }

  /** 切到后台、重新显示或更换帧率上限后重新对齐。 */
  reset(): void {
    this.interval = 0;
    this.nextAt = -Infinity;
  }
}
