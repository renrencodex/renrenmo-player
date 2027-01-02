# 装备词条、随机特殊属性与符文

## 定位

装备有两套互不冲突的附加层：**随机特殊属性**（装备自身携带，可洗练、注入）与**符文**（可自由拆装，并可开孔、合成、组成符文之语）。两者都不改变装备基础属性，数值按汇总上限封顶。代码入口在 `packages/shared/src/bonusAffixes.ts`、`affixes.ts`、`items.ts`、`runes.ts`、`bag.ts`。

## 随机特殊属性

- **25 个词条家族**：16 个数值（生命上限、护甲、武器/普攻伤害、法术伤害、暴击率、暴击伤害、技能冷却缩减、资源回复、基础属性、移动速度、拾取半径、休整效率、采集效率、金币/材料获取、经验获取、稀有掉落）、6 个机制（受击护盾、命中溅射、技能回流、低血减伤、控制抵抗、营火脉冲）、3 个技能特化（技能伤害、技能冷却、技能效果）。定义和每档数值见 `BONUS_AFFIX_DEFS`。
- **数量与档位**：普通 0–1、精良 1–2、稀有 1–3、传奇 2–4 条；军装按军衔档位 1–2、1–3、1–4、2–4 条。档位 Ⅰ–Ⅳ，普通为主，精良可到Ⅱ，稀有可到Ⅲ，传奇与高阶军装可到Ⅳ。类别权重 60% 数值 / 30% 机制 / 10% 技能特化；无职业装备不会生成技能特化（权重回落到数值/机制）。技能特化只落到该装备职业可用的技能。允许同类重复叠加，由全局硬上限封顶（`BONUS_NUMERIC_CAPS`、`BONUS_MECHANIC_CAPS`）。
- **产出来源**：怪物装备掉落、宝箱、巨龙掉落、军装制作、功勋兑换、商店购买、新手装备都会按独立 `bonusRandom` 生成随机词条，不改变既有掉落随机序列。旧装备与白板装备保持原样，可在背包/铁匠处付费注入整套（至少 1 条）。
- **洗练**：整件重洗数量、类型和档位；可锁定任意已有词条（不能锁满上限），每锁 1 条额外消耗 1 份淬灵砂，并使金币费用 +50%。基础费用 `ceil(阶位/2)` 淬灵砂、`50 × 阶位` 金币；军装按军衔档位、传奇按八阶计。付费后先显示候选预览，玩家选择替换或保留原词条；无额外保底。
- **注入与分解**：注入费用为基础洗练 ×2（`ceil(阶位/2)×2` 淬灵砂、`100 × 阶位` 金币），给没有随机词条的装备注入整套。分解非军装会退回全部符文和宝石并产出淬灵砂与基础材料；强化投入不返还。
- **淬灵砂绑定**：淬灵砂默认绑定且不可丢弃，在商人处消耗 1 张解绑凭证与 200 金币可整叠解绑；解绑后可交易（玩家市场、邮件、悬赏奖励），使用后剩余整叠重新绑定并重新禁止转移。军装角色绑定，不可丢弃、邮寄、悬赏转交或上架交易。
- **战斗与 PvP**：数值贡献计入 `combatStats` 与随机词条汇总；服务端另存 `pvpStats` 用于玩家对玩家结算。PvP 中随机词条的伤害、法术、暴击、护甲、冷却、技能特化、受击护盾、低血减伤、控制抗性与机制数值按 ×0.5 计入（先按原规则封顶再折半，觉醒等独立系统不折半），探索类（拾取、休整、采集、金币/材料、经验、稀有掉落、营火脉冲）在 `pvpStats` 中归零；机制内置冷却 ×1.5（受击护盾 12→18 秒、命中溅射 5→7.5 秒、技能回流 8→12 秒，见 `BONUS_MECHANIC_RULES` 与 `bonusMechanicCooldown`）；吸血、反甲已有 PvP 折减只结算一次，不二次减半。

## 符文

