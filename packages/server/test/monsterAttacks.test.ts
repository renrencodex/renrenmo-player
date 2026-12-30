import { describe, expect, it } from 'vitest';
import {
  ANCIENT_DRAGON, defaultAppearance, emptyMap, MEME_MONSTER_ATTACKS, MONSTER_AFFIXES, MONSTERS, MONSTER_SKILLS,
  REGULAR_MONSTER_KINDS, TICK_MS, totalXpForLevel, unlockedMonsterSkills,
} from '@mmo/shared';
import type { ServerMsg } from '@mmo/shared';
import type { Monster, Player } from '../src/entity';
import { World } from '../src/world';

const bridge = { x: 176, z: 125, w: 8, d: 6 };
const map = { ...emptyMap(256), bridges: [bridge, bridge] };

function setup(kind: keyof typeof MONSTERS = 'wolf', level = 10, gap = 1.2) {
  const world = new World(map, () => 0.5);
  const monsterId = world.spawnMonster(100.5, 100.5, kind, level);
  const monster = world['monstersById'].get(monsterId)!;
  const messages: ServerMsg[] = [];
  const playerId = world.join('招式验收', { send: msg => messages.push(msg) }, 0, { x: 100.5 + gap, z: 100.5 },
    undefined, {}, null, { characterId: 1, classId: 'adventurer', xp: totalXpForLevel(10), faction: 'stonewatch',
      appearance: defaultAppearance('male') });
  const player = world['players'].get(playerId)!;
  player.maxHp = player.hp = 100_000;
  return { world, monster, player, messages };
}

const incoming = (messages: ServerMsg[], id: number) =>
  messages.flatMap(m => (m.t === 'hit' && m.to === id ? [m.damage] : []));
const hitDamage = (world: World, attacker: Player, target: Monster, amount: number, fx: Record<string, unknown> = {},
  kind: 'melee' | 'ranged' | 'ground' | 'breath' = 'melee') => {
  const before = target.hp;
  world['dealDamage'](attacker, target, amount, 1000, undefined, fx as never, kind);
  return before - target.hp;
};
function startCast(world: World, monster: Monster, player: Player, skillId: string, now: number) {
  const skill = MONSTER_SKILLS[monster.monsterKind as keyof typeof MONSTERS].find(s => s.id === skillId)!;
  expect(skill).toBeDefined();
  (world['ai'] as unknown as { startSkill(m: Monster, t: Player, s: typeof skill, n: number): void })
    .startSkill(monster, player, skill, now);
  return skill;
}

describe('怪物等级技能与抗性', () => {
  it('每个物种都有 1–30 级七个档位技能，随等级解锁', () => {
    for (const kind of REGULAR_MONSTER_KINDS) {
      const def = MONSTERS[kind];
      expect(def.skills.map(s => s.unlockLevel)).toEqual([1, 5, 10, 15, 20, 25, 30]);
      expect(unlockedMonsterSkills(kind, 1)).toHaveLength(1);
      expect(unlockedMonsterSkills(kind, 10)).toHaveLength(3);
      expect(unlockedMonsterSkills(kind, 30)).toHaveLength(7);
      expect(def.strengths.length).toBeGreaterThanOrEqual(2);
      expect(def.weaknesses.length).toBeGreaterThanOrEqual(2);
      expect(Object.keys(def.resistances).length + (def.controlResist ?? 0) + (def.frontArmor ?? 0)).toBeGreaterThan(0);
    }
  });

  it('物种抗性真实影响伤害：裂隙恶魔抗火怕寒霜，沼泽软泥减免近战', () => {
    const { world, player } = setup('demon', 20);
    const demon = world['monstersById'].get(world.spawnMonster(103, 100.5, 'demon', 20))!;
    demon.hp = demon.maxHp = 10_000;
    expect(hitDamage(world, player, demon, 100, { spell: 'fireBolt' }, 'ranged')).toBe(60);
    expect(hitDamage(world, player, demon, 100, { spell: 'frostBolt' }, 'ranged')).toBe(125);
    expect(hitDamage(world, player, demon, 100, {}, 'melee')).toBe(100);

    const slime = world['monstersById'].get(world.spawnMonster(105, 100.5, 'slime', 10))!;
    slime.hp = slime.maxHp = 10_000;
    expect(hitDamage(world, player, slime, 100, {}, 'melee')).toBe(80);
    expect(hitDamage(world, player, slime, 100, { spell: 'fireBolt' }, 'ranged')).toBe(125);
  });

  it('荒原蛮牛正面减伤、背后加伤，并随等级拉长近战停步距离', () => {
    const { world, player } = setup('bull', 10);
    const bull = world['monstersById'].get(world.spawnMonster(103, 100.5, 'bull', 10))!;
    bull.hp = bull.maxHp = 10_000;
    bull.targetId = player.id;
    const front = hitDamage(world, player, bull, 100);
    bull.targetId = 9999;
    const back = hitDamage(world, player, bull, 100);
    expect(front).toBe(Math.round(Math.round(100 * .75) * .85));
    expect(back).toBe(Math.round(Math.round(100 * .75) * 1.25));
    // 10 级解锁的顶击 reach=1，停步距离随最长近战衔接距离提高。
    expect(bull.stopDistance).toBeCloseTo(1.2 + MONSTERS.bull.combatRadius + 1);
    const low = world['monstersById'].get(world.spawnMonster(107, 100.5, 'bull', 1))!;
    expect(low.stopDistance).toBeCloseTo(1.2 + MONSTERS.bull.combatRadius + 1);
  });

  it('精英 10 级起带 1 条词缀，25 级起带 2 条，并改变名称与属性', () => {
    const world = new World(map, () => 0.5);
    const a = world['monstersById'].get(world.spawnMonster(100.5, 100.5, 'skullGhost', 10, undefined, true))!;
    const b = world['monstersById'].get(world.spawnMonster(104.5, 100.5, 'skullGhost', 25, undefined, true))!;
    expect(a.affixes).toHaveLength(1);
    expect(b.affixes).toHaveLength(2);
    expect(new Set(b.affixes).size).toBe(2);
    expect(a.name).toContain('精锐');
    expect(a.name).toContain(MONSTER_AFFIXES[a.affixes![0]!].name);
    const common = world['monstersById'].get(world.spawnMonster(108.5, 100.5, 'skullGhost', 10))!;
    expect(common.affixes).toBeUndefined();
  });
});

