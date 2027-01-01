# 怪物系统

## 定位

统一管理普通野怪、精锐、稀有精英、网络梗怪、远古巨龙、遗迹守卫、裂隙涌动、挂机猎手、复读机分身和联盟首领（巨龙见[南三桥巨龙](dragon-boss.md)，活动 Boss 见[联盟](../economy/alliance.md)）。规则与名册在 `shared/src/monsterSkills.ts`、`monsters.ts`、`monsterSpawns.ts`，服务端状态机在 `server/src/monsterAi.ts`、`world.ts`，客户端表现见 `effects.ts` 等。

## 生态与刷新

- **标准地图布局 21**：共 446 只常驻怪物。以归桥城为圆心，1–9 级沿四道城门外练级道（三种城郊物种混生，共 118 只），10–20 级在四方位田野（按群落混生七种野怪，普通怪 218 只），21–30 级在四角边地（80 只，约一成精锐）；4 只 20 级稀有精英与 26 个 21–26 级网络梗怪刷新位各占一格、从田野配额中扣除。
- **稀有精英**：15–25 分钟冷却，刷新位 `RARE_ELITE_SPAWNS`；奖励与公告沿用精锐/稀有路径。
- **网络梗怪**：`MEME_MONSTER_SLOTS` 每象限固定格子只定物种（西北蛮牛 4/幽魂 4，东北幽魂 6，西南骷髅幽魂 6，东南恶魔 6），`World.drawMemeSlot` 用地图种子派生的随机源在同象限名册里抽一只（优先避开在场编号），`World.dressMemeSlot`/`MonsterAi.respawn` 的 `memeReroll` 重算名字、等级、生命、伤害、`aggroRadius`、`stopDistance`、`reach` 和 `rareById`；位置沿用栖息地随机点，落在 230–268 米带内；等级 21–26；名字前缀「梗怪·」、金币 ×2 并额外掉 2 份裂隙结晶；`MonsterRespawns.memeRespawnDelay` 抽 4–7 分钟。
- **普通怪重生**：死亡后 60–90 秒冷却，由 `monsterRespawns.ts` 独立抽取、限额、轮转选点；候选点避让完整 AOI 与独立驻点索引，不占用掉落随机数。常驻配额 446 不含挂机猎手、巨龙、活动 Boss 等。
- **特殊生成**：
  - `AFK_HUNTER`：仅在启动入口调用 `World.scheduleAfkHunter()` 后启用；玩家连续挂机且不在安全区、冷却结束时，在 7–11 米可走可视点刷 `hunter: true` 的狼（`habitat: null`、生命 ×1.5、普攻 ×1.1、索敌 16 米、移速 4.2、不复活、双倍金币/1.5 倍经验）；目标死亡/断线/离开 24 米或 2 分钟到点后移除。单测不调用调度则不触发。
  - 复读机/芭比Q分身 `clone: true`、`habitat: null`、不继承机制不复活，尸体消失由 `updateMemeClones` 移除；爆炸复用 `dealDamage`，安全区和墙后不受伤。
  - 召唤物和分身没有经验与掉落；遗迹守卫/裂隙涌动/联盟首领另见对应活动文档。
- **栖息地与返家**：固定栖息地由 `monsterSpawns.ts` 初始化，`homeX/homeZ` 是本轮驻点；重生换点后巡逻/返家围绕新驻点。无人观察时，闲逛/巡逻中的普通怪先结束当前路线，再沿日常路线到精确驻点后暂停（共用日常寻路预算与速度，可受击/索敌，不触发脱战回复，不套用 `return` 的 0.6 米容差）。
- **寻路**：怪物使用独立寻路器，把安全区格视为障碍，任何路线都不会穿安全区；每 tick 怪物寻路上限 `MAX_MONSTER_PATHFINDS_PER_TICK`，不占玩家额度。主动索敌先确认可贴身或路线全程在驻点 24 米内再锁定、记初始仇恨并停止回血；寻路失败/越界保留回复计时和日常路线、不广播目标变化；同一怪对同一玩家寻路失败暂停 2 秒，可直达提前重试，受击/嘲讽/其他玩家不受限。速度 `MONSTER_SPEED`，软分离速度必须更小。

