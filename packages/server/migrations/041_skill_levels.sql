-- 技能等级与技能点：1–5 级技能，主动技能随角色等级解锁，2–30 级共 29 点。
ALTER TABLE characters
  ADD COLUMN IF NOT EXISTS skill_ranks jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS skill_revision integer NOT NULL DEFAULT 0;

ALTER TABLE characters
  ADD CONSTRAINT characters_skill_revision_range CHECK (skill_revision >= 0 AND skill_revision <= 2047);

-- 老角色因天赋节点改为技能专精，一次性免费返还全部天赋点（不扣金币）并保留已解锁技能 1 级。
UPDATE characters
   SET talent_spec = NULL, talent_investment = '{}'::jsonb, talent_revision = LEAST(1023, talent_revision + 1)
 WHERE talent_investment <> '{}'::jsonb;

UPDATE characters
   SET skill_ranks = '{}'::jsonb, skill_revision = 0;
