# 春节活动「年兽闹春」

## 定位与状态

春节限时活动，按农历正月初一定义，每年复用：预热「备年」、高潮「驱年」、收尾「元宵」三阶段，包含迎炬门外的守灯驱年年兽世界事件、主城庙会（灯谜走灯阵、寻福灯、舞狮采青、红包灯笼）、年货商店、当期驱年榜与限时增益。活动进度保存在角色 `quests` JSON 的 `spring` 字段；当期驱年榜保存在独立表 `spring_leaderboard`（迁移 `050_spring_leaderboard.sql`）。2027 年活动窗口为北京时间 1 月 30 日 00:00 至 2 月 21 日 00:00（腊月廿三至正月十六），新年主城展示同步延长到元宵结束。

## 现行规则

### 时间轴与阶段

- 所有日期由共享农历表 `LUNAR_NEW_YEAR_DATES`（2025–2040）换算，不依赖运行时 ICU 中国农历；未配置年份默认不开启。
- 正月初一为春节；除夕为正月初一前一天；元宵为正月初一后第 14 天。预热从腊月廿三 00:00 开始，除夕 00:00 进入高潮，正月初七 00:00 进入收尾，正月十六 00:00 活动结束（北京时间）。
- 2027 年：预热 1/30 00:00–2/5 00:00，高潮 2/5 00:00–2/12 00:00，收尾 2/12 00:00–2/21 00:00；正月初一 2/6，除夕 2/5，元宵 2/20。
- 预热「备年」只开放庙会、灯谜、福灯、舞狮、红包灯笼与年兽预告，不刷年兽；年兽场次从除夕（高潮阶段）开始，持续到元宵收官场。活动面板在预热期显示「年兽预告」和除夕 23:30 首场倒计时。
- 小地图左侧「年兽闹春」竖式挂牌与活动面板仅在活动窗口内显示；结束自动隐藏并关闭面板。年货与永久外观跨年保留，年度进度、红包灯笼、每日进度与守岁礼领取年份按农历年/自然日记录。

### 守灯驱年年兽战

