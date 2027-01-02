# 协议、快照与存档

## 1. 版本与总原则

| 常量 | 位置 | 当前值 | 何时递增 |
| --- | --- | ---: | --- |
| `GAME_VERSION` | `packages/shared/src/constants.ts` | 1.69.0 | 每次发布新版本（小版本递增） |
| `GAME_PROTOCOL_VERSION` | 同上 | 65 | 客户端/服务端消息或快照编码不兼容时 |
| `SNAPSHOT_VERSION` | 同上 | 3 | 二进制快照结构变化时 |
| `MAP_LAYOUT_VERSION` | 同上 | 21 | 地图生成、障碍、交互点布局变化时 |
| `CHEST_LAYOUT_VERSION` | 同上 | 8 | 宝箱布局变化时；只增加无阻挡剧情点不改它 |

核心原则：

- **服务器权威**：客户端只发意图（移动、选目标、攻击、技能、使用物品、装备、买卖、消息、天赋等），位置、血量、法力、背包、装备、金币、任务与冷却都由服务器计算。`decodeClientMsg`（`packages/shared/src/protocol.ts`）严格校验字段类型和范围，不合法即丢弃。
- **两端共用规则**：数值、寻路、移动、范围技能形状、掉落随机序列等放在 `packages/shared/src/`，服务端和客户端引用同一份 TypeScript 源码。
- **游戏循环不等待 I/O**：`World.tick` 及其调用必须同步，不访问数据库或 Redis。进入世界时在 `server/src/index.ts` 读完会话和存档后的“顶号/入场”段不能插入 `await`。
- **协议更新不改地图版本**：`MAP_LAYOUT_VERSION`、`CHEST_LAYOUT_VERSION`、`GAME_PROTOCOL_VERSION` 各管各的；改协议不得顺带重置宝箱。

## 2. 消息协议

消息类型、编解码全部在 `packages/shared/src/protocol.ts`，入口为 `decodeClientMsg`、`encodeServerMsg` 等；各功能的具体字段由对应共享模块定义并把关：

