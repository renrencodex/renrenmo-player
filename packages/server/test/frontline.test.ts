import { describe, expect, it } from 'vitest';
import {
  FRONTLINE, FRONTLINE_MODIFIERS, PVP_HEAT, defaultAppearance, emptyMap, frontlineModifierAt, isWantedHeat, totalXpForLevel,
} from '@mmo/shared';
import type { Faction, ServerMsg } from '@mmo/shared';
import type { Player } from '../src/entity';
import { World } from '../src/world';

function setup(modifierId: (typeof FRONTLINE_MODIFIERS)[number]['id'] = 'standard') {
  const map = emptyMap(256);
  const interval = FRONTLINE.intervalMs;
  let boundary = interval * 1000;
  while (frontlineModifierAt(boundary).id !== modifierId) boundary += 7 * 86_400_000;
  let wall = boundary - 5000;
  let now = 0;
  const world = new World(map, () => .5, undefined, undefined, undefined, () => .5, () => .5, () => wall);
  let nextCharacter = 1;
  const join = (name: string, faction: Faction, x: number, z: number, level = 30) => {
    const messages: ServerMsg[] = [];
    const id = world.join(name, { send: msg => messages.push(msg) }, now, { x, z }, undefined, undefined, null,
      { characterId: nextCharacter++, faction, appearance: defaultAppearance('male'), xp: totalXpForLevel(level) });
    return { id, p: world['players'].get(id)! as Player, messages };
  };
  const latest = <T extends ServerMsg['t']>(messages: ServerMsg[], t: T) =>
    messages.filter((msg): msg is Extract<ServerMsg, { t: T }> => msg.t === t).at(-1);
  const advance = (target: number) => {
    while (now < target) {
      const step = Math.min(50, target - now);
      now += step;
      wall += step;
      world.tick(now);
    }
  };
  const start = () => {
    world.scheduleFrontline();
    // 让墙钟跨过整半点开启事件，同时世界时钟走到 5000。
    const jump = boundary - wall;
    wall = boundary;
    now += jump;
    world.tick(now);
  };
  return {
    world, join, latest, advance, start,
    get now() { return now; }, set now(v: number) { now = v; },
    get wall() { return wall; }, set wall(v: number) { wall = v; },
  };
}

