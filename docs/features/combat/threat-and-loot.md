# 仇恨、贡献与掉落分配

## 定位

仇恨表决定怪物追谁；战斗贡献决定奖励资格与抽签权重；掉落分配按普通/精锐/试炼/巨龙和队伍模式冻结归属。三者相互独立：实时仇恨不直接决定奖励，`hit` 不决定掉落。规则与纯函数在 `shared/src/threat.ts`、`loot.ts`，服务端在 `server/src/threat.ts`、`contributions.ts`、`world.ts`、`drops.ts`、`dragonStore.ts`。

## 怪物仇恨与嘲讽

- **记录来源**：`World.recordMonsterHit` 统一记录普通、反甲、套装追加伤害的实际扣血（≥0）；技能修正（如奥术爆破）、职业基础仇恨倍率（`CLASS_INFO[classId].threat`）、圣殿/军装套装加成与威慑符文乘在仇恨上，具体常量以 `shared/src/threat.ts` 与 `World.addDamageThreat` 为准；实际扣血为 0 的命中不会写入仇恨或贡献记录。
- **治疗仇恨**：只对正在追击或已交战、且自己已进入其仇恨表/最近被其攻击的怪物生效；距离普通怪 `MONSTER_LOSE_RADIUS`/巨龙 `aggroRadius` 内。当前目标或最近 3 秒被它击中的玩家（`THREAT_ATTACKED_MS`）按有效治疗 ×0.6，其他有仇恨者 ×0.2；PvP/单挑吸血、自然恢复、口粮、免死回血、村内/营火休息不计；只算真正补上的生命。路过他人战斗喝药不拉怪。
- **衰减**：8 秒（`THREAT_DECAY_DELAY_MS`）无新仇恨后，已有仇恨每秒乘 0.95（读取时按经过时间计算，新仇恨前先扣已衰减部分），单条上限 `THREAT_MAX = 1e9`。
- **换人**：当前目标有效时，挑战者须为有效仇恨最高者且达到 `当前有效仇恨 ×1.1 + 5`，距上次切换 ≥1.5 秒；同仇恨按实体编号小者优先。当前目标失效（死亡/离线/离场/进安全区不可交战）直接选最高有效仇恨者，短时技能位移结束后再选；每 10 tick 清一次进入安全区等无效记录。有效玩家须在线、存活、在安全区外且在追击范围内。
- **怪物返回与脱战**：普通怪/精锐失去有效目标、无法寻路或离本轮驻点超过 24 米时放弃追击，立即清仇恨与嘲讽并带伤返家；返家在驻点 24 米内可重新开战，圈外拒绝攻击与嘲讽并通知客户端原因。普通怪与精锐脱战回血规则见[怪物系统](monsters.md#生态与刷新)。
- **嘲讽**：骑士 `taunt`/战士 `warTaunt` 共用 `applyTaunt`，6 米内最多 5 只视线内可交战的普通怪/精锐，持续 3 秒；嘲讽后自身仇恨取「当前最高仇恨 ×1.1」与「自身当前仇恨 + 50」的较大值（`TAUNT_MARGIN`/`TAUNT_FLAT`）；没有合法目标不进冷却；玩家与巨龙免疫。具体消耗/冷却取自 `SKILLS`（骑士 `taunt` 15 圣能/15 秒，战士 `warTaunt` 15 怒气/12 秒，不消耗战技徽记；技能等级/专精会改变冷却）。
- **巨龙判定**：`bossTargets` 分开判定维持交战（18 米）、普攻（3.8 米内有效仇恨+换人门槛）与吐息（14 米内最高仇恨，预警开始锁定朝向），判定复用 `ANCIENT_DRAGON.breath.range`；没有普攻目标时也能维持交战。
- **THREAT_ENABLED** 只控制实时仇恨与嘲讽，不影响贡献分与奖励资格。

## 战斗贡献与奖励资格

- `BattleContributions` 独立于实时仇恨：按永久角色编号记录本场实际伤害与有效定向普攻的减伤前承伤，承伤上限 `TANK_CREDIT_CAP = 0.1`（怪物最大生命的 10%）。必须先有伤害或成功嘲讽；躲开的攻击、范围技、治疗与纯仇恨增益不计分；分母含全场所有记录。实际扣血为 0 的命中不会写入贡献/仇恨（`recordMonsterHit` 对 `amount <= 0` 直接返回）。
- 精锐脱战回满、巨龙重置、重生和新场次清空贡献；玩家死亡或断线只移除实时仇恨，贡献保留；结算重试复用已冻结结果。普通怪/精锐回满前保留本场贡献。
- 经验分母取全场总伤害与最大生命的较大值（怪物最大生命），超时者保留分母份额；任务击杀门槛为最大生命的 20%。`THREAT_ENABLED` 不控制奖励。
- 精锐资格：有效参战者中伤害第一及其队友 + 贡献分占比 ≥5% 的有效参战者（`CONTRIBUTION_ELIGIBLE_RATIO`）；精锐命中时用 `BattleContributions.hit` 记录职业，`equipmentDrop` 按有效伤害第一名职业选散件，离线/重登不改职业池。
- 巨龙资格：整场伤害 ≥最大生命 1% 且最近 60 秒命中过，或贡献分占比 ≥5% 且最近 60 秒有伤害/有效承伤；达标者中贡献第一多 1 份龙心余烬（同分按角色编号小者）；详见[南三桥巨龙](dragon-boss.md)。

## 掉落归属与分配

- **两种模式**：队长用 `lootMode` 切换并随 `partyState.lootMode` 同步，非队长返回 `notLeader`。
  - **随机分配**（默认）：每次击杀/结算只抽一次归属人，优先能装备本次掉落的人；结果写进该次所有堆的 `reservedFor`（落地 +10 秒独占），到点变全员拾取。
  - **全员拾取**：不写 `reservedFor`，谁先走到谁捡（仍按服务器距离/归属/公开窗口判定）。
  - 两种模式都写 `partyEligibleIds` 和 `partyPublicAt`（落地 +30 秒公开）；`DropInfo` 只下发公开时间与观察者本人的 `pickupPriority`，绝不能下发整份达标名单；新掉落、进场、跨格、重连都按永久角色编号判定；全员拾取时巨龙装备落库的 `ownerId` 不是独占资格。
- **冻结名单与归属**：在击杀瞬间按永久角色编号冻结名单、职业/队伍与归属；`Parties.partyOf` 可查离线保留席位；按有效成员贡献分之和最高的队伍取分配模式（同分队伍编号小者）；无队伍按 70% 伤害占比 +30% 贡献分占比抽签（`pickBlendOwner`），仍优先能穿戴者；抽签随机源与掉落随机源分开。
- **掉落随机序列**：`dropLoot` 先按原有顺序读随机数定完整批掉落（金币数量、方向、金币距离、药水、药水距离、剑、剑距离……），再抽归属人，最后一起 `spawnDrop`；新增掉落必须追加在原有读取顺序之后，否则旧测试和既有概率都会变（历史 `WEEKLY_BOUNTY`/怪物/符文/法杖/锭判定都按各自规则追加）。散落点按最终 2 位小数精度检查可行走与视线，回退怪物/玩家脚下时取整后不可走越墙角则保留原坐标。
- **拾取**：普通怪掉落谁先走到谁捡（落地 0.6 秒后可捡，普通掉落 60 秒消失；品质/具体时限以 `drops.ts` 与共享常量为准）；精锐、巨龙组队分配；部分拾取不扣覆盖计数，捡完才移出视野；服务器每 tick 用 AOI 覆盖筛选可能够到的玩家，资格由 `drops.ts` 小格子索引、个人拾取半径、归属/公开窗口与视线决定。地面装备模型加载时按实际顶点测量、限制 `dropSizeLimit`、居中和贴地只作用于掉落副本；防具掉落首次加载与命中缓存都 `cloneModel` 复制骨骼、离场释放。
- **巨龙装备不直接入包**：`World` 在击败时冻结位置、名单和归属人，`writeDragonBattle` 在同一 SQL 提交场次、个人奖励凭据与 `pvp_drops` 装备堆；确认后 `dropDragonEquipment` 发布；重启按剩余时间恢复，不重抽；即使确认前全员离线也已落库。升级前留在 `dragon_rewards.equipment` 的老装备仍按老规则直接进包。

## 代码入口

- 共享：`packages/shared/src/threat.ts`、`loot.ts`、`monsters.ts`、`pvp.ts`、`party.ts`。
- 服务端：`packages/server/src/threat.ts`、`contributions.ts`、`world.ts`、`drops.ts`、`monsterAi.ts`、`parties.ts`、`dragonStore.ts`、`dragonChallenge.ts`、`pvpLoss.ts`。
- 客户端：`packages/client/src/hud.ts`（目标框/仇恨与状态条）、`threatMeter.ts`、`drops.ts`、`autoPickup.ts`、`partyPanel.ts`。

## 协议与数据

- `monsterTarget` 可靠同步怪物当前目标；`threatState` 每 0.5 秒只发给选中该怪物的玩家（可丢弃），每只怪每轮算一次前三名与门槛，`THREAT_STATE_TOP=3`；客户端用 `you.danger`、`you.warning`、`tauntUntil` 显示，不从排名猜测，切目标或 1.5 秒无更新清除；巨龙只显示实际普攻目标。
- 贡献与掉落归属随击杀事务落库（普通掉落内存/世界状态；巨龙/宝箱等用共享事务键）；`DropInfo` 字段见 `protocol.ts` 与 `shared/src/loot.ts`。

## 测试与验收

- 共享：`packages/shared/test/threat.test.ts`、`loot.test.ts`。
- 服务端：`threat.test.ts`、`loot.test.ts`、`dropGrid.test.ts`、`parties.test.ts`、`dragonChallenge.test.ts`、`dragonPersistence.test.ts`、`monsterAttacks.test.ts`、`monsterSpawns.test.ts`、`monsterRespawns.test.ts`、`pvpLoss.test.ts`、`memeMonsters.test.ts`。
- 客户端：`autoPickup.test.ts`、`threatMeter.test.ts`、`drops.test.ts`、`partyPanel`/`partyLayout.test.ts`。
- 历史规格与旧验收见 `docs/history/plans/THREAT_SYSTEM_PLAN.md`、`LOOT_DISTRIBUTION_PLAN.md`、`docs/history/acceptance/threat-v0.26.0.md`。

## 关联文档

- [怪物系统](monsters.md)
- [南三桥巨龙](dragon-boss.md)
- [组队](../social/party.md)
- [战斗规则](combat-rules.md)
- [自动战斗、自动拾取与导航](../characters/automation-and-navigation.md)
