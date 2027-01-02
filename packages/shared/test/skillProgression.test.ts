import { describe, expect, it } from 'vitest';
import {
  ARCANE_CHARGE_MAX, CHARACTER_CLASSES, CLASS_NAMES, CLASS_SKILLS, SKILLS, SKILL_IDS, SKILL_MAX_RANK,
  ULTIMATES, ULTIMATE_CHARGE_MAX, ULTIMATE_LEVEL, effectiveSkill, isNativeClassItem, learnedSkills,
  readSkillRanks, skillMastery, skillPointsAvailable, skillPointsForLevel, skillPointsSpent, skillRankOf,
  skillRankRuleText, skillResetCost, skillPlanProblem, skillPlanChanged, skillPlanLowered, normalizeSkillRanks,
  ultimateForClass, canEquipClass, combatStats, decodeClientMsg,
} from '../src';

describe('技能点与技能等级', () => {
  it('2 级起每级 1 点，满级 29 点，全部技能无法全部升满', () => {
    expect(skillPointsForLevel(1)).toBe(0);
    expect(skillPointsForLevel(2)).toBe(1);
    expect(skillPointsForLevel(30)).toBe(29);
    expect(SKILL_MAX_RANK).toBe(5);
    for (const role of CHARACTER_CLASSES) {
      expect(learnedSkills(role, 1)).toEqual(['dodge', 'jump']);
      expect(learnedSkills(role, 30)).toEqual(expect.arrayContaining([...CLASS_SKILLS[role]]));
    }
    // 51 个主动技能每个升到 5 级需要 4 点，远多于 29 点。
    for (const role of CHARACTER_CLASSES) expect(CLASS_SKILLS[role].length).toBeGreaterThan(7);
  });

  it('技能等级随等级解锁，非法存档会清洗并截断超支点数', () => {
    const ranks = readSkillRanks({ fireBolt: 3, frostBolt: 99, starfall: 5, charge: 5, dodge: 5 }, 'mage', 10);
    expect(ranks.fireBolt).toBe(3);
    expect(ranks.frostBolt).toBe(5);
    // starfall 18 级才解锁，charge 不属于法师。
    expect(ranks.starfall).toBeUndefined();
    expect(ranks.charge).toBeUndefined();
    expect(ranks.dodge).toBeUndefined();
    expect(skillPointsSpent('mage', ranks)).toBe(6);
    expect(skillPointsAvailable('mage', 10, ranks)).toBe(3);
    expect(skillRankOf(ranks, 'fireBolt')).toBe(3);
    expect(skillRankOf(ranks, 'blink')).toBe(1);
  });

  it('整份方案校验职业、解锁等级、上限、点数与变化；降低已保存技能才需重置金币', () => {
    const ranks = {};
    expect(skillPlanProblem('mage', 1, ranks, { fireBolt: 2 })).toContain('2 级');
    expect(skillPlanProblem('mage', 2, ranks, { blink: 2 })).toContain('10 级');
    expect(skillPlanProblem('mage', 2, ranks, { charge: 2 })).toContain('无效');
    expect(skillPlanProblem('mage', 2, ranks, { fireBolt: 6 })).toContain('无效');
    expect(skillPlanProblem('mage', 2, ranks, { fireBolt: 3 })).toContain('技能点不足');
    expect(skillPlanProblem('mage', 2, ranks, { fireBolt: 1 })).toContain('没有变化');
    expect(skillPlanProblem('mage', 2, ranks, { fireBolt: 2 })).toBeUndefined();
    expect(skillPlanProblem('mage', 30, { fireBolt: 2 }, { frostBolt: 2 })).toBeUndefined();
    expect(normalizeSkillRanks('mage', { fireBolt: 1, frostBolt: 3, charge: 4 })).toEqual({ frostBolt: 3 });
    expect(skillPlanChanged('mage', { fireBolt: 2 }, { fireBolt: 2 })).toBe(false);
    expect(skillPlanChanged('mage', { fireBolt: 2 }, { fireBolt: 3 })).toBe(true);
    expect(skillPlanLowered('mage', { fireBolt: 2 }, { fireBolt: 2, frostBolt: 3 })).toBe(false);
    expect(skillPlanLowered('mage', { fireBolt: 2 }, { fireBolt: 1, frostBolt: 3 })).toBe(true);
    expect(skillPlanLowered('mage', { fireBolt: 3 }, { fireBolt: 1 })).toBe(true);
    expect(skillResetCost(10)).toBeLessThan(skillResetCost(30));
    expect(skillResetCost(30)).toBeGreaterThanOrEqual(800);
  });

  it('技能方案协议只接受合法技能编号、1–5 级和紧凑字段', () => {
    const valid = { t: 'applySkillPlan', requestId: 1, revision: 2, ranks: { fireBolt: 3 } };
    expect(decodeClientMsg(JSON.stringify(valid))).toEqual(valid);
    expect(decodeClientMsg(JSON.stringify({ ...valid, ranks: { fireBolt: 1 } }))).toEqual({ ...valid, ranks: {} });
    for (const bad of [
      { ...valid, ranks: [] }, { ...valid, ranks: null }, { ...valid, ranks: { nope: 2 } },
      { ...valid, ranks: { fireBolt: 0 } }, { ...valid, ranks: { fireBolt: 6 } }, { ...valid, ranks: { fireBolt: 2.5 } },
      { ...valid, requestId: 0 }, { ...valid, revision: -1 }, { ...valid, extra: true },
    ]) expect(decodeClientMsg(JSON.stringify(bad))).toBeNull();
    expect(decodeClientMsg(JSON.stringify({ t: 'upgradeSkill', requestId: 1, revision: 0, skill: 'fireBolt' }))).toBeNull();
    expect(decodeClientMsg(JSON.stringify({ t: 'resetSkills', requestId: 1, revision: 0 }))).toBeNull();
  });

  it('技能每级提高效果并缩短冷却，3/5 级质变影响范围、目标或持续时间', () => {
    for (const id of SKILL_IDS) {
      const rules = skillRankRuleText(id);
      expect(rules.rank3.length, id).toBeGreaterThan(0);
      expect(rules.rank5.length, id).toBeGreaterThan(0);
    }
    const r1 = effectiveSkill('fireBolt', 1), r3 = effectiveSkill('fireBolt', 3), r5 = effectiveSkill('fireBolt', 5);
    expect(r1.power).toBe(1);
    expect(r3.power).toBeGreaterThan(r1.power);
    expect(r5.power).toBeGreaterThan(r3.power);
    expect(r5.cooldownMs).toBeLessThan(r3.cooldownMs);
    const star3 = effectiveSkill('starfall', 3);
    expect(star3.targetsBonus + star3.radiusBonus).toBeGreaterThan(0);
    const nova = effectiveSkill('frostNova', 3), nova5 = effectiveSkill('frostNova', 5);
    expect(nova.durationMs).toBeGreaterThan(SKILLS.frostNova.durationMs);
    expect(nova5.power).toBeGreaterThan(nova.power);
    expect(effectiveSkill('earthShatter', 3).radiusBonus).toBeGreaterThan(0);
  });

  it('天赋主动节点改为技能专精，同技能两条路线最多叠两层且不占技能点', () => {
    const mastery1 = skillMastery('adventurer', { prot_battle_shout: 1 }, 'battleShout');
    const mastery2 = skillMastery('adventurer', { prot_battle_shout: 1, warlord_battle_shout: 1 }, 'battleShout');
    expect(mastery1.power).toBeCloseTo(.12);
    expect(mastery1.cooldown).toBeCloseTo(.08);
    expect(mastery2.power).toBeCloseTo(.24);
    const base = effectiveSkill('battleShout', 1);
    const mastered = effectiveSkill('battleShout', 1, mastery2.power, mastery2.cooldown);
    expect(mastered.power).toBeGreaterThan(base.power);
    expect(mastered.cooldownMs).toBeLessThan(base.cooldownMs);
  });

  it('四职业各有 30 级充能终极技能，资源上限与职业定义一致', () => {
    expect(ULTIMATES.ultKnight.description).toContain('复生');
    expect(new Set(Object.values(ULTIMATES).map(item => item.classId)).size).toBe(4);
    for (const role of CHARACTER_CLASSES) {
      const id = ultimateForClass(role);
      expect(ULTIMATES[id].classId).toBe(role);
      expect(ULTIMATES[id].level).toBe(ULTIMATE_LEVEL);
    }
    expect(ULTIMATE_LEVEL).toBe(30);
    expect(ULTIMATE_CHARGE_MAX).toBe(100);
    expect(ARCANE_CHARGE_MAX).toBe(3);
    expect(CLASS_NAMES.adventurer).toBe('战士');
  });

  it('跨职业装备可穿戴，但只保留基础护甲与攻击，套装和词条不生效', () => {
    expect(canEquipClass('mage', 'plate_chest_4')).toBe(true);
    expect(isNativeClassItem('mage', 'plate_chest_4')).toBe(false);
    expect(isNativeClassItem('knight', 'plate_chest_4')).toBe(true);
    const native = combatStats({ mainHand: 'mage_staff_5', chest: 'cloth_chest_4' }, {
      mainHand: [{ kind: 'critRate', tier: 3 }],
    }, { mainHand: 5 }, 'mage', 15);
    const cross = combatStats({ mainHand: 'mage_staff_5', chest: 'plate_chest_4' }, {
      mainHand: [{ kind: 'critRate', tier: 3 }],
    }, { mainHand: 5 }, 'mage', 15);
    // 法杖仍是本职业主手，词条和强化主手部分保留；跨职业板甲只给基础护甲，不享受强化与套装。
    expect(cross.damage).toBe(native.damage);
    expect(cross.critRate).toBe(native.critRate);
    expect(cross.armor).toBeGreaterThan(0);
    // 非本职业主手时法伤与词条全部不生效。
    const offClassWeapon = combatStats({ mainHand: 'blade_5' }, { mainHand: [{ kind: 'critRate', tier: 3 }] }, { mainHand: 10 }, 'mage', 15);
    expect(offClassWeapon.mage.spellPower).toBe(0);
    expect(offClassWeapon.critRate).toBe(0.05);
    // 宝石也只在原生职业装备位生效，跨职业穿戴只保留基础护甲。
    const crossGem = { chest: ['gem_amber_3', 'gem_purple_3'] as const };
    const magePlain = combatStats({ chest: 'dragon_plate' }, {}, {}, 'mage', 30);
    const mageGem = combatStats({ chest: 'dragon_plate' }, {}, {}, 'mage', 30, 0, {}, crossGem);
    expect(mageGem.armor).toBe(magePlain.armor);
    expect(mageGem.critRate).toBe(magePlain.critRate);
    const knightPlain = combatStats({ chest: 'dragon_plate' }, {}, {}, 'knight', 30);
    const knightGem = combatStats({ chest: 'dragon_plate' }, {}, {}, 'knight', 30, 0, {}, crossGem);
    expect(knightGem.armor).toBeGreaterThan(knightPlain.armor);
    expect(knightGem.critRate).toBeCloseTo(knightPlain.critRate + .015);
  });
});