describe('裂隙前线与通缉热度', () => {
  it('核心拾取、持有点数、营地交付、阵营结算与离线邮件奖励', () => {
    const s = setup();
    const a = s.join('甲', 'stonewatch', 128.5, 192.5);
    const b = s.join('乙', 'tidebound', 150.5, 192.5);
    s.start();
    // 事件在 5000 开启，核心落地 1 秒后可拾取。
    s.advance(5800);
    expect(a.p.x).toBe(128.5);
    const started = s.latest(a.messages, 'pvpState')!;
    expect(started.state.frontline).toMatchObject({ site: { name: '试炼场' }, phase: 'active', core: { state: 'ground' } });
    expect(started.state.nextSite.name).toBe('试炼场');
    s.advance(6000);
    const picked = s.latest(a.messages, 'pvpState')!;
    expect(picked.state.frontline?.core).toMatchObject({ state: 'carried', carrierName: '甲', carrierFaction: 'stonewatch' });
    expect(s.world['frontline'].carrying(a.id)).toBe(true);
    // 持有一秒得 1 分，并记入个人贡献。
    s.advance(7050);
    const scored = s.latest(a.messages, 'pvpState')!;
    expect(scored.state.frontline?.score.stonewatch).toBeGreaterThanOrEqual(1);
    // 进入本方前线营地交付，核心进入 5 秒重生。
    const camp = scored.state.frontline!.camps.stonewatch;
    Object.assign(a.p, { x: camp.x, z: camp.z });
    s.advance(7100);
    const delivered = s.latest(a.messages, 'pvpState')!;
    expect(delivered.state.frontline?.score.stonewatch).toBeGreaterThanOrEqual(1 + FRONTLINE.deliverPoints);
    expect(delivered.state.frontline?.core.state).toBe('respawning');
    expect(s.world['frontline'].carrying(a.id)).toBe(false);
    // 提前到结束前进入狂潮，结束时以更高分发放邮件。
    const endsAt = delivered.state.frontline!.endsAt;
    s.advance(endsAt - FRONTLINE.frenzyMs + 10);
    expect(s.latest(a.messages, 'pvpState')?.state.frontline?.phase).toBe('frenzy');
    s.advance(endsAt + 10);
    const idle = s.latest(a.messages, 'pvpState')!;
    expect(idle.state.frontline).toBeNull();
    expect(idle.state.nextFrontlineAt).toBeGreaterThan(s.now);
    const mailState = s.latest(a.messages, 'mailState')!;
    const mail = mailState.state.inbox.find(m => m.system && m.text.includes('裂隙前线'));
    expect(mail).toBeDefined();
    expect(mail!.gold).toBeGreaterThanOrEqual(FRONTLINE.rewardGoldBase + FRONTLINE.rewardGoldWinner);
    expect(mail!.items.find(i => i.item === 'battle_sigil')?.count).toBeGreaterThanOrEqual(FRONTLINE.rewardSigilBase + FRONTLINE.rewardSigilWinner);
    // 未产生贡献的对手不发奖励。
    expect(s.latest(b.messages, 'mailState')?.state.inbox.some(m => m.text.includes('裂隙前线')) ?? false).toBe(false);
    expect(s.latest(a.messages, 'systemNotice')?.text).toContain('石溪守望获胜');
  });

  it('携带者进入安全区或倒地时核心掉落，倒地者在前线营地复活', () => {
    const s = setup();
    const a = s.join('甲', 'stonewatch', 128.5, 192.5);
    const b = s.join('乙', 'tidebound', 130.5, 192.5);
    s.start();
    s.advance(6000);
    expect(s.world['frontline'].carrying(a.id)).toBe(true);
    // 进入安全区会被拖回最近一次场外位置并掉落核心。
    Object.assign(a.p, { x: 128.5, z: 128.5 });
    s.advance(6050);
    expect(s.world['frontline'].carrying(a.id)).toBe(false);
    const dropped = s.latest(b.messages, 'pvpState')!;
    expect(dropped.state.frontline?.core.state).toBe('ground');
    // 1.5 秒拾取延迟结束后由靠近的乙捡起。
    Object.assign(b.p, { x: dropped.state.frontline!.core.state === 'ground' ? dropped.state.frontline!.core.x : 0, z: 192.5 });
    s.advance(7600);
    expect(s.world['frontline'].carrying(b.id)).toBe(true);
    // 击杀携带者：核心留在原地并进入前线复活倒计时。
    s.world['kill'](b.p, a.p, 7650);
    expect(s.world['frontline'].carrying(b.id)).toBe(false);
    expect(b.p.pvpRespawn).toBeDefined();
    expect(b.p.respawnAt).toBe(7650 + FRONTLINE.respawnMs);
    s.advance(7650 + FRONTLINE.respawnMs);
    const camp = s.world['frontline'].view()!.camps.tidebound;
    expect(Math.hypot(b.p.x - camp.x, b.p.z - camp.z)).toBeLessThan(0.01);
    expect(b.p.dead).toBe(false);
  });

  it('前线补给在核心附近生成，受伤玩家靠近拾取并恢复生命和贡献', () => {
    const s = setup();
    const a = s.join('甲', 'stonewatch', 128.5, 192.5);
    s.start();
    s.advance(15050);
    const view = s.latest(a.messages, 'pvpState')!.state.frontline!;
    expect(view.supplies).toHaveLength(1);
    expect(view.supplies[0]).toMatchObject({ kind: 'heal' });
    expect(Math.hypot(view.supplies[0]!.x - 128, view.supplies[0]!.z - 192)).toBeGreaterThanOrEqual(6);
    a.p.hp = 40;
    Object.assign(a.p, { x: view.supplies[0]!.x, z: view.supplies[0]!.z });
    s.advance(15100);
    expect(a.p.hp).toBe(40 + FRONTLINE.supplyHeal);
    expect(s.latest(a.messages, 'pvpState')!.state.frontline!.supplies).toHaveLength(0);
    expect(s.latest(a.messages, 'pvpNotice')?.text).toContain(`生命 +${FRONTLINE.supplyHeal}`);
  });

  it('疾风周降低携带减速并加快复活，余烬周让得分翻倍', () => {
    const swift = setup('swift');
    const a = swift.join('甲', 'stonewatch', 128.5, 192.5);
    const b = swift.join('乙', 'tidebound', 131.5, 192.5);
    swift.start();
    swift.advance(6000);
    expect(swift.latest(a.messages, 'pvpState')?.state.frontline?.modifier).toMatchObject({ id: 'swift', name: '疾风周' });
    expect(swift.world['frontline'].carrying(a.id)).toBe(true);
    expect(swift.world['playerSpeedFactor'](a.p, 6050)).toBeCloseTo(.95);
    swift.world['kill'](a.p, b.p, 6050);
    expect(a.p.respawnAt).toBe(6050 + 2000);
    expect(a.p.pvpRespawn).toBeDefined();

    const ember = setup('ember');
    const c = ember.join('丙', 'stonewatch', 128.5, 192.5);
    ember.start();
    ember.advance(6000);
    ember.advance(7050);
    const carried = ember.latest(c.messages, 'pvpState')!.state.frontline!;
    expect(carried.modifier).toMatchObject({ id: 'ember', name: '余烬周', scoreMultiplier: 2 });
    expect(carried.multiplier).toBe(2);
    const scored = carried.score.stonewatch;
    const camp = carried.camps.stonewatch;
    Object.assign(c.p, { x: camp.x, z: camp.z });
    ember.advance(7100);
    const delivered = ember.latest(c.messages, 'pvpState')!.state.frontline!;
    expect(delivered.score.stonewatch).toBe(scored + FRONTLINE.deliverPoints * 2);
    expect(delivered.core.state).toBe('respawning');
  });

  it('每周对战积分来自有效击杀与前线贡献，同对角色每日不重复，跨门槛自动邮件，切周清零', () => {
    const s = setup();
    const a = s.join('甲', 'stonewatch', 60.5, 60.5);
    const b = s.join('乙', 'tidebound', 61.5, 60.5);
    s.world['dealDamage'](a.p, b.p, 999, 100);
    s.world.tick(100);
    expect(s.world.platforms.pvpWeekStatus(a.p.characterId, s.wall)).toMatchObject({ points: 2, next: 30, nextGold: 80 });
    // 同一对角色当天再次击杀不加积分，但热度照常累计。
    s.world['respawn'](b.p, 200);
    Object.assign(b.p, { x: 61.5, z: 60.5 });
    s.world['dealDamage'](a.p, b.p, 999, 300);
    expect(s.world.platforms.pvpWeekStatus(a.p.characterId, s.wall).points).toBe(2);
    expect(a.p.pvpHeat).toBe(2);
    // 直接补到门槛验证自动邮件，并确认下一个门槛。
    s.world.platforms.addPvpPoints(a.p.characterId, a.p.name, 28, s.wall);
    s.world.tick(400);
    expect(s.world.platforms.pvpWeekStatus(a.p.characterId, s.wall)).toMatchObject({ points: 30, next: 80, nextGold: 150 });
    const mail = s.latest(a.messages, 'mailState')!.state.inbox.find(m => m.text.includes('本周对战积分达到 30'));
    expect(mail).toBeDefined();
    expect(mail!.gold).toBe(80);
    expect(mail!.items.find(i => i.item === 'battle_sigil')?.count).toBe(2);
    // 前线贡献折算积分：同一角色同场结束只发一次积分与奖励。
    s.world.platforms.addPvpPoints(a.p.characterId, a.p.name, 50, s.wall);
    expect(s.world.platforms.pvpWeekStatus(a.p.characterId, s.wall)).toMatchObject({ points: 80, next: 160 });
    expect(s.latest(a.messages, 'mailState')!.state.inbox.some(m => m.text.includes('本周对战积分达到 80'))).toBe(true);
    // 跨周清零。
    s.world.platforms.addPvpPoints(a.p.characterId, a.p.name, 5, s.wall + 7 * 86_400_000);
    expect(s.world.platforms.pvpWeekStatus(a.p.characterId, s.wall + 7 * 86_400_000)).toMatchObject({ points: 5, next: 30 });
    expect(s.world.platforms.pvpWeekStatus(a.p.characterId, s.wall).points).toBe(0);
  });

  it('前线结束按贡献发放每周对战积分', () => {
    const s = setup();
    const a = s.join('甲', 'stonewatch', 128.5, 192.5);
    s.start();
    s.advance(6000);
    const camp = s.latest(a.messages, 'pvpState')!.state.frontline!.camps.stonewatch;
    Object.assign(a.p, { x: camp.x, z: camp.z });
    s.advance(7100);
    const endsAt = s.latest(a.messages, 'pvpState')!.state.frontline!.endsAt;
    s.advance(endsAt + 10);
    const weekly = s.world.platforms.pvpWeekStatus(a.p.characterId, s.wall);
    expect(weekly.points).toBeGreaterThan(0);
    expect(weekly.points).toBe(14); // 5 拾取 + 20 交付 + 15 秒停留 3 点，共 28 贡献，折半为 14
  });

  it('敌军通缉热度累积、敌方地图标记、悬赏邮件与衰减', () => {
    const s = setup();
    const a = s.join('甲', 'stonewatch', 60.5, 60.5);
    const b = s.join('乙', 'tidebound', 61.5, 60.5);
    // 同阵营不加热度。
    const ally = s.join('丙', 'stonewatch', 62.5, 60.5);
    s.world['dealDamage'](a.p, ally.p, 999, 100);
    expect(a.p.pvpHeat).toBe(0);
    // 击杀者高出目标超过 5 级不加热度。
    const low = s.join('低级', 'tidebound', 60.5, 61.5, 2);
    s.world['dealDamage'](a.p, low.p, 999, 150);
    expect(a.p.pvpHeat).toBe(0);
    // 连续三次有效击杀同一目标：热度到 3，敌方看到通缉标记。
    for (let i = 0; i < PVP_HEAT.wantedAt; i++) {
      b.p.dead = false; b.p.hp = 10; b.p.disconnectedUntil = null;
      s.world['dealDamage'](a.p, b.p, 10, 1000 + i * 500);
      s.world.tick(1000 + i * 500);
      if (i < PVP_HEAT.wantedAt - 1) {
        s.world['respawn'](b.p, 1200 + i * 500);
        b.p.x = 61.5; b.p.z = 60.5;
      }
    }
    expect(a.p.pvpHeat).toBe(PVP_HEAT.wantedAt);
    expect(isWantedHeat(a.p.pvpHeat)).toBe(true);
    // 敌方状态包含甲的标记，自己看不到自己。
    s.world.tick(2600);
    const enemyView = s.latest(b.messages, 'pvpState')!;
    expect(enemyView.state.wanted.some(mark => mark.name === '甲' && mark.heat === PVP_HEAT.wantedAt)).toBe(true);
    const ownView = s.latest(a.messages, 'pvpState')!;
    expect(ownView.state.wanted.some(mark => mark.name === '甲')).toBe(false);
    expect(ownView.state.heat).toBe(PVP_HEAT.wantedAt);
    // 乙击杀通缉犯甲：收到悬赏邮件，甲热度清零。
    s.world['dealDamage'](b.p, a.p, 9999, 3000);
    s.world.tick(3000);
    expect(a.p.pvpHeat).toBe(0);
    const bounty = s.latest(b.messages, 'mailState')!.state.inbox.find(m => m.text.includes('悬赏目标'));
    expect(bounty).toBeDefined();
    expect(bounty!.gold).toBeGreaterThanOrEqual(PVP_HEAT.bountyGoldBase + PVP_HEAT.wantedAt * PVP_HEAT.bountyGoldPerHeat);
    // 重开一个新的击杀者验证衰减：每 5 分钟降 1 点。
    const c = s.join('丁', 'stonewatch', 70.5, 70.5);
    const d = s.join('戊', 'tidebound', 71.5, 70.5);
    for (let i = 0; i < 2; i++) {
      d.p.dead = false; d.p.hp = 10; d.p.disconnectedUntil = null;
      s.world['dealDamage'](c.p, d.p, 10, 4000 + i * 100);
      s.world.tick(4000 + i * 100);
      s.world['respawn'](d.p, 4050 + i * 100);
      d.p.x = 71.5; d.p.z = 70.5;
    }
    const heatAt = c.p.pvpHeatAt;
    expect(c.p.pvpHeat).toBe(2);
    s.world.tick(heatAt + PVP_HEAT.decayMs + 40);
    expect(c.p.pvpHeat).toBe(1);
  });
});
