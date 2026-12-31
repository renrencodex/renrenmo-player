import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it, vi } from 'vitest';
import { GAME_PROTOCOL_VERSION, MAP_LAYOUT_VERSION } from '@mmo/shared';
import { ControlIntro } from '../src/controlIntro';
import { CONTROL_PRESETS } from '../src/controlPresets';
import { DEFAULT_SETTINGS } from '../src/settings';

afterEach(() => vi.unstubAllGlobals());

function fixture(current = DEFAULT_SETTINGS) {
  const choices = CONTROL_PRESETS.map(preset => ({ value: preset.id, checked: false, focus: vi.fn() }));
  const accept = { textContent: '', onclick: () => {} };
  const dialog = {
    open: false,
    querySelector: (selector: string) => selector === '#control-accept' ? accept : null,
    querySelectorAll: (selector: string) => selector === 'input[name="firstControl"]' ? choices : [],
    showModal() { this.open = true; },
    close() { this.open = false; },
  };
  const apply = vi.fn(), panel = vi.fn();
  const intro = new ControlIntro(dialog as unknown as HTMLDialogElement, panel, apply, () => current);
  return { dialog, intro, choices, accept, apply, panel };
}

it('新角色确认前断线不保存，换账号不串提示；重载后确认一次，后续登录不再显示', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key), setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
  const first = fixture();
  first.intro.markNew('玩家A');
  first.intro.showIfPending('玩家A');
  expect(first.choices.find(choice => choice.checked)?.value).toBe('wow');
  expect(first.accept.textContent).toContain('魔兽世界');
  for (const choice of first.choices) choice.checked = false;
  first.intro.close();
  first.accept.onclick();
  expect(first.apply).not.toHaveBeenCalled();
  expect(first.panel.mock.calls).toEqual([[true], [false]]);
  const next = fixture();
  next.intro.showIfPending('玩家B');
  expect(next.dialog.open).toBe(false);
  next.intro.showIfPending('玩家a');
  expect(next.dialog.open).toBe(true);
  next.choices.find(choice => choice.value === 'wow')!.checked = false;
  next.choices.find(choice => choice.value === 'mir')!.checked = true;
  next.accept.onclick();
  next.accept.onclick();
  expect(next.apply.mock.calls).toEqual([[CONTROL_PRESETS.find(preset => preset.id === 'mir')]]);
  next.intro.showIfPending('玩家A');
  expect(next.dialog.open).toBe(false);
});

it('首次提示按当前设置预选对应方案，禁用本地存储时仍能确认默认魔兽世界', () => {
  vi.stubGlobal('localStorage', undefined);
  const custom = fixture({ ...DEFAULT_SETTINGS, controlMode: 'mouse', spaceAction: 'jump', mouseMoveButton: 'left' });
  custom.intro.markNew('旅人');
  custom.intro.showIfPending('旅人');
  expect(custom.dialog.open).toBe(true);
  expect(custom.choices.find(choice => choice.checked)?.value).toBe('xiyou');
  custom.accept.onclick();
  expect(custom.apply.mock.calls[0]![0].id).toBe('xiyou');
  custom.intro.showIfPending('旅人');
  expect(custom.dialog.open).toBe(false);

  const fallback = fixture();
  fallback.intro.markNew('新人');
  fallback.intro.showIfPending('新人');
  expect(fallback.choices.find(choice => choice.checked)?.value).toBe('wow');
  fallback.accept.onclick();
  expect(fallback.apply.mock.calls[0]![0].id).toBe('wow');
});

const chromiumPath = process.env.MMO_AUTH_TEST_CHROMIUM;

it.skipIf(!chromiumPath)('新建成功进入场景才提示，键盘选择和确认不会穿透到游戏', async () => {
  const { chromium } = createRequire(new URL('../../../tools/models/package.json', import.meta.url))('playwright-core');
  const { createServer } = await import('vite');
  const server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)), logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  });
  const browser = await chromium.launch({ executablePath: chromiumPath,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    await server.listen();
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errors: string[] = [], commands: string[] = [];
    page.on('pageerror', (error: Error) => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem('mmo25d.session', JSON.stringify({ name: '旅人', token: 'test' }));
      localStorage.setItem('mmo25d.settings.controlMode', '"mouse"');
    });
    let retry = false;
    await page.routeWebSocket('**/ws', (ws: { send(data: string): void; onMessage(fn: (data: string) => void): void }) => {
      ws.onMessage(data => {
        const msg = JSON.parse(data);
        if (msg.t === 'ping') ws.send(JSON.stringify({ t: 'pong', c: msg.c, s: msg.c }));
        else if (msg.t === 'join') ws.send(JSON.stringify({ t: 'createCharacter' }));
        else if (msg.t === 'chooseCharacter') {
          if (!retry) {
            retry = true;
            ws.send(JSON.stringify({ t: 'creationError' }));
            return;
          }
          ws.send(JSON.stringify({ t: 'welcome', selfId: 1, seed: 20261127, dayPhaseMs: 0, serverTime: 1,
            mapVersion: MAP_LAYOUT_VERSION, protocolVersion: GAME_PROTOCOL_VERSION }));
          ws.send(JSON.stringify({ t: 'enter', entities: [{ id: 1, name: '旅人', kind: 'player', hp: 100,
            maxHp: 100, x: 90, z: 360, level: 1, appearance: msg.appearance, faction: msg.faction, classId: msg.classId }] }));
        } else if (['moveTo', 'target', 'skill', 'attack', 'cancelInteraction'].includes(msg.t)) commands.push(msg.t);
      });
    });
    await page.goto(server.resolvedUrls!.local[0]);
    const primary = page.locator('#primary-button'), dialog = page.locator('#control-intro');
    const saved = (key = 'controlMode') => page.evaluate((name: string) => localStorage.getItem('mmo25d.settings.' + name), key);
    await primary.click();
    await page.locator('#overlay[data-view=creation]').waitFor();
    await primary.click();
    await page.locator('#primary-button:enabled').waitFor();
    expect(await dialog.isVisible()).toBe(false);
    await primary.click();
    await dialog.waitFor({ timeout: 60000 });
    expect(await page.locator('#hud.panel-open').count()).toBe(1);
    expect(await dialog.locator('[value=diablo]').isChecked()).toBe(true);
    expect(await saved()).toBe('"mouse"');
    for (const key of ['Escape', 'w', '1', 'm']) await page.keyboard.press(key);
    expect(await dialog.locator('[value=diablo]').isChecked()).toBe(true);
    await page.keyboard.press('ArrowRight');
    expect(await dialog.locator('[value=poe]').isChecked()).toBe(true);
    await page.keyboard.press('ArrowRight');
    expect(await dialog.locator('[value=wow]').isChecked()).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('control-accept');
    await page.keyboard.press('Enter');
    expect(await dialog.isVisible()).toBe(false);
    expect(await page.locator('#hud.panel-open').count()).toBe(0);
    expect(await saved()).toBe('"wasd"');
    expect(await saved('spaceAction')).toBe('"dodge"');
    expect(await saved('movementKeys')).toBe('"wasd"');
    expect(await saved('mouseMoveButton')).toBe('"right"');
    expect(await saved('autoAttack')).toBe('true');
    expect(await saved('autoPickup')).toBe('true');
    expect(await page.locator('[name=controlPreset][value=wow]').isChecked()).toBe(true);
    expect(commands).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
    await server.close();
  }
}, 100_000);
