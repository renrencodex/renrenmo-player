import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SkillLevelStateMessage, TalentStateMessage } from '@mmo/shared';
import type { Hud } from '../src/hud';
import { setupHud } from './hudFixture';

const chromiumPath = process.env.MMO_AUTH_TEST_CHROMIUM;

describe.skipIf(!chromiumPath)('技能页草稿、确认与桌面/手机布局', () => {
  let fixture: Awaited<ReturnType<typeof setupHud>>;
  beforeAll(async () => { fixture = await setupHud(chromiumPath!); }, 30_000);
  afterAll(async () => { await fixture?.browser.close(); });

  const skillState = (over: Partial<SkillLevelStateMessage> = {}): SkillLevelStateMessage => ({
    t: 'skillLevelState', classId: 'adventurer', level: 30, ranks: {}, spent: 0, available: 29,
    revision: 0, resetCost: 900, ...over,
  });
  const talentState: TalentStateMessage = {
    t: 'talentState', classId: 'adventurer', level: 30, spec: 'warlord', investment: { warlord_battle_shout: 1 },
    spent: 1, available: 39, revision: 0, learned: ['dodge', 'jump'],
  };

  async function open(width: number, height: number, mobile: boolean, gold: number, state: SkillLevelStateMessage) {
    const { page, handle } = await fixture.open(width, height, mobile);
    page.setDefaultTimeout(3500);
    const sent = await handle.evaluateHandle((hud: Hud, { state, gold, talent }: {
      state: SkillLevelStateMessage; gold: number; talent: TalentStateMessage;
    }) => {
      const messages: unknown[] = [];
      hud.skills.onSubmit = msg => { messages.push(msg); return true; };
      hud.setHp(100, 100);
      hud.setInventory({ gold, slots: [] }, { mainHand: 'blade_7' });
      hud.setTalents(talent);
      hud.setSkillLevels(state);
      hud.toggleBag();
      document.querySelector<HTMLButtonElement>('.skill-open')!.click();
      return messages;
    }, { state, gold, talent: talentState });
    await page.locator('.skill-panel').waitFor();
    return { page, sent: () => sent.evaluate((messages: unknown[]) => messages) };
  }

  it('桌面端独占技能页，加减在行内完成，确认一次发送整份分配', async () => {
    const { page, sent } = await open(1280, 800, false, 1200, skillState());
    try {
      expect(await page.locator('.armory-character').isVisible()).toBe(false);
      expect(await page.locator('.armory-pack').isVisible()).toBe(false);
      const row = page.locator('.skill-row[data-skill="battleShout"]');
      await row.locator('.skill-step-plus').click();
      await row.locator('.skill-step-plus').click();
      expect(await page.locator('.skill-list').evaluate((list: HTMLElement) => list.scrollTop)).toBe(0);
      expect(await page.locator('.skill-dirty-badge').isVisible()).toBe(true);
      expect(await page.locator('.skill-draft-summary').textContent()).toContain('升级 战吼 1→3');
      expect(await page.locator('.skill-detail-mastery').textContent()).toContain('路线专精：效果 +12%');
      await page.locator('.skill-confirm').click();
      expect(await sent()).toEqual([{ t: 'applySkillPlan', requestId: 1, revision: 0, ranks: { battleShout: 3 } }]);
      expect(await page.locator('.skill-notice').textContent()).toContain('正在保存');
    } finally { await page.close(); }
  });

  it('降低已保存技能显示金币费用，金币不足禁用确认', async () => {
    const saved = skillState({ ranks: { battleShout: 3 }, spent: 2, available: 27, revision: 4 });
    const { page, sent } = await open(1280, 800, false, 100, saved);
    try {
      await page.locator('.skill-row[data-skill="battleShout"] .skill-step-minus').click();
      expect(await page.locator('.skill-confirm').isDisabled()).toBe(true);
      expect(await page.locator('.skill-draft-summary').textContent()).toContain('金币不足');
      expect(await sent()).toEqual([]);
    } finally { await page.close(); }
  });

  it.each([[390, 844], [844, 390]] as const)('%i×%i 触屏不横向溢出，行内加减与详情可达', async (width, height) => {
    const { page, sent } = await open(width, height, true, 1200, skillState());
    try {
      const panel = await page.locator('.skill-panel').boundingBox();
      expect(panel!.x).toBeGreaterThanOrEqual(0);
      expect(panel!.x + panel!.width).toBeLessThanOrEqual(width + 1);
      const plus = page.locator('.skill-row[data-skill="battleShout"] .skill-step-plus');
      const box = await plus.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      await plus.click();
      expect(await page.locator('.skill-detail-stats').textContent()).toContain('效果');
      expect(await page.locator('.skill-confirm').isEnabled()).toBe(true);
      await page.locator('.skill-confirm').click();
      expect(await sent()).toEqual([{ t: 'applySkillPlan', requestId: 1, revision: 0, ranks: { battleShout: 2 } }]);
    } finally { await page.close(); }
  });
});
