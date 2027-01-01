# 武器与枪械法杖

## 定位

说明四职业主手武器，重点是法师法杖与游侠弓/手枪/魔铳的规则、弹药与换弹、魔铳星火、法杖星穹共鸣、范围射击技能、握点/动作/弹道表现与协议。职业整体定位见[四职业](../characters/professions.md)，通用战斗伤害见[战斗规则](../combat/combat-rules.md)，逐件属性见[玩家图鉴](../../reference/player-catalog.md#主手武器)。

## 法杖（法师）

- **基础规则**：`weapon.kind = 'staff'`，12 米星辉弹，无弹匣、无换弹，不写 `firearm.rounds`、无换弹姿势；移动伤害 ×0.8；村内不能攻击怪物（对玩家沿用阵营 PvP 规则）。客户端停步/保持距离必须小于服务端 12 米。
- **法术射程与星穹共鸣**：装备法杖后 `spellRange` 立即生效（Ⅰ–Ⅲ 阶 +1 米、Ⅳ–Ⅶ 阶 +2 米，不改 `MAGE.range = 10`）；站定 1.5 秒触发星穹共鸣，仅存 `Player.staffStillSince`，额外提高法术伤害（按阶加算，不写入 `combatStats`/存档/快照字段）；移动、寻路、翻滚、震退、换武器清零。奥术爆破/星辰陨落/寒霜风暴等读条与技能见[天赋、技能与终极技能](../characters/talents-and-skills.md)。
- **模型与动作**：法杖模型由 `tools/models/build-staff.mjs` 从 CC0 `staff-source.glb` 缩放/染色生成，不使用程序化替代网格；法杖使用施法动作，不进入手枪瞄准/换弹动画，自协议 37 起 `hit.shot`/`attackMiss.shot` 带 `staff: true`，主动法术沿用 `spellRelease.staff`；星辉弹使用法术音效，不触发枪声/枪口火光，杖头粒子发射前跟随挂点、离杖后固定起点。

## 游侠：弓、手枪、魔铳

- **武器类别与射程**：弓 12 米（追击停止 11.5、保持 11.8）；手枪与魔铳 10 米（9.5/9.8）；20 级鹰眼使三项各 +1 米。弓移动普攻伤害 ×0.9，手枪/魔铳 ×0.8；25 级起游侠弓、枪移动系数各提高 10 个百分点（分别到 100%/90%，以 `rangerMultiplier` 与共享常量为准）。`weapon.kind = 'pistol'` 的装备只属于游侠（含工坊手枪、七阶魔铳、龙息手铳/`dragon_pistol` 等；旧编号 `apprentice_pistol`、`mage_pistol_2..7` 不改名，不按编号推断职业/法伤）。弓、枪、法杖均占双手。
- **弹匣与换弹**：全部手枪与魔铳均为 8 发弹匣，备用弹药无限；工坊手枪换弹 2 秒，其余按各自 `reloadMs`。弹量只存 `Player.firearm`，不落库、不进背包、不从 `hit` 推算；私有可靠 `firearmState` 同步弹量，可靠 `reloadPose` 与 `CharacterInfo.reloadUntil` 恢复旁观者动作。用药/施法/交互/换装/死亡/断线中断换弹，普通移动与受击不中断；自动换弹等最后一枪冷却结束。使用补给成功会中断换弹并进入 `ITEM_USE_LOCKOUT_MS`（800ms）手枪/魔铳射击与手动/自动换弹及法师施法锁；重新换弹仍需完整 `reloadMs`。普通移动排队、后台寻路与结果等待应用期间仍可射击/换弹（`pathJobSeq` 保护旧任务）。切枪不重置弹量；同一实体重连保留剩余弹量并取消换弹，新实体/死亡从 0 发开始。待确认装备事务不能开火；`prepareEquipFromBag` 原子归还互斥盾牌/手枪。
- **魔铳星火**：`Player.firearm.charge` 0–3 层、`chargeUntil` 每次刷新 8 秒；普攻实际扣血 +1 层（护盾全吸收不奖励）；满层时下一次成功施放的 `isRangerShot` 技能消耗全部层数，`Sequence.sparkBonus` 锁定整次伤害增幅，对每个玩家目标只享受 60% 增幅；法术不读写星火。切换主手、断线/重连清空星火，换弹保留星火；`firearmState` 同步星火与到期时间。
- **持枪/持弓射击技能**：`isRangerShot` 覆盖 9 个射击技能：`powerShot`、`multiShot`、`volleyShot`、`flurry`、`piercingShot`、`arrowRain`（弹雨同箭雨）、`explosiveShot`、`hawkStrike`、`snipe`；持枪成功施放只扣 1 发，`mark`（猎人印记）、`backstep`（后跃）和 `windwalk`（疾风步）不扣弹。`firearmProblem` 限制空匣/换弹期间的所有持枪射击技能（变灰），不阻止普通攻击键、印记与后跃；客户端与服务端共用。`technique.weapon/overcharge` 与 `hit.skillFx.pistolShot` 区分枪/弓与后续弹道，`flurryIndex` 指定疾风连射实际结算段（0/1/2，只处理收到的段，不补射、不按到包时间猜段）。
- **箭雨齐射与破空射击**（游侠方向范围技能）：`volleyShot`（8 级，20 专注，12 秒冷却，前方扇形 8 米、半角 30°、最多 6 人、90% 伤害）与 `piercingShot`（15 级，30 专注，16 秒冷却，前方直线 12 米、半宽 0.65 米、最多 6 人、150% 伤害）；范围/角度/宽度/目标数只在 `shared/src/progression.ts` 的 `VOLLEY_RANGE`、`VOLLEY_HALF_ANGLE`、`VOLLEY_TARGETS`、`PIERCING_RANGE`、`PIERCING_HALF_WIDTH`、`PIERCING_TARGETS` 维护。两者客户端优先取当前目标方向、无目标取角色面朝方向，归一化（±1 内、模长 ≥0.5）发 `direction`；服务端缺少方向时回退当前目标方向，仍无目标则拒绝；`castTechnique` 在通用游侠分支前处理，方向内无可攻击目标直接返回 `target` 且不扣专注/冷却/弹药；`tickTechnique` 用 `techniqueShapeTargets` 按形状筛选、逐个 `mageTarget` 与视线检查，扇形按距离、直线按沿方向距离排序取最多 6 个，伤害走 `techniqueDamage`/`dealDamage`。两者均走独立方向判定，不参与任何固定连招。

## 握点、动作与表现

- **挂点**：基础右手 `Weapon_R`（握点为原点，武器朝 +Y）；专用动作使用 `StaffSocket`、`AxeSocket`，两种模式都要保留 `StaffTip`；手枪使用独立 `Pistol_R` 与 `Muzzle`，不改剑的 `Weapon_R`。盾牌将源场景 `shieldGrip` 对准左手 `Shield_L`，五面盾牌分别按真实握把截面由 `node tools/models/build-weapons.mjs --shield-grips` 校准，四阶传奇盾沿用同模型握点；`shieldGripPose` 只覆盖左手手指，所有混合器推进前通过 `updateAnimation` 恢复原姿势再叠加。
- **动作包**：`tools/models/build-combat.mjs` 只读查看器的六体型动作清单与 GLB，默认输出 `local-assets/combat/staff/` 与 `two-hand/`，同步仓库清单；自定义输出只写该目录。`WeaponMotions` 按体型与装备请求序号拒绝过期资源，持杖前跑用全身 `Staff_Run`，移动施法/转向/侧移/后退用分层动作；双手斧交战跑动见 `axeGuard.json`、单手持斧见 `axeCarry.json`，握把角度只来自图鉴 `AxeSocket.gripArc`。手枪六体型均有 `Pistol_Idle_Loop`、`Pistol_Aim_*`、`Pistol_Shoot`、`Pistol_Reload`（来自 Ultimate Gun Pack 原始 OBJ/MTL，经 `build-firearms.mjs` 生成，枪管沿 +Z）。
- **游侠射击表现**：直射箭从当前 `BowRelease` 发出；先同帧采样身体/手臂（身体与手臂单调时钟），再锁定弹道起终点；多重射击共用一次松弦；命中和受击声按 Web Audio 时钟排程，出手前中断不能清理已离弓箭。`BOW_SHOTS` 记录松弦与命中时间（普攻/空射/多重 150ms→310ms；强力 180→340；箭雨齐射 170→330；疾风连射 120/520/920→280/680/1080；破空 220→380），实际冷却/伤害/射程由服务器决定。范围技能复用 `SkillParticles` 批次绘制扇形多箭/直线光束（生成并校形贴图 `range_*.png`、`ranger_shot.png`），不能每次新建几何/材质/灯光；持弓走 `performTechnique`、范围特效和 `bowString`，持枪走 `rangerShot` 再叠范围特效；`onHit` 不为这两个技能补弓箭。箭矢池满或画质限额时优先显示本人与选中目标的箭（低/正常画质 10/24 支），切换目标立即重排。治疗药水生效后若举瓶动作未完即射箭，立即收瓶举弓，药量/消耗/冷却不变。

## 代码入口

- 共享：`packages/shared/src/items.ts`（`attackProfile`）、`classes.ts`、`progression.ts`（`VOLLEY_*`、`PIERCING_*`、`isRangerShot`）、`firearms.ts`（`firearmProblem`）、`protocol.ts`。
- 服务端：`packages/server/src/world.ts`、`professionCombat.ts`（`castTechnique`、`tickTechnique`、`techniqueShapeTargets`、`techniqueDamage`、`rangerMultiplier`）、`characters.ts`。
- 客户端：`packages/client/src/professionPose.ts`、`weaponMotions.ts`、`bowEffects.ts`、`firearmEffects.ts`、`weaponEnchantEffect.ts`、`mageEffects.ts`、`skillParticles.ts`、`shieldGrip.ts`、`entities.ts`、`hud.ts`（弹量/换弹/星火/专注条）。
- 工具/素材：`tools/models/build-firearms.mjs`、`build-staff.mjs`、`build-combat.mjs`、`build-professions.mjs`、`build-effects.mjs`；动作与素材同步见[素材库与跨仓同步](../../overview/materials-pipeline.md)。

## 协议与数据

- 弹药/星火/换弹：`firearmState`（本人可靠）、`reloadPose` / `CharacterInfo.reloadUntil`（他人表现）；`reload` 只是意图，`attack` 只需按键状态；技能消息 `skill`（含 `direction`、`technique`）与表现 `hit`/`attackMiss`/`spellRelease`/`technique` 的字段见 `protocol.ts`。新增弹药/武器状态必须走可靠私有消息，不能从 `hit` 推算。
- 存档：主手武器、宝石、强化、符文随 `inv`/装备列保存；`firearm` 不落库；星穹共鸣不写存档/快照。`Sequence` 中存在 `sparkBonus`、`direction`、`flurryIndex` 等临时字段，断线/换装/死亡立即清理。

## 测试与验收

- 共享：`firearms.test.ts`、`mageWeapons.test.ts`、`progression.test.ts`、`skillProgression.test.ts`、`professions.test.ts`、`twoHanded.test.ts`。
- 服务端：`firearms.test.ts`、`mage.test.ts`、`rangerAoe.test.ts`、`rangerCombo.test.ts`、`rangerMigration.test.ts`、`professions.test.ts`、`skillSystem.test.ts`、`combatSkills.test.ts`、`world.test.ts`。
- 客户端：`rangerAreaSkills.test.ts`、`bowEffects.test.ts`、`weaponMotions.test.ts`、`weaponEnchantEffect.test.ts`、`shieldGrip.test.ts`、`professions`/`professionPose` 相关、`mageTarget.test.ts`、`skillEffects.test.ts`、`skillRangePreview.test.ts`、`weaponAssets` 相关。
- 素材与画面：四职业专项验证、`pnpm capacity ... --professions`、模型/动作基准核对见[素材库与跨仓同步](../../overview/materials-pipeline.md)；技能范围预显示与贴图清单见 `manifest.json`。

## 关联文档

- [四职业](../characters/professions.md)
- [天赋、技能与终极技能](../characters/talents-and-skills.md)
- [战斗规则](../combat/combat-rules.md)
- [装备、套装与九部位](equipment-and-sets.md)
- [玩家图鉴](../../reference/player-catalog.md#主手武器)
