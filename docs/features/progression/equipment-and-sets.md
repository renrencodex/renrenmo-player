# 装备、套装与九部位

## 定位

定义物品与装备的分类、穿戴与替换事务、九个装备位、职业与等级限制、固定属性与套装效果、装备比较/试穿与背包交互。逐件属性与套装效果表见[玩家图鉴](../../reference/player-catalog.md#盾牌与护甲)，掉落概率与随机序列见[装备掉落分档](equipment-drops.md)，军装制作见[军衔套装](military-sets.md)。

## 物品与装备位

- 物品定义集中在 `packages/shared/src/items.ts`；当前共 666 种物品（物品数量以图鉴与代码核对为准）：主手武器、8 面盾牌、483 件护甲（282 件非套装 + 29 套共 201 件套装）与 101 种其他物品。其余包括消耗品、卷轴、货币/徽记/钥匙/锻造材料/委托物资/杂物/珍藏/地面符文等。
- **九个独立装备位**：主手、副手（盾牌）、头部、肩部、胸部、手部、腰带、腿部、足部。行囊 40 个真实格子，金币单独计数（不占格）；仓库 60 格起可扩容到 120（见[个人仓库](../economy/warehouse.md)）。
- **双手与副手互斥**：`isTwoHanded` 覆盖手枪、弓、法杖以及全部战士近战武器（`isTwoHandedMelee` 按 `classOnly === 'adventurer'` 判定）；装备/试穿统一用 `equipmentWithItem`，替换时原子归还互斥副手/手枪到原格，满包则整笔拒绝。旧档保留已穿的斧盾/锤盾，换其他护甲不触发互斥，仍带盾时用单手动作。骑士专用副手盾；战士盾击仍需要副手盾。
- **职业限制**：战士锁甲、骑士板甲、法师布甲、游侠皮甲，拾荒者四职业通用（25 级 + 列兵）。普通与传奇装备可跨职业穿戴，只需满足 `requiredLevel`，但跨职业时**只生效基础护甲与基础攻击**（包括手枪/弓/法杖的基础远程攻击），套装效果、词条、强化加成、法杖法伤、职业技能在该装备上不生效；军装无等级要求、仍只按本职业与目标 `requiredRank` 解锁和制作。职业技能要求本职业原生主手（空手仍可释放嘲讽/增益类），详见[天赋、技能与终极技能](../characters/talents-and-skills.md)。
- **固定属性**：按职业与部位分配，军装按档位、其他装备按最低穿戴等级；不占符文/宝石孔。穿戴后与自动属性、天赋属性和宝石叠加，敏捷总值最高 27（先计职业初始、自动成长与天赋，装备和宝石只补足到上限）；换装不补血/补蓝，超过新上限时截断。装备与宝石的敏捷/生命/法力计算规则见[采矿与铁匠工坊](../world/mining-and-smithing.md)与[玩家图鉴](../../reference/player-catalog.md#装备固定属性)。

## 套装与效果

- 套装共 28 套职业军装（四职业各七档，每套七件含护肩/腰带）+ 通用拾荒者五件；军装与拾荒者的组成与效果见[军衔套装](military-sets.md)。
- **效果计数**：军装七件（头、肩、胸、手、腰带、腿、足）全部计入套装，门槛为 2/4/6 件；护肩与腰带各占独立装备位并同时计入件数，原五件效果移至六件。拾荒者保留 3/5 件例外。混穿军装用 `setEffects` 逐个取同职业第 2、4、6 高档位，不能按同名套装数量推算或叠加；状态栏、光效与装备说明共用 `SET_FX_LABELS`。军装/套装的护甲、特效（如骑士共鸣、战士护盾、法师裂界回响、套装追加伤害）在服务端结算并在客户端表现；套装追加伤害监听 `World.dealDamage` 的实际扣血量，不重复触发攻击音效。
- 废案与历史套装方案已归档到 `docs/history/plans/`，当前效果以 `shared/src/sets.ts` 与图鉴为准。

## 附加系统

- **随机特殊属性**：25 个词条家族（16 数值 / 6 机制 / 3 技能特化），新掉落、宝箱、巨龙、军装制作、功勋兑换、商店和新手装备均随机生成；普通/精良/稀有/传奇 0–1/1–2/1–3/2–4 条，军装按军衔 1–2/1–3/2–4；洗练支持锁定、付费预览、替换或保留，旧装备可付费注入整套；分解返还淬灵砂与基础材料。详见[装备词条与符文](runes-and-affixes.md)。
- **符文**：12 种（新增破军/凝神/坚壁/回春/灵涌/杀意/奥能），初始军装 1、其余 2 孔，上限普通/精良 2、稀有 3、传奇 4，军装随军衔 1/2/3；铁匠付费开孔、指定制作、三合一升档与 8 组单件符文之语。详见[装备词条与符文](runes-and-affixes.md)。
- **宝石**：红/绿/蓝/紫/琥珀/青玉六色全职业通用，主手 1/2/2/3 孔、其他 0/1/1/2 孔，按品质决定；支持全装备镶嵌、三合一升档和分解返还。详见[铁匠强化与宝石](enhancement-and-gems.md)。
- **强化与传奇觉醒**：强化 +12 与品质上限、金币保护模式、祝福值、强化继承、强化节点被动；20 件巨龙传奇 0–3 阶觉醒；详见[铁匠强化与宝石](enhancement-and-gems.md)及下方传奇觉醒说明。
- **传奇觉醒**：`packages/shared/src/awakening.ts` 为 20 件巨龙传奇各定义 0–3 阶副效果，0→1 解锁、2/3 强化；铁匠处消耗龙心余烬、龙魂结晶与金币提升阶数（龙魂结晶来自巨龙达标奖励、每周悬赏交付与分解传奇装备）；阶数随装备、穿戴、掉落、交易和存档保留，并计入 `combatStats` 与随机词条汇总。

## 穿戴、换装与界面

- 穿戴/卸下：服务器校验存活、未写库忙状态、格子/部位/物品/强化/符文/宝石全部匹配；替换时旧装备回到所选原格，行囊满也能换（只要原子归还后放得下）；同款不同强化/符文/宝石可直接交换，两件完全相同才显示「已装备同款」。装备卸下需空格。
- 请求编号：`equip.requestId` 正安全整数，服务端按连接拒绝重复/回退，成功后只在存档确认的 `inv.equipRequestId` 回执一次，失败按原编号 `equipError`；关面板与普通背包刷新保持等待，断线不重发。`discard` 带真实格子、数量、强化、宝石、会话前缀请求号，确认前禁止强化/存仓/出售/装备该格。
- 试穿与比较：`equipmentPreview` 取试穿后的装备、强化、符文、随机特殊属性、全部宝石、祝福值、额外符文孔与觉醒；背包属性对比与铁匠强化预览均按这些完整状态计算。预览、右键菜单、服务端换装共用 `matchesEquipped`（物品、强化、符文、随机词条、宝石、祝福、开孔、觉醒全同才算已装备）。行囊支持按名称/部位/词条/符文/宝石搜索、按类别筛选、详情显示装备评分，并可选择预设槽位保存/应用本地配装预设。点选可穿戴装备弹出操作与属性对比面板（空位两列、替换三列），计入双手换副手影响；符合职业/等级/军衔且纯属性提升的装备显示绿色高亮「可提升」；手机无需悬停即可看详情；拖拽换格与「调整位置」逐步选择兼容手机/键盘。
- 行囊与仓库交互（筛选、搜索、双击/拖拽整组、数量、仓库扩容）见[个人仓库](../economy/warehouse.md)；商店/系统回收/玩家市场见[商店与玩家市场](../economy/shop-and-market.md)；背包中的强化/宝石/符文操作见[铁匠强化与宝石](enhancement-and-gems.md)、[装备词条与符文](runes-and-affixes.md)。

### 整理、换位与丢弃

- **整理背包**：`sortBag` 按装备部位、品质（传奇→稀有→精良→普通）、阶位、物品 ID、强化等级和词条键排序；普通堆叠合并，带强化、宝石或词条的装备各自保留独立一格。整理遇到死亡或待写事务不执行；没有变化时也回发权威 `inv`，有变化则经背包事务确认后发布。
- **整格换位**：`swapBag` / `swapBagSlots` 只交换两个真实格子的整堆，不合并、不拆分；源格为空、格号越界或死亡时无效，并回发权威 `inv` 让客户端结束等待；有在途背包事务时不上交换位。
- **丢弃物品**：右键行囊物品或背包操作可打开游戏内确认弹窗，列出物品、强化等级和将随物品一起丢弃的全部宝石；多堆叠可填数量或点「全部」，默认聚焦「取消」，军装等不可丢弃物品不提供入口。确认后客户端发送带真实格号、物品、原数量、强化等级、预期宝石和会话前缀 `requestId` 的 `discard`；重复或逆序请求编号不会再次扣物。
- **服务端校验**：要求存活、站定、未在移动/寻路/选敌队列且没有待写背包事务，普通战斗脱战满 6 秒、PvP 满 15 秒，丢弃冷却 1 秒；原格物品、数量、强化或宝石变化时拒绝并回 `discardError`（`dead` / `moving` / `combat` / `busy` / `changed` / `noSpace` / `cooldown`）。
- **落点与回执**：丢弃物按固定顺序寻找距角色 1.8 米或 2.4 米的 16 个方向中第一个可走、视线可达且超出 1.2 米拾取半径的位置；找不到落点返回 `noSpace`，不会退回脚下。成功后强化、全部宝石、符文、随机词条、祝福、额外符文孔与觉醒随物品落地，对所有阵营公开，60 秒后消失，并通过 `inv.discarded` 回执和声音提示；物品进入背包事务，确认后才发布。

## 代码入口

- 共享：`packages/shared/src/items.ts`、`classes.ts`、`sets.ts`、`bag.ts`、`enhance.ts`、`runes.ts`、`affixes.ts`、`bonusAffixes.ts`、`awakening.ts`、`attributes.ts`、`discard.ts`、`loot.ts`。
- 服务端：`packages/server/src/world.ts`（装备/卸下/丢弃事务）、`characters.ts`、`balance` 相关、`militaryService.ts`（套装复核）、`pvpLoss.ts`。
- 客户端：`packages/client/src/bag.ts`、`bagActions.ts`、`discardFlow.ts`、`discardDialog.ts`、`equipCompareDialog.ts`、`itemTooltip.ts`、`equipmentModels.ts`、`armorCatalog.json`、`equipmentIcons.ts`、`setStatus.ts`、`setVisuals.ts`、`characterPreview.ts`、`platformPanel.ts`（仓库/商店共用格）。
- 资源/素材：`tools/models/build-items.mjs`、`build-weapons.mjs`、`build-outfits.mjs`、`build-armor` 相关、`outfitCatalog.json`；模型与属性同步规则见[素材库与跨仓同步](../../overview/materials-pipeline.md)。

## 协议与数据

- 消息：`inv`（完整背包+金币+全部装备，含 `equipmentAffixes`、`equipmentBonus`、`equipmentEnhance`、`equipmentBlessing`、`equipmentGems`、`equipmentSockets`、`equipmentAwaken`、`weaponGem`、`runes`）、`equipment`（视野内换装）、`equip`/`unequip`/`discard` 及回执 `equipError`/`inv.discarded`、`attributeState`/`attributeError`、套装/军衔相关 `militaryStatus`、铁匠/洗练/觉醒/开孔等消息。`CharacterInfo.equipment` 随 `enter` 下发，`equipment` 可靠消息覆盖后续换装。
- 存档字段与迁移：`characters.items`、`bag_slots`、装备列（含 `weapon`、`armor`、护肩/腰带、`weaponGem`、`equipmentAffixes`、`equipmentBonus`、`equipmentEnhance`、`equipmentBlessing`、`equipmentGems`、`equipmentSockets`、`equipmentAwaken` 等）由迁移 020、022、024、028、029、033、034、036、042、045–048 等扩展；`isPlainInventory` 同时决定普通背包并发资格与精简 SQL 路径；新增关联字段必须复核两者与 `sharedResource` 顺序。
- 行囊/仓库/穿戴件在拾取、交易、存仓、丢弃、强化、镶嵌事务以背包副本计算，确认后才发布；`carriedItems` 把所有穿戴件计入消耗/拾取对比。

## 测试与验收

- 共享：`items.test.ts`、`armory.test.ts`、`sets.test.ts`、`scavengerSet.test.ts`、`attributes.test.ts`、`twoHanded.test.ts`、`bag` 相关（如有）、`discard.test.ts`、`affixes.test.ts`、`runes.test.ts`、`bonusAffixes.test.ts`、`awakening.test.ts`。
- 服务端：`equip.test.ts`、`armory.test.ts`、`sets.test.ts`、`scavenger.test.ts`、`discard.test.ts`、`discardPersistence.test.ts`、`armorPartsMigration.test.ts`、`saveConcurrency.test.ts`、`saveIsolation.test.ts`、`pvpLoss.test.ts`。
- 客户端：`bagActions.test.ts`、`bagUsability.test.ts`、`bagUpgradeHighlight.test.ts`、`equipCompareBrowser.test.ts`、`itemTooltip.test.ts`、`outfitBatch.test.ts`、`outfitLayers.test.ts`、`skinnedEquipment.test.ts`、`armorCatalog.test.ts`、`armorMotion.test.ts`、`setStatus.test.ts`、`setVisuals.test.ts`、`villageForgeUi.test.ts`。
- 画面验收记录：`docs/history/acceptance/equipment-sets/`、`military-sets/`；改动属性/穿戴规则后跑 `pnpm test`、`pnpm typecheck`、`pnpm build` 与 `pnpm balance`。

## 关联文档

- [装备掉落分档](equipment-drops.md)
- [军衔套装](military-sets.md)
- [装备词条与符文](runes-and-affixes.md)
- [铁匠强化与宝石](enhancement-and-gems.md)
- [武器与枪械法杖](weapons-and-firearms.md)
- [玩家图鉴](../../reference/player-catalog.md#盾牌与护甲)
