-- 六色宝石与品质决定的多个宝石孔：已穿戴装备位分别保存宝石列表。
ALTER TABLE characters
  ADD COLUMN IF NOT EXISTS equipment_gems jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 地面与 PvP 掉落携带完整宝石列表；旧 gem 列继续保存第一颗以兼容旧读取。
ALTER TABLE pvp_drops
  ADD COLUMN IF NOT EXISTS gems jsonb;

-- 放宽旧三色约束以容纳紫水晶、琥珀与青玉。
ALTER TABLE characters DROP CONSTRAINT IF EXISTS characters_weapon_gem_check;
ALTER TABLE characters ADD CONSTRAINT characters_weapon_gem_check
  CHECK (weapon_gem IS NULL OR weapon_gem ~ '^gem_(red|green|blue|purple|amber|cyan)_[123]$');
ALTER TABLE pvp_drops DROP CONSTRAINT IF EXISTS pvp_drops_gem_check;
ALTER TABLE pvp_drops ADD CONSTRAINT pvp_drops_gem_check
  CHECK (gem IS NULL OR gem ~ '^gem_(red|green|blue|purple|amber|cyan)_[123]$');
