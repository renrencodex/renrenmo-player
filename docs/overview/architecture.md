# 架构与工作原理

> 本文从整体说明项目结构和运行方式；具体模块和约束见各功能文档。

```
浏览器 ──POST /api/register、/api/login──▶ 服务器 ──▶ PostgreSQL（账号）
        ◀────────── 会话令牌 ──────────             ──▶ Redis（会话）

浏览器 ──WebSocket /ws：建角、改造型、任务意图、战技、移动、选目标、换弹、用药、装备、交易、营建──▶ 服务器（每秒 20 次模拟）
        ◀── 角色状态、造型、等级任务、背包、首领预警和视野内实体 ──
```

- **服务器说了算**。客户端只提交“想去哪”“想打谁”“想用什么”“想穿戴或卸下哪件装备”和“想买卖什么”，寻路、位置、伤害、血量、掉落、拾取、背包、装备和买卖都由服务器计算，客户端改不了自己的位置、血量、物品、金币和攻击力。
- **追击由客户端驱动**。选中目标后，客户端用普通的 `moveTo` 走到武器攻击范围内。服务器检查目标、距离、视线和冷却，移动中也可攻击；PvP 还会检查双方阵营、单挑授权和归桥城安全区庇护。
- **怪物和玩家是同一种实体**。七类普通怪物和远古巨龙与玩家共用视野、`enter`、`leave` 和快照，血量和死亡状态放在快照里；`hit` 消息只用来播放动作和伤害数字，丢了也不影响血量。玩家复活就是“离开再进入”，没有专门的传送消息。
- **没有物理引擎，角色之间不挡路**。墙是靠寻路绕开的：路线算出来就不会穿墙，走的时候不再做碰撞检测。玩家、怪物和商人可以互相穿过去，这样窄路口不会被人堵死，算好的路线也不会因为别人走动而失效。怪物之间只有“软分离”：离得太近的由服务器慢慢推开，站着打的只绕着目标转、离目标的距离不变，地方不够时仍然会重叠。玩家不参与，所以不影响客户端的本地预测。
- **地上的物品是第三种实体**。它和玩家、怪物共用视野、`enter` 和 `leave`，静止的物品只需在进入或离开视野时同步。怪物散落的物品按最终坐标检查地形和通路，无法到达就回退到怪物倒下的位置。若回退点保留两位小数后会进入墙内或越过墙角，服务器就保留原坐标。服务器每步只检查可能够到掉落的格子。实际拾取仍核对玩家的装备半径、归属、距离、背包和视线，捡到后通过 `inv` 给本人发送背包。PvP 战利品在独占期间按归属角色查找，到期进入公开拾取索引。附近玩家在两个阶段都能看见它。
- **装备和格子一起结算**。服务器校验格子和物品后将替换下来的装备放回原格，卸下需要一个空格。本人通过 `inv` 收到金币、格子顺序和九个装备位，附近玩家通过 `enter` 和可靠的 `equipment` 消息看到已确认的造型。
- **商人位置由共享规则提供**。归桥城内有一座商人服务点（河市商栈屋内），客户端用普通 `moveTo` 走过去，到达后打开「玩家市场」页；买入基础补给按平台原价结算，系统回收按基础回收价（`systemBuybackPrice`）即时结算，玩家交易与砍价由平台服务端统一校验并持久化。
- **仓库管理员是独立的固定 NPC**。归桥城仓廪屋内有一名，位置同样由共享规则计算，不进入 `enter`、`leave` 或快照。仓库使用个人存档里的 `VillageAssets.bank`，两脉共用，默认 60 格，容量和金币随存取事务一起保存；扩容按 `(当前容量 - 60 + 1) × 100` 扣行囊金币，最多 120 格。客户端面板用行囊／仓库双方格展示，手机竖屏切换单侧；分类只影响显示，真实存取仍提交格子序号、原物品和数量。
- **手枪弹量由服务器管理**。`reload` 只表示换弹意图；自己的弹量通过可靠 `firearmState` 下发，附近角色通过可靠 `reloadPose` 和进入视野的进度恢复动作。射击复用 `hit` 表现信息，丢失命中效果不影响弹量或血量。换装等待数据库确认期间不能射击，游戏 tick 不等待 I/O。
- **客户端根据已有消息播放声音**。攻击、施法、换弹和倒下跟随服务器确认，背包差分排除存取与丢弃。其他角色的声音按屏幕位置左右分布，30 米外静音。首次操作后才开启 Web Audio。切到后台时暂停声音，回到前台时按最新的开关和音量恢复播放，跳过旧事件。浏览器按需加载配乐分段，直接合成原版近战声和金币声，其他短音加载失败时保留本地合成回退。网络中断后自动重试，恢复时无需手动切换声音开关。
- **地图由共享代码生成**。连接时双方核对地图布局版本，客户端用服务端下发的种子生成与服务端一致的地形和障碍物。改动生成规则时递增 `MAP_LAYOUT_VERSION`。宝箱的存档键通过 `chestWorldKey` 使用独立的 `CHEST_LAYOUT_VERSION`，仅新增无阻挡剧情点不重置宝箱状态；调整宝箱布局时需单独评估存档兼容。
- **预测和纠正**。客户端用和服务器相同的寻路、移动代码先走，服务器的位置偏离预测轨迹太远时改为跟随服务器。键盘移动按服务端收包时刻分段结算，迟到的续报只计算尚未走过的时间。
- **动态营建阻挡**。主世界建筑不修改静态地图，而由共享 `BuildingWorld` 维护移动/视线覆盖层；服务端寻路、怪物寻路、客户端本地预测和寻路 worker 都读取同一套格级覆盖。建筑和清树石只在背包扣返与数据库写入确认后广播；外墙挡移动与视线，采光板只挡移动不挡视线，屋顶和地板不挡地面。门后室内是独立布置数据，不参与主世界碰撞，所有玩家可只读参观；活动限定图纸使用后永久解锁账号。详见[玩家营建](../features/world/player-buildings.md)。
- **单世界同步**。一个主线程按 20 Hz 推进整张地图。后台线程池计算玩家绕墙路线，空闲时立即接续仍有效的任务。快照以 10 Hz 为目标，线程共享一份只读世界数据，按观察者分片维护视野和增量基线。当前协议 63 在装备系统消息（随机特殊属性、符文开孔、多宝石孔、强化保护/继承、传奇觉醒、洗练预览等）与玩家营建消息（客户端 `buildingPlace`/`buildingRemove`/`buildingInterior`/`buildingClear`/`buildingSync`，服务端 `buildingResult`/`buildingChunk`/`buildingUpdated`/`buildingRemoved`/`buildingCleared`）基础上新增 `welcome` 图纸解锁列表与 `buildingUnlocks` 图纸解锁推送；建筑动态阻挡覆盖层同步到寻路 worker；协议 60 新增 `market` 的 `sellSystemBatch` 批量系统回收消息，协议 59 的 `mapMonsters` 开关与地图怪物标记推送只在玩家打开世界地图时下发常驻怪物与稀有/梗怪倒计时；协议 58 的技能方案通过 `applySkillPlan` 一次提交整份草稿，服务端校验点数、解锁等级与是否降低已保存技能后统一收金币并落库；入场包带有全服昼夜相位，客户端用现有的时钟校正推进天色，并携带静态怪物刷新点供冒险日志点击怪物名寻路。通过 `workPose` 同步采集工具、目标和服务端起始时间，通过 `forest` 同步树木和营火。协议 57 新增技能大招与复活消息 `ultimate`、`skillLevelState`、`skillLevelError`、`rageState`、`holyState`、`arcaneState`、`ultimateState`、`ultimateError`、`reviveChannel`、`revived`；协议 56 新增裂隙前线与悬赏热度的 `arena`、`pvpShop` 客户端消息与 `pvpState`、`pvpNotice` 服务端消息；协议 55 新增怪物技能预警 `monsterCast`、地面区域 `monsterZone` 与 `monsterState`，并保留 `festival`、`mount` 客户端操作和 `festivalWorld`、`festivalError`、`mountState`、`styleState` 服务端消息，每日任务与元旦活动进度随任务快照的 `meta` / `newyear` 下发；平台与邮箱状态由迁移 037 的 `platform_state` 单行 JSONB 保存，邮箱不设独立钱包，平台和玩家邮件统一经 `mailState` 同步。强化须指定费用方式，铁匠操作、强化和 `campAction` 共用递增请求号。通过 `learnTalent`、`autoLearnTalents`、`resetTalents` 提交天赋学习、推荐加点和重置，四条职业路线可自由混合投入，服务端核对等级、前置节点、点数与版本号并自动归纳主修展示；`talentState` 和 `talentError` 仅发本人，`attributeState` 保留装备与宝石变化时的属性同步，`maxHpChanged` 同步视野内生命上限变化；`talent_spec`、`talent_investment`、`talent_revision` 和 16 条路线枚举由迁移 039、040 保存。设置中的自动拾取由客户端选择 12 米内可拾取掉落物并走普通 `moveTo`，拾取资格、距离和背包空间仍由服务端判定。有目标的未命中在 `attackMiss` 上携带 `targetId`。继续向所有阵营角色同步军功进度，未授衔时省略军衔编号和徽章。保留军装制作与回执、周榜、军需领取、键盘移动标记、本人停步确认及射击技能表现。服务端逐段检查键盘走位，检查额度用完时保留剩余路段，结算完成后再确认停步，仍有待结算路段时拒绝学习或重置天赋等需要站定的操作。保留双手斧交战姿势同步，沿用第 3 版快照，每个实体占 13 字节，生命值使用 32 位无符号整数。地图与游戏协议版本分别校验，旧页面重连时会收到刷新提示。
- **快照分组**。开启双组时，上述只读数据在组内共享，组间缓冲独立。每组都能读取完整的附近实体，按观察者编号奇偶错开 50 ms 采样。忙时每组只保留最新一次同步需求，名单单向变化可局部修复。重连、复活和失效基线仍由关键帧恢复。
- **人群视野**。每个玩家最多看到 96 名其他玩家，优先保留单挑对手、选中的目标和最近实际攻击自己的人。自己、附近怪物和掉落另行同步。拥挤区由近邻排名补位。静止邻居只在进入视野和关键帧中补齐状态，连接积压时独立重新建立基线。客户端为视野内的所有玩家显示真实造型和穿戴。身体可先于发型显示，换发型时保留原有装备和动作。其他角色每帧最多安装 2 个身体或发型，高画质另可挂载 4 个装备部位，低画质为 2 个。服装和武器下载失败会共享重试，恢复后自动补上当前仍在穿戴的部位。精细档和未降档的自动档优先为 36 米内最多 24 名玩家逐帧播放动画并显示名字和血条。超清档在相同范围内最多保留 32 名，流畅和自动降档时为 24 米内最多 12 名。选中目标和最近的攻击者优先，其余玩家按较低频率更新骨骼，位置和朝向仍逐帧更新。
- **存档不阻塞游戏循环**。位置、血量和法力按角色错开，每 5 秒检查一轮。经验、任务、拾取、交易、使用物品和装备变动先在内存结算，再由批量写入或幂等交易交给 PostgreSQL。失败的交易沿用原凭据重试。数据库明确拒绝某行数据时，同一角色及关联对象的后续写入按序等待，其他角色可以继续保存。批量写入遇到这类错误时会拆分定位问题行。连接中断或提交结果不明时仍停止本轮写入。PvP 掉落和首领私有掉落的开放/失效时间与对应角色存档在同一语句提交。