- **12 种符文**：锋锐（暴击率）、裂伤（暴击伤害）、汲血（吸血）、棘甲（反甲）、威慑（仇恨，不进战斗属性）、破军（护甲穿透）、凝神（技能冷却缩减）、坚壁（受到伤害降低）、回春（受治疗与休息回复）、灵涌（资源回复）、杀意（低血目标增伤）、奥能（法术伤害）。档位数值见 `AFFIX_VALUES`，汇总上限见 `AFFIX_CAPS`。
- **孔位**：初始军装 1 孔、其他装备 2 孔；上限普通 2、精良 2、稀有 3、传奇 4，军装随军衔最高 1/2/3（列兵–上等兵 1、下士–上士 2、少尉及以上 3，`runeSockets`、`runeSocketCap`、`nextMilitarySocketRank`）。旧装备无开孔字段时保留初始两孔。铁匠可付费开启下一孔：金币 `100 × 阶位/军装档位 × 目标孔位`，材料依次为精铁矿 ×2（第二孔）、裂隙结晶 ×2（第三孔）、龙心余烬 ×1（第四孔）。
- **制作**：取消随机三选一，改为指定制作——粗刻符文（5 级，150 金 + 磨刀石 ×3、铁链 ×2）制作Ⅰ档；精雕符文（15 级，320 金 + 精铁矿 ×2、守军骨片 ×2、裂隙结晶 ×1）制作Ⅱ档；龙纹符文（25 级，600 金 + 裂隙结晶 ×3、龙心余烬 ×2）制作Ⅲ档。玩家在铁匠面板选择符文种类直接得到成品。
- **合成与野外掉落**：3 枚同种同档符文可在铁匠处合成 1 枚高一档（Ⅰ→Ⅱ 50 金，Ⅱ→Ⅲ 200 金）。普通野怪 0.6% 概率掉Ⅰ档符文；精锐 1.5% 概率，70% 为Ⅰ档、30% 为Ⅱ档；12 种等概率，独立随机源。拾取后直接进入符文袋；符文袋按「种类_档位」计数、不占背包格。
- **镶嵌与拆卸**：免费、随时可换；同一装备不能镶两枚同种符文，符文档位不能超过装备品质上限（普通 1、精良 2、稀有/传奇 3）。目标可为背包格或已穿戴部位。
- **符文之语（单件内同时具有指定种类即生效）**：锋锐+裂伤 暴伤 +3%；锋锐+汲血 吸血 +1.5%；棘甲+坚壁 减伤 +1.5%；破军+杀意 低血增伤 +5%；凝神+灵涌 冷却缩减 +2%；坚壁+回春 减伤 +2%；汲血+杀意+破军 吸血 +2%；锋锐+裂伤+奥能+凝神 冷却缩减 +2%。拆掉任意一枚即失效。
- **PvP 与上限**：吸血与反甲在 PvP 中减半，单次回复/反弹另有最大生命比例上限；所有符文加成受 `AFFIX_CAPS` 封顶，吸血只按实际造成伤害回血。

## 数据与协议

- 背包格使用 `BagStack.bonus`（随机词条）、`BagStack.affixes`（符文）、`BagStack.openedSockets`（额外开孔数）；装备位使用平行的 `equipmentBonus`、`equipmentAffixes`、`equipmentSockets`，随换装、整理、存仓、丢弃、交易与存档搬运。
- 消息：`bonusInject`、`bonusReforge`（立即洗练兼容）、`bonusReforgePreview` + `bonusResolve`（预览、替换或保留）、`dismantleItem`、`unbindStack`、`runeCraft`、`runeMerge`、`runeOpen`、`runeSocket`、`runeUnsocket` 以及 `bonusPreview` / `runeError` 回执。客户端消息都在 `decodeClientMsg` 严格校验字段与格子范围。
- 迁移：`042_equipment_bonus.sql`（`equipment_bonus`、`pvp_drops.bonus`）、`045_equipment_blessing.sql`、`046_equipment_sockets.sql`、`047_equipment_gems.sql`、`048_equipment_awaken.sql`。

## 代码入口与测试

- 共享：`bonusAffixes.ts`、`affixes.ts`、`runes.ts`、`bag.ts`、`protocol.ts`。
- 服务端：`world.ts`（`bonusInject`、`bonusReforge`、`bonusReforgePreview`、`bonusResolve`、`runeCraft`、`runeMerge`、`runeOpen`、`runeSocket`、`runeUnsocket`、`unbindStack`）、`worldInteractions.ts`（宝箱随机词条）、`dragonStore.ts`。
- 客户端：`itemTooltip.ts`、`bag.ts`、`game.ts`、`hud.ts`、`enhancePanel.ts`。
- 测试：`shared/test/bonusAffixes.test.ts`、`runes.test.ts`、`server/test/equipmentBonus.test.ts`、`client/test/itemTooltip.test.ts`、`bagUsability.test.ts`。

## 关联文档

- [铁匠强化与宝石](enhancement-and-gems.md)
- [装备、套装与九部位](equipment-and-sets.md)
- [军衔套装](military-sets.md)
- [采矿与铁匠工坊](../world/mining-and-smithing.md)