## 等级技能、抗性与 AI 状态机

- **物种**：7 种普通野怪（狼/蛮牛/软泥/幽魂/骷髅/恶魔等，以 `shared/src/monsters.ts` 为准）；每个物种有 1–30 级成长与 1/5/10/15/20/25/30 级解锁的技能/被动；30 级带更明显的体型、色调与发光分级。精英/稀有/梗怪使用同等级曲线叠加词缀或专属技能。
- **伤害标签与抗性**：近战、远程、火焰、寒霜、奥术/神圣、持续伤害；`resistances` 按物种配置正负修正（易伤/减伤）。行为抗性包括控制抗性、可打断性、牛类正面减伤/背后易伤等，直接接入 `dealDamage` 与状态结算。
- **技能定义**：`MonsterSkillDef` 描述施法类型、目标规则、预警形状/时长、伤害类型、是否可打断、打断阈值、冷却、阶段条件和特效编号。`monsterAi.ts` 同步状态机处理蓄力预警、连击、范围/直线/扇形、扑咬、瞬移、召唤、地面区域与可打断技能；硬控（眩晕、震退、破绽技）或单次伤害达到阈值可打断，打断后进入破绽期并提高受到伤害（不同怪数值不同）；带霸体的蓄力只吃眩晕/震退或更高阈值并有疲劳；技能不白送伤害，一轮总 DPS 与同等级普攻预算接近（连击每段倍率乘段数接近 1）。
- **预警与表现**：重要技能有通用预警（圆/扇形/直线/地火毒池），标注可打断；`monsterCast`、`monsterZone`、`monsterState` 通过区域消息广播，客户端 `effects.ts` 绘制并显示目标框/怪物图鉴信息；技能预警用高对比样式与玩家技能区分。普攻起手后再穿插特殊技能，任一时刻以服务器状态机为准。
- **旧出手轮换与梗怪节奏**：`MONSTER_ATTACKS`（`MonsterAttackStyle`）仅保留兼容导出，不再驱动当前怪物；梗怪出手节奏在 `MEME_MONSTER_ATTACKS`/`MEME_MONSTER_TUNING` 调整（前摇、连击段数/间隔/倍率、射程、吸血、后退、破防三连、诈尸一击等）；断招/目标失效时整次作废不补刀。
- **精英与词缀**：10 级起带 1 条词缀、25 级起 2 条（词缀列表与效果见 `monsterSkills.ts` 与图鉴）。普通怪/精锐脱战即时清仇恨，满 3 秒/5 秒首次回复 10%/5% 最大生命，之后每秒一次（以实际增量 `heal` 广播，快照为准）；受击/成功索敌/嘲讽重新开战立即中断，死亡/重生取消。到达驻点/日常活动不改变计时；返家在驻点 24 米内可再次受击与追击，越界后可选中但拒绝攻击并通知原因（客户端自动索敌收到拒绝暂缓重选同一只，避免重复提示）。

## 梗怪机制速查

名册共 26 只、固定刷新位、21–26 级，核心钩子分布在 `World.dealDamage`、`memeOnDamaged`、`memeDeath`、`memeThreshold`、`MonsterAi` 的 `think/fight/swing/land/onDamaged/startReturn` 与 `MEME_MONSTER_TUNING`：

