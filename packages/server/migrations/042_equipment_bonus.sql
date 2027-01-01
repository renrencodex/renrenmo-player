-- 装备随机特殊属性（与 equipment / equipment_affixes 平行保存）。
ALTER TABLE characters
  ADD COLUMN IF NOT EXISTS equipment_bonus jsonb NOT NULL DEFAULT '{}'::jsonb;

-- PvP 掉落也需要携带随机词条；旧记录默认空数组/空值。
ALTER TABLE pvp_drops
  ADD COLUMN IF NOT EXISTS bonus jsonb;
