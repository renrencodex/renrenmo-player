# 自动战斗、自动拾取与导航

## 定位

覆盖客户端的便利性自动化：空闲自动索敌、手动攻击续报/空挥、Tab 最近目标、自动拾取、冒险日志寻路、长途导航与自动休息。所有自动化只发普通客户端意图，伤害、拾取、路径和回复仍由服务器判定。

## 现行规则

### 自动攻击与手动攻击

- **空闲自动索敌**（`autoAttack.ts`）：站定且无手动选中目标时，每 200ms 扫描射程内最近、无遮挡、位于安全区外的怪物，通过普通 `target` 提交意图。射程使用 `attackProfile.range` 并计入怪物战斗半径；不自动选择玩家。目标超距、死亡或隔墙时取消；左键锁定的目标允许暂时超距/隔墙，条件满足时再出手。
- **阻止新索敌的状态**：手动移动与选敌保留 1 秒保护期；任务导航、剧情窗口、交互请求/读条、休息与打造优先；普通背包与聊天不阻止；后台页面不启动新目标。界面开关 `autoAttack` 保存在本机，兼容旧 `autoRetaliate` 偏好；服务器保留 `retaliationHint` 供旧客户端，新客户端忽略。空闲开关只控制空闲索敌，不控制手动攻击或绑定技能。
- **切换与暗号**：目标序号仍按原规则递增；实体重连时服务端重新对齐。同一实体重连后不沿用旧序号。
- **手动攻击续报**：WASD 模式右键/鼠标绑定技能/左键普攻等不同入口按[操作文档](controls-and-camera.md)发 `target`（是否带 `manual`）与 `attack.pressed`。按住每 500ms 续报一次，松开对应键或服务器 1200ms 未收到续报即停止手动出手；首次按下可立即尝试出手。取消目标时两种走位模式都停止旧按键续报，防止空挥。对自动普攻目标发起读条时也要停止续报，重新按下普攻才打断读条；WASD 接管和停步重发目标保留原 `manual` 标记。
- **Tab 最近目标**：运行时 Tab（含 Shift+Tab）只在视野内存活且可交战的怪物/敌方玩家中，按到战斗半径的距离选最近者，同距按实体编号；未选目标时锁定，已有目标时取消锁定并停止追击器发起的移动，每按一次交替，始终阻止焦点跳转。主动取消后暂停空闲自动索敌，直到再次明确选敌或重新启用自动攻击；面板打开、本人倒地或后台时只阻止焦点跳转。没有可用目标保持原状态。
- **左键空挥/空射**：电脑跑动中左键普攻点空地且无目标时，`AutoAttack.nearestMonster` 按实际射程、战斗半径、视线、安全区和返家拒绝记录选最近怪物；先发 `target.manual` 再发 `attack.pressed`，保留移动路线，松开停止手动攻击并保留锁定，不启动追击。仍无目标时左键可提交归一化 `attack.direction` 播放空挥/空射（手枪安全区外空射消耗弹药但不造成伤害）；此主动选敌不受空闲开关与扫描间隔限制，不选择玩家、不改绑定技能/右键/触摸行为。
- **手机横屏普攻键**：按下接管为手动攻击，松开停止续报并保留目标；无目标时复用 `AutoAttack.nearestMonster`，找不到目标时不空射、不启动追击。

### 自动拾取

- `autoPickup.ts` 在本机开关 `autoPickup`（默认开启）下，选择附近 12 米内当前有资格拾取的最近掉落物（服务器 `DropInfo` 下发归属与公开时间），只在无目标、未移动/读条/交互、附近 8 米内无存活怪物、且面板空闲时，通过普通 `moveTo` 走过去；拾取行为仍由服务端判定。
- 关闭开关或目标离开视野时，只收回自己发起的自动路线，不影响玩家手动路线。

### 任务导航与自动休息

- **冒险日志导航**：点击主线、委托、每周悬赏里的怪物名，客户端从 `welcome` 的静态刷新点中选择最近且满足等级的刷新点寻路；视野内该怪物也作为候选；自己移动或点地面取消，到达给出提示。世界地图点选单个存活的怪物图标也走同一套普通移动寻路（`navigatePoint`），关闭地图后前往该坐标并用冒险日志提示进度；点汇总图标只放大地图。剧情/任务详情见[主线与委托](../quests/story-and-quests.md)。
- **长途导航**：`questNavigation.ts` 沿可走路线分段，`longRoute.ts` 按地图缓存路网；直连后仍不连通的相邻节点才尝试局部寻路（每次最多 512 格）；绕障拐点双向保留且不占起终点附近候选名额；自动续行不能触发手动导航取消；移动失败要清除待访问地点并显示原因，不逐帧重发。不能提高服务器单次移动上限。
- **自动休息**：见[战斗规则](../combat/combat-rules.md)与[营地、宝箱与场景交互](../world/camps-chests-and-interactions.md#休息)：归桥城安全区内脱战满 6 秒且未满血会自动坐下；移动、受伤、回满结束。

## 代码入口

- 共享：`packages/shared/src/movement.ts`、`pathfinding.ts`、`loot.ts`、`items.ts`、`threat.ts`、`classes.ts`。
- 服务端：`packages/server/src/world.ts`（`playerAttack`、拾取资格、停步/目标序列）、`combat`、`drops.ts`、`visibilityManager.ts`、`compute.ts`。
- 客户端：`packages/client/src/autoAttack.ts`、`autoPickup.ts`、`targeting.ts`、`mouseSkills.ts`、`actionBindings.ts`、`questNavigation.ts`、`longRoute.ts`、`questView.ts`、`worldMap.ts`、`monsterMapMarkers.ts`、`hud.ts`。
- 文档/测试入口：`controls-and-camera.md`、`combat-rules.md`、`drops` 相关。

## 协议与数据

- 只使用现有消息：`target`、`attack.pressed` / `attack.direction`、`moveTo`、`attackMiss`；地图找怪使用 `mapMonsters` 开关只读取服务端怪物标记，导航仍通过普通 `moveTo`；不新增“自动”消息，也不允许客户端上报命中/拾取结果。
- 自动拾取资格来自 `DropInfo.pickupPriority` / `partyPublicAt` 与服务器 `drops.ts` 小格子索引；客户端只决定“走过去”，不决定掉落归属。
- 开关存入本机设置（`autoAttack` / `autoPickup`），不写角色存档；普通移动与停步的序号规则见[移动、寻路与停步](movement-and-pathing.md)。

## 测试与验收

- 客户端：`autoAttack.test.ts`、`autoPickup.test.ts`、`targeting.test.ts`、`mouseSkills.test.ts`、`questNavigation.test.ts`、`questLayout.test.ts`、`questWeekly.test.ts`、`gestures.test.ts`、`keyboardMovement.test.ts`、`localPlayer.test.ts`。
- 服务端：`world.test.ts`、`combat.test.ts`、`drops` 相关（如 `dropGrid.test.ts`）、`loot.test.ts`、`threat.test.ts`、`monsterSpawns.test.ts`。
- 空闲自动攻击/拾取、Tab 切换和触屏普攻的浏览器检查见 `packages/client/test/autoAttack.test.ts`、`touchControls.test.ts`、`hudLayout.test.ts`（需 Chromium）。

## 关联文档

- [操作、触屏与镜头](controls-and-camera.md)
- [移动、寻路与停步](movement-and-pathing.md)
- [战斗规则](../combat/combat-rules.md)
- [仇恨、贡献与掉落分配](../combat/threat-and-loot.md)
- [主线与委托](../quests/story-and-quests.md)
