-- 玩家自建营建：主世界建筑蓝图与清树石记录。蓝图以紧凑 JSONB 保存，室内布置随 blueprint 一起保存。
CREATE TABLE IF NOT EXISTS world_buildings (
  id          uuid PRIMARY KEY,
  map_seed    bigint NOT NULL,
  character_id integer NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  origin_x    integer NOT NULL,
  origin_z    integer NOT NULL,
  blueprint   jsonb NOT NULL,
  revision    integer NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS world_buildings_seed_idx ON world_buildings (map_seed);
CREATE INDEX IF NOT EXISTS world_buildings_character_idx ON world_buildings (character_id);

-- 已清除的普通树石格；只增不删，主世界共享。
CREATE TABLE IF NOT EXISTS world_cleared_nature (
  map_seed    bigint NOT NULL,
  x           integer NOT NULL CHECK (x >= 0 AND x < 2048),
  z           integer NOT NULL CHECK (z >= 0 AND z < 2048),
  cleared_by  integer REFERENCES characters(id) ON DELETE SET NULL,
  cleared_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (map_seed, x, z)
);