- 场地：迎炬门外、南一桥北侧空地，场心 `(342, 428)`，半径 26 米，四盏长明灯在 `(±10, ±8)`，两根铜柱在 `(±16, 0)`；标准地图布局 21，不新增固定碰撞与地图版本。
- 场次：除夕至元宵每晚 21:15–21:27 一场；除夕当晚只有 23:30–23:45 守岁场；元宵 21:15–21:27 收官场。开场前 5 分钟全服预告；特殊场不套用夜间特性。
- 动态人数缩放：年兽生命与当前阶段护盾按场地 40 米内存活在线人数缩放——1–4 人 60%，5–12 人 100%，13 人以上 130%。每 5 秒重新评估，人数跨档时保持当前生命/护盾比例并同步调整上限；`springEvent` 下发 `participants` 与 `scalePct`，HUD/面板显示。
- 年兽：25 级，基础 120,000 生命，三阶段基础护盾 80/100/120；未破盾时受伤 ×0.3（每熄灭一盏长明灯再降低 10% 承伤），破盾后硬直 15 秒并承受 ×1.25 伤害。三阶段生命门槛为 70% / 40% / 10%：对应阶段护盾未破时，年兽生命不会跌破该门槛；破盾后越过门槛立刻进入下一阶段并刷新护盾、召出祟潮；10% 生命进入逃跑或元宵灯阵。单次受击最多造成最大生命 4% 的伤害（含套装追加伤害与铜柱伤害），防止高爆发跳阶段。
- 夜间特性（其余夜晚按日期轮换）：贪食（吞福间隔 ×0.75，打断贡献 +50%；吞福完成后吐出福袋，存在 20 秒，2.4 米内自动抢回，补 1 枚爆竹并加 150 贡献）、多祟（每波祟 +1 且首只为抢灯速度 ×1.15、偷灯读条 ×0.65 的「盗火祟」，击杀贡献 +50%）、厚皮（护盾 +25%，破气贡献 +50%，破盾硬直延长 50% 至 22.5 秒）。
- 爆竹：进入场地自动获得，最多 3 枚，每 5 秒恢复 1 枚；射程 10 米（年兽额外计战斗半径），每次削 12 点护盾或对祟造成 300 固定伤害；吞福读条中命中可打断；逃跑阶段命中使年兽减速 35% 持续 2 秒；元宵灯阵期间年兽受灯火护持，爆竹无效。HUD 显示爆竹剩余次数、「新春纳福」倒计时、就近点灯与切换爆竹目标按钮。
- 年兽技能：开场 20 秒后每 28 秒（第三阶段 22 秒）吞福读条 3 秒，未打断回复 8% 最大生命并震退 9 米内玩家 5 米；每 18 秒对 12 米内最多 3 名玩家落 3 米红圈（1.2 秒预警、55 伤害）；第二阶段起每 28 秒向 16 米内一名玩家直线冲撞（4 米宽、80 伤害），撞上铜柱眩晕 4 秒并损失 30 护盾（无盾时扣 2,000 生命，同样受单次伤害上限和阶段门槛限制）。年兽会在场内追随最近玩家，不会站桩。
- 祟：第二阶段每 35 秒刷 3 只、第三阶段每 30 秒刷 4 只，同时最多 8 只；每只 700 生命，跑向亮着的长明灯读条 1.5 秒抢走灯芯并向场外逃跑（15 秒或离场），击杀后掉落灯芯，玩家靠近 2.2 米自动拾取，再走到熄灭的长明灯 4.5 米内点击点亮（触屏 HUD 可点「就近点灯」）；若祟带灯芯逃出场，8 秒后灯芯回到场中。每熄灭一盏灯年兽减伤 +10%，四盏全灭时祟改为追击玩家。
- 逃跑与结算：普通场 10% 生命时向场外逃跑，持续 20 秒或逃出 40 米边界则遁走；20 秒内击退触发「驱年大捷」。
- 元宵收官场：10% 生命且第三阶段护盾已破时开启 30 秒「元宵灯阵」，年兽原地受灯火护持（无敌），玩家需点亮四盏长明灯；四灯同时亮起即触发烟花终结并直接击退年兽，超时则转为普通逃跑。`springEvent.finaleInMs` 与 HUD/面板显示灯阵倒计时。
- 贡献：实际伤害 ×1、破气 ×25、打断吞福 200、击杀祟 200、拾取灯芯 50、点亮长明灯 250、有效承伤 ×0.5（每人最多计年兽 5% 最大生命）、引撞铜柱 300、抢回福袋 150、四灯全亮 150（30 秒冷却）、连续打断吞福 150；贡献 ≥ 600 且最后 60 秒有有效行为即达标。
- 奖励：击退达标 80 年货、60 金币、120 经验与 30 分钟「新春纳福」，大捷额外 +20 年货；遁走达标 48 年货、60 金币、120 经验；贡献前三额外 40 年货与精铁矿 ×2（仅击退成功）；至少两名达标队员同队时每人额外 +20 年货（击退/遁走均生效）；击退大捷且未承伤年兽伤害额外 +10 年货；元宵收官场成功额外 +20 年货。经验先结算，奖励事务确认后再发布升级与经验进度。守岁礼按角色存档的 `newYearGiftYear` 只发一次，服务器在初一 00:00 后 60 秒内重启也不会重复领取。
- 停战：年兽出现到退场后 30 秒，以年兽为圆心 30 米内（退场后以最后位置为圆心）玩家互相不能造成伤害、发起单挑邀请、累积悬赏热度或结算击杀悬赏；区域外恢复正常 PvP。场景以淡金圆环标出停战边界。
- 驱年榜：每次场次结算后按达标贡献更新每位角色当期最高贡献，保留前 20 名并落库 `spring_leaderboard`；击退成功时全服公告贡献前三。初火台旁新增驱年榜木牌，活动面板显示前 10 名；`springBoard` 消息在登录/重连与榜单变化时下发。

### 庙会

