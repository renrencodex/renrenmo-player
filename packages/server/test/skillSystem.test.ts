import { describe, expect, it } from 'vitest';
import {
  ARCANE_CHARGE_MAX, REGEN_DELAY_MS, SKILLS, ULTIMATE_CHARGE_MAX, ULTIMATE_LEVEL,
  combatStats, defaultAppearance, emptyMap, skillResetCost, totalXpForLevel,
} from '@mmo/shared';
import type { CharacterClass, Equipment, ServerMsg } from '@mmo/shared';
import { World } from '../src/world';
import type { Player } from '../src/entity';

let nextCharacter = 1000;
function setup(role: CharacterClass = 'adventurer', level = 30, equipment?: Equipment) {
  const world = new World(emptyMap(256), () => .99, undefined, undefined, undefined, undefined, () => .99);
  const messages: ServerMsg[] = [];
  const gear: Equipment = equipment ?? (role === 'mage' ? { mainHand: 'mage_staff_7' }
    : role === 'archer' ? { mainHand: 'bow_7' }
    : role === 'knight' ? { mainHand: 'knight_blade_7', offHand: 'shield_5' }
    : { mainHand: 'blade_7' });
  const characterId = nextCharacter++;
  const id = world.join('试炼者', { send: msg => messages.push(msg) }, 0, { x: 80.5, z: 80.5 }, undefined,
    { battle_sigil: 20, potion: 3 }, null, {
      characterId, classId: role, faction: 'stonewatch', appearance: defaultAppearance('male'),
      xp: totalXpForLevel(level), equipment: gear,
    });
  const p = world['players'].get(id)!;
  return { world, id, p, messages, characterId, equipment: gear };
}
function spawnTarget(world: World, x = 82.5, z = 80.5, hp = 100_000, level = 30) {
  const id = world.spawnMonster(x, z, 'demon', level);
  const m = world['monstersById'].get(id)!;
  m.maxHp = m.hp = hp;
  return m;
}
function refresh(p: Player) {
  p.skillCooldowns = {};
  p.spellReadyAt = 0;
  p.nextAttackAt = 0;
}

