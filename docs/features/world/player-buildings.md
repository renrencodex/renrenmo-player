# 玩家营建

## 定位与状态

主世界野外允许玩家用商店购买的建材逐块搭建自己的建筑：1 米网格、最多 12×12 米占地与 8 米高，逐块扣料、拆除返还一半材料，普通树石可清理后让出地块。建筑外墙参与动态寻路与战斗视线，门后另有独立的 3D 屋内布置界面。

当前已接入的是**阶段 1 主世界营建核心**：建材购买、野外建造与拆除、清树石、动态阻挡覆盖层（含寻路 worker）、数据库持久化与区块同步、门后 3D 家具布置。以下内容仍是后续阶段规划，当前版本尚未提供：

- 活动限定「余烬大屋」图纸的账号解锁与物品化交易；服务端目前只允许基础套件部件（`blueprint === 'base'`）。
- 建筑产权登记、整栋买卖、系统出租与访客权限；目前仅屋主本人（同一角色）可以操作自己的建筑，室内界面也只有屋主能打开。
- 公开参观视图、周维护费、闲置变无主废墟、每 64 米区块的动态可建面积扣除（当前限额按整块 64×64 米计算）。
- 建筑耐久、攻城消耗品、倒塌、修复与倒塌后的邮件返还；共享规则已预留 70% 倒塌阈值，但尚未接入运行玩法。
- 个人家园副本、功能槽、家园仓库、制作台与回城点。

本功能没有修改任何字体或字库文件；新增界面文案只使用现有字库覆盖字符。

## 现行规则

### 网格、尺寸与占位

- 水平与垂直均为 1 米网格，单栋本地网格为 12×12，最高 8 层，最多 600 个体块，最多 2 层室内布置，家具总数最多 120 件。
- 建筑外框按**实际体块**的最小矩形自动计算，不预留 12×12 最大外框；两栋建筑各自外扩 2 米缓冲带后不得重叠，因此边扩建边调整外框不会误占整块地。
- 每 64×64 米区块最多 3 栋，建筑占地（按与区块相交的实际矩形面积）不得超过该区块可建面积的 25%。当前未传入专门的可建面积函数时按整块 4096 平方米计算。
- 新建筑的 `origin` 固定在第一个体块的最小角；之后只能在本地 0..11 坐标内扩建，不能向负方向扩展或整体平移。
- 体块可悬挑、悬空，也可放在第二层以上；只有与地面玩家身高范围（y < 2 米）相交的体块参与地面阻挡。

### 建材与费用

商店常售 7 种建材，均为 99 堆叠、只收金币购买：

| 物品 | 建材 ID | 商店买价（金币/个） | 用途 |
| --- | --- | ---: | --- |
| 木板 | `mat_plank` | 3 | 木构主体、地板、屋顶、门等 |
| 灰泥 | `mat_plaster` | 3 | 灰泥墙板、基础方块、层板、采光板 |
| 石料 | `mat_stone` | 4 | 石墙、基础方块、层板、屋顶、门窗 |
| 红石 | `mat_brick` | 5 | 红石墙板、基础方块、地板、排气管 |
| 顶片 | `mat_tile` | 6 | 平屋顶、斜屋顶 |
| 铁件 | `mat_iron` | 10 | 门、栅栏、挂灯的固定附加材料 |
| 玻璃 | `mat_glass` | 8 | 采光板的固定附加材料 |

- 每个体块按部件目录消耗「主材用量 + 固定附加材料」；例如双扇门消耗主材 4 + 铁件 2，采光板消耗主材 2 + 玻璃 2，挂灯消耗铁件 2 + 玻璃 2。基础方块、墙板、立杆、层板、地板、屋顶、门窗、栅栏、排气管、挂灯、招牌等目录与取值见 `packages/shared/src/buildingCatalog.ts`。
- 每次放置先按服务端当前背包校验并扣除材料，拆除单块返还 `floor(用量 × 50%)`（目录用量均为偶数，正好返还一半），要求行囊有足够空间；使用建造面板时实时显示所选体块所需材料与行囊余量，不足标红。
- 室内家具摆放与移除目前不收费，也不退还材料。

### 可建范围与清理树石

- 可建范围排除：地图边界外、归桥城主城区域、道路／桥面／水面／村庄石板地形、固定房屋／城墙／摊位／围挡等不可清除障碍，以及关键交互点保护圈。
- 保护圈来自地图场景物件与剧情/发现点：传送阵 5 米、宝箱 3 米、营火 4 米、铁匠炉 4 米、矿脉 3 米、林场 3 米、初火台 3 米，其余场景物件与剧情/发现点默认 3 米；资源点、林场、矿脉因此不可动工。
- 普通 `tree` 与 `rock` 格属于可清除自然物：未清除时建筑占地会提示需要先清除；清理后对应格从动态覆盖层移除阻挡并永久记录到 `world_cleared_nature`，所有玩家共享。清理普通树产出 1 个木板，清理石块产出 1 个石料，要求行囊有空间。
- 当前清理为即时操作，尚未要求特定工具或采集读条；每个自然物清理一次即整株/整块消失，客户端按 64 米区块重建地貌并保持其余物件的随机外观不变。

