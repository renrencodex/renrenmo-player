# 战斗规则

## 定位

汇总结算层面的通用规则：攻击判定、命中、伤害与减伤、资源、状态、治疗/休息、死亡复活与 PvP 权限。职业技能、数值与词条细节见[天赋、技能与终极技能](../characters/talents-and-skills.md)、[装备词条与符文](../progression/runes-and-affixes.md)及[玩家图鉴](../../reference/player-catalog.md#玩家战技)。

## 攻击与命中

- **服务器判定**：`World.playerAttack`（`server/src/world.ts`）在目标存活、距离不超过武器射程、视线无阻挡、冷却结束时结算伤害；移动中同样可攻击。客户端停步/保持距离 `CLIENT_ATTACK_RANGE` 故意小于服务端 `ATTACK_RANGE`，为延迟留余量。
- **射程与移动**：`attackProfile(gear, level, classId)` 返回射程与客户端停步/保持距离，移动伤害由各武器系数及 `rangerMultiplier` 计算；近战、弓、枪、法杖各有参数（法杖 12 米无弹匣，移动 80%；弓 12 米移动 90%；手枪 10 米移动 80%，25 级起游侠弓/枪移动系数各 +10 个百分点，详见[武器与枪械法杖](../progression/weapons-and-firearms.md)）。
- **命中**：玩家对怪物普攻在射程/视线/冷却通过后独立抽取命中（敏捷每点 +6 命中值，命中率 90%–100%）；技能、PvP 和怪物出手不抽取。对怪普攻未命中仍算有效出手：消耗冷却/弹药、保持锁定、延长战斗姿势，保留未过期的蓄力重击和破甲；只给攻击者发 `attackMiss.targetId` 显示「未命中」，旁观者只播动作。空挥省略目标编号，不能用 `hit` 补发未命中。实服/预览用 `World.withRandomDrops`，单测与测算可注入随机源。
- **技能释放**：施放由客户端提交 `skill`（部分技能需归一化 `direction`，范围类由 `techniqueShapeTargets` 在服务端按共享几何筛选，逐个做 `mageTarget`、视线和村庄权限检查，取前 N 个上限）；技能冷却、法力/怒气/圣能/专注/弹药/徽记与状态由服务器校验。读条 `castState` 带递增场次号，受击不打断，主动移动/攻击/施法/交互等打断，完成才扣法力与完整冷却；取消只匹配当前编号。换主手/卸下、断线、顶号或离开世界立即 `cancelTechnique` 清除连招未结算段与旋风斩减速，保留已消耗资源与冷却；换装失败不打断。
- **动态联动**：不再有固定连招判定，倍率与窗口常量集中在 `shared/src/progression.ts`（如战吼期间盾击、冲锋后战吼延长、割裂流血期间盾击/旋风斩、圣光祝福、猎手急速、游侠控制增伤、法师破冰增伤等）；客户端只用 `hit.skillFx` 与状态标记表现，不自行计算倍率。

## 伤害、防御与治疗

- **结算顺序**：按共享规则依次处理后端减伤（护甲、减伤/格挡/护盾、`dealDamage` 等）、护盾吸收与吸血（只按实际生命伤害、单次上限参照共享常量）。减伤与状态同时适用于普通、反甲、套装追加伤害，并在怪物/首领结算中返回实际扣血量（`false` 表示未命中，命中可为 0）。
- **减伤与增益**：战吼提高护甲/降低承伤；格挡降低玩家受到的非自伤近战/远程伤害至 50%；法师护盾、骑士守护等优先于生命；圣光祝福、猎手急速、坚守等状态由 `activeEffects` 随快照/可靠消息同步（不能靠会丢弃的 `hit` 恢复），到期由服务器清理。
- **持续伤害与范围**：流血每 2 秒结算并保留来源；AOE 合计上限、逐个检查敌对/安全区/视线；寒霜只影响普通移动速度因子，不改变跳跃/翻滚/震退路线。怪物对玩家的伤害与 PvP 共用 `armoredDamage` 规则。
- **治疗与补给**：
  - 药水、绷带、口粮等从背包使用或快捷栏使用；成功使用补给中断换弹并进入 `ITEM_USE_LOCKOUT_MS`（800ms）手枪/魔铳射击、手动/自动换弹与法师施法锁；补给共用 5 秒冷却。药水实际生效时通过 `heal.source = potion` 标记表现，并播放治疗药水模型副本。
  - 自动休息：归桥城安全区内，脱战满 6 秒（`REGEN_DELAY_MS`）且站定未满血时自动坐下；安全区外和营火需主动休息。每秒回复最大生命 2%（向下取整，至少 1 点）+装备/套装休息加成，零头本次累计；满血、移动、攻击、用药、技能、受伤、离场结束；两种休息不叠加，营火不是安全区。增强/回血飘字与姿态见[营地、宝箱与场景交互](../world/camps-chests-and-interactions.md#休息)。
  - 回城卷：安全区外引导 3 秒传送到归桥城初火台传送阵旁，需存活、脱战 6 秒、最近 15 秒未参与 PvP，且不能切磋/携带物资/位移/读条/交互中；引导受移动/出手/施法/交互/换装/受击打断且不返还，使用后冷却 60 秒，与恢复物品共用 5 秒冷却。见[商店与玩家市场](../economy/shop-and-market.md)。

## 死亡、复活与 PvP 权限

- **死亡与复活**：倒下后在归桥城初火台满血复活（通常 5 秒）；裂隙前线期间在争夺区域符合条件的玩家于己方前线营地复活（2.5 秒，余烬狂潮 1.5 秒）；骑士 30 级终极技能 `圣誓·复生` 可引导 1.5 秒救起 8 米内同队阵亡队友（50% 生命 +2 秒无敌，移动/受击等打断）；有满级骑士在队时阵亡者复活等待延长到 10 秒，PvP 掉落/击杀/悬赏延后到无法复活后确认，救起则不扣背包/不计击杀。
- **死亡掉落**：被怪物击杀保留全部物品；PvP 死亡由 `server/src/pvpLoss.ts` 在背包副本按 10% 向下取整扣除金币（封顶 100）和一种普通补给（按 10% 向上取整、封顶 2 个，且至少保留 2 个；普通补给包括法力药水），装备（穿戴与背包装备）、钥匙、材料、高级补给与仓库保留。最近 PvP 命中后 15 秒内下线角色留在原地至死亡或战斗计时结束，可重连继续控制；离场不更新 PvP 滞留计时。
- **PvP 权限**：默认同阵营免伤、敌对阵营在安全区外可交战；`protectedVillage` 对标准地图的归桥城按城约庇护所有玩家（旧小图仍按本阵营村庄判定）——城内不能互相攻击，也不能从安全区攻击城外目标；安全区外无庇护时双方可交战；反甲在破甲/扣盾前先校验反向攻击权限；怪物、单挑、无目标空射用几何安全区边界。单挑、决斗场、前线与安全区规则见[PvP 文档](pvp.md)。
- **目标与姿态**：`target` 校验选敌；左键/Tab 自动索敌只影响客户端意图，服务端仍检查距离/视线/权限；朝向只做表现不参与伤害。双手斧交战姿势 `combatStance` 按有效出手/受击/嘲讽续期 6 秒，倒地立即清，空挥/锁定/跳跃/翻滚不启动，详见[客户端渲染与性能](../../overview/client-rendering.md)。

## 代码入口

- 共享：`packages/shared/src/progression.ts`、`classes.ts`、`talents.ts`、`items.ts`、`threat.ts`、`pvp.ts`、`duel.ts`、`combat` 相关常量。
- 服务端：`packages/server/src/world.ts`（攻击、施法、伤害、治疗、状态、死亡）、`professionCombat.ts`、`monsterAi.ts`、`threat.ts`、`duels.ts`、`frontline.ts`、`pvpLoss.ts`。
- 客户端：`packages/client/src/net.ts`、`localPlayer.ts`、`targeting.ts`、`skillEffects.ts`、`mageEffects.ts`、`combatFeedback.ts`、`effects.ts`、`threatMeter.ts`、`duelPanel.ts`、`pvpPanel.ts`。

## 协议与数据

- 表现消息 `hit`、`heal`、`attackMiss`、`technique`、`spellRelease` 只驱动特效/飘字/音效；血量、死亡、资源、冷却以可靠快照/私有消息为准（`firearmState`、`rageState`、`holyState`、`arcaneState`、`ultimateState`、`castState` 等）。`hit.skillFx` 记录重击/联动/格挡/枪械段号等表现字段，不能反向驱动结算。
- 自动存档与完整存档保存位置、血量、法力、资源、冷却（主动/职业被动冷却离场记录跨登录保留，其余按规则处理）与角色状态；死亡/PvP 掉落/经验/任务/拾取经有序事务确认。

## 测试与验收

- 共享：`combat` 相关、`progression.test.ts`、`talents.test.ts`、`skillProgression.test.ts`、`classes.test.ts`、`duel.test.ts`、`pvp.test.ts`、`threat.test.ts`、`items.test.ts`。
- 服务端：`combat.test.ts`、`combatSkills.test.ts`、`skillSystem.test.ts`、`professions.test.ts`、`duels.test.ts`、`pvp.test.ts`、`pvpLoss.test.ts`、`frontline.test.ts`、`threat.test.ts`、`monsterAttacks.test.ts`、`firearms.test.ts`。
- 客户端：`targeting.test.ts`、`skillEffects.test.ts`、`duelPanel.test.ts`、`duelSession.test.ts`、`threatMeter.test.ts`、`combatFeedback.test.ts`、`returnScroll.test.ts`。
- 数值复核：`pnpm balance` 与 `docs/reference/growth-balance.md`；改公式/常量必须同步文档与测算。

## 关联文档

- [天赋、技能与终极技能](../characters/talents-and-skills.md)
- [怪物系统](monsters.md)
- [PvP：单挑、决斗场、前线与热度](pvp.md)
- [装备词条与符文](../progression/runes-and-affixes.md)
- [武器与枪械法杖](../progression/weapons-and-firearms.md)
- [玩家图鉴](../../reference/player-catalog.md#玩家战技)
