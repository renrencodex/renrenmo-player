-- 装备强化失败累计的祝福值，与 equipment 平行保存。
ALTER TABLE characters
  ADD COLUMN IF NOT EXISTS equipment_blessing jsonb NOT NULL DEFAULT '{}'::jsonb;

-- PvP/地面掉落同样携带祝福值，避免丢弃或战败时丢失。
ALTER TABLE pvp_drops
  ADD COLUMN IF NOT EXISTS blessing int NOT NULL DEFAULT 0;
