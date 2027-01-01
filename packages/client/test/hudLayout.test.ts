import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { totalXpForLevel } from '@mmo/shared';
import type { Hud } from '../src/hud';
import { DEFAULT_SETTINGS, type GameSettings } from '../src/settings';
import { setupHud } from './hudFixture';

const chromiumPath = process.env.MMO_AUTH_TEST_CHROMIUM;

describe.skipIf(!chromiumPath)('快捷栏与聊天布局', () => {
  let fixture: Awaited<ReturnType<typeof setupHud>>;
  beforeAll(async () => { fixture = await setupHud(chromiumPath!); }, 30_000);
  afterAll(async () => { await fixture?.browser.close(); });

  async function open(mobile: boolean) {
    const view = await fixture.open(mobile ? 390 : 1366, mobile ? 844 : 768, mobile);
    await view.handle.evaluate(async (hud: Hud) => {
      hud.enterPlayer({ name: '星辰守护者', classId: 'mage', level: 30 }, 'male');
      hud.setInventory({ gold: 0, slots: [] }, { mainHand: 'mage_staff_1' });
      hud.chat.start('星辰守护者', () => true);
      await document.fonts.ready;
    });
    return view;
  }

  it.each([[1366, 768, false], [390, 844, true], [844, 390, true]] as const)(
    '商店关闭按钮与背包同款，叉号居中且能独立点击，%i×%i', async (width, height, mobile) => {
      const { page, handle } = await fixture.open(width, height, mobile);
      try {
        await handle.evaluate((hud: Hud) => hud.openShop());
        const close = page.locator('.shop-close');
        const layout = await close.evaluate((button: HTMLElement) => {
          const box = button.getBoundingClientRect();
          const icon = button.querySelector('.ui-icon-close')!.getBoundingClientRect();
          const bag = getComputedStyle(document.querySelector('#bag-panel .panel-close')!);
          const style = getComputedStyle(button);
          return {
            size: [box.width, box.height],
            offset: [(icon.left + icon.right - box.left - box.right) / 2, (icon.top + icon.bottom - box.top - box.bottom) / 2],
            sameStyle: style.background === bag.background && style.border === bag.border && style.padding === bag.padding,
          };
        });
        expect(layout).toEqual({ size: mobile ? [44, 44] : [28, 28], offset: [0, 0], sameStyle: true });
        if (mobile) await close.tap();
        else await close.click();
        expect(await handle.evaluate((hud: Hud) => hud.shopOpen)).toBe(false);
      } finally { await page.close(); }
    });

  it('血量和仇恨只改变填充条的缩放，保留布局宽度、数字和读屏数值', async () => {
    const { page, handle } = await open(false);
    try {
      const result = await handle.evaluate((hud: Hud) => {
        hud.setHp(100, 100);
        hud.showTarget('灰脊狼', 84, 84, { kind: 'monster', monsterKind: 'wolf' });
        hud.setThreat({ level: 'critical', percent: 100, text: '仇恨 100%' });
        hud.party.setState({ partyId: 1, selfCharacterId: 2, leaderId: 2, createdAt: 0, lootMode: 'random',
          members: [{ characterId: 2, name: '星辰守护者', hp: 25, maxHp: 100, level: 30, online: true, leader: true, dead: false }] });
        hud.party.show();
        const fills = ['.unit-player .unit-health-fill', '.unit-target .unit-health-fill', '.target-threat-fill', '.party-health span']
          .map(s => document.querySelector<HTMLElement>(s)!);
        const widths = fills.map(el => el.offsetWidth);
        hud.setHp(50, 100);
        hud.setTargetHp(28, 84);
        hud.setThreat({ level: 'rising', percent: 75, text: '仇恨 75%' });
        return fills.map((el, i) => {
          const style = getComputedStyle(el);
          return [widths[i] > 0 && el.offsetWidth === widths[i], style.transitionProperty, style.transformOrigin.split(' ')[0],
            el.style.transform, el.parentElement!.textContent, el.parentElement!.getAttribute('aria-valuenow')];
        });
      });
      expect(result).toEqual([
        [true, 'transform', '0px', 'scaleX(0.5)', '50 / 100', '50'],
        [true, 'transform', '0px', 'scaleX(0.33)', '28 / 84', '28'],
        [true, 'transform', '0px', 'scaleX(0.75)', '仇恨 75%', '75'],
        [true, 'transform', '0px', 'scaleX(0.25)', '', null],
      ]);
    } finally { await page.close(); }
  });

  it.each([[1366, 768, false], [720, 560, false], [390, 844, true], [844, 390, true], [320, 568, true], [480, 320, true]] as const)(
    '本人和目标栏按 HUD 的三分之二显示，保留头像点击区和首领提示间距，%i×%i', async (width, height, mobile) => {
      const { page, handle } = await fixture.open(width, height, mobile);
      try {
        await handle.evaluate((hud: Hud, xp: number) => {
          hud.enterPlayer({ name: '旅人', classId: 'mage', level: 29 }, 'male');
          hud.setRank(undefined);
          hud.setProgression(29, xp);
          hud.setMana(188.55, 287);
          hud.chat.start('旅人', () => true);
          const map = Reflect.get(hud, 'minimap') as import('../src/minimap').Minimap;
          map.update(1, 0, 0, 0, 52 * 60000);
        }, totalXpForLevel(30) - 1);
        for (const hudScale of [85, 100, 115] as const) {
          const result = await handle.evaluate(async (hud: Hud, settings: GameSettings) => {
            hud.setSettings(settings);
            hud.hideTarget();
            hud.showTarget('灰脊狼', 84, 84, { kind: 'monster', monsterKind: 'wolf' }, true);
            const el = (s: string) => document.querySelector<HTMLElement>(s)!;
            const rect = (s: string) => el(s).getBoundingClientRect();
            await document.fonts.ready;
            const ratios = ['.unit-player', '.unit-target', '.unit-player .unit-portrait', '.unit-target .unit-portrait']
              .flatMap(s => [rect(s).width / el(s).offsetWidth, rect(s).height / el(s).offsetHeight]);
            const mapScale = rect('.minimap').width / el('.minimap').offsetWidth;
            hud.setThreat({ level: 'critical', percent: 100, text: '仇恨 100% · 达到门槛' });
            hud.setBossStatus('南三桥', '距狂暴 1:10', true);
            for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
            const units = rect('.hud-units'), boss = rect('.boss-status');
            const gap = Math.max(boss.top - units.bottom, boss.left - units.right);
            const mapGap = rect('.minimap').left - boss.right;
            const fits = ['.unit-xp-value', '.mage-mana:not(.class-resource) .mage-mana-text', '.target-threat-value', '.target-auto-attack']
              .every(s => el(s).scrollWidth <= el(s).clientWidth && el(s).scrollHeight < 1.5 * el(s).clientHeight)
              && rect('.target-threat').top >= rect('.unit-target .unit-portrait').bottom;
            hud.setBossStatus(null);
            hud.hideTarget();
            hud.showTarget('同伴', 98, 100, { kind: 'player', id: 2, portrait: 'female', faction: 'stonewatch', hostile: false });
            const button = el('.target-avatar-action'), box = button.getBoundingClientRect();
            const clickable = [box.left + 2, box.right - 2].every(x =>
              button.contains(document.elementFromPoint(x, box.top + box.height / 2)));
            button.click();
            const style = getComputedStyle(button);
            const ring = (parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)) * box.width / button.offsetWidth;
            const menuClear = button.getAttribute('aria-expanded') === 'true' && box.right + ring <= rect('.unit-target .unit-health').left;
            hud.hideTarget();
            hud.duel.receive({ phase: 'pending', incoming: false, duelId: 1, opponentId: 2, opponentName: '星辰守护者', until: 30000 });
            hud.duel.frame(0);
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            const duel = rect('.duel-status'), map = rect('.minimap');
            const duelClear = duel.right <= map.left || duel.top >= Math.max(map.bottom, rect('.minimap-period').bottom);
            hud.duel.reset();
            return { ratios, mapScale, fits, gap, mapGap, clickable, menuClear, duelClear, hitSize: Math.min(box.width, box.height) };
          }, { ...DEFAULT_SETTINGS, hudScale });
          for (const ratio of result.ratios) expect(ratio).toBeCloseTo(hudScale / 100 * 2 / 3, 2);
          expect(result.mapScale).toBeCloseTo(hudScale / 100, 2);
          expect(result.gap).toBeGreaterThanOrEqual(7.9);
          expect(result.mapGap).toBeGreaterThanOrEqual(7.9);
          if (width < height) expect(result.gap).toBeCloseTo(8, 1);
          expect(result).toMatchObject({ fits: true, clickable: true, menuClear: true, duelClear: true });
          if (mobile) expect(result.hitSize).toBeGreaterThanOrEqual(43.95);
        }
      } finally { await page.close(); }
    }, 20_000);

  it('首领栏连续收到相同显隐状态时不重复触发布局，倒计时仍能更新', async () => {
    const { page, handle } = await open(false);
    try {
      const result = await handle.evaluate((hud: Hud) => {
        const boss = document.querySelector<HTMLElement>('.boss-status')!;
        const observer = new MutationObserver(() => {});
        observer.observe(boss, { attributeFilter: ['hidden'] });
        for (let i = 0; i < 12; i++) hud.setBossStatus(null);
        const idle = observer.takeRecords().length;
        hud.setBossStatus('南三桥', '距狂暴 1:10', true);
        hud.setBossStatus('南三桥', '距狂暴 1:09', true);
        const updated = !boss.hidden && boss.textContent?.includes('1:09');
        hud.setBossStatus(null);
        hud.setBossStatus(null);
        const changes = observer.takeRecords().length;
        observer.disconnect();
        return { idle, changes, updated, hidden: boss.hidden };
      });
      expect(result).toEqual({ idle: 0, changes: 2, updated: true, hidden: true });
    } finally { await page.close(); }
  });

  it.each([[1366, 768, false], [390, 844, true], [844, 390, true], [320, 568, true]] as const)(
    '四职业武器格只显示名称和攻击力，换武器、换弹与星火变化不挤动快捷格，%i×%i', async (width, height, mobile) => {
      const { page, handle } = await open(mobile);
      try {
        await page.setViewportSize({ width, height });
        for (const hudScale of [85, 100, 115] as const) {
          const result = await handle.evaluate(async (hud: Hud, settings: GameSettings) => {
            hud.setSettings(settings);
            hud.setHp(98, 100);
            await document.fonts.ready;
            const el = (selector: string) => document.querySelector<HTMLElement>(selector)!;
            const box = (selector: string) => {
              const { x, y, width, height } = el(selector).getBoundingClientRect();
              return [x, y, width, height];
            };
            // 缩放后切换弹匣预留空间时，浏览器返回的亚像素坐标有浮点误差。
            const moved = (before: number[], after: number[]) => before.some((v, i) => Math.abs(v - after[i]) > 0.01);
            const dock = () => ['.hud-dock', '.action-slots', '.mouse-skills', '.action-utilities'].flatMap(box);
            const initial = dock();
            const errors: string[] = [];
            for (const [classId, mainHand] of [
              ['mage', 'mage_staff_1'], ['adventurer', 'blade_7'], ['knight', 'knight_blade_7'],
              ['archer', 'bow_7'], ['archer', 'pistol_1'], ['archer', 'mage_pistol_7'],
            ] as const) {
              hud.enterPlayer({ name: '星辰守护者', classId, level: 30 }, 'male');
              hud.setInventory({ gold: 0, slots: [] }, { mainHand }, undefined, {}, {}, { mainHand: 10 });
              const pistol = mainHand === 'pistol_1' || mainHand === 'mage_pistol_7';
              const info = el('.hud-weapon-info'), name = el('.hud-weapon-name'), power = el('.hud-weapon-power');
              const ammo = el('.hud-ammunition');
              const panel = box('.hud-firearm');
              for (const [rounds, reloadUntil, charge, now] of [
                [2, null, 3, 0], [0, null, 0, 1500], [0, 3500, 0, 2500], [8, null, 0, 3500],
              ] as const) {
                hud.setFirearm({ rounds, reloadUntil, charge }, now);
                if (info.textContent !== `${name.textContent}${power.textContent}` || !name.textContent?.endsWith(' +10')
                  || !power.textContent?.startsWith('攻击力') || name.scrollWidth > name.clientWidth)
                  errors.push(`${mainHand} 武器信息：${info.textContent}`);
                if (moved(initial, dock())) errors.push(`${mainHand} 动作栏移位`);
                if (el('.hud-firearm').hidden === pistol) errors.push(`${mainHand} 弹匣显隐错误`);
                if (!pistol) continue;
                if (moved(panel, box('.hud-firearm')) || ammo.scrollWidth > ammo.clientWidth
                  || panel[0] < 0 || panel[0] + panel[2] > innerWidth) errors.push(`${mainHand} 弹匣移位或溢出`);
                if (reloadUntil && !el('.hud-reload-hint').textContent?.includes('1.0 秒')) errors.push('换弹计时异常');
                if (mainHand === 'mage_pistol_7' && document.querySelectorAll('.hud-charge-pips .active').length !== charge)
                  errors.push('星火层数异常');
              }
            }
            return { visible: el('.hud-weapon').offsetWidth > 0, errors };
          }, { ...DEFAULT_SETTINGS, hudScale, controlMode: 'wasd' });
          expect(result, `${hudScale}%`).toEqual({ visible: !mobile, errors: [] });
        }
      } finally { await page.close(); }
    }, 20_000);

  it.each([false, true])('触屏营火按钮保留完整点击区，装手枪时避让头像、小地图和弹匣，已选目标 %s', async selected => {
    const { page, handle } = await open(true);
    const errors: string[] = [];
    page.on('pageerror', (error: Error) => errors.push(error.message));
    try {
      await handle.evaluate((hud: Hud, selected: boolean) => {
        hud.enterPlayer({ name: '星辰守护者', classId: 'archer', level: 30 }, 'male');
        hud.setHp(98, 100);
        hud.setMana(100, 100);
        hud.setRank(0);
        hud.setInventory({ gold: 0, slots: [] }, { mainHand: 'pistol_1' });
        hud.setFirearm({ rounds: 2, reloadUntil: null }, 0);
        if (selected) {
          hud.showTarget('石溪村游侠', 80, 120, { kind: 'player', id: 3, portrait: 'male', faction: 'stonewatch', hostile: false });
          hud.setTargetHonor('未授衔');
          for (let id = 1; id <= 20; id++) hud.chat.receive({
            t: 'chatMessage', channel: 'nearby', id, time: id, from: '石溪村游侠', faction: 'stonewatch', text: '快来白桦营地',
          });
        }
        const map = Reflect.get(hud, 'minimap') as import('../src/minimap').Minimap;
        map.update(1, 0, 0, 0, 52 * 60000);
        const prompt = hud.interactionPrompt;
        prompt.innerHTML = '<h2>野外营火</h2><p>原木 ×1 可劈成木柴 ×2，点火持续 10 分钟。 持有原木 0，木柴 1。</p>' +
          '<progress hidden></progress><button>点火<span class="interaction-detail">（木柴 ×1）</span></button>' +
          '<button disabled>劈柴<span class="interaction-detail">（4 秒）</span></button><button>取消</button>';
        prompt.hidden = false;
      }, selected);
      for (const [width, height] of [[390, 844], [844, 390], [568, 320], [600, 320], [768, 1024]]) {
        await page.setViewportSize({ width, height });
        for (const hudScale of [85, 100, 115, 85, 115] as const) {
          const result = await handle.evaluate(async (hud: Hud, settings: GameSettings) => {
            await document.fonts.ready;
            hud.setSettings(settings);
            const map = document.querySelector('.minimap')!;
            const badge = map.querySelector('.minimap-period')!;
            let clickable = true;
            for (let i = 0; i < 3; i++) {
              await new Promise(requestAnimationFrame);
              const b = badge.getBoundingClientRect();
              for (const y of [b.top + 2, b.top + b.height / 2, b.bottom - 2])
                clickable &&= map.contains(document.elementFromPoint(b.left + b.width / 2, y));
            }
            const prompt = hud.interactionPrompt, box = prompt.getBoundingClientRect();
            const obstacles = document.querySelectorAll('.minimap, .minimap-period, .unit-frame, .hud-firearm, .hud-dock, .party-panel, .chat-open, .touch-stick, .touch-actions, .touch-page, .action-utilities');
            const covered = [...obstacles].filter(el => {
              const r = el.getBoundingClientRect();
              return r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
            }).map(el => el.className);
            const buttons = [...prompt.querySelectorAll('button')];
            const tappable = buttons.every(button => {
              const r = button.getBoundingClientRect(), frame = getComputedStyle(button, '::before');
              return r.width >= 36 && r.height >= 32 && r.height - parseFloat(frame.top) - parseFloat(frame.bottom) === 28 &&
                r.top === buttons[0].getBoundingClientRect().top &&
                [r.top + 1, r.bottom - 1].every(y => button.contains(document.elementFromPoint(r.left + r.width / 2, y)));
            });
            return { covered, tappable, clickable, width: box.width, height: box.height, size: getComputedStyle(buttons[0]).fontSize,
              fits: prompt.scrollWidth === prompt.clientWidth && prompt.scrollHeight === prompt.clientHeight };
          }, { ...DEFAULT_SETTINGS, hudScale });
          expect(result, width + '×' + height + ' ' + hudScale + '%').toMatchObject({ covered: [], tappable: true, clickable: true, fits: true });
          if (height !== 320) expect(result).toMatchObject({ width: width > height ? 248 : 260, height: 70, size: '11px' });
        }
        if (selected && height === 320) {
          const avatar = page.locator('.target-avatar-action');
          await avatar.tap({ timeout: 2000 });
          expect(await avatar.getAttribute('aria-expanded')).toBe('true');
          await page.keyboard.press('Escape');
          const restored = await handle.evaluate(async (hud: Hud) => {
            const history = document.querySelector('.chat-log')!;
            const original = history.getBoundingClientRect();
            const gap = original.top - hud.interactionPrompt.getBoundingClientRect().bottom;
            hud.interactionPrompt.hidden = true;
            for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
            const expanded = history.getBoundingClientRect().height;
            hud.interactionPrompt.hidden = false;
            return gap >= 7.9 && expanded > original.height;
          });
          expect(restored).toBe(true);
          const shield = await handle.evaluate(async (hud: Hud) => {
            // 护盾与营火可以并排，也可以上下避让。
            const prompt = hud.interactionPrompt;
            hud.setSetState({ shield: 245, effects: [] }, 0);
            for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
            const box = prompt.getBoundingClientRect();
            const clear = ['.set-status', '.chat-open', '.touch-stick', '.touch-actions', '.hud-dock'].every(selector => {
              const r = document.querySelector(selector)!.getBoundingClientRect();
              return r.right <= box.left || r.left >= box.right || r.bottom <= box.top || r.top >= box.bottom;
            });
            const tappable = [...prompt.querySelectorAll('button')].every(button => {
              const r = button.getBoundingClientRect();
              return r.top >= box.top && r.bottom <= box.bottom &&
                button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
            });
            hud.setSetState({ shield: 0, effects: [] }, 0);
            for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
            return { clear, tappable, restored: prompt.scrollHeight === prompt.clientHeight };
          });
          expect(shield).toEqual({ clear: true, tappable: true, restored: true });
        }
      }
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  }, 20_000);

  it.each([[1024,600,false],[1280,640,false],[1280,720,false],[390,844,true],[844,390,true],[768,540,true]] as const)(
    '营火操作条让日志缩短或收起，关闭后恢复，%i×%i', async (width, height, mobile) => {
      const { page, handle } = await open(mobile);
      try {
        await page.setViewportSize({ width, height });
        await handle.evaluate((hud: Hud) => {
          const map = Reflect.get(hud, 'minimap') as import('../src/minimap').Minimap;
          map.update(1, 0, 0, 0, 52 * 60000);
          hud.quest.hidden = false;
          hud.quest.innerHTML = '<button class="quest-toggle">冒险日志</button>' + '<div>北二桥物资争夺</div>'.repeat(20);
          hud.interactionPrompt.className = 'world-interaction harvest';
          hud.interactionPrompt.innerHTML = '<h2>野外营火</h2><p>原木 ×1 可劈成木柴 ×2，点火持续 10 分钟。 持有原木 2，木柴 1。</p>' +
            '<progress hidden></progress><button>点火（木柴 ×1）</button><button>劈柴（4 秒）</button><button>取消</button>';
        });
        for (const hudScale of [85, 100, 115] as const) {
          const result = await handle.evaluate(async (hud: Hud, settings: GameSettings) => {
            const log = hud.quest, prompt = hud.interactionPrompt;
            const frames = async () => { for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); };
            const visible = () => getComputedStyle(log).visibility === 'visible';
            const clear = () => {
              const a = log.getBoundingClientRect(), b = prompt.getBoundingClientRect();
              return !visible() || (a.height >= 48 && b.top - a.bottom >= 7.95);
            };
            hud.setSettings(settings);
            await frames();
            const errors: string[] = [];
            const recordError = (event: ErrorEvent) => errors.push(event.message);
            window.addEventListener('error', recordError);
            const height = log.getBoundingClientRect().height;
            const progress = prompt.querySelector('progress')!;
            progress.hidden = true;
            prompt.hidden = false;
            await new Promise(requestAnimationFrame);
            const open = clear(), kept = visible();
            progress.hidden = false;
            await new Promise(requestAnimationFrame);
            const working = clear();
            prompt.hidden = true;
            await new Promise(requestAnimationFrame);
            window.removeEventListener('error', recordError);
            return { errors, open, working, kept, restored: visible() && height === log.getBoundingClientRect().height };
          }, { ...DEFAULT_SETTINGS, hudScale });
          expect(result, width + '×' + height + ' ' + hudScale + '%').toMatchObject({ errors: [], open: true, working: true, restored: true });
          if (!mobile || height > width) expect(result.kept).toBe(true);
        }
      } finally { await page.close(); }
    }, 20_000);

  it.each([[1366,768,false],[390,844,true],[844,390,true],[761,362,true]] as const)(
    '缩放时日志不能盖住时段牌，%i×%i 的牌面与下沿都能点中', async (width,height,mobile) => {
      const { page, handle } = await open(mobile);
      await page.setViewportSize({ width, height });
      await handle.evaluate((hud: Hud) => {
        const map = Reflect.get(hud,'minimap') as import('../src/minimap').Minimap;
        map.update(1,0,0,0,52*60000);
        const journal = document.querySelector<HTMLElement>('.quest-tracker')!;
        journal.textContent = '冒险日志 北二桥物资争夺';
        journal.hidden = false;
      });
      for (const hudScale of [85,100,115,85,115] as const) {
        const result = await handle.evaluate(async (hud: Hud, settings: GameSettings) => {
          hud.setSettings(settings);
          const button = document.querySelector('.minimap')!;
          const badge = button.querySelector<HTMLElement>('.minimap-period')!;
          let clear = true;
          for (let i=0;i<2;i++) {
            await new Promise(requestAnimationFrame);
            const b = badge.getBoundingClientRect();
            for (const y of [b.top+2,b.top+b.height/2,b.bottom-2])
              clear &&= button.contains(document.elementFromPoint(b.left+b.width/2,y));
          }
          const b = badge.getBoundingClientRect();
          const box = document.querySelector('.quest-tracker')!.getBoundingClientRect();
          return { clear, name:badge.textContent, gap:box.top-b.bottom, overflow:badge.scrollWidth-badge.clientWidth };
        }, { ...DEFAULT_SETTINGS, hudScale });
        expect(result).toMatchObject({clear:true,name:'夜晚',overflow:0});
        expect(result.gap).toBeGreaterThanOrEqual(7.95);
      }
      await page.close();
    }, 20_000);

  it('手机竖屏和平板十格全显示，背包与更多可点，更多内五个入口独立可点', async () => {
    const { page, handle } = await open(true);
    try {
      for (const [width, height] of [[320, 568], [360, 800], [375, 812], [390, 844], [768, 1024]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate((zoom: string) => document.documentElement.style.setProperty('-webkit-text-size-adjust', zoom),
          width === 390 ? '130%' : '100%');
        for (const hudScale of [85, 100, 115] as const) {
          const result = await handle.evaluate(async (hud: Hud, settings: GameSettings) => {
            hud.setSettings(settings);
            await document.fonts.ready;
            for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
            const el = (s: string) => document.querySelector<HTMLElement>(s)!;
            const slots = [...document.querySelectorAll<HTMLElement>('.action-slots .action-slot')];
            const direct = [...document.querySelectorAll<HTMLElement>('.action-utilities > .hud-button, .action-utilities > .touch-more')];
            const labels = [...document.querySelectorAll<HTMLElement>('.action-slots .hud-action-label')];
            const dock = el('.hud-dock').getBoundingClientRect();
            const blocked = [...slots, ...direct].filter(button => {
              const r = button.getBoundingClientRect();
              return r.left < Math.max(0, dock.left) - .5 || r.right > Math.min(innerWidth, dock.right) + .5
                || r.top < 0 || r.bottom > innerHeight
                || !button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
            }).map(b => b.textContent);
            const touchHidden = ['.touch-page', '.touch-stick', '.touch-actions']
              .every(s => el(s).getBoundingClientRect().width === 0);
            const more = el('.touch-more');
            more.click();
            await new Promise(requestAnimationFrame);
            const extras = el('.touch-extras');
            const extraButtons = [...extras.querySelectorAll<HTMLElement>('.hud-button')];
            const extraBlocked = extras.classList.contains('open') ? extraButtons.filter(button => {
              const r = button.getBoundingClientRect();
              return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight
                || !button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
            }).map(b => b.textContent) : ['未打开'];
            const skillsStillClickable = slots.every(button => {
              const r = button.getBoundingClientRect();
              return button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
            });
            more.click();
            await new Promise(requestAnimationFrame);
            return {
              firstRow: slots.filter(s => s.getBoundingClientRect().top === slots[0].getBoundingClientRect().top).length,
              slots: slots.length, actions: direct.length, blocked,
              touchHidden, moreVisible: more.getBoundingClientRect().width > 0,
              fourChars: labels.some(l => l.textContent?.length === 4),
              clipped: labels.filter(l => l.scrollWidth > l.clientWidth).map(l => l.textContent),
              extraCount: extraButtons.length, extraBlocked, skillsStillClickable,
            };
          }, { ...DEFAULT_SETTINGS, hudScale });
          expect(result, width + '×' + height + ' ' + hudScale + '%').toEqual({
            firstRow: 5, slots: 10, actions: 2, blocked: [], touchHidden: true, moreVisible: true,
            fourChars: true, clipped: [], extraCount: 5, extraBlocked: [], skillsStillClickable: true,
          });
        }
      }
    } finally { await page.close(); }
  }, 30_000);

  it('手机和平板横屏十格单页全展开，真实字库与安全区内每个按钮都能独立点击', async () => {
    const { page, handle } = await open(true);
    try {
      for (const [width, height, inset, right = inset] of [[480,320,0], [568,320,0], [600,320,0],
        [568,320,44], [568,320,0,44], [568,320,34], [622,320,0], [714,320,47], [667,375,0], [761,362,0], [761,362,42],
        [761,362,42,0], [761,362,0,42], [790,376,0], [827,390,0], [844,390,47], [844,390,0], [932,430,59], [768,540,0]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate((zoom: string) => document.documentElement.style.setProperty('-webkit-text-size-adjust', zoom),
          width === 761 || (width === 568 && right === 44) ? '130%' : '100%');
        for (const hudScale of [85, 100, 115] as const) {
          const errors = await handle.evaluate(async (hud: Hud, { inset, right, settings }: { inset: number; right: number; settings: GameSettings }) => {
            const el = (s: string) => document.querySelector<HTMLElement>(s)!;
            const box = (s: string) => el(s).getBoundingClientRect();
            hud.enterPlayer({ name: '星辰守护者', classId: 'archer', level: 30 }, 'male');
            hud.setHp(97,100);
            hud.setMana(100,100);
            hud.setInventory({ gold: 0, slots: [] }, { mainHand: 'mage_pistol_7' });
            hud.setFirearm({ rounds: 3, reloadUntil: null, charge: 3 }, 0);
            hud.showTarget('石溪村游侠', 80,120,{kind:'player', id:3, portrait:'male', faction:'stonewatch', hostile:false});
            hud.setSettings(settings);
            el('#hud').style.setProperty('--hud-left', (inset || 11) + 'px');
            el('#hud').style.setProperty('--hud-right', (right || 11) + 'px');
            el('#hud').style.setProperty('--hud-bottom', inset || right ? '21px' : '11px');
            await document.fonts.ready;
            for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
            const errors: string[] = [];
            const check = (button: HTMLElement, min: number) => {
              const r = button.getBoundingClientRect();
              if (r.left < inset || r.right > innerWidth - right || r.top < 0 || r.bottom > innerHeight - (inset || right ? 21 : 0)
                || r.width + .05 < min || r.height + .05 < min || !button.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2)))
                errors.push('不可点 ' + button.className + ' ' + JSON.stringify(r));
            };
            const safe = box('.hud-bottom'), stick = box('.touch-stick');
            const actionsBox = box('.touch-actions'), dockBox = box('.hud-dock');
            const slotsBox = box('.action-slots'), utilitiesBox = box('.action-utilities');
            if (box('.unit-target').right > box('.minimap').left || stick.right > slotsBox.left ||
                slotsBox.right > actionsBox.left || stick.width < 96)
              errors.push('区域重叠');
            if (dockBox.right > actionsBox.left - 3 || utilitiesBox.right > slotsBox.left - 1)
              errors.push('底栏、背包与战斗键重叠');
            if (stick.left - safe.left < (safe.width >= 800 ? 40 : 8) || safe.bottom - stick.bottom < (innerHeight >= 390 ? 28 : 4))
              errors.push('摇杆过于贴近左下角');
            if (dockBox.bottom > safe.bottom + .5 || actionsBox.bottom > safe.bottom + .5)
              errors.push('底栏超出安全区');
            const attack = box('.touch-attack');
            if (attack.right > actionsBox.right || attack.bottom > actionsBox.bottom
              || attack.left < actionsBox.left || attack.top < actionsBox.top)
              errors.push('普攻超出战斗键区');
            for (const selector of ['.touch-attack','.touch-jump','.touch-dodge','.touch-interact','.hud-reload-button',
              '.hud-bag','.touch-more','.chat-open','.target-avatar-action']) {
              check(el(selector), selector === '.touch-attack' ? 60 : ['.hud-bag','.touch-more','.chat-open'].includes(selector) ? 36 : 44);
            }
            const buttons = [...document.querySelectorAll<HTMLButtonElement>('.action-slots .action-slot')];
            if (buttons.length !== 10 || new Set(buttons.map(b => b.dataset.slot)).size !== 10) errors.push('十格未全部显示');
            const expectedColumns = innerWidth < 540 ? 4 : 5;
            if (buttons.filter(b => b.offsetTop === buttons[0]!.offsetTop).length !== expectedColumns) errors.push('技能格列数异常');
            for (const b of buttons) {
              check(b, 40);
              const label = b.querySelector<HTMLElement>('.hud-action-label')!;
              if (label.scrollWidth > label.clientWidth) errors.push('文字被裁剪 ' + label.textContent);
            }
            if (el('.touch-page').getBoundingClientRect().width > 0) errors.push('翻页按钮仍显示');
            el('.touch-more').click();
            await new Promise(requestAnimationFrame);
            if (!el('.touch-extras').classList.contains('open')) errors.push('更多未打开');
            for (const selector of ['.hud-menu', '.hud-mail', '.hud-bounty', '.hud-market', '.hud-alliance'])
              check(el(selector), 36);
            if (buttons.some(b => getComputedStyle(b).visibility === 'hidden')) errors.push('更多遮挡技能');
            el('.touch-more').click();
            await new Promise(requestAnimationFrame);
            // 同时回看聊天、收到私聊和队伍消息，未读入口不能上移遮住营火按钮。
            const prompt = hud.interactionPrompt;
            prompt.innerHTML = '<h2>野外营火</h2><p>原木 ×1 可劈成木柴 ×2，点火持续 10 分钟。</p>' +
              '<button>点火（木柴 ×1）</button><button>劈柴（4 秒）</button><button>取消</button>';
            hud.setSetState({ shield: 245, effects: [] }, 0);
            prompt.hidden = false;
            for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
            if (box('.set-status').bottom > stick.top || box('.touch-stick').top !== stick.top)
              errors.push('护盾遮挡或挪动摇杆');
            const promptButtons = [...prompt.querySelectorAll('button')];
            if (new Set(promptButtons.map(b => b.offsetTop)).size !== 1) errors.push('营火按钮换行');
            for (const action of promptButtons) check(action, 32);
            const unread = el('.chat-unread'), latest = el('.chat-latest');
            unread.hidden = latest.hidden = false;
            unread.textContent = '私聊 100 · 队伍 100 条未读';
            for (const button of [unread, latest, el('.chat-open'), el('.hud-bag'), el('.touch-more'), el('.touch-attack')]) {
              check(button, 36);
              const a = button.getBoundingClientRect(), b = prompt.getBoundingClientRect();
              if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
                errors.push('遮挡营火 ' + button.className);
            }
            hud.setSetState({ shield: 0, effects: [] }, 0);
            unread.hidden = latest.hidden = prompt.hidden = true;
            return errors;
          }, { inset, right, settings: { ...DEFAULT_SETTINGS, hudScale } });
          expect.soft(errors, [width, height, inset, right, hudScale].join('/')).toEqual([]);
        }
      }
    } finally { await page.close(); }
  }, 60_000);

  it('同宽横屏的摇杆、普攻、技能格和小地图随可用高度与 HUD 档位调整', async () => {
    const { page, handle } = await open(true);
    try {
      await handle.evaluate((hud: Hud) => hud.setHp(97, 100));
      const sizes = async (height: number, hudScale: GameSettings['hudScale'], bottom = 11) => {
        await page.setViewportSize({ width: 761, height });
        return handle.evaluate(async (hud: Hud, { settings, bottom }: { settings: GameSettings; bottom: number }) => {
          hud.setSettings(settings);
          document.querySelector<HTMLElement>('#hud')!.style.setProperty('--hud-bottom', bottom + 'px');
          await new Promise(requestAnimationFrame);
          return ['.touch-stick', '.touch-attack', '.action-slots .action-slot', '.minimap']
            .map(selector => document.querySelector(selector)!.getBoundingClientRect().width);
        }, { settings: { ...DEFAULT_SETTINGS, hudScale }, bottom });
      };
      const large = await sizes(465, 100), compact = await sizes(362, 100), inset = await sizes(362, 100, 32);
      const small = await sizes(362, 85), enlarged = await sizes(362, 115);
      for (let i = 0; i < compact.length; i++) {
        expect(large[i]).toBeGreaterThan(compact[i]);
        expect(inset[i]).toBeLessThan(compact[i]);
        expect(small[i]).toBeLessThan(compact[i]);
        expect(enlarged[i]).toBeGreaterThan(compact[i]);
      }
    } finally { await page.close(); }
  });

  it('触屏顶部前线卡片 4 秒后缩成侧边小条，事件变化再次展开，单人队伍收成小按钮', async () => {
    const { page, handle } = await open(true);
    try {
      const modifier = { id: 'swift', name: '疾风周', desc: '疾风说明', carrySpeed: .95, frenzyMs: 240000,
        frenzyMultiplier: 2, scoreMultiplier: 1, respawnMs: 2000, frenzyRespawnMs: 1000, coreRespawnMs: 3000 };
      const nextState = {
        heat: 0, wanted: [], weekly: { week: '1', points: 0, next: 30, balance: 0 },
        nextSite: { id: 'north2', name: '北二桥', x: 1, z: 2 }, nextModifier: modifier,
        nextFrontlineAt: 1700000540000, frontline: null, arena: null, arenaRecord: { wins: 0, losses: 0, draws: 0 },
      };
      const activeState = {
        ...nextState, heat: 2,
        frontline: {
          site: { id: 'north2', name: '北二桥', x: 1, z: 2 }, modifier, phase: 'active',
          startsAt: 1700000000000, endsAt: 1700000600000, score: { stonewatch: 3, tidebound: 2 }, multiplier: 1,
          core: { state: 'ground', x: 2, z: 3 }, supplies: [], camps: { stonewatch: { x: 0, z: 0 }, tidebound: { x: 9, z: 9 } },
          radius: 56, campRadius: 5,
        },
      };
      type FrameData = { rtt: number; players: number; monsters: number; x: number; z: number; yaw: number; corrections: number; serverNow: number };
      const data: FrameData = { rtt: 20, players: 1, monsters: 0, x: 0, z: 0, yaw: 0, corrections: 0, serverNow: 1700000000000 };
      const first = await handle.evaluate(async (hud: Hud, { state, data }: { state: typeof nextState; data: FrameData }) => {
        hud.setPartyState(null);
        hud.setPvpState(state as never);
        hud.frame(performance.now(), data);
        await new Promise(requestAnimationFrame);
        const button = document.querySelector<HTMLElement>('.hud-frontline')!;
        return {
          expanded: button.classList.contains('expanded'),
          compact: getComputedStyle(document.querySelector('.hud-pvp-compact')!).display,
          title: getComputedStyle(document.querySelector('.hud-pvp-title')!).display,
          text: document.querySelector('.hud-pvp-compact')!.textContent,
          solo: document.querySelector('.party-panel')!.classList.contains('solo'),
          partyRecruit: getComputedStyle(document.querySelector('.party-recruit-shortcut')!).display,
        };
      }, { state: nextState, data });
      expect(first).toMatchObject({ expanded: true, text: '前线 · 9:00 后', solo: true, partyRecruit: 'none' });
      expect(first.compact).toBe('none');
      expect(first.title).toBe('block');
      await page.waitForFunction(() => !document.querySelector('.hud-frontline')!.classList.contains('expanded'), undefined, { timeout: 6000 });
      const collapsed = await handle.evaluate(() => {
        const button = document.querySelector<HTMLElement>('.hud-frontline')!;
        return {
          expanded: button.classList.contains('expanded'),
          compact: getComputedStyle(document.querySelector('.hud-pvp-compact')!).display,
          title: getComputedStyle(document.querySelector('.hud-pvp-title')!).display,
          width: button.getBoundingClientRect().width,
        };
      });
      expect(collapsed).toMatchObject({ expanded: false, compact: 'block', title: 'none' });
      expect(collapsed.width).toBeLessThan(200);
      const tracker = await handle.evaluate(async () => {
        const quest = document.querySelector<HTMLElement>('.quest-tracker')!;
        quest.innerHTML = '<button type="button" class="quest-toggle"><strong>冒险日志</strong><span class="quest-summary">第8章 0/1</span><span>展开</span></button>' +
          '<div class="quest-content" hidden>任务</div>';
        quest.classList.add('collapsed');
        quest.hidden = false;
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
        const collapse = quest.getBoundingClientRect(), chip = document.querySelector<HTMLElement>('.hud-frontline')!.getBoundingClientRect();
        const overlap = collapse.top < chip.bottom && collapse.bottom > chip.top && collapse.left < chip.right && collapse.right > chip.left;
        quest.classList.remove('collapsed');
        quest.querySelector<HTMLElement>('.quest-content')!.hidden = false;
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
        const expanded = quest.getBoundingClientRect();
        return { overlap, compactWidth: collapse.width, compactHeight: collapse.height, expandedWidth: expanded.width, expandedTop: expanded.top };
      });
      expect(tracker.overlap).toBe(false);
      expect(tracker.compactWidth).toBeLessThan(230);
      expect(tracker.compactHeight).toBeLessThanOrEqual(36);
      expect(tracker.expandedWidth).toBeGreaterThan(190);
      expect(tracker.expandedTop).toBeGreaterThan(collapsed.width > 0 ? 0 : 0);
      await handle.evaluate(() => {
        const quest = document.querySelector<HTMLElement>('.quest-tracker')!;
        quest.hidden = true;
      });
      const changed = await handle.evaluate(async (hud: Hud, { state, data }: { state: typeof nextState; data: FrameData }) => {
        hud.setPvpState(state as never);
        hud.frame(performance.now(), { ...data, serverNow: data.serverNow + 1000 });
        await new Promise(requestAnimationFrame);
        return {
          expanded: document.querySelector<HTMLElement>('.hud-frontline')!.classList.contains('expanded'),
          text: document.querySelector('.hud-pvp-compact')!.textContent,
        };
      }, { state: activeState, data });
      expect(changed).toMatchObject({ expanded: true, text: '前线 3:2 · 9:59' });
    } finally { await page.close(); }
    const desktop = await open(false);
    try {
      const result = await desktop.handle.evaluate(async (hud: Hud) => {
        hud.setPvpState({
          heat: 0, wanted: [], weekly: { week: '1', points: 0, next: 30, balance: 0 },
          nextSite: { id: 'north2', name: '北二桥', x: 1, z: 2 },
          nextModifier: { id: 'swift', name: '疾风周', desc: '', carrySpeed: .95, frenzyMs: 240000, frenzyMultiplier: 2,
            scoreMultiplier: 1, respawnMs: 2000, frenzyRespawnMs: 1000, coreRespawnMs: 3000 },
          nextFrontlineAt: 1700000540000, frontline: null, arena: null, arenaRecord: { wins: 0, losses: 0, draws: 0 },
        } as never);
        hud.frame(performance.now(), { rtt: 20, players: 1, monsters: 0, x: 0, z: 0, yaw: 0, corrections: 0, serverNow: 1700000000000 });
        await new Promise(requestAnimationFrame);
        return {
          title: getComputedStyle(document.querySelector('.hud-pvp-title')!).display,
          compact: getComputedStyle(document.querySelector('.hud-pvp-compact')!).display,
        };
      });
      expect(result.compact).toBe('none');
      expect(result.title).not.toBe('none');
    } finally { await desktop.page.close(); }
  }, 20_000);

  it('窄窗口的背包、菜单和鼠标键各有独立图标，背包和齿轮保持清晰尺寸', async () => {
    const { page } = await open(false);
    try {
      await page.setViewportSize({ width: 780, height: 580 });
      const sprite = readFileSync(new URL('../public/ui/icons.svg', import.meta.url), 'utf8');
      const icons = await page.evaluate((svg: string) => {
        const symbols = new DOMParser().parseFromString(svg, 'image/svg+xml');
        return ['.hud-bag', '.hud-menu', '.mouse-edit'].map(selector => {
          const icon = document.querySelector(selector + ' .ui-icon')!;
          const id = icon.querySelector('use')!.getAttribute('href')!.split('#')[1];
          return { name: symbols.getElementById(id)?.id, width: icon.getBoundingClientRect().width };
        });
      }, sprite);
      expect(icons).toMatchObject([{ name: 'bag' }, { name: 'settings' }, { name: 'mouse' }]);
      expect(icons[0].width).toBeGreaterThanOrEqual(15);
      expect(icons[1].width).toBeGreaterThanOrEqual(15);
    } finally { await page.close(); }
  });

  it('电脑 WASD 模式能输入和发送消息，动作栏不遮挡聊天框', async () => {
    const { page, handle } = await open(false);
    await page.locator('.chat-open').click();
    await page.locator('#chat-text').fill('测试聊天输入框');
    for (const [width, height] of [
      [771, 600], [801, 600], [844, 390], [1131, 720], [1280, 390], [1280, 720], [1366, 768], [1536, 864], [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height });
      for (const hudScale of [85, 100, 115] as const) {
        const result = await handle.evaluate((hud: Hud, settings: GameSettings) => {
          hud.setSettings(settings);
          const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect();
          const panel = rect('.chat-panel'), dock = rect('.hud-dock');
          const accessible = ['#chat-text', '.chat-send', '.chat-close', '.hud-mail'].every(selector => {
            const r = rect(selector);
            return r.right <= innerWidth && document.querySelector(selector)!.contains(
              document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
          });
          return {
            accessible, clear: panel.bottom <= dock.top || panel.right <= dock.left,
            input: rect('#chat-text').width > 120, mouse: rect('.mouse-skills').width > 0,
          };
        }, { ...DEFAULT_SETTINGS, hudScale, controlMode: 'wasd' });
        expect(result, width + '×' + height + ' ' + hudScale + '%').toEqual({ accessible: true, clear: true, input: true, mouse: true });
      }
    }
    await page.locator('.chat-send').click();
    expect(await page.locator('#chat-text').inputValue()).toBe('');
    await page.close();
  }, 20_000);
});