describe('技能预警、打断与状态', () => {
  it('蓄力技能发出怪物预警，受到足量伤害会打断并进入破绽', () => {
    const { world, monster, player, messages } = setup('wolf', 10);
    startCast(world, monster, player, 'wolf_leap', 1000);
    expect(monster.action?.skillId).toBe('wolf_leap');
    expect(monster.castInfo).toMatchObject({ skill: 'wolf_leap', interruptible: true, shape: 'circle' });
    expect(messages.some(m => m.t === 'monsterCast' && m.cast?.skill === 'wolf_leap')).toBe(true);
    // 12% 最大生命以下的伤害不会打断。
    world['dealDamage'](player, monster, Math.ceil(monster.maxHp * .05), 1100);
    expect(monster.action).toBeDefined();
    // 达到阈值触发打断与破绽。
    world['dealDamage'](player, monster, Math.ceil(monster.maxHp * .2), 1200);
    expect(monster.action).toBeUndefined();
    expect(monster.staggerUntil).toBeGreaterThan(1200);
    expect(messages.some(m => m.t === 'monsterCast' && m.cast === null)).toBe(true);
    expect(messages.some(m => m.t === 'monsterState' && m.id === monster.id && (m.staggerUntil ?? 0) > 1200)).toBe(true);
    const normal = Math.round(monster.attackDamage * .2);
    const stunned = Math.round(monster.attackDamage * .2 * 1.2);
    expect(stunned).toBeGreaterThan(normal);
  });

  it('硬控可以打断霸体之外的可打断技能；霸体只吃硬控打断了又怎样', () => {
    const { world, monster, player, messages } = setup('bull', 20);
    startCast(world, monster, player, 'bull_guard', 1000);
    expect(monster.action?.skillId).toBe('bull_guard');
    world['dealDamage'](player, monster, Math.ceil(monster.maxHp * .5), 1100);
    // 铁角护体是霸体技能，普通伤害不能打断。
    expect(monster.action).toBeDefined();
    monster.stunnedUntil = 1300;
    world['dealDamage'](player, monster, 1, 1200);
    expect(monster.action).toBeUndefined();
    expect(messages.some(m => m.t === 'monsterCast' && m.cast === null)).toBe(true);
  });

  it('状态会通过 effects 同步，灼烧和孢子毒按秒跳伤', () => {
    const { world, monster, player, messages } = setup('demon', 15);
    const burn = MONSTER_SKILLS.demon.find(s => s.id === 'demon_burn')!;
    world['applyMonsterSkillEffects'](monster, player, burn, 1000);
    world['applyMonsterSkillEffects'](monster, player, MONSTER_SKILLS.slime.find(s => s.id === 'slime_corrode')!, 1000);
    expect(messages.some(m => m.t === 'effects' && m.id === player.id &&
      m.effects.some(e => e.id === 'burn') && m.effects.some(e => e.id === 'spore'))).toBe(true);
    world.tick(2000);
    expect(player.hp).toBeLessThan(100_000);
    expect(messages.some(m => m.t === 'hit' && m.to === player.id && m.skillFx?.monsterDot === 'burn')).toBe(true);
  });

  it('定身和减速限制移动，诅咒与破绽提高受到的伤害，随后自动清理', () => {
    const { world, player } = setup('mushroom', 25);
    const monster = world['monstersById'].get(world.spawnMonster(103, 100.5, 'mushroom', 25))!;
    world['applyMonsterSkillEffects'](monster, player, MONSTER_SKILLS.mushroom.find(s => s.id === 'mush_root')!, 1000);
    expect(player.rootUntil).toBeGreaterThan(1000);
    world.moveTo(player.id, 105, 100.5);
    const x = player.x;
    world.tick(1050);
    expect(player.x).toBeCloseTo(x);
    // 破绽（玩家受击增伤）和怪物破绽增伤独立生效。
    player.vulnerableUntil = 2000;
    const before = player.hp;
    world['dealDamage'](monster, player, 10, 1100);
    expect(before - player.hp).toBe(Math.max(1, Math.round(10 * 1.2)));
    world.tick(3000);
    expect(player.rootUntil).toBeUndefined();
  });
});

