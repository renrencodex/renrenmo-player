import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type GameSettings } from '../src/settings';
import { setupHud } from './hudFixture';
import type { Hud } from '../src/hud';

const chromiumPath = process.env.MMO_AUTH_TEST_CHROMIUM;
const stylesheet = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

describe('旧版安卓 WebView 兼容', () => {
  it('视口高度有 vh 回退，关键布局不依赖 dvh、:has()、容器查询或 CSS 嵌套', () => {
    expect(stylesheet).toMatch(/--viewport-height:\s*100vh;/);
    expect(stylesheet).toMatch(/@supports\s*\(height:\s*100dvh\)\s*\{\s*:root\s*\{\s*--viewport-height:\s*100dvh;/);
    const withoutSupports = stylesheet.replace(/@supports\s*\(height:\s*100dvh\)\s*\{\s*:root\s*\{\s*--viewport-height:\s*100dvh;\s*\}\s*\}/, '');
    expect(withoutSupports).not.toMatch(/\d+(?:\.\d+)?dvh/);
    expect(stylesheet).not.toMatch(/@container\s+hud-bottom/);
    expect(stylesheet).not.toMatch(/(?:#hud|\.hud-bottom|\.hud-dock|\.chat-panel|\.hud-panels):has\(/);
    expect(stylesheet).not.toMatch(/&\s+\./);
  });
});

describe.skipIf(!chromiumPath)('旧版安卓 WebView 布局回归', () => {
  it('红米 K50 至尊版等旧内核浏览器在 vh 回退下保持正常横屏 HUD', async () => {
    const fixture = await setupHud(chromiumPath!);
    try {
      for (const [width, height] of [[986, 444], [844, 390], [761, 362], [568, 320]] as const) {
        const { page, handle } = await fixture.open(width, height, true);
        try {
          // 模拟 Chromium < 108：CSS @supports 不识别 dvh，只能由 vh 回退变量计算。
          await page.addStyleTag({ content: ':root { --viewport-height: 100vh !important; }' });
          const result = await handle.evaluate(async (hud: Hud, settings: GameSettings) => {
            hud.setSettings(settings);
            hud.enterPlayer({ name: '七夕恋', classId: 'adventurer', level: 12 }, 'male');
            hud.setInventory({ gold: 2066, slots: [] }, { mainHand: 'blade_1' });
            hud.setHp(117, 152);
            hud.chat.start('七夕恋', () => true);
            hud.chat.receive({ t: 'chatMessage', channel: 'world', id: 1, time: 1, from: '路人', faction: 'stonewatch', text: '世界频道测试' });
            const map = Reflect.get(hud, 'minimap') as import('../src/minimap').Minimap;
            map.update(1, 0, 0, 0, 52 * 60000);
            await document.fonts.ready;
            for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
            const el = (selector: string) => document.querySelector<HTMLElement>(selector)!;
            const rect = (selector: string) => el(selector).getBoundingClientRect();
            const slots = [...document.querySelectorAll<HTMLElement>('.action-slots .action-slot')].filter(slot => slot.offsetWidth > 0);
            const bottom = el('.hud-bottom');
            const chat = el('.chat-panel');
            const menu = el('.hud-menu');
            hud.showTarget('灰脊狼', 84, 84, { kind: 'monster', monsterKind: 'wolf' });
            const targetClass = el('#hud').classList.contains('has-target');
            hud.hideTarget();
            const targetCleared = !el('#hud').classList.contains('has-target');
            hud.toggleBag();
            const bagOpen = el('#hud').classList.contains('bag-open') && el('.hud-panels').classList.contains('has-armory');
            hud.closeBag();
            el('.chat-open').click();
            const editing = chat.classList.contains('editing') && bottom.classList.contains('chat-editing');
            el('.chat-close').click();
            el('.touch-more').click();
            const extras = el('.hud-dock').classList.contains('extras-open') && menu.getBoundingClientRect().width > 0;
            el('.touch-more').click();
            return {
              hudWidthClass: /w-(?:lt|ge)\d+/.test(bottom.className),
              slots: slots.length,
              maxSlotWidth: Math.max(...slots.map(slot => slot.getBoundingClientRect().width)),
              maxSlotHeight: Math.max(...slots.map(slot => slot.getBoundingClientRect().height)),
              mapWidth: rect('.minimap').width,
              attackWidth: rect('.touch-attack').width,
              overflow: document.documentElement.scrollWidth - innerWidth,
              collapsed: chat.classList.contains('collapsed'),
              targetClass, targetCleared, bagOpen, editing, extras,
            };
          }, { ...DEFAULT_SETTINGS, hudScale: 115 });
          expect(result.hudWidthClass).toBe(true);
          expect(result.slots).toBeGreaterThanOrEqual(5);
          expect(result.maxSlotWidth).toBeGreaterThan(24);
          expect(result.maxSlotWidth).toBeLessThan(90);
          expect(result.maxSlotHeight).toBeLessThan(90);
          expect(result.mapWidth).toBeGreaterThan(50);
          expect(result.mapWidth).toBeLessThan(160);
          expect(result.attackWidth).toBeGreaterThan(50);
          expect(result.overflow).toBeLessThanOrEqual(1);
          expect(result).toMatchObject({ collapsed: true, targetClass: true, targetCleared: true, bagOpen: true, editing: true, extras: true });
        } finally { await page.close(); }
      }
    } finally { await fixture.browser.close(); }
  }, 60_000);
});