- 灯谜走灯阵：东北广场三块谜牌（`SPRING_RIDDLE_STANDS`），每块牌旁 A 红 / B 金 / C 青三根答案灯柱；每天三题（预热/高潮用春节题池，收尾用元宵题池，按日期轮换），走到对应灯柱 4.5 米内点击作答。答对 20 年货并点亮；答错该题当天锁定；三题全对额外 20 年货并刷新 30 分钟「新春纳福」。每天北京时间 0 点重置。
- 寻福灯：每天在 10 处地标（初火台、四门牌楼、四组花灯、祈福墙）按日期确定一处福灯，走到 5.5 米内点击得 10 年货并刷新 30 分钟「新春纳福」，每天一次。
- 舞狮采青：每晚 19:50–20:05 沿主街路线巡游，初一与元宵 12:30–12:45 加场；玩家靠近巡游舞狮 10 米内每 6 秒拾取 +2 年货，每日上限 20；靠近时播放醒狮锣鼓合成音效。
- 红包灯笼：主城 12 盏红包灯笼，每盏每角色每活动年只能拆一次；除夕、初一、元宵各获得 3 次拆包机会（离线也会在下次刷新累计，上限 9 次）；走到 5.5 米内点击拆开，随机 18–88 年货，开出 88 触发限流全服鸿运公告。
- 守岁：除夕 23:55–00:00 全服每秒提示守岁倒计时（`springFx` 的 `countdown`）；00:00 全服公告与新春提示，在线玩家获得 20 年货并把「新春纳福」刷新到 60 分钟；每名角色每个农历年仅一次。
- 新春纳福：最大生命 +15、对怪物伤害 +1%，持续 30 分钟；重复获得取较晚到期时间，死亡不掉，下线时间照常计算；HUD 与面板显示图标和剩余时间；不影响 PvP，仅对怪物伤害生效。
- 地图标记与导航：小地图和世界地图显示年兽场地、今日未领福灯、灯谜阵、未拆红包灯笼（有次数时）与舞狮巡游动态标记；活动面板提供「动态标记与一键前往」按钮，点击关闭面板并沿可寻路路线前往。

### 年货商店

- 年货为角色绑定活动代币，跨年保留。活动窗口内可在面板兑换：头像框「瑞狮迎春」300（永久）、称号「驱年人」300（永久）、称号升级「驱年宗师」150（需先拥有「驱年人」，永久）、春节坐骑「瑞狮踏春」500（永久，移速 +20%）、背饰「福灯锦囊」350（永久）、灯火归桥图纸 600（`blueprint_spring`，解锁 `spring` 部件：红灯笼、福字牌、春联挂幅）、花灯庭院图纸 500（`blueprint_spring_garden`，解锁 `springGarden` 部件：花灯拱门、灯影屏风、烟花架）、春节烟花 ×3 18（`spring_firework`，使用后在当前位置绽放，1.5 秒冷却）、年夜饭 20（即时获得 30 分钟「新春纳福」，不占背包）、精铁矿 ×3 40、裂隙结晶 ×3 50、龙心余烬 100、镀金秘钥 80、强效治疗药水 ×3 30。永久外观、坐骑、背饰与图纸每个角色限购一次，材料与烟花可重复兑换；图纸可交易。
- 头像框、称号、背饰、坐骑在游戏菜单「账号」页佩戴/卸下/骑乘，活动结束后仍可使用；`selectFrame` 的 `a=2` 选择春节头像框，`selectTitle` 的 `a=3` 选择「驱年人」、`a=4` 选择「驱年宗师」，`selectBack` 的 `a=1` 选择「福灯锦囊」；`mount` 消息可携带 `mount: 'spring'` 指定骑乘春节坐骑。
- 新增春节坐骑、背饰、称号升级、花灯庭院部件与烟花物品；年兽/祟目标框使用专属头像与机制说明，不再显示蛮牛/软泥图鉴信息。

### 模型与界面素材

