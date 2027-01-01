/** 旧版安卓 WebView 的 CSS 引擎不认识 dvh，运行时分给 --viewport-height 一个像素高度。 */
export interface ViewportHeightEnvironment {
  innerHeight: number;
  visualViewport?: { height: number } | null;
  CSS?: { supports?: (property: string, value: string) => boolean } | null;
}

export function viewportHeightFallback(env: ViewportHeightEnvironment): string | null {
  if (env.CSS?.supports?.('height', '100dvh')) return null;
  const height = env.visualViewport?.height ?? env.innerHeight;
  return Number.isFinite(height) && height > 0 ? `${height}px` : null;
}

export function syncViewportHeight(doc: Pick<Document, 'documentElement'> = document, win: Window = window): void {
  const value = viewportHeightFallback(win as unknown as ViewportHeightEnvironment);
  if (value) doc.documentElement.style.setProperty('--viewport-height', value);
}

/** 可视视口变化时同步，兼容地址栏收展和软键盘；支持 dvh 的浏览器直接使用 CSS 动态单位。 */
export function installViewportHeightFallback(win: Window = window): void {
  const sync = (): void => syncViewportHeight(win.document, win);
  sync();
  win.addEventListener('resize', sync, { passive: true });
  win.addEventListener('orientationchange', sync, { passive: true });
  win.visualViewport?.addEventListener('resize', sync, { passive: true });
}
