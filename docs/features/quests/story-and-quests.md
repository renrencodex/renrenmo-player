# 主线与委托

## 定位

归桥城战团导师的八章主线（卷一「回声旧世」）、归桥城初火台附近的个人调查点、冒险者告示牌的确定性委托，以及冒险日志、剧情对话与回顾。剧情文本与调查定义在 `packages/shared/src/story.ts`，委托生成与清洗在 `packages/shared/src/quests.ts`，存档在角色 `quests` JSONB 中。

## 主线规则

- **章节与奖励**：共八章，从灰脊狼到远古巨龙。前两章分别要求向导师接令、讨伐 8 只灰脊狼并查看巡逻记录、讨伐 10 只沼泽软泥并检查水样；回导师处交付获得 700 / 950 经验。第三章起依次 300、1,100、1,300、1,500、1,900、2,200 经验（以 `story.ts` 与 `player-catalog` 为准），后六章保持讨伐交付，不再强制调查。两阵营各有不同对白与归桥城初火台附近的个人调查点；讨伐与调查先后不限。
- **接取与交付**：`storyAccept`、`storyInspect`、`storyClaim` 都带预期章节；服务端检查本人阵营、站定、距离、视线与当前进度。调查点不阻挡、不进背包，点击仍走普通 `moveTo`；第一章在导师处接令，剧情对话支持鼠标/触摸/键盘，不暂停世界；现场对话在移动、受击、倒地或离开范围时关闭。回顾不产生奖励。
- **老档兼容**：`readQuestState` 兼容旧档并保留原有待领奖资格，不把新档再次当旧档补齐线索；旧奖励单次升级，保留已接任务奖励，未接槽位递增版本。章节与经验一并保存到已有 `quests`/`xp`，不新增迁移。
- **第五章提示**：找不到游荡幽魂时可打开「冒险日志」的「剧情回顾」查看对应阵营路线，或查[玩家图鉴](../../reference/player-catalog.md#野外怪物)。

## 冒险者告示牌（委托）

- 固定提供 **5 份确定性委托**：2 份讨伐、2 份巡查、1 份补给；最多同时接受 3 份，**没有每日重置**。
- **奖励**：按生成等级所需经验的百分比计算：讨伐 1.5%–2.5%、巡查 0.6%–1.4%、补给 0.2%–0.8%；已接旧任务按原奖励交付。委托经验按所需经验乘以百分比四舍五入且最低 1 点（`contractXp`）；野外怪物经验的千分位余量保存在 `quests.xpRemainder`。改成长相关规则同步 `docs/reference/growth-balance.md` 并运行 `pnpm balance`。
- **去重与冻结**：新委托的讨伐目标与巡查地点组合分别去重，领取时也由服务器校验；升级、刷新其他栏位和重新登录不会改变已接任务；旧档已领取的重复委托保留目标/进度/奖励，完成或放弃后再消除重复。当前进度、栏位版本与备用目标选择沿用任务存档保存。`readQuestState` 对旧档单次升级，保留已接任务奖励并递增未接槽位版本。
- 委托类型：讨伐（击杀指定怪物）、巡查（到达/调查地点）、补给（提交指定物品）等由 `shared/src/quests.ts` 定义；完成/交付在冒险日志或任务面板操作，奖励与背包/经验在同一事务确认。

## 冒险日志、对话与导航

- 冒险日志显示当前章节、讨伐与调查进度、已接委托、每周悬赏、导师与调查点导航、已发现线索与剧情回顾。主线/委托/悬赏里的怪物名可点击，客户端从 `welcome` 的静态刷新点中选择最近且满足等级的刷新点自动寻路；视野内该怪物也作为候选；自己移动或点地面取消，到达给出提示。长途导航沿可走路线分段（见[自动战斗、自动拾取与导航](../characters/automation-and-navigation.md)）。
- 日志点击标题栏可收起/展开并保存到当前浏览器；触屏默认收起为章节摘要条，点开为右侧浮层，点外部收起；手机横屏「与导师交谈」「剧情回顾」并排、文字单行，任务多时可上下滑。
- 剧情文本和调查定义不得在客户端硬编码；新增剧情点不阻塞、不进快照，只随地图/布局版本发布；改地图不影响宝箱布局版本（见[协议、快照与存档](../../overview/protocol-and-persistence.md)）。

## 代码入口

- 共享：`packages/shared/src/story.ts`、`quests.ts`、`weekly.ts`（周悬赏装配）、`worldLayout.ts`、`worldObjects.ts`。
- 服务端：`packages/server/src/world.ts`、`index.ts`（`story*` 消息、任务进度与交付）、`characters.ts`、`worldInteractions.ts`（调查点）、`quests` 事务与 `transferLoot`。
- 客户端：`storyDialog.ts`、`questView.ts`、`questLayout.ts`、`questNavigation.ts`、`longRoute.ts`、`hud.ts`、`worldMap.ts`/`minimap.ts`（任务标记）、`events`/`input` 相关。
- 数据：`quests` JSONB 字段、`xp`、`xpRemainder`、`weekly`/`daily`/`meta`/`newyear`（见[每日任务与元旦活动](daily-and-newyear.md)、[每周悬赏](weekly-bounty.md)）。

## 协议与数据

- 客户端消息 `storyAccept`、`storyInspect`、`storyClaim`（带预期章节）；服务端通过 `quests` 快照/消息同步任务状态与日志内容，`systemNotice` 等提示见[聊天](../social/chat.md)。
- 进度与奖励随角色存档确认：交任务先扣物品/校验容量，再在同一笔事务写入经验、金币、物品与任务字段，确认后才发布；`quests.xpRemainder` 与经验一起升级。
- 调查点/剧情点位置由共享 `worldObjects.ts`/`story.ts` 生成，不占宝箱键；地图布局变化时递增 `MAP_LAYOUT_VERSION`。

## 测试与验收

- 共享：`story.test.ts`、`quests.test.ts`、`weekly.test.ts`、`interactions.test.ts`。
- 服务端：`story.test.ts`、`weekly.test.ts`、`world.test.ts`、`interactions.test.ts`、`story` 相关迁移/兼容测试。
- 客户端：`storyDialog.test.ts`、`questView`/`questLayout.test.ts`、`questNavigation.test.ts`、`questWeekly.test.ts`、`npcApproach.test.ts`、`hudLayout.test.ts`。
- 改剧情文本或调查点后按[字体](../../features/interface/typography.md)跑 `pnpm fonts:check`，并检查桌面与手机横竖屏日志/对话布局。

## 关联文档

- [玩家图鉴](../../reference/player-catalog.md)
- [主线设定](../../reference/story-setting.md)、[故事全文](../../reference/rift-embers.md)
- [每周悬赏](weekly-bounty.md)、[每日任务与元旦活动](daily-and-newyear.md)
- [北二桥物资争夺](../world/north-bridge-relics.md)、[传送阵](../world/teleport.md)
- [自动战斗、自动拾取与导航](../characters/automation-and-navigation.md)