- 年兽 `monster_nian.glb`：112,032 三角、20 节点、14 材质、4 贴图，含 `Body/Neck/Head/Jaw/EarL/R/Mane/LegFL/FR/BL/BR/KneeFL/FR/BL/BR/TailBase/Mid/Tip/RibbonL/R` 与 `Idle/Walk/Move/Attack/Hit/Cast/Death` 七段动作；红鳞织锦、金角、火焰鬃毛、背脊金焰、胸前「年」字护心镜、金爪与上卷火焰尾。
- 祟 `monster_su.glb`：37,242 三角、12 节点、11 材质、2 贴图，含 `Idle/Walk/Move/Attack/Hit/Cast/Death`；兜帽、红脸傩面、弯角、金须、破袍披风、上卷火焰尾与肩侧悬挂的盗来宫灯。
- 坐骑 `mount_spring.glb`：96,370 三角、21 节点、13 材质、4 贴图，含 `Idle/Walk/Gallop/Move`；彩扎醒狮头、额镜「瑞」、红金鬃圈、大铜铃、织锦鞍毯与「瑞」字侧徽、鞍侧宫灯、火焰尾，鞍座按游戏骑乘位 `RIDE_SEAT_Y=0.64`、`RIDE_SEAT_Z=-0.16` 对齐。
- 背饰 `back_spring_lantern.glb`：12,326 三角、8 材质、2 贴图；织锦福袋、背面「福」字圆牌、金线束褶、红绸垂带、铜钱与玉佩、右侧暖光宫灯。
- 界面图：透明中心红金云纹头像框 `spring-frame.png`、金漆称号 `spring-title.png`、红漆金边牌匾 `springMaster-title.png`，以及年兽/祟目标头像 `spring-nian.png`、`spring-su.png`。
- 制作源与重建见[素材库与跨仓同步](../../overview/materials-pipeline.md)：图鉴 `scripts/spring-festival.mjs` 输出到 `generated/spring-festival/`，游戏 `tools/models/build-spring-festival.mjs` 同步并生成 `public/models/spring-festival-manifest.json`；`--check` 逐字节核对。

## 代码入口

- 共享规则：`packages/shared/src/lunar.ts`（农历换算表）、`packages/shared/src/springFestival.ts`（阶段、场次、年兽/祟/爆竹数值、缩放与门槛、贡献、奖励、灯谜题库、地标、巡游路线、红包灯笼、商店、存档清洗与视图类型）、`packages/shared/src/festival.ts`（头像框/称号/背饰/坐骑类型与元数据）、`packages/shared/src/quests.ts`（`spring` 存档）、`packages/shared/src/items.ts`（春节烟花、花灯庭院图纸）、`packages/shared/src/buildingCatalog.ts`（`springGarden` 与花灯拱门/灯影屏风/烟花架）、`packages/shared/src/newyearCity.ts`（主城窗口延长到元宵）、`packages/shared/src/protocol.ts`（`spring`/`mount`/`festival` 消息校验与 `eventKind`/`eventVariant`/`back`）。
- 服务端：`packages/server/src/world.ts` 的春节事件状态机（`tickSpringEvent`、`springAction`、年兽/祟 AI、动态缩放、阶段门槛与伤害上限、长明灯/灯芯/福袋、元宵灯阵、停战、贡献与奖励结算、守岁礼、驱年榜更新与增益）、`entityProjection.ts`（`eventKind`/`eventVariant`）、`monsterAi.ts`/`separation.ts`（跳过活动怪物）；`springLeaderboardStore.ts`（榜单读写）；`index.ts` 与 `scripts/preview.ts` 分发 `spring`/`mount`/`festival` 消息，`PREVIEW_SPRING=1` 固定到 2027-02-07 21:15 预览。
- 客户端：`packages/client/src/springPanel.ts`（活动面板、局部状态更新、阶段切换重绘、一键前往与驱年榜）、`springFestivalScene.ts`（庙会灯谜/福灯/舞狮/红包灯笼/年兽场地可点击物件、地面红圈/冲撞路径/吞福范围/停战边界/烟花/福袋与盗火祟光点、初火台驱年榜木牌）、`hud.ts`（「年兽闹春」挂牌、年兽首领栏、爆竹/就近点灯/切换目标按钮、增益倒计时与年兽/祟目标框）、`game.ts`（消息与场景接线、动态地图标记、音效播放）、`entities.ts`（年兽/祟模型、春节坐骑、背饰与宗师称号显示）、`minimap.ts`/`worldMap.ts`（春节动态标记）、`scene.ts`（场景挂载）、`gameMenu.ts`（外观/背饰/坐骑佩戴）、`synth.ts`/`sound.ts`（春节合成音效）、`style.css`。
- 素材：图鉴 `scripts/spring-festival.mjs` 制作年兽、祟、瑞狮踏春坐骑、福灯锦囊与五张界面图，产物在 `generated/spring-festival/`；游戏 `tools/models/build-spring-festival.mjs` 同步为 `public/models/monster_nian.glb`、`monster_su.glb`、`mount_spring.glb`、`back_spring_lantern.glb`、`spring-festival-manifest.json` 与 `public/ui/spring-frame.png`、`spring-title.png`、`springMaster-title.png`、`spring-nian.png`、`spring-su.png`。