- 账号/入场：`register`、`login`（HTTP），`join`、`welcome`、`enter`、`leave`、`syncReady`。
- 移动与战斗：`moveTo`、`moveStopped`、`target`、`attack`、`skill`、`cancelCast`、`combatMotion`、`hit`、`heal`、`attackMiss`、`threatState`、`monsterCast`、`monsterZone`、`monsterState`、`monsterTarget`。
- 物品与装备：`inv`、`equip`、`unequip`、`use`、`discard`、`buy`、`sell`、`firearmState`、`reloadPose`、`equipment`、`attributeState`；`inv` 可携带 `equipmentAffixes`、`equipmentBonus`、`equipmentEnhance`、`equipmentBlessing`、`equipmentSockets`、`equipmentGems`、`equipmentAwaken`、`weaponGem` 与 `runes`；装备强化协议含保护模式/祝福值和 `enhanceInherit`；地面掉落 `DropInfo` 携带词条、随机词条、强化、祝福、额外开孔、全部宝石与觉醒；符文/开孔/觉醒/洗练预览/解绑使用 `runeCraft`、`runeMerge`、`runeOpen`、`awakenItem`、`bonusInject`、`bonusReforge`、`bonusReforgePreview`、`bonusResolve`、`dismantleItem`、`unbindStack` 以及 `bonusPreview`、`awakenResult` 等回执。
- 职业与成长：`talentState`、`talentError`、`learnTalent`、`autoLearnTalents`、`resetTalents`、`applySkillPlan`、`ultimate`、`skillLevelState`、`skillLevelError`、`rageState`、`holyState`、`arcaneState`、`ultimateState`、`ultimateError`、`reviveChannel`、`revived`。
- 任务、活动与平台：`quests`、`storyAccept`、`storyInspect`、`storyClaim`、`weekly`、`weeklyRefresh`、`festival`、`mount`、`spring`、`platform`、`market`、`bounty`、`alliance`、`mail` 及对应 `*State` / `*Error` / `*Notice`。v64 新增春节 `spring` 客户端消息（`riddle`、`bless`、`redPacket`、`shop`、`cracker`、`lantern`）与服务端 `springError`、`springEvent`、`springSelf`、`springFx`、`springNotice`；活动进度保存在 `quests` JSON 的 `spring` 字段，不新增数据库迁移，`CharacterInfo` 增加可选 `eventKind` 标识年兽与祟。v65 新增服务端 `springBoard` 驱年榜消息、`springEvent` 的 `nianX`/`nianZ`/`bags`/`su`/`participants`/`scalePct`/`finaleInMs`、`springFx` 的 `bag`/`finale`/`firework` 与 `radius`、`CharacterInfo` 的 `eventVariant`/`back`、`styleState` 的 `back`；客户端 `mount` 支持指定坐骑，`festival` 新增 `selectBack`；新增迁移 `050_spring_leaderboard.sql` 保存当期驱年榜。其中 `market` 的 `sellSystemBatch` 一次提交多格系统回收，服务端在同一事务中校验全部格子，任一格变化或合计金币超限时整批拒绝；单格 `sellSystem` 保留兼容。
- 社交：`chatSend`、`chatMessage`、`chatError`、`systemNotice`，以及组队的 `partyCreate`、`partyInvite`、`partyReply`、`partyState` 等。
- PvP/活动：`duelInvite`、`duelReply`、`duelCancel`、`duelSurrender`、`arena`、`pvpShop`、`pvpState`、`pvpNotice`、`militaryBoard`、`militaryCraft`、`claimMilitary`。
- 采集与场景：`interact`、`campAction`、`smith`、`enhance`、`workPose`、`restPose`、`mines`、`forest`、`teleport`、`teleported`、`teleportError`；`gemAction` 合成/分解宝石。
- 玩家营建：客户端 `buildingPlace`、`buildingRemove`、`buildingInterior`、`buildingClear`、`buildingSync`；服务端 `buildingResult`、`buildingChunk`、`buildingUpdated`、`buildingRemoved`、`buildingCleared`。`buildingChunk` 按 64 米区块下发 3×3 内建筑与已清除树石格，蓝图用紧凑二进制编码 base64，室内家具以 JSON 单独随建筑线格式保存。v62 在 `welcome` 中可选下发账号已解锁图纸，并在解锁后发送 `buildingUnlocks`；`useError` 增加图纸已解锁／账号无效原因。详细字段与事务见[玩家营建](../features/world/player-buildings.md)。
- 地图信息：客户端 `mapMonsters`（带 `open` 布尔值，打开/关闭地图时各发一次），服务端 `mapMonsters`（`now` 与紧凑怪物标记数组；打开期间每 2 秒推送，关闭即停）。标记只包含常驻存活怪物和死亡稀有/梗怪的 `respawnAt`，不包含分身、猎手、涌动怪与首领。

> 新增消息时：先在 `protocol.ts` 定义类型与严格的解码校验，再在服务端 `index.ts` 分发到 `World` 或对应服务，客户端通过 `net.ts` 接收并更新状态；同步更新本页总表与对应功能文档。

## 3. 快照与同步

- 服务器按 **20 Hz** 推进世界（每步 50ms），每 2 步生成一次快照（目标 10 Hz）。
- 实体 ID 空间共用（玩家、怪物、掉落物）；进出视野统一走 `VisibilityManager` 的 `addToView` / `removeFromView`，通过可靠 `enter` / `leave` 同步。每个观察者最多同步 96 名其他玩家，优先保住单挑对手、选中目标和最近攻击者。
- `SNAPSHOT_VERSION = 3`：每个实体 13 字节；坐标使用 2 厘米精度 16 位整数，生命值使用 32 位无符号整数。血量和死亡以快照为准，`hit` 只播放动作/飘字。
- 可靠控制消息必须按有界分批发送（`connection.ts`），并在每个二进制快照前同步提交该连接已排队的控制消息，保证实体先进入视野再被引用。慢连接按每连接缓冲丢弃瞬时消息（`snap`、`hit`、`heal`、`attackMiss`、`threatState`）；超 1 MiB 丢快照/瞬时消息，超 8 MiB 断开。
- 客户端预测：本人用与服务器相同的共享寻路/移动代码先走，偏差大时按路径跟随服务器；其他玩家目标延迟固定 150ms，怪物 150–250ms，详见[网络同步与合批](network-sync.md)和[移动、寻路与停步](../features/characters/movement-and-pathing.md)。
- 快照实现分布在 `server/src/world.ts`、`snapshotPublisher.ts`、`snapshots.ts`、`replicationService.ts`、`aoi.ts`、`visibilityManager.ts`、`entityProjection.ts`，以及客户端 `net.ts`、`interpolation.ts`。

