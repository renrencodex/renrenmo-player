# 北二桥物资争夺

## 定位

北二桥的开放世界物资争夺事件：击败遗迹守卫解锁物资箱，取货后背负物资、在双方阵营间争夺或接力，最后送回本阵营战团导师领取奖励。物资是持久化的“遗迹物资”，断线和重启按存档恢复。

## 现行规则

| 环节 | 地点与条件 | 效果 |
| --- | --- | --- |
| 取货 | 15–30 级，北二桥物资箱旁站定 8 秒 | 初始库存 2 份；击败 18 级北二桥遗迹守卫后开放。守卫使用骷髅幽魂造型，击败只解锁库存 |
| 补给 | 每 5 分钟补 1 份，上限 2 份 | 从空库补入时守卫重新出现；库存未满时冒险日志在补给前 30 秒提示 |
| 护送 | 一人一份，护送队友不限等级 | 携带者背上出现物资包；移速、跳跃和翻滚水平距离降低 15%，仍可战斗、用药。双方小地图每 2 秒更新携带者所在格中心（格边长 8 米，东/南边缘不足 8 米取实际中心）；图外用箭头指向运输方向 |
| 争夺 | 放下、被怪物击倒或 PvP 倒地后物资留在脚边 | 双方 15 级以上玩家均可点地上箱子或「拾取地面物资」，站定 3 秒完成；受伤、移动或物资被他人拾取中断读条；每次落地都要重新读满 3 秒。首次取货和跨阵营夺取时全服广播取得者阵营、名字和地点 |
| 时限 | 从首次取货起 10 分钟 | 接力、反复易手沿用同一截止时间；携带者断线后至少留场 15 秒可重连接回，超时在离开处落地；服务重启把未过期的随身物资放回最后保存的位置 |
| 交付 | 本阵营战团导师处，脱战至少 15 秒，站定 3 秒 | 交付者获得 60 金币、10 功勋和 4 护运积分，有效护送者各得 2 护运积分；少校前分别另得最多 4、2 军功，每人每份只结算一次 |

- 搬运需要 15 级；护送不限等级，护运积分各军衔均可获得。物资与奖励记录随角色事务落库，负重/携带状态不写进移动快照字段，只通过状态同步。
- 冒险日志支持点击「前往北二桥」「回村交付」自动寻路；途中点「取消」停在原地；到达箱子、落地物资或本村导师旁后，等服务器确认站位再开放按钮。
- 携带物资时游侠隐藏箭袋（视觉表现），交付或失去后恢复；相关模型/动作见[素材库与跨仓同步](../../overview/materials-pipeline.md)。

## 代码入口

- 共享：`packages/shared/src/relics.ts`（物资规则/时限/奖励）、`worldLayout.ts`、`progress` 常量、`quests.ts`（日志与导航）。
- 服务端：`packages/server/src/relicTransport.ts`、`relicStore.ts`（持久化与事务）、`worldInteractions.ts`、`world.ts`、`characters.ts`。
- 客户端：`packages/client/src/relicView.ts`、`interactionView.ts`、`questView.ts`、`questNavigation.ts`、`minimap.ts`/`worldMap.ts`（携带者标记）、`hud.ts`。
- 数据库：`pvp_drops`/遗迹物资相关表与迁移（世界键 `relicWorldKey` 见 `relicStore.ts`；早期迁移 026/027/035 保持物资世界键兼容）。

## 协议与数据

- 通过普通场景交互消息（`interact` / `campAction` 规则同[营地与场景交互](camps-chests-and-interactions.md)）提交取货、地面拾取与交付；服务器复核等级、距离、视线、站定、脱战、读条与占用。
- 物资状态通过可靠状态消息与 `enter` 同步给视野内玩家；小地图携带者位置由服务器按格心下发或按已同步实体计算，不增加快照字段。
- 奖励（金币、功勋、护运积分、军功）随角色背包/军功记录在同一事务确认后发布；迁移与存档回退按[协议、快照与存档](../../overview/protocol-and-persistence.md)和[部署与线上运维](../../overview/deployment-and-operations.md)执行。

## 测试与验收

- 共享：`packages/shared/test/relics.test.ts`（以及 `quests.test.ts` 相关）。
- 服务端：`relicPersistence.test.ts`、`relicTransport.test.ts`、`interactions.test.ts`、`military.test.ts`（护送/军功计分）、迁移测试。
- 客户端：`relicView.test.ts`、`questNavigation.test.ts`、`questWeekly.test.ts`、`minimap.test.ts`（标记）。
- 画面与交互需在开发服或单测世界中实际走完取货/放弃/倒地/重新拾取/交付流程；临时产物放 `test/`。

## 关联文档

- [世界地图](world-map.md)
- [主线与委托](../quests/story-and-quests.md)
- [军衔与军功](../social/military-ranks.md)
- [营地、宝箱与场景交互](camps-chests-and-interactions.md)