describe('技能等级与技能点', () => {
  it('一次确认整份方案：批量升级只扣技能点并提高效果、缩短冷却；重复请求和过期版本被拒绝', () => {
    const { world, id, p, messages } = setup('adventurer', 30);
    const now = REGEN_DELAY_MS + 10;
    world.applySkillPlan(id, { t: 'applySkillPlan', requestId: 1, revision: 0, ranks: { battleShout: 2, rend: 3 } }, now);
    expect(p.skillRanks.battleShout).toBe(2);
    expect(p.skillRanks.rend).toBe(3);
    expect(p.skillRevision).toBe(1);
    expect(p.bag.gold).toBe(0);
    const state = messages.find((m): m is Extract<ServerMsg, { t: 'skillLevelState' }> =>
      m.t === 'skillLevelState' && m.requestId === 1)!;
    expect(state).toMatchObject({ classId: 'adventurer', revision: 1, spent: 3, available: 26 });
    const eff = world['skillEff'](p, 'battleShout');
    expect(eff.cooldownMs).toBeLessThan(SKILLS.battleShout.cooldownMs);
    expect(eff.durationMs).toBeGreaterThanOrEqual(SKILLS.battleShout.durationMs);

    messages.length = 0;
    world.applySkillPlan(id, { t: 'applySkillPlan', requestId: 1, revision: 1, ranks: { battleShout: 3 } }, now);
    expect(messages.filter(m => m.t === 'skillLevelState')).toHaveLength(0);
    world.applySkillPlan(id, { t: 'applySkillPlan', requestId: 2, revision: 0, ranks: { battleShout: 3 } }, now);
    expect(messages).toContainEqual(expect.objectContaining({ t: 'skillLevelError', requestId: 2 }));
    expect(p.skillRanks.battleShout).toBe(2);
    world.applySkillPlan(id, { t: 'applySkillPlan', requestId: 3, revision: 1, ranks: { battleShout: 2, rend: 3 } }, now);
    expect(messages.at(-1)).toMatchObject({ t: 'skillLevelError', requestId: 3 });
  });

  it('技能等级随存档状态保存，登录时恢复到玩家', () => {
    const { world, id, p } = setup('adventurer', 30);
    world.applySkillPlan(id, { t: 'applySkillPlan', requestId: 1, revision: 0, ranks: { battleShout: 3 } }, REGEN_DELAY_MS + 10);
    const saved = world.getSaveState(id)!;
    expect(saved.skillRanks).toEqual({ battleShout: 3 });
    expect(saved.skillRevision).toBe(1);
    const restored = world.join('重连', { send() {} }, 0, { x: 80.5, z: 80.5 }, undefined, {}, null, {
      characterId: 9999, classId: 'adventurer', faction: 'stonewatch', appearance: defaultAppearance('male'),
      xp: totalXpForLevel(30), equipment: { mainHand: 'blade_7' }, skillRanks: saved.skillRanks, skillRevision: saved.skillRevision,
    });
    expect(world['players'].get(restored)!.skillRanks.battleShout).toBe(3);
    expect(world['players'].get(restored)!.skillRevision).toBe(1);
    expect(p.skillRanks.battleShout).toBe(3);
  });

  it('技能点不足和未解锁技能被整份方案拒绝，不留下部分升级', () => {
    const low = setup('mage', 5);
    low.p.bag.gold = 500;
    low.world.applySkillPlan(low.id, { t: 'applySkillPlan', requestId: 1, revision: 0, ranks: { fireBolt: 5, blink: 2 } }, REGEN_DELAY_MS + 10);
    expect(low.messages.at(-1)).toMatchObject({ t: 'skillLevelError', requestId: 1 });
    expect(low.p.skillRanks).toEqual({});
    expect(low.p.bag.gold).toBe(500);
    low.world.applySkillPlan(low.id, { t: 'applySkillPlan', requestId: 2, revision: 0, ranks: { fireBolt: 5, frostBolt: 2 } }, REGEN_DELAY_MS + 10);
    expect(low.messages.at(-1)).toMatchObject({ t: 'skillLevelError', requestId: 2 });
    expect(low.p.skillRanks).toEqual({});
    low.world.applySkillPlan(low.id, { t: 'applySkillPlan', requestId: 3, revision: 0, ranks: { fireBolt: 4 } }, REGEN_DELAY_MS + 10);
    expect(low.p.skillRanks.fireBolt).toBe(4);
  });

  it('只升级免费；方案降低任一已保存技能时按等级一次收金币，金币不足时拒绝且不扣点', () => {
    const { world, id, p, messages } = setup('adventurer', 30);
    const now = REGEN_DELAY_MS + 10;
    world.applySkillPlan(id, { t: 'applySkillPlan', requestId: 1, revision: 0, ranks: { rend: 2, execute: 2 } }, now);
    expect(p.bag.gold).toBe(0);
    p.bag.gold = skillResetCost(30) - 1;
    world.applySkillPlan(id, { t: 'applySkillPlan', requestId: 2, revision: 1, ranks: { execute: 3 } }, now);
    expect(p.skillRanks).toEqual({ rend: 2, execute: 2 });
    expect(p.bag.gold).toBe(skillResetCost(30) - 1);
    expect(messages.at(-1)).toMatchObject({ t: 'skillLevelError', requestId: 2 });
    p.bag.gold = skillResetCost(30) + 50;
    world.applySkillPlan(id, { t: 'applySkillPlan', requestId: 3, revision: 1, ranks: { execute: 3 } }, now);
    expect(p.skillRanks).toEqual({ execute: 3 });
    expect(p.bag.gold).toBe(50);
    expect(p.skillRevision).toBe(2);
    const state = messages.find((m): m is Extract<ServerMsg, { t: 'skillLevelState' }> =>
      m.t === 'skillLevelState' && m.requestId === 3)!;
    expect(state).toMatchObject({ spent: 2, available: 27, revision: 2 });
    p.bag.gold = 0;
    world.applySkillPlan(id, { t: 'applySkillPlan', requestId: 4, revision: 2, ranks: {} }, now);
    expect(p.skillRanks).toEqual({ execute: 3 });
    expect(messages.at(-1)).toMatchObject({ t: 'skillLevelError', requestId: 4 });
  });
});