## 4. 数据库与迁移

- PostgreSQL 保存账号和角色（位置、血量、法力、职业、属性、背包、装备、阵营、造型、经验、任务、天赋、技能、仓库容量、符文、军衔、平台状态等）；Redis 存会话令牌哈希、登录/改密尝试计数与反脚本记录，键统一带 `redis.ts` 的 `KEY_PREFIX`（`mmo:`），不存明文令牌或密码。具体键与限流见[账号与登录](../features/characters/account-and-auth.md)。
- 迁移文件位于 `packages/server/migrations/`，**只能新增**编号更大的 `.sql`，不能修改已执行过的迁移。当前最后编号为 `048_equipment_awaken.sql`。所有 SQL 使用参数占位符，不拼接字符串。
- 关键历史迁移：`027/028/029/033–048` 涉及地图压缩、双村合并、职业重塑、护肩腰带拆分、平台、天赋与技能、装备随机特殊属性（042）、玩家营建（043）、账号营建图纸解锁（044）、强化祝福值（045）、符文开孔（046）、多宝石孔与六色宝石（047）和传奇觉醒（048）；`050_spring_leaderboard.sql` 新增春节驱年榜表；跨越不兼容迁移的部署备份规则见[部署与线上运维](deployment-and-operations.md)。
- 事务模型：
  - `CharacterStore` 只依赖 `Queryable`，方便无数据库单测；`World` 不直接依赖 `ws`、`pg`、`redis`。
  - 位置/血量/法力由 `markVitals` 分批落库，退出时 `markDirty` 保存完整角色。
  - 拾取、交易、用药、装备等经 `queueLoot` / `transferLoot` / `commitInventory` 在数据库确认后再发布 `inv` / `equipment`；在途事务期间拒绝该格冲突操作，失败沿用原凭据重试。
  - 只对 SQLSTATE 22 类与 23514 这类明确数据错误做逐行隔离/重试；提交结果未知、连接异常或世界轮次冲突走原有恢复逻辑。
  - `AccountEntries` 按账号串行处理登录、建角、重塑、矿脉查询、补领和入场；同一账号的并发离线入场不能读到旧背包。
  - 共享世界资源（宝箱、矿脉、林场、巨龙、遗迹物资）使用条件更新与幂等事务，键见各功能文档（如 `chestWorldKey`、`mineWorldKey`、`forestWorldKey`、`relicWorldKey`）。
  - 玩家营建通过 `writeLootTransfer` 的 `kind: 'building'` 分支与角色背包扣返、幂等凭据在同一语句提交，更新/删除建筑校验 `expectedRevision`，结果在数据库确认后广播。
  - 使用图纸通过 `writeLootTransfer` 的 `kind: 'blueprint'` 分支在同一语句扣除背包物品并写入 `account_building_unlocks`，账号解锁随下场角色进场从库读取。

## 5. 存档与本地状态

- 存档结构主要在 `shared/src/bag.ts`、`items.ts`、`runes.ts`、`talents.ts`、`weekly.ts`、`festival.ts`、`springFestival.ts`、`platforms.ts` 的 `read*` 清洗函数中读取与校验，再写入数据库 JSONB 或字段。
- 客户端本地状态（按角色/浏览器保存，不跨设备）：设置 `mmo25d.settings.*`、鼠标技能格 `renrenmmo:mouseskills:v1:<角色名>`、快捷栏绑定、待确认操作图示标记等；服务端数据始终为准。
- 领取/掉落/强化/符文/龙装/宝藏等在数据库确认后才发布；断线重连以服务器存档为准，不重放旧操作。

## 6. 测试与检查

- `packages/shared/test/protocol.test.ts`、`map.test.ts`、`frames.test.ts` 检查协议校验、地图与二进制帧。
- `packages/server/test/*` 覆盖存档、并发、迁移、幂等与各功能；`packages/client/test/*` 覆盖消息解码、预测与界面。
- `packages/server/test/documentation.test.ts` 校验 README 版本行与 `docs/RELEASE_NOTES.md` 首条版本一致；部署脚本也会检查版本和备份规则。
- 关联文档：[架构与工作原理](architecture.md)、[开发、测试与验收](development-and-testing.md)、[部署与线上运维](deployment-and-operations.md)、[网络同步与合批](network-sync.md)。