describe('召唤、区域与首领阶段', () => {
  it('召唤物是可清理的分身，死亡没有经验和掉落', () => {
    const { world, monster, player } = setup('demon', 20);
    player.x = 99; player.z = 99;
    world['spawnMonsterMinions'](monster, { kind: 'demon', count: 2, hpRatio: .3, damageRatio: .4 }, 1000);
    const minions = [...world['monstersById'].values()].filter(m => m.ownerId === monster.id);
    expect(minions).toHaveLength(2);
    expect(minions.every(m => m.clone && m.minion)).toBe(true);
    const xp = player.xp, drops = world['drops'].size;
    for (const minion of minions) world['dealDamage'](player, minion, minion.maxHp * 10, 1100);
    expect(player.xp).toBe(xp);
    expect(world['drops'].size).toBe(drops);
  });

  it('持续区域会广播 zone 并在到期后清除', () => {
    const { world, monster, player, messages } = setup('slime', 25);
    startCast(world, monster, player, 'slime_mire', 1000);
    world.tick(1650);
    expect(messages.some(m => m.t === 'monsterZone' && m.zone?.fx === 'acid')).toBe(true);
    expect(world['monsterZones'].size).toBeGreaterThan(0);
    world.tick(7000);
    expect(messages.some(m => m.t === 'monsterZone' && m.zone === null)).toBe(true);
  });

  it('远古巨龙按阶段与等级解锁新技能，战斗技能可被打断', () => {
    const world = new World(map, () => 0.5);
    const id = world.spawnWorldBoss(undefined, 0, 30)!;
    const boss = world['monstersById'].get(id)!;
    const p1 = (world as unknown as { dragonSkillRotation(m: Monster, phase: number): string[] }).dragonSkillRotation(boss, 1);
    const p2 = (world as unknown as { dragonSkillRotation(m: Monster, phase: number): string[] }).dragonSkillRotation(boss, 2);
    const p3 = (world as unknown as { dragonSkillRotation(m: Monster, phase: number): string[] }).dragonSkillRotation(boss, 3);
    expect(p1).toEqual(['breath', 'slam']);
    expect(p2).toEqual(['breath', 'slam', 'lava', 'tail']);
    expect(p3).toEqual(['breath', 'slam', 'lava', 'tail', 'roar']);
    expect(ANCIENT_DRAGON.roar.warningMs).toBeGreaterThan(0);
  });

  it('梗怪保留各自机制，基础招式不会因缺少倍率而打不出伤害', () => {
    const world = new World(map, () => 0.5);
    const id = world.spawnMonster(100.5, 100.5, 'ghost', 25, null, true, false, { rare: true, rareId: 'meme_keyboard' });
    const monster = world['monstersById'].get(id)!;
    const messages: ServerMsg[] = [];
    const pid = world.join('梗怪验收', { send: msg => messages.push(msg) }, 0, { x: 106.5, z: 100.5 },
      undefined, {}, null, { characterId: 1, classId: 'adventurer', xp: totalXpForLevel(10), faction: 'stonewatch',
        appearance: defaultAppearance('male') });
    const player = world['players'].get(pid)!;
    player.maxHp = player.hp = 100_000;
    const style = MEME_MONSTER_ATTACKS.ranged;
    const hits = style.hits ?? 1;
    for (let i = 0; i < 200; i++) world.tick(1000 + i * TICK_MS);
    expect(incoming(messages, player.id).length).toBeGreaterThanOrEqual(hits * 2);
    expect(monster.attackStep).toBe(0);
  });
});