describe('四职业新资源与新技能', () => {
  it('战士消耗怒气施放技能，怒气不足拒绝，普攻命中回怒', () => {
    const { world, id, p, messages } = setup('adventurer', 30);
    const target = spawnTarget(world);
    world.setTarget(id, target.id);
    expect(world.useSkill(id, 'battleShout', 0)).toBe(true);
    expect(p.rage).toBe(85);
    p.rage = 5; refresh(p);
    messages.length = 0;
    expect(world.useSkill(id, 'guard', 1000)).toBe(false);
    expect(messages.at(-1)).toMatchObject({ t: 'skillError', skill: 'guard', reason: 'rage' });
    const before = p.rage;
    world['playerAttack'](p, 2000);
    expect(p.rage).toBeGreaterThan(before);
  });

  it('骑士消耗圣能，圣光治愈治疗自己，奉献造成多段伤害', () => {
    const { world, id, p } = setup('knight', 30);
    const target = spawnTarget(world, 82.5, 80.5);
    world.setTarget(id, target.id);
    p.hp = 40;
    expect(world.useSkill(id, 'holyLight', 0)).toBe(true);
    expect(p.hp).toBeGreaterThan(40);
    expect(p.holy).toBeLessThan(100);
    refresh(p);
    expect(world.useSkill(id, 'consecration', 500)).toBe(true);
    expect(p.profession.sequence).toBeDefined();
    const hpBefore = target.hp;
    for (const t of [510, 1510, 2510, 3510, 4510]) world.tick(t);
    expect(target.hp).toBeLessThan(hpBefore);
    expect(p.profession.sequence).toBeUndefined();
  });

  it('法师交替元素叠加奥术充能，满层强化下一次法术；新法术可用', () => {
    const { world, id, p, messages } = setup('mage', 30);
    const target = spawnTarget(world, 83.5, 80.5);
    world.setTarget(id, target.id);
    const cast = (skill: string, t: number) => {
      refresh(p);
      p.mana = 200;
      expect(world.useSkill(id, skill as never, t)).toBe(true);
    };
    cast('fireBolt', 0);
    expect(p.arcaneCharge).toBe(0);
    cast('frostBolt', 1000);
    expect(p.arcaneCharge).toBe(1);
    cast('fireBolt', 2000);
    expect(p.arcaneCharge).toBe(2);
    cast('frostBolt', 3000);
    expect(p.arcaneCharge).toBe(ARCANE_CHARGE_MAX);
    messages.length = 0;
    cast('fireBolt', 4000);
    expect(p.arcaneCharge).toBe(0);
    expect(messages.some(m => m.t === 'hit' && m.skillFx?.overcharge)).toBe(true);
    // 新法术：冰霜新星与烈焰风暴
    p.skillRanks = {};
    refresh(p); p.mana = 200;
    world.spawnMonster(82.5, 80.5, 'demon', 30);
    expect(world.useSkill(id, 'frostNova', 5000)).toBe(true);
    refresh(p); p.mana = 200;
    expect(world.useSkill(id, 'flameStorm', 6000)).toBe(true);
    expect(target.burn?.until).toBeGreaterThan(6000);
    refresh(p); p.mana = 200;
    expect(world.useSkill(id, 'blink', 7000, { x: 1, z: 0 })).toBe(true);
    world.tick(7300);
    expect(p.x).toBeGreaterThan(81);
    refresh(p); p.mana = 200;
    expect(world.useSkill(id, 'arcaneEmpower', 8000)).toBe(true);
    expect(p.arcaneEmpowerUntil).toBeGreaterThan(8000);
  });

  it('游侠新技能：狙击、爆裂箭、鹰隼三连与疾风步', () => {
    const { world, id, p } = setup('archer', 30);
    const target = spawnTarget(world, 92.5, 80.5);
    world.setTarget(id, target.id);
    expect(world.useSkill(id, 'snipe', 0)).toBe(true);
    expect(p.focus).toBeLessThan(100);
    refresh(p);
    expect(world.useSkill(id, 'explosiveShot', 1000)).toBe(true);
    refresh(p);
    expect(world.useSkill(id, 'windwalk', 2000)).toBe(true);
    expect(p.windwalkUntil).toBeGreaterThan(2000);
    expect(world['playerSpeedFactor'](p, 2100)).toBeGreaterThan(world['playerSpeedFactor'](p, 10_000));
    refresh(p);
    expect(world.useSkill(id, 'hawkStrike', 3000)).toBe(true);
    expect(p.profession.sequence).toBeDefined();
  });

  it('战士新技能与跨职业限制：飞斧远程减速，处决低血增伤，非法师主手无法施法', () => {
    const { world, id, p } = setup('adventurer', 30);
    const near = spawnTarget(world, 82.5, 80.5);
    world.setTarget(id, near.id);
    expect(world.useSkill(id, 'earthShatter', 0)).toBe(true);
    expect(near.hp).toBeLessThan(100_000);
    expect(near.stunnedUntil).toBeGreaterThan(0);
    refresh(p);
    const far = spawnTarget(world, 87.5, 80.5);
    world.setTarget(id, far.id);
    expect(world.useSkill(id, 'axeThrow', 1000)).toBe(true);
    expect(far.frostUntil).toBeGreaterThan(1000);
    refresh(p);
    expect(world.useSkill(id, 'bloodlust', 2000)).toBe(true);
    expect(p.bloodlustUntil).toBeGreaterThan(2000);
    expect(p.rage).toBeLessThan(100);

    const mixed = setup('mage', 30, { mainHand: 'blade_7' });
    const t = spawnTarget(mixed.world, 81.5, 80.5);
    mixed.world.setTarget(mixed.id, t.id);
    expect(mixed.world.useSkill(mixed.id, 'fireBolt', 0)).toBe(false);
    expect(mixed.messages.at(-1)).toMatchObject({ t: 'skillError', reason: 'weapon' });
    // 跨职业武器只保留基础攻击。
    const hp = t.hp;
    mixed.world['playerAttack'](mixed.p, 1000);
    expect(t.hp).toBeLessThan(hp);
    const stats = combatStats({ mainHand: 'blade_7', chest: 'cloth_chest_4' }, {
      mainHand: [{ kind: 'critRate', tier: 3 }],
    }, { mainHand: 10 }, 'mage', 30);
    expect(stats.mage.spellPower).toBe(0);
    expect(stats.critRate).toBe(0.05);
  });
});

