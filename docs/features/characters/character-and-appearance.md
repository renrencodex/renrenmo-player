# 角色创建与外观

## 定位

覆盖新建角色的阵营/职业/造型选择、局内修改造型、身体与装备的模型遮罩规则、头像与预览，以及 NPC 外观。

## 现行规则

### 创建角色

- 阵营：默认「随机」，首次确认时石溪守望与晨潮同盟各 50%；保存失败重试沿用同一结果，也可在确认前手动指定。两阵营均开放四职业。
- 身体与外观：6 种身体、32 种发型、8 档肤色；支持拖动 3D 预览。键盘方向键选择、Home/End 跳首尾。创建时展示基础身体与入门武器，角色出生为空手，首次向导师接令后领取装备（见[四职业](professions.md)）。
- 新角色出生和卸装后使用 Quaternius 原始基础身体，保留素材自带内衣/短裤，**不自动穿农夫服或纯色紧身衣**；全部卸下时恢复完整基础身体。NPC 单独使用农夫套装外观，不进入玩家装备或背包。
- 系统菜单与角色界面使用 `style.css` 的配色、`public/ui/panel-frame.svg` 九宫格边框和 `icons.svg` 彩色徽章图标；新增图标需同步 `UiIcon` 类型，详见 [HUD 与面板](../interface/hud-and-panels.md)。

### 造型修改与展示

- 在归桥城安全区内、存活、站定时可修改造型，修改会同步给附近玩家并保存；两次修改间隔 10 秒（`APPEARANCE_CHANGE_COOLDOWN_MS`）。
- 本人、目标玩家和账号菜单头像使用实际体型、发型与肤色。头像由 `portraitQueue.ts` 按玩家造型或怪物物种/等级外观缓存并丢弃过期请求。
- 视野内其他玩家与本人使用同一套身体、发型、装备模型与肤色；换发型保留当前骨架与装备。
- 成年男女防具使用大师版七件模型，少年体型沿用原有分件；装备按材质/部位覆盖身体分区（`Shirt`、`UpperSleeves`、`LowerSleeves`、`Hands`、`Pants`、`Boots`、`Hair`、`Eyes` 等），只有整件装备的全部子网格和骨骼绑定成功后才隐藏对应身体部位，卸下或加载失败恢复皮肤。具体模型清单与预览规则见[素材库与跨仓同步](../../overview/materials-pipeline.md#成年男女防具)。
- 角色名称、等级、职业、军衔、称号显示在头像/头顶，抬头称号与头像框叠加显示；外观不影响属性。

### 角色重塑

旧角色首次进入新职业系统时的重塑流程见[四职业](professions.md#老角色怎么处理)：可核对装备调整、符文返还和待领数量，确认按钮在面板打开 0.5 秒后才可点，服务器确认后不可改选。此处只管外观与造型，职业转换和装备映射见该文档。

## 代码入口

- 共享：`packages/shared/src/appearance.ts`、`avatarCatalog.ts`、`classes.ts`、`houseCatalog.json`。
- 服务端：`packages/server/src/characters.ts`、`appearance` 校验与广播（`world.ts` / `messageDispatcher.ts`）、`reshape.ts`。
- 客户端：`characterEditor.ts`、`characterPreview.ts`、`characterCreationDefaults.ts`、`previewStudio.ts`、`portraits.ts`、`portraitQueue.ts`、`equipmentModels.ts`、`outfits` 相关、`skinTint.ts`、`skinSeams.ts`、`bodyBatch.ts`、`hair` 资源。
- 资源：`packages/client/public/models/characters-v2/`、`outfits-v2/`、`characters/`（旧兼容）；发型独立于身体加载。

## 协议与数据

- 建角、造型修改走账号/角色消息（字段由 `protocol.ts` 严格校验），服务端广播 `appearance` 或随 `enter` 携带完整造型；`CharacterInfo` 含职业、等级、军衔、称号、外观与装备。
- 外观不做战斗判定，仅影响模型、头像与预览；体型影响跑步倍数、镜头/模型尺寸与装备适配，不改变客户端与服务器的战斗半径规则（以共享常量为准）。
- 重塑相关写入和装备转换在 `characters` 事务中完成，保留强化与符文；详见[四职业](professions.md)。

## 测试与验收

- 共享/服务端：`packages/shared/test/appearance.test.ts`、`packages/server/test/appearance.test.ts`、`packages/server/test/armorPartsMigration.test.ts`。
- 客户端：`reshapeDialog.test.ts`（需 Chromium）、`characterCreationDefaults.test.ts`、`characterAssets.test.ts`、`characterAssetLoading.test.ts`、`femaleBody.test.ts`、`bodyBatch.test.ts`、`outfitBatch.test.ts`、`outfitLayers.test.ts`、`outfitMaterials.test.ts`、`skinnedEquipment.test.ts`、`skinTint.test.ts`、`portraits.test.ts`、`armorCatalog.test.ts`、`armorMotion.test.ts`。
- 画面与装备变换验收在 `docs/history/acceptance/equipment-sets/`、`docs/history/acceptance/military-sets/`，命令见[素材库与跨仓同步](../../overview/materials-pipeline.md)和[客户端渲染与性能](../../overview/client-rendering.md)。

## 关联文档

- [四职业](professions.md)
- [装备、套装与九部位](../progression/equipment-and-sets.md)
- [HUD 与面板](../interface/hud-and-panels.md)
- [素材库与跨仓同步](../../overview/materials-pipeline.md)
- [客户端渲染与性能](../../overview/client-rendering.md)
