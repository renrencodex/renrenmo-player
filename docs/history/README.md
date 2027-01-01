# 历史归档

本目录保存已经归档的设计方案、旧验收记录、旧更新速览和对应截图。它们只用于追溯当时的决策与数据，**不代表当前版本规则**。

- 现行功能规则见 `docs/features/`，整体说明见 `docs/overview/`，玩家数值参考见 `docs/reference/`。
- 版本更新的面向玩家记录仍在 [`docs/RELEASE_NOTES.md`](../RELEASE_NOTES.md)（路径固定，客户端构建、字体、部署和测试直接读取它）。
- 从 `docs/` 根目录迁入的历史文档已保留原内容并修正相对链接。

## plans/

历史方案、旧规格、旧验收入口：

| 文件 | 原主题 | 现行替代文档 |
| --- | --- | --- |
| [`BALANCE_OVERVIEW.md`](plans/BALANCE_OVERVIEW.md) | v0.17.0 全量数值快照 | [玩家图鉴](../reference/player-catalog.md)、[成长测算](../reference/growth-balance.md) |
| [`BLACKSMITH_ENHANCEMENT_PLAN.md`](plans/BLACKSMITH_ENHANCEMENT_PLAN.md) | 铁匠改为 +10 强化 | [铁匠强化与宝石](../features/progression/enhancement-and-gems.md) |
| [`EQUIPMENT_SETS_PLAN.md`](plans/EQUIPMENT_SETS_PLAN.md) / [`EQUIPMENT_SETS_ACCEPTANCE.md`](plans/EQUIPMENT_SETS_ACCEPTANCE.md) / [`EQUIPMENT_SETS_INTEGRATION.md`](plans/EQUIPMENT_SETS_INTEGRATION.md) | 早期阶级套装设计与 PR 验收 | [装备、套装与九部位](../features/progression/equipment-and-sets.md)、[军衔套装](../features/progression/military-sets.md) |
| [`EQUIPMENT_REWORK_PLAN.md`](plans/EQUIPMENT_REWORK_PLAN.md) | 装备系统全面升级（随机词条/符文/宝石/强化/套装/传奇觉醒，施工中） | 完成后迁入 `docs/features/progression/` |
| [`MAGE_EQUIPMENT_SETS_PLAN.md`](plans/MAGE_EQUIPMENT_SETS_PLAN.md) | 法师阶级套装 | [装备、套装与九部位](../features/progression/equipment-and-sets.md) |
| [`MAGE_WEAPONS_PLAN.md`](plans/MAGE_WEAPONS_PLAN.md) | 法师/游侠远程武器历史设计与验收 | [武器与枪械法杖](../features/progression/weapons-and-firearms.md) |
| [`MONSTER_REWORK_PLAN.md`](plans/MONSTER_REWORK_PLAN.md) | 怪物全面重做方案（v1.63 已实现） | [怪物系统](../features/combat/monsters.md) |
| [`PLAYER_BUILDING_PLAN.md`](plans/PLAYER_BUILDING_PLAN.md) | 玩家自建建筑阶段 0 规则与离线原型记录 | [玩家营建](../features/world/player-buildings.md) |
| [`THREAT_SYSTEM_PLAN.md`](plans/THREAT_SYSTEM_PLAN.md) | 仇恨与承伤旧说明 | [仇恨、贡献与掉落分配](../features/combat/threat-and-loot.md) |
| [`LOOT_DISTRIBUTION_PLAN.md`](plans/LOOT_DISTRIBUTION_PLAN.md) | 掉落归属规格 | [仇恨、贡献与掉落分配](../features/combat/threat-and-loot.md) |
| [`WEEKLY_BOUNTY_PLAN.md`](plans/WEEKLY_BOUNTY_PLAN.md) | 每周悬赏方案 | [每周悬赏](../features/quests/weekly-bounty.md) |
| [`WORLD_PERFORMANCE_PLAN.md`](plans/WORLD_PERFORMANCE_PLAN.md) | 单世界性能整改计划 | [单世界性能](../overview/performance.md) |
| [`SET_BONUS.md`](plans/SET_BONUS.md) | 早期套装候选 | [装备、套装与九部位](../features/progression/equipment-and-sets.md) |
| [`STORY_PLAN.md`](plans/STORY_PLAN.md) | 剧情开发记录 | [主线与委托](../features/quests/story-and-quests.md) |
| [`PULL_REQUESTS.md`](plans/PULL_REQUESTS.md) | 原仓库 PR 迁移记录 | —（历史记录） |
| [`UPDATES_1.8.0-1.11.0.md`](updates/UPDATES_1.8.0-1.11.0.md)、[`UPDATES_1.14.0-1.16.0.md`](updates/UPDATES_1.14.0-1.16.0.md)、[`UPDATES_1.42.0-1.47.0.md`](updates/UPDATES_1.42.0-1.47.0.md) | 阶段性玩家更新速览 | [`RELEASE_NOTES.md`](../RELEASE_NOTES.md) |

## acceptance/

历史验收截图、数据和专项记录已整体迁入 [`acceptance/`](acceptance/)，包括：

- `iron-isle/`、`compact-valley/`、`river-valley/`、`parchment/`、`map-resources/`：地图与布局验收
- `nature/`：林场、昼夜与自然场景验收
- `military-sets/`、`equipment-sets/`、`typography/`：装备与界面验收
- `threat-v0.26.0.md`、`snapshot-cache-2026-12-21.csv`、`world-performance-2026-12-20.csv`：战斗与性能记录

> 历史文档中的旧数值、旧协议版本和旧路径描述仅作记录；需要当前行为时请以 `docs/features/` 和代码为准。