### 建造、拆除与屋内布置操作

- 所有操作由服务器判定并在数据库确认后才广播结果；客户端只发送意图。操作者必须存活、非离场/写库等待状态、站定（没有移动、寻路、读条、换弹、采集、决斗或携带/交接物资等），并脱离战斗（最近战斗满 6 秒、最近 PvP 满 15 秒）。
- 放置或拆除体块要求角色到体块矩形最近点不超过 8 米；清理树石要求到该格中心不超过 5 米。新体块不能压住存活的玩家或怪物；任何门正前方 2 格深、与门同宽的通道不能被体块占用或越出地图。
- 只有建筑所有者的角色编号可以加入或移除体块、布置室内；同一账号的其他角色也视为非屋主，返回 `notOwner`。
- 移除最后一块后整栋建筑删除；仍有体块时更新蓝图并递增 `revision`。
- 门后室内布置要求建筑至少有一扇门，且屋主靠近建筑 8 米内。室内按 0/1 两层保存家具，单件家具不能越出 12×12 网格、不能与同层其他家具重叠；可自由摆放或移除，按件发送请求，结果以服务器广播为准。室内不参与主世界碰撞与寻路。
- 客户端右上侧「营建」按钮打开面板，可选择放置、移除、清理三种模式，当前建筑或新建、部件、材料、色调、朝向、层号；选择自己的建筑后点「屋内布置」打开独立 3D 室内界面（摆放／移除、层号、家具、色调、朝向）。面板打开时点击画布只执行营建操作，不触发角色移动或转镜头。

### 移动与视线阻挡

- 只有与玩家身高范围相交的体块才在地面格上产生阻挡；阻挡分「移动」与「视线」两套：
  - 基础方块、墙板、排气管、双扇门：同时阻挡移动与视线。
  - 采光板：阻挡移动，**不阻挡视线**，远程攻击/交互视线可以穿过。
  - 立杆、栅栏：阻挡移动，不阻挡视线。
  - 层板、地板、平屋顶、斜屋顶、挂灯、招牌及所有高过玩家身高的二层/屋顶部分：不阻挡地面移动与视线。
- 动态覆盖层 `BuildingWorld` 不修改静态 `GameMap`；服务端 `World.pathfinder`、怪物寻路与客户端本地预测 `LocalPlayer` 都读取同一套覆盖接口。服务端寻路 worker 接收全量与增量覆盖更新，建筑变化后新寻路请求立即使用最新阻挡；客户端进入世界或跨 64 米区块时请求 `buildingSync`，按区块接收建筑与全部已清除格，并同步更新场景网格和寻路覆盖。

## 代码入口

- 共享规则与目录：`packages/shared/src/buildingCatalog.ts`、`building.ts`、`buildingWorld.ts`、`buildingItems.ts`、`buildingProtocol.ts`、`items.ts`、`shop.ts`、`pathfinding.ts`。
- 服务端：`packages/server/src/world.ts`（`buildingSync`、`buildingPlace`、`buildingRemove`、`buildingInterior`、`buildingClear`、`restoreBuildings` 及动态覆盖同步）、`packages/server/src/buildingStore.ts`（启动读档）、`packages/server/src/pvpLoot.ts`（`kind: 'building'` 事务）、`packages/server/src/index.ts` 与 `scripts/preview.ts`（消息分发）、`packages/server/src/compute.ts` / `workerTask.ts`（寻路 worker 覆盖层）。
- 客户端：`packages/client/src/buildingView.ts`（区块接收、覆盖层与建筑网格）、`buildingMesh.ts`、`buildingInteriorMesh.ts`、`buildingPanel.ts`（营建面板）、`buildingInteriorPanel.ts`（屋内布置）、`buildingSamples.ts` / `buildingPreview.ts`（离线原型）、`game.ts` 与 `localPlayer.ts`（接入消息、预测与场景清理）。
- 数据库迁移：`packages/server/migrations/043_player_buildings.sql`。

## 协议与数据

协议版本为 **61**（v61 新增营建消息，服务器与客户端需同时更新；不改地图布局 21、快照版本 3 与宝箱布局 8）：

- 客户端：
  - `buildingPlace`：`requestId`、可选 `buildingId`（加入已有建筑；省略表示新建）、世界格 `x/y/z`（`x/z` 为体块最小角所在格，`y` 为层号 0..7）、`part`、`material`、`tone`、`rotation`。字段严格校验；新建时 `x/z` 作为建筑原点。
  - `buildingRemove`：`requestId`、`buildingId`、`x/y/z`（格坐标，按该格最上层体块定位）。
  - `buildingInterior`：`requestId`、`buildingId`、`action`（`place`/`remove`）、`floor`（0/1）、本地格 `x/z`（0..11）；`place` 还需 `item`、`rotation`、`tone`，`remove` 不带额外字段。
  - `buildingClear`：`requestId`、世界格 `x/z`。
  - `buildingSync`：`cx/cz`（64 米区块坐标 0..1024）。