客户端更新世界矩阵时一并收集可见标签，投影名字、血条和飘字时直接复用本帧的矩阵和标签列表，重新入画时恢复标签。树石等自然物按 16 米区块合批。慢网恢复时，大模型分帧解析和交付，林木与营地摆件分批装配。村庄和营地的静态摆件分帧合批，完成后统一换掉原件。WebGL 切档可直接调整已上传的独占场景贴图采样，用 `pnpm render:profile --scene surfaces --device desktop --quality high --cpu-only` 核对升降档和上传次数。WebGL 上下文丢失时暂停预热和上传，恢复后重新建立阴影，复用已解码的增强贴图分帧上传。用 `pnpm render:profile --scene camp --device desktop --quality high --cpu-only` 复测迟到的营地包，换用 `--scene arrival --device landscape` 复测多份模型一起到达。新年主城用 `pnpm render:profile --scene newyear --device desktop --quality high --frames 60` 实拍，脚本会等装饰包就绪后再采样。迟到的场景包要检查相邻帧的间隔。测试条件、收包时序回放和限制见[正式服间歇停顿排查](client-rendering.md#2026-12-23-正式服间歇停顿排查)。景物、足印和简化投影只更新变化的实例区间。其他玩家没有挂载物的纯骨骼分支继续更新姿势，主画面与阴影绘制跳过这些分支。镜头反馈复用画布的逻辑尺寸，减少每帧的浏览器布局计算。

玩家身体按穿戴组合合并可见的皮肤分区，同一体型共享三角形索引，骨骼和肤色按角色隔离。地图内首次装配某种体型时，无论是本人还是其他玩家，都由 Worker 在后台准备该体型的穿戴组合。换装时若索引还没准备好，主线程当场生成。服装通过完整绑定校验后只上传实际引用的关节矩阵。同一角色身上材质、染色和绑定方式相容的部件合并绘制，直接复制原始顶点分量，避免重复解码和量化。换装时先恢复原部件，再按槽位卸装。其他玩家按编号错开低频动画采样，拉弓和进入重点名单时恢复逐帧采样。

地图中，其他玩家的身体、眼睛和眉毛在兼容时合并绘制阴影。精细和超清档保留全员完整投影。流畅档和自动降档时，本人、重点玩家、坐下和倒地的玩家保留完整投影，其余玩家共用一次简化投影绘制。

使用简化投影的其他玩家距本人至少 5 米、预计身高不超过 48 个绘制像素时，身体与护甲可切换到远景网格（LOD）。进入 4 米内、达到 60 像素或成为重点玩家时恢复完整网格。发型、眼眉、武器和挂点保持不变。后台简化尚未完成或浏览器不支持时继续使用原网格。精细和超清档的所有玩家，以及本人、NPC、怪物和人物面板始终使用原网格。

日月阴影图会跳过连投影都在画面外的物件。WebGL 2 的人物和服装着色器跳过零权重关节的矩阵读取，多个材质通道共用同一张贴图时复用采样结果。运行 `pnpm render:profile --scene spread --quality high --gpu` 可分别查看主画面与阴影绘制量，并在支持计时查询的浏览器里测量整帧 WebGL 耗时。详见[浏览器渲染与性能回归](client-rendering.md)。

开发时客户端通过 Vite 把 `/ws` 和 `/api` 代理到游戏服务器，所以浏览器始终只访问同一个地址。

## 模块地图

```text
packages/shared/src/     共享规则与协议（客户端/服务端直接引用 TS 源码）
  protocol.ts            全部客户端/服务端消息类型与 decodeClientMsg 严格校验
  constants.ts           版本号、地图/快照布局、游戏参数
  items.ts / bag.ts      物品定义、行囊/仓库容器、价格与装备属性
  classes.ts / progression.ts / talents.ts  四职业、技能、天赋、终极技能与联动倍率
  monsters.ts / monsterSkills.ts / monsterSpawns.ts  怪物名册、抗性、等级技能与刷新
  map.ts / worldLayout.ts / worldObjects.ts / pathfinding.ts / movement.ts  地图、物件与移动寻路
  loot.ts / threat.ts / pvp.ts / duel.ts / teleport.ts / forestry.ts / mining.ts / relics.ts  各系统规则
  buildingCatalog.ts / building.ts / buildingWorld.ts / buildingItems.ts / buildingProtocol.ts  玩家营建目录、蓝图、动态覆盖与协议
  story.ts / quests.ts / weekly.ts / festival.ts / platforms.ts / military*.ts  任务、活动、平台与军衔
  runes.ts / enhance.ts / items.ts / sets.ts  符文、强化、套装

packages/server/src/      权威游戏服务器
  index.ts                HTTP/WS 入口、账号入场段、消息分发
  world.ts                权威模拟：移动、战斗、掉落、任务、交互、活动与存档提交
  monsterAi.ts / monsterSpawns.ts / monsterRespawns.ts / separation.ts  怪物 AI、刷新与软分离
  aoi.ts / visibilityManager.ts / snapshotPublisher.ts / snapshots.ts / replicationService.ts  视野与快照
  connection.ts / messageDispatcher.ts / gateway*.ts  连接、广播与 WebSocket 网关
  characters.ts / accountEntries.ts / auth.ts / password.ts / redis.ts  账号与存档
  platforms.ts / platformStore.ts / military*.ts / dragon*.ts / relic*.ts / worldInteractions.ts / buildingStore.ts / accountBuildingStore.ts  各持久化系统
  migrations/*.sql        PostgreSQL 迁移（只增不改）

packages/client/src/      浏览器客户端（Three.js + Vite）
  game.ts / localPlayer.ts / net.ts / interpolation.ts / input.ts / controls  主循环、预测、同步与输入
  entities.ts / scene.ts / renderer.ts / landscape*.ts / bodyBatch.ts / outfit*.ts  场景、人物与渲染
  hud.ts / gameMenu.ts / bag.ts / platformPanel.ts / buildingPanel.ts / buildingInteriorPanel.ts / ...  界面与面板
  buildingMesh.ts / buildingInteriorMesh.ts / buildingView.ts  营建网格、屋内布置与区块同步
  style.css / index.html / assets / public/  样式、模板与资源

deploy/                   发布脚本（只在用户明确要求时使用）
tools/models/             素材导入与模型/音频/字体/动作构建脚本
packages/server/migrations/ 数据库表结构演进
```

完整功能索引和每个系统的代码/测试入口见 [`docs/README.md`](../README.md)。

## 跨系统硬约束

以下规则是架构红线，详细说明和例外见对应功能文档：

- 客户端只提交意图；每一种客户端消息都必须在 `decodeClientMsg` 中严格校验类型和范围，校验不过即丢弃。
- `World.tick` 及其调用链必须同步，不访问数据库/Redis；入场串行段不能插入 `await`。
- 只有 `moveTo` 一个普通移动入口，追击由客户端驱动；技能位移（冲锋/后跃/翻滚/震退）必须走 `combatMotion`。
- 血量和死亡状态以快照为准，`hit`/`heal` 等表现消息丢了不影响状态；可靠控制消息必须先于引用它的快照提交。
- 共享规则/数值只在 `packages/shared/src/` 修改，不在两端各写一份；协议、地图布局、宝箱布局版本相互独立。
- 迁移只追加不修改；物品/金币/任务/掉落事务必须在数据库确认后再发布，失败用同一凭据幂等重试。
- 素材（模型/骨骼/动作/材质/贴图/挂点/握姿/音乐/音效/字体）变更必须在同一任务中同步 `renrenmmo-3dview` 并完成双向核对（见[素材库与跨仓同步](materials-pipeline.md)）。
- 面向玩家的界面交互必须使用游戏内面板/`<dialog>`，禁止 `alert`/`confirm`/`prompt`；不部署/重启线上服务除非用户明确要求。
