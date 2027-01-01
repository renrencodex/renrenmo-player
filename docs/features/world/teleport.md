# 传送阵

## 定位

提供归桥城与地图多处传送阵之间的付费传送：客户端先选目的地并报价，站定后确认；服务端完成全部校验、扣费与落点后下发 `teleported`。规则、费用和文案集中在 `packages/shared/src/teleport.ts`。

## 现行规则

- **常量与费用**：规则集中在 `TELEPORT_ITEM`（`teleport_sigil` 传送符石）、`TELEPORT_SIGIL_COST`、`TELEPORT_BASE_GOLD`、`TELEPORT_GOLD_PER_100_M`、`TELEPORT_MAX_GOLD`（距离部分）、`TELEPORT_QUEST_GOLD`、`TELEPORT_QUEST_MAX_POINTS`、`TELEPORT_QUEST_RADIUS`、`TELEPORT_COOLDOWN_MS`、`TeleportError` / `TELEPORT_ERRORS`、`teleportQuestPoints`、`teleportCost(map, from, to, quests)`、`portals`、`portalById`。
- **报价**：只依赖 `storyChapter` 与 `storyClues`，客户端 `QuestSnapshot` 与服务端 `QuestState` 直接传入。目的地 45 米内：当前章节尚未调查的线索点算 2 点，地图调查点各 1 点，合计封顶 3 点，每点 8 金；已调查线索不计价。总价 = 距离价 + 任务点价，另固定消耗 1 枚传送符石。
- **传送阵位置**：`worldObjects.ts` 的 `placePortals` 只在标准地图放置 9 座传送阵（城心初火台、北三桥、旧栈道、石匠小屋、松影林、晨渡遗境、东境哨站、南三桥、西境哨站），不占阻挡格、不写宝箱存档键；阵体约 6 米宽，离营火/宝箱/调查点至少 5 米，彼此至少 24 米。挪点须递增 `MAP_LAYOUT_VERSION`，不能顺带改 `CHEST_LAYOUT_VERSION`。
- **使用流程**：
  1. 点击阵体，`hud.openTeleport` 打开世界地图并进入传送模式（`data-mode="teleport"`，隐藏资源筛选与图例，只画其他传送阵，脚下阵标「所在」）。
  2. 点任意其他传送阵预览距离、任务点与总价，客户端必须调用同一个 `teleportCost`，不能另写公式。
  3. `interactionView.ts` 负责阵体交互与确认；确认按钮须等本次选择后本人站定的快照才可点，点击时再校一次距离、金币与符石。
- **服务端唯一入口 `World.teleport`**：`acceptTeleport` 按连接拒绝重复 `requestId`，依次校验：倒地、写库中、位移/读条/寻路/交互/单挑等忙状态、冷却、脱战（`REGEN_DELAY_MS`）、站在阵内、目的地、是否同阵、金币与符石；全部通过才扣费，并 `stopPlayer`、取消交互/圣物/换弹、清仇恨、离阵重新进入视野、设置 `teleportReadyAt`，最后在 `commitInventory` 确认后发送 `teleported`（含请求号）。失败只发 `teleportError` 且不扣费。`World.tick` 不能等待 I/O。
- **客户端表现**：`teleported` 只在请求号匹配时关闭面板并结束等待；`game.ts` 按消息坐标 `local.place`，**不本地预测**。断线不重发，关地图不解除等待。
- **阵体模型**：专用 `models/portal.glb` 由 `tools/models/build-portal.mjs` 程序化生成（磨损石板圆台、暖金刻纹内盘、八座风化立石、苔痕碎石，约 4.8k 三角形），石材色调取村屋墙面，压入地面一截并与苔草相接，不能做悬空平盘或青蓝法阵；`loadPortals` 克隆后用 `Idle` 循环推进符文盘回转与微光呼吸，不能常驻阶段播放。改造型只改脚本重生成，不手改 GLB；传送阵与矿晶不共用晶石模型。

## 代码入口

- 共享：`packages/shared/src/teleport.ts`、`worldObjects.ts`、`protocol.ts`。
- 服务端：`packages/server/src/world.ts`（`teleport`、`acceptTeleport`、`teleportReadyAt`、视野重新进入）、`characterStore`/事务提交、`messageDispatcher.ts`。
- 客户端：`packages/client/src/worldMap.ts`（传送模式与世界地图）、`interactionView.ts`（阵体模型与确认）、`hud.ts`（`openTeleport`）、`game.ts`、`net.ts`。
- 资源/工具：`tools/models/build-portal.mjs`、`packages/client/public/models/portal.glb`。

## 协议与数据

- 客户端消息 `teleport`（目的地/请求号等，`decodeClientMsg` 校验）；服务端消息 `teleported`、`teleportError`。使用连接内递增正安全整数 `requestId`，跨确认不自动重发。
- 费用扣减落在背包事务中（金币、符石、背包副本），确认后发布 `inv`；传送不改变角色存档坐标以外的字段，落点通过 `teleported` 下发。
- 传送阵为静态场景物件，不进入 AOI、`enter`/`leave` 或二进制快照；其位置与布局变化随 `MAP_LAYOUT_VERSION` 发布。

## 测试与验收

- 共享：`packages/shared/test` 中传送/世界物件相关（如 `interactions.test.ts`、`map.test.ts`）。
- 服务端与客户端：`teleport` 相关集成/单元测试（如存在；以 `packages/server/test/world.test.ts`、`interactions.test.ts` 与 `packages/client/test/worldMapPanel.test.ts` 为准）；客户端地图与模型见 `worldMapPanel.test.ts`、`interactionPanel.test.ts`、`propAssets.test.ts`。
- 画面与交互回归需实际打开世界地图、选择目的地、站定确认并检查扣费与落点；临时截图放 `test/`。

## 关联文档

- [世界地图](world-map.md)
- [主线与委托](../quests/story-and-quests.md)（任务点报价）
- [商店与玩家市场](../economy/shop-and-market.md)（回城卷对比）
- [素材库与跨仓同步](../../overview/materials-pipeline.md)
