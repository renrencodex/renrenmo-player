-- 铁匠付费额外开启的符文孔数（相对装备初始孔数），与 equipment 平行保存。
ALTER TABLE characters
  ADD COLUMN IF NOT EXISTS equipment_sockets jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 丢弃或 PvP 掉落的装备保留已开孔数。
ALTER TABLE pvp_drops
  ADD COLUMN IF NOT EXISTS sockets int NOT NULL DEFAULT 0;
