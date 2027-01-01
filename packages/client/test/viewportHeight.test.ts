import { describe, expect, it } from 'vitest';
import { viewportHeightFallback } from '../src/viewportHeight';

describe('旧版 WebView 视口高度回退', () => {
  it('支持 dvh 时交给 CSS 动态单位', () => {
    expect(viewportHeightFallback({ innerHeight: 444, CSS: { supports: (_, value) => value === '100dvh' } })).toBeNull();
  });

  it('不支持 dvh 时优先采用可视视口高度', () => {
    expect(viewportHeightFallback({ innerHeight: 444, visualViewport: { height: 320 } })).toBe('320px');
    expect(viewportHeightFallback({ innerHeight: 444, visualViewport: null })).toBe('444px');
    expect(viewportHeightFallback({ innerHeight: 0, CSS: { supports: () => false } })).toBeNull();
  });
});
