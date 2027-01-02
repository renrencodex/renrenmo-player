-- 春节活动当期驱年榜：按农历年保存每位角色的最高贡献，供初火台榜牌与活动面板展示。
CREATE TABLE IF NOT EXISTS spring_leaderboard (
  year         integer NOT NULL,
  character_id integer NOT NULL,
  name         text NOT NULL,
  score        integer NOT NULL CHECK (score >= 0),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (year, character_id)
);
