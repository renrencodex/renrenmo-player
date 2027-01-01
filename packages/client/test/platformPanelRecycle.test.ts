import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clientStyles } from './fontFixture';

const chromiumPath = process.env.MMO_AUTH_TEST_CHROMIUM;

async function setupFixture(executablePath: string) {
  const { build } = await import('vite');
  const output = await build({
    root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, publicDir: false, logLevel: 'error',
    build: { write: false, lib: { entry: 'test/platformPanelBrowser.ts', formats: ['iife'], name: 'PlatformPanelUI' } },
  });
  const bundle = Array.isArray(output) ? output[0] : output;
  if (!('output' in bundle)) throw Error('未生成平台面板');
  const code = bundle.output[0].code;
  const { chromium } = createRequire(new URL('../../../tools/models/package.json', import.meta.url))('playwright-core');
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
  const css = clientStyles();
  async function open(width: number, height: number, mobile: boolean) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
    await page.setContent('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"></head><body></body></html>');
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: code });
    await page.evaluate(async () => {
      await document.fonts.ready;
      document.documentElement.style.setProperty('--viewport-height', `${innerHeight}px`);
      const sent: unknown[] = [];
      const bag = {
        gold: 10,
        slots: [
          { item: 'potion', count: 5 },
          { item: 'sword', count: 1, enhance: 5, gem: 'gem_red_2' },
          { item: 'greater_potion', count: 2 },
          { item: 'iron_ore', count: 3 },
          { item: 'sword', count: 1 },
        ],
      };
      const api = (window as unknown as {
        PlatformPanelUI: {
          PlatformPanel: new (
            hud: { onBeforePanelOpen(): void; hideItemTooltip(): void; closePanels(): void; setExternalPanel(open: boolean): void },
            send: (msg: unknown) => boolean,
            getBag: () => typeof bag,
          ) => {
            setMarket(state: unknown): void;
            show(page: string): void;
          };
        };
      }).PlatformPanelUI;
      const panel = new api.PlatformPanel(
        { onBeforePanelOpen() {}, hideItemTooltip() {}, closePanels() {}, setExternalPanel() {} },
        msg => { sent.push(msg); return true; },
        () => bag,
      );
      (window as unknown as { panelSent: unknown[]; panelBag: typeof bag }).panelSent = sent;
      (window as unknown as { panelSent: unknown[]; panelBag: typeof bag }).panelBag = bag;
      panel.setMarket({
        listings: [], myListings: [], threads: [], systemGoods: [], feePercent: 5, taxPercent: 2, serverNow: 1000,
      });
      panel.show('market');
      document.querySelector<HTMLButtonElement>('.platform-seg[data-seg="recycle"]')!.click();
    });
    return { page };
  }
  return { browser, open };
}