- 数值阈值/首次交战改 `attackDamage`：加班牛马、真香、奥利给（重生用 `baseDamage` 恢复）；电子木鱼与显眼包第 4 次受击回 4% 生命并在掉血后恢复攻击。
- 行动：退退退受伤掉头返家逃跑；躺平 `slackUntil` 前不动不出手且受伤放大；老六 `aggroRadius` 仅 4 米，首击读 `ambushReady`；呵呵（`snub`）`think` 不主动索敌；卷王命中后 `intervalScale` 最多 -40%，返家/重生恢复；摸鱼佬每 4 秒停手 1.5 秒且期间受伤乘 `lazy.damageTakenMultiplier`；早八被叫醒一次；熬夜血量 <30% 时提速减间隔；栓Q 追击时乘 `sticky.speedMultiplier`。
- 抗性/反伤：杠精在 `dealDamage` 末尾按减伤前伤害反弹近战（远程与 `ground` 不触发）；蓝瘦香菇给 5 米内玩家写 `frostUntil`；尊嘟假嘟每第 3 次受击减半，绝绝子 `memeThreshold` 写 `laststandUntil` 并在扣血前返回 0；雪王出手带 `slowMs`；网抑云按当前生命比例把普攻至少打六折。
- 节奏：喷嚏精每第 5 次出手跳过；打卡机每 6 秒回血；手滑每第 4 次抡到自己；键盘侠 `reach` 同时加进 `stopDistance`/`fight`；复读机与芭比Q在 `memeDeath` 处理分身/爆炸。
- 新增梗怪只改名册与名册对应槽位，掉落/经验/公告仍走稀有精英路径；完整机制与数值见 `shared/src/monsters.ts`、`shared/src/monsterSkills.ts` 和 `docs/history/plans/MONSTER_REWORK_PLAN.md`（历史设计，已由 v1.63 实现，当前以代码为准）。

## 客户端与代码入口

- 共享：`packages/shared/src/monsters.ts`、`monsterSkills.ts`、`monsterSpawns.ts`。
- 服务端：`packages/server/src/monsterAi.ts`、`monsterSpawns.ts`、`monsterRespawns.ts`、`world.ts`（伤害/抗性/护盾/持续伤害/召唤/广播）、`separation.ts`、`visibilityManager.ts`、`contributions.ts`。
- 客户端：`packages/client/src/entities.ts`、`creatureLooks.ts`、`creatureLooks.json`、`creatureGait.ts`、`creatureMaterials.ts`、`creaturePrograms.ts`、`effects.ts`、`renderer.ts`、`portraitQueue.ts`、`portraits.ts`、`hud.ts`（目标框/怪物图鉴页）、`minimap.ts`/`worldMap.ts`（标记）。
- 表现素材由图鉴维护（`monster` 模型、头像、等级色、倒地声、gait），同步见[素材库与跨仓同步](../../overview/materials-pipeline.md)。

## 协议与数据

- 怪物随 AOI 通过 `enter`/`leave` 与二进制快照同步；技能预警/区域/状态用可靠或可丢弃消息 `monsterCast`、`monsterZone`、`monsterState`、`monsterTarget`、`threatState`。怪物不进角色存档（巨龙与活动状态另见对应文档），刷新布置由地图种子与共享刷新表确定；调整布局需递增 `MAP_LAYOUT_VERSION`。
- 怪物击杀经验用 `monsterXpMilli` 一次舍入、余量保存在 `quests.xpRemainder`；任务进度、掉落、军功、悬赏计数在服务端事务中记录（见各系统文档）。

## 测试与验收

- 共享：`packages/shared/test/monster*`（如有）、`quests.test.ts`、`threat.test.ts`。
- 服务端：`monsterAttacks.test.ts`、`monsterSpawns.test.ts`、`monsterRespawns.test.ts`、`memeMonsters.test.ts`、`wolfGuard.test.ts`、`bossStatus.test.ts`、`threat.test.ts`、`loot.test.ts`、`combat.test.ts`、`rangerAoe.test.ts`、`frostStorm.test.ts`、`ambient.test.ts`、`ambientHome.test.ts`。
- 客户端：`entityAnimation.test.ts`、`creatureMaterials.test.ts`、`creatureSkinAssets.test.ts`、`monsterPortraits.test.ts`、`monsterPortraitAssets.test.ts`、`effects` 相关、`hud`/`layout` 相关。
- 改动怪物数值/技能/刷新后跑 `pnpm test`、`pnpm balance`、相关图鉴同步/头像/模型基准，并按[素材库与跨仓同步](../../overview/materials-pipeline.md)核对两个仓库。

## 关联文档

- [战斗规则](combat-rules.md)
- [南三桥巨龙](dragon-boss.md)
- [仇恨、贡献与掉落分配](threat-and-loot.md)
- [PvP：单挑、决斗场、前线与热度](pvp.md)
- [玩家图鉴](../../reference/player-catalog.md#怪物与首领)