## 协议与数据

- 客户端消息 `{ t: 'spring', op, a?, b? }`，`op` 为 `riddle`（a=谜牌 0–2，b=灯柱 0–2）、`bless`、`redPacket`（a=灯笼 0–11）、`shop`（a=商店下标）、`cracker`（a=目标实体 id，0 表示最近年兽/祟）、`lantern`（a=长明灯 0–3）；`decodeClientMsg` 严格校验字段与范围，全部只表达意图，伤害、破气、随机年货和距离由服务端判定。`mount` 消息新增可选 `mount: 'newyear' | 'spring'`，`festival` 新增 `selectBack`。
- 服务端消息：`springError { reason }`（新增 `requires`、`finale`）、`springEvent { event }`（新增 `nianX`、`nianZ`、`bags`、`su`、`participants`、`scalePct`、`finaleInMs`）、`springSelf { self }`、`springFx { fx }`（新增 `bag`/`finale`/`firework` 类型与 `radius`）、`springNotice { text }`、`springBoard { entries }`（驱年榜）；`CharacterInfo` 增加可选 `eventKind`、`eventVariant` 与 `back`，`styleState` 增加 `back`。
- 存档：`QuestState.spring`（`version`、`currency`、`owned`、`buffUntil`、`eventYear`、`day`、`riddleSolved`、`riddleFailed`、`riddleBonus`、`blessed`、`paradeClaimed`、`paradeAt`、`redPacketDates`、`redPacketOpened`、`newYearGiftYear`）随角色任务 JSON 保存；`MetaState` 增加 `backs`/`back` 与 `mounts` 中的 `spring`、`titles` 中的 `springMaster`。驱年榜保存在 `spring_leaderboard`（`year`、`character_id`、`name`、`score`、`updated_at`）。协议 65，地图布局 21、快照版本 3、宝箱布局 8 不变。

## 测试

- `packages/shared/test/springFestival.test.ts`：农历换算与 2027 日期、三阶段边界、预热无年兽与场次、缩放/门槛/伤害上限常量、灯谜/福灯/舞狮/红包灯笼配置、存档跨日跨年、守岁年份、商店与外观/背饰/称号升级。
- `packages/server/test/springFestival.test.ts`：灯谜答错锁定/连中三元、福灯与红包次数与随机范围、商店购买与前置/坐骑/背饰/图纸/烟花使用、年兽缩放/门槛/单次上限/破盾/连续打断/祟与灯芯/四灯奖励/引撞铜柱/停战/击退结算与升级同步、夜间特性、元宵灯阵与烟花终结/超时逃跑、组队奖励、超时遁走、驱年榜恢复、守岁礼重启不重复。
- `packages/client/test/springFestival.test.ts`：场景仅标准主城启用、年兽/祟/坐骑/背饰模型动作与界面图片存在，并核对 `spring-festival-manifest.json` 与发布文件摘要；`packages/client/test/synth.test.ts` 覆盖新增合成音效；`newyearCity` 测试更新到元宵结束。
- 自动验收：`pnpm typecheck`、`pnpm test`、`pnpm fonts:check`、`pnpm build`；`PREVIEW_SPRING=1` 浏览器检查桌面与 390×844 / 844×390 面板、HUD、地图标记、年兽/祟/坐骑/背饰模型与年兽场地；机器人压测记录见 `docs/history/acceptance/spring-festival/README.md`。图鉴仓库已同步并通过 `node scripts/spring-festival.mjs --check`、`node tools/models/build-spring-festival.mjs --check` 与 `generated/game-baseline.json` 登记；因本机未安装图鉴基础包 `material-store/` 与扩展包，`materials:verify`、`extend:verify`、`generate:preview --check`、`fonts:verify` 待验证。新增音效为本地程序合成，听感未人工确认。

## 关联文档

- [每日任务与元旦活动](daily-and-newyear.md)
- [世界地图](../world/world-map.md)
- [HUD 与面板](../interface/hud-and-panels.md)
- [界面字体](../interface/typography.md)
- [音乐与音效](../interface/audio.md)
- [素材库与跨仓同步](../../overview/materials-pipeline.md)
- [协议、快照与存档](../../overview/protocol-and-persistence.md)