describe.skipIf(!chromiumPath)('系统回收多选', () => {
  let fixture: Awaited<ReturnType<typeof setupFixture>>;
  beforeAll(async () => { fixture = await setupFixture(chromiumPath!); }, 60_000);
  afterAll(async () => { await fixture?.browser.close(); });

  it('连续点选多格、调整数量并在确认后一次提交批量回收', async () => {
    const { page } = await fixture.open(1366, 768, false);
    try {
      const slots = page.locator('.platform-recycle-grid .platform-bag-slot');
      expect(await slots.count()).toBe(4);
      await slots.nth(0).click();
      await slots.nth(1).click();
      await slots.nth(2).click();
      expect(await page.locator('.platform-recycle-grid .platform-bag-slot.selected').count()).toBe(3);
      expect(await page.locator('.platform-recycle-row').count()).toBe(3);

      // 再点一次取消选中，再点恢复，确认多选是切换而不是互斥单选。
      await slots.nth(1).click();
      expect(await page.locator('.platform-recycle-grid .platform-bag-slot.selected').count()).toBe(2);
      await slots.nth(1).click();
      expect(await page.locator('.platform-recycle-grid .platform-bag-slot.selected').count()).toBe(3);

      await page.locator('[data-draft="market-recycle-count-0"]').fill('2');
      const greaterRow = page.locator('.platform-recycle-row').filter({ hasText: '强效治疗药水' });
      await greaterRow.getByRole('button', { name: '全部' }).click();
      expect(await page.locator('.platform-recycle-detail .platform-recycle-total').textContent())
        .toContain('已选 5 件，回收获得 63 金币');
      const sell = page.locator('.platform-recycle-detail > .platform-card-actions .platform-btn.primary');
      expect(await sell.textContent()).toBe('卖给系统（+63 金币）');
      await sell.click();

      expect(await page.locator('.platform-sheet .platform-recycle-row').count()).toBe(3);
      const summary = await page.locator('.platform-sheet .platform-recycle-total').textContent();
      expect(summary).toContain('共 5 件');
      expect(summary).toContain('63 金币');
      const warning = await page.locator('.platform-sheet .platform-recycle-warning').textContent();
      expect(warning).toContain('强化 +5 会随装备出售');
      expect(warning).toContain('会退回行囊');
      await page.locator('.platform-sheet .platform-sheet-actions .platform-btn.primary').click();

      const sent = await page.evaluate(() => (window as unknown as { panelSent: unknown[] }).panelSent);
      expect(sent).toContainEqual({
        t: 'market', op: 'sellSystemBatch', items: [
          { index: 0, item: 'potion', count: 2, expectedCount: 5 },
          { index: 1, item: 'sword', count: 1, expectedCount: 1, expectedEnhance: 5, expectedGem: 'gem_red_2' },
          { index: 2, item: 'greater_potion', count: 2, expectedCount: 2 },
        ],
      });
      expect(await page.locator('.platform-sheet-layer').isHidden()).toBe(true);
      expect(await page.locator('.platform-recycle-grid .platform-bag-slot.selected').count()).toBe(0);
    } finally { await page.close(); }
  });

  it.each([[390, 844, true], [844, 390, true]] as const)(
    '手机 %i×%i 多选清单和按钮可见且可点', async (width, height, mobile) => {
      const { page } = await fixture.open(width, height, mobile);
      try {
        const slots = page.locator('.platform-recycle-grid .platform-bag-slot');
        await slots.nth(0).click();
        await slots.nth(1).click();
        await slots.nth(2).click();
        type ControlBox = { height: number; width: number; left: number; right: number };
        const layout = await page.evaluate((): {
          panelFits: boolean; contentFits: boolean; rowsFit: boolean; controls: ControlBox[];
        } => {
          const panel = document.querySelector<HTMLElement>('.platform-panel')!;
          const content = document.querySelector<HTMLElement>('.platform-content')!;
          const panelBox = panel.getBoundingClientRect();
          const rows = [...document.querySelectorAll<HTMLElement>('.platform-recycle-row')];
          const controls = [...document.querySelectorAll<HTMLElement>('.platform-recycle-detail .platform-btn, .platform-recycle-detail input')];
          return {
            panelFits: panelBox.left >= 0 && panelBox.top >= 0 && panelBox.right <= innerWidth + 1 && panelBox.bottom <= innerHeight + 1,
            contentFits: content.scrollWidth <= content.clientWidth + 1,
            rowsFit: rows.every(row => row.scrollWidth <= row.clientWidth + 1),
            controls: controls.map(el => {
              const rect = el.getBoundingClientRect();
              return { height: rect.height, width: rect.width, left: rect.left, right: rect.right };
            }),
          };
        });
        expect(layout.panelFits).toBe(true);
        expect(layout.contentFits).toBe(true);
        expect(layout.rowsFit).toBe(true);
        expect(layout.controls.every((control: ControlBox) => control.height >= 24 && control.width > 0 &&
          control.left >= 0 && control.right <= width + 1), JSON.stringify(layout)).toBe(true);
        await page.locator('.platform-recycle-detail > .platform-card-actions .platform-btn.primary').click();
        expect(await page.locator('.platform-sheet .platform-recycle-row').count()).toBe(3);
      } finally { await page.close(); }
    },
  );
});
