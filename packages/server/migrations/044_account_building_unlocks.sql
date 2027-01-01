-- 账号级营建图纸解锁：使用图纸后永久保留，对账号下角色生效；基础套不写入。
CREATE TABLE IF NOT EXISTS account_building_unlocks (
  account_id   integer NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  blueprint_id text NOT NULL,
  unlocked_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, blueprint_id)
);