- 服务端：
  - `buildingResult`：`requestId`、`ok`，成功带 `buildingId`，失败带 `reason`（`dead`/`busy`/`combat`/`missing`/`notOwner`/`bounds`/`invalid`/`material`/`bagFull`/`conflict`/`range`/`rejected`）与可选中文说明。
  - `buildingChunk`：`cx/cz`、`version`、3×3 范围内 `buildings` 列表与全部 `cleared` 格下标。建筑线格式包含 `id`、`ownerCharacterId`、`originX/originZ`、`revision`、`blueprint`（紧凑二进制编码后 base64，6 字节头 + 每块 4 字节，600 块共 2406 字节）以及可选 `interior`（JSON，按 0/1 层保存家具）。
  - `buildingUpdated`：建筑完整线格式，所有在线玩家收到；室内或外观变化都递增 `revision`。
  - `buildingRemoved`：`id`；`buildingCleared`：`cells`（`{x,z}` 数组）。
- 持久化：`world_buildings` 按 `map_seed` 保存 `id`（UUID）、`character_id`、`origin_x/origin_z`、`blueprint` JSONB（包含体块与室内布置）、`revision` 与时间戳；`world_cleared_nature` 以 `(map_seed, x, z)` 为主键保存已清除树石与清理者。建筑的创建/更新/删除与清理记录和角色背包扣返、结果回执在同一 `writeLootTransfer` 语句中提交（幂等凭据 `pvp_loot_transfers`，更新/删除校验 `expectedRevision`）；失败时不广播成功结果。
- 启动时 `loadWorldBuildings` 读取当前种子全部建筑与清除记录，跳过损坏蓝图；动态覆盖通过 `ComputePool.updateBuildingOverlay` 同步到寻路 worker。客户端进入世界时按 64 米区块流式同步。

## 测试

- 共享规则与协议：`packages/shared/test/building.test.ts`（目录、蓝图与室内校验、阻挡与门通道、组合限额、成本返还、编码、营建与室内协议严格解码）、`packages/shared/test/buildingWorld.test.ts`（禁建区、可清树石、覆盖层与寻路/视线分离）。
- 服务端：`packages/server/test/building.test.ts`（放置/加块/拆除/清空与扣返料、拒绝原因、实体与门通道阻挡、清树石、室内摆放/移除与广播、持久化恢复与区块同步、事务占位符/参数数量、寻路 worker 覆盖）。
- 客户端：`packages/client/test/buildingMesh.test.ts`、`buildingInteriorMesh.test.ts`（建筑与室内网格生成）。
- 画面与触控：已通过无头 Chromium（SwiftShader）在本地预览检查桌面 1280×800、手机 390×844 与 844×390 的营建面板、放置/移除操作、屋内摆放/移除与清树石地貌重建，无控制台错误；手机竖屏营建面板改为底部抽屉，横屏面板固定在右上且不超出视口。临时脚本与截图放仓库根目录 `test/`（已忽略）。
- 同步压测：本地预览 30 个机器人 20 秒（传送到怪物区后自由战斗与拾取），快照未知实体 0、断链快照 0、`skippedTicks` 0，命中 130、击杀 19、拾取 26 堆。
- 素材：七种建材复用现有物品模型与图标（映射见 `equipmentModels.ts`、`ui.ts`），未新增或修改模型、动作、贴图、音频等外部素材，不需要跨仓同步。
- 字体：未替换字体家族、字形或字重范围。已将源码扫描缺字「殊洗淬溅特砂」补入现有思源黑体／宋体 SC 可变字体 game 子集（按 manifest 登记的 Adobe 源字体重建并校验 SHA-256，wght 250–900 与裁剪规则不变，首屏与剧情子集字节未变），同步更新 manifest 与 `unicode-range`；`pnpm fonts:check` 通过。本机缺少 `/root/workspace/renrenmmo-3dview` 图鉴仓库，`pnpm fonts:verify` 与图鉴字体缓存／预览待同步验证。

## 关联文档

- [世界地图](world-map.md)
- [移动、寻路与停步](../characters/movement-and-pathing.md)
- [HUD 与面板](../interface/hud-and-panels.md)
- [协议、快照与存档](../../overview/protocol-and-persistence.md)
- [开发、测试与验收](../../overview/development-and-testing.md)
- [素材库与跨仓同步](../../overview/materials-pipeline.md)
- 历史方案与阶段 0 离线原型记录：[PLAYER_BUILDING_PLAN.md](../../history/plans/PLAYER_BUILDING_PLAN.md)
