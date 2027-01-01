-- 巨龙传奇觉醒阶数（0–3），与 equipment 平行保存。
ALTER TABLE characters
  ADD COLUMN IF NOT EXISTS equipment_awaken jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 地面/PvP 掉落保留已觉醒阶数。
ALTER TABLE pvp_drops
  ADD COLUMN IF NOT EXISTS awaken int NOT NULL DEFAULT 0;