describe('30 级充能终极技能与骑士复活', () => {
  it('战斗积攒大招充能，满 100 才能释放；战士大招范围伤害并眩晕', () => {
    const { world, id, p, messages } = setup('adventurer', 30);
    const target = spawnTarget(world, 82.5, 80.5);
    world.setTarget(id, target.id);
    expect(p.ultimateCharge).toBe(0);
    world['playerAttack'](p, 0);
    expect(p.ultimateCharge).toBeGreaterThan(0);
    const low = messages.find((m): m is Extract<ServerMsg, { t: 'ultimateError' }> => m.t === 'ultimateError');
    expect(low).toBeUndefined();
    messages.length = 0;
    expect(world.useUltimate(id, 1000)).toBe(false);
    expect(messages.at(-1)).toMatchObject({ t: 'ultimateError', reason: 'charge' });
    p.ultimateCharge = ULTIMATE_CHARGE_MAX;
    const hp = target.hp;
    expect(world.useUltimate(id, 2000)).toBe(true);
    // 大招命中本身也会为下一轮积攒少量充能。
    expect(p.ultimateCharge).toBeGreaterThanOrEqual(0);
    expect(p.ultimateCharge).toBeLessThan(ULTIMATE_CHARGE_MAX);
    expect(target.hp).toBeLessThan(hp);
    expect(target.stunnedUntil).toBeGreaterThan(2000);
  });

  it('未满 30 级不能积攒或释放大招', () => {
    const { world, id, p, messages } = setup('adventurer', 22);
    p.ultimateCharge = 50;
    world['addUltimateCharge'](p, 30);
    expect(p.ultimateCharge).toBe(50);
    messages.length = 0;
    expect(world.useUltimate(id, 1000)).toBe(false);
    expect(messages.at(-1)).toMatchObject({ t: 'ultimateError', reason: 'ultimateLevel' });
    expect(ULTIMATE_LEVEL).toBe(30);
  });

  it('骑士终极技能引导复活队友并给予短暂无敌，PvE 阵亡窗口延长到 10 秒', () => {
    const w = new World(emptyMap(256), () => .99, undefined, undefined, undefined, undefined, () => .99);
    const kMsgs: ServerMsg[] = [], aMsgs: ServerMsg[] = [];
    const kid = w.join('骑士', { send: m => kMsgs.push(m) }, 0, { x: 80.5, z: 80.5 }, undefined, {}, null,
      { characterId: 7001, classId: 'knight', faction: 'stonewatch', appearance: defaultAppearance('male'),
        xp: totalXpForLevel(30), equipment: { mainHand: 'knight_blade_7', offHand: 'shield_5' } });
    const aid = w.join('战士', { send: m => aMsgs.push(m) }, 0, { x: 82.5, z: 80.5 }, undefined, { potion: 1 }, null,
      { characterId: 7002, classId: 'adventurer', faction: 'stonewatch', appearance: defaultAppearance('male'),
        xp: totalXpForLevel(30), equipment: { mainHand: 'blade_7' } });
    const kp = w['players'].get(kid)!, ap = w['players'].get(aid)!;
    w.party(kid, { t: 'partyInvite', targetId: aid }, 0);
    const inv = aMsgs.find((m): m is Extract<ServerMsg, { t: 'partyInvite' }> => m.t === 'partyInvite')!;
    expect(inv).toBeDefined();
    w.party(aid, { t: 'partyReply', inviteId: inv.invitation.inviteId, accept: true }, 0);
    const killer = spawnTarget(w, 84.5, 80.5);
    w['kill'](ap, killer, 1000);
    expect(ap.dead).toBe(true);
    expect(ap.respawnAt).toBeGreaterThanOrEqual(1000 + 10_000);
    // 没有充能不能释放
    expect(w.useUltimate(kid, 1500)).toBe(false);
    expect(kMsgs.at(-1)).toMatchObject({ t: 'ultimateError', reason: 'charge' });
    kp.ultimateCharge = ULTIMATE_CHARGE_MAX;
    expect(w.useUltimate(kid, 2000)).toBe(true);
    expect(kp.reviveCast?.targetId).toBe(aid);
    for (let t = 2050; t <= 3600; t += 50) w.tick(t);
    expect(ap.dead).toBe(false);
    expect(ap.hp).toBeGreaterThan(0);
    expect(ap.hp).toBeLessThanOrEqual(Math.round(ap.maxHp * .5));
    expect(kp.reviveCast).toBeUndefined();
    // 2 秒无敌期间不再受伤
    const hp = ap.hp;
    w['dealDamage'](killer, ap, 100, 3700, undefined, {}, 'melee');
    expect(ap.hp).toBe(hp);
    // 无敌结束后恢复正常受伤
    w['dealDamage'](killer, ap, 10, 6100, undefined, {}, 'melee');
    expect(ap.hp).toBeLessThan(hp);
    expect(kMsgs.some(m => m.t === 'reviveChannel')).toBe(true);
  });
  it('PvP 阵亡且队内有满级骑士时延后掉落结算，复活成功则不扣背包', () => {
    const w = new World(emptyMap(256), () => .99, undefined, undefined, undefined, undefined, () => .99);
    const kMsgs: ServerMsg[] = [], vMsgs: ServerMsg[] = [], aMsgs: ServerMsg[] = [];
    const kid = w.join('骑士', { send: m => kMsgs.push(m) }, 0, { x: 80.5, z: 80.5 }, undefined, {}, null,
      { characterId: 7101, classId: 'knight', faction: 'stonewatch', appearance: defaultAppearance('male'),
        xp: totalXpForLevel(30), equipment: { mainHand: 'knight_blade_7', offHand: 'shield_5' } });
    const vid = w.join('战士', { send: m => vMsgs.push(m) }, 0, { x: 82.5, z: 80.5 }, undefined, {}, null,
      { characterId: 7102, classId: 'adventurer', faction: 'stonewatch', appearance: defaultAppearance('male'),
        xp: totalXpForLevel(30), equipment: { mainHand: 'blade_7' } });
    const attackerId = w.join('敌人', { send: m => aMsgs.push(m) }, 0, { x: 84.5, z: 80.5 }, undefined, {}, null,
      { characterId: 7103, classId: 'adventurer', faction: 'tidebound', appearance: defaultAppearance('male'),
        xp: totalXpForLevel(30), equipment: { mainHand: 'blade_7' } });
    const kp = w['players'].get(kid)!, vp = w['players'].get(vid)!, attacker = w['players'].get(attackerId)!;
    w.party(kid, { t: 'partyInvite', targetId: vid }, 0);
    const inv = vMsgs.find((m): m is Extract<ServerMsg, { t: 'partyInvite' }> => m.t === 'partyInvite')!;
    w.party(vid, { t: 'partyReply', inviteId: inv.invitation.inviteId, accept: true }, 0);
    vp.bag.gold = 100;
    vp.bag.slots[0] = { item: 'potion', count: 5 };
    w['kill'](vp, attacker, 1000);
    expect(vp.dead).toBe(true);
    expect(vp.pendingPvpDeath).toBeDefined();
    // 尚未结算：金币、药水和掉落都不动
    expect(vp.bag.gold).toBe(100);
    expect(vp.bag.slots[0]).toMatchObject({ item: 'potion', count: 5 });
    expect(w['drops'].size).toBe(0);
    kp.ultimateCharge = ULTIMATE_CHARGE_MAX;
    expect(w.useUltimate(kid, 1500)).toBe(true);
    for (let t = 1550; t <= 3100; t += 50) w.tick(t);
    expect(vp.dead).toBe(false);
    expect(vp.pendingPvpDeath).toBeUndefined();
    expect(vp.bag.gold).toBe(100);
    expect(vp.bag.slots[0]).toMatchObject({ item: 'potion', count: 5 });
    expect(w['drops'].size).toBe(0);
  });

});
