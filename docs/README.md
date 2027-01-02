# 《人人大陆·裂隙余烬》开发文档

> 当前工作区版本：**v1.68.0**　游戏协议：**64**　地图布局：**21**　快照版本：**3**　宝箱布局：**8**
>
> 文档以代码和共享规则为最终依据。这里是全部文档的总索引、新人阅读路线和文档编写约定。

## 新人快速阅读路线

1. 先看[玩法总览](overview/gameplay-overview.md)：玩家一局游戏会接触到哪些系统。
2. 再看[架构与工作原理](overview/architecture.md)：服务器权威、三端分工、世界循环和主要约束。
3. 开始开发前读[开发、测试与验收](overview/development-and-testing.md)：命令、测试、验收和新增功能的标准步骤。
4. 涉及协议、快照、数据库和存档时读[协议、快照与存档](overview/protocol-and-persistence.md)。
5. 需要改某个系统时，直接打开下文“功能文档”中对应的那一篇；每篇都列出规则来源、服务端/客户端入口、协议与存档、测试和关联系统。
6. 需要核对玩家可见数值和文案时看[玩家图鉴](reference/player-catalog.md)和[升级与装备成长](reference/growth-balance.md)。
7. 历史方案和旧验收统一在 `history/`，只用于追溯，不作为现行规则依据。

## 文档目录

### 整体文档

| 文档 | 内容 |
| --- | --- |
| [玩法总览](overview/gameplay-overview.md) | 玩家可见功能的全景说明（原 README 功能总览），按系统链接到功能文档 |
| [架构与工作原理](overview/architecture.md) | 客户端/服务器/共享包分工、权威服务器、世界循环、同步与存档不阻塞原则 |
| [协议、快照与存档](overview/protocol-and-persistence.md) | 协议版本、消息校验、二进制快照、数据库迁移、事务与存档键 |
| [客户端渲染与性能](overview/client-rendering.md) | 登录到入场、画质与渲染管线、角色合批、WebGPU、渲染回归方法 |
| [网络同步与合批](overview/network-sync.md) | 控制消息合批、网关、断线重连与排查 |
| [单世界性能](overview/performance.md) | 压测口径、调度、网关与分档性能记录 |
| [开发、测试与验收](overview/development-and-testing.md) | 环境与命令、机器人压测、容量验收、新增功能流程、测试与文档同步 |
| [部署与线上运维](overview/deployment-and-operations.md) | 发布流程、版本说明、线上配置、备份和回退 |
| [素材库与跨仓同步](overview/materials-pipeline.md) | 素材来源、生成脚本、模型/音频/字体/动作导入与跨仓库核对 |

### 功能文档

每篇按“定位 → 现行规则 → 代码入口 → 协议与数据 → 测试 → 关联文档”组织，部分较早迁移的文档已补充现状说明。

#### 角色与操作

| 文档 | 内容 |
| --- | --- |
| [账号与登录](features/characters/account-and-auth.md) | 注册登录、会话、顶号、离线排队、改密、封禁、入场与重连编号 |
| [角色创建与外观](features/characters/character-and-appearance.md) | 建角、阵营、身体/发型/肤色、成年人防具、造型编辑、头像 |
| [四职业](features/characters/professions.md) | 职业定位、属性、初始装备、重塑、护肩腰带拆分、老角色迁移 |
| [天赋、技能与终极技能](features/characters/talents-and-skills.md) | 四职业资源、路线与天赋、技能等级、30 级终极技能、跨职业装备 |
| [操作、触屏与镜头](features/characters/controls-and-camera.md) | 八种电脑操作预设、鼠标技能格、触屏布局、右键菜单、镜头 |
| [移动、寻路与停步](features/characters/movement-and-pathing.md) | 服务器权威移动、键盘/摇杆预测、绕障、停步确认、位置纠正 |
| [自动战斗、自动拾取与导航](features/characters/automation-and-navigation.md) | 空闲自动索敌、手动攻击续报、自动拾取、冒险日志寻路、长途导航 |

#### 世界与场景

| 文档 | 内容 |
| --- | --- |
| [世界地图](features/world/world-map.md) | 布局 21、归桥城、遗境、桥与河道、世界地图/小地图、地图交互 |
| [玩家营建](features/world/player-buildings.md) | 商店建材、逐块建造/拆除、清树石、动态寻路视线、门后屋内布置、图纸解锁与公开参观 |
| [昼夜与自然环境](features/world/day-night-and-environment.md) | 服务器昼夜相位、天色与影、地表细节、生态与区域音效联动 |
| [传送阵](features/world/teleport.md) | 传送阵、费用、操作、读条/站定校验与客户端表现 |
| [北二桥物资争夺](features/world/north-bridge-relics.md) | 物资箱、守卫、护送、争夺、交付、遗迹物资与存档 |
| [营地、宝箱与场景交互](features/world/camps-chests-and-interactions.md) | 交互框、共享宝箱、常燃营火、休息、场景资源预算 |
| [林场与伐木](features/world/forestry.md) | 四处林场、伐木/劈柴/点火、共享规则与存档 |
| [采矿与铁匠工坊](features/world/mining-and-smithing.md) | 矿脉、铁心洲争矿、矿镐、四次落镐与实现验收 |

#### 战斗与 PvP

| 文档 | 内容 |
| --- | --- |
| [战斗规则](features/combat/combat-rules.md) | 攻击判定、命中、防御/护盾、状态、治疗、死亡复活、专注/怒气/圣能等资源 |
| [怪物系统](features/combat/monsters.md) | 物种、等级技能、抗性、AI 状态机、精英词缀、梗怪、刷新与回城 |
| [南三桥巨龙](features/combat/dragon-boss.md) | 公共首领、阶段技能、贡献、奖励持久化与重置 |
| [仇恨、贡献与掉落分配](features/combat/threat-and-loot.md) | 仇恨表、嘲讽、承伤贡献、组队掉落、独占与公开窗口、掉落随机序列 |
| [PvP：单挑、决斗场、前线与热度](features/combat/pvp.md) | 单挑、1v1 决斗场、裂隙前线、悬赏热度、每周对战积分与商店 |

#### 成长与装备

| 文档 | 内容 |
| --- | --- |
| [装备、套装与九部位](features/progression/equipment-and-sets.md) | 物品分类、九装备位、双手/副手、套装效果、军装与跨职业限制 |
| [装备掉落分档](features/progression/equipment-drops.md) | 通用池、职业散件、巨龙奖励、随机数顺序与验算 |
| [武器与枪械法杖](features/progression/weapons-and-firearms.md) | 弓/手枪/魔铳/法杖、弹匣换弹、星火、星穹共鸣、绑定与协议 |
| [装备词条与符文](features/progression/runes-and-affixes.md) | 25 类随机特殊属性、洗练预览/注入/解绑、12 种符文、开孔/合成/符文之语 |
| [铁匠强化与宝石](features/progression/enhancement-and-gems.md) | +12 强化/保护/祝福/继承/节点、六色多孔宝石、开孔、工坊面板 |
| [军衔套装与职业散件](features/progression/military-sets.md) | 军装制作、升阶/改制、混穿结算、拾荒者与老角色回退 |

#### 经济、社交与任务

| 文档 | 内容 |
| --- | --- |
| [平台与邮箱总览](features/economy/platforms.md) | 平台共享状态、消息和入口界面 |
| [商店与玩家市场](features/economy/shop-and-market.md) | 商人、系统补给/回收、上架、砍价、成交税与手续费 |
| [个人仓库](features/economy/warehouse.md) | 仓库容量、分类搜索、存取、扩容、存档与界面 |
| [邮箱](features/economy/mail.md) | 寄信、金币/物品附件、手续费、过期退回、系统邮件 |
| [悬赏](features/economy/bounty.md) | 玩家悬赏发布、接取、交付、击杀悬赏与冷却 |
| [联盟](features/economy/alliance.md) | 创建、审核、等级/任务/商店/分红/Boss/联赛/宣战 |
| [主线与委托](features/quests/story-and-quests.md) | 八章主线、调查点、冒险者告示牌委托、剧情对话与回顾 |
| [每周悬赏](features/quests/weekly-bounty.md) | 周一刷新六条悬赏、交付奖励、刷新费用、跨周规则 |
| [每日任务与元旦活动](features/quests/daily-and-newyear.md) | 每日任务、长期成就、岁启新元、新年主城、外观与坐骑 |
| [春节活动「年兽闹春」](features/quests/spring-festival.md) | 农历三阶段、守灯驱年年兽战、灯谜走灯阵、寻福灯、舞狮采青、红包灯笼与年货商店 |
| [组队](features/social/party.md) | 四人队伍、邀请、招募板、开放世界共享、队聊入口 |
| [聊天](features/social/chat.md) | 频道、附近气泡、私聊、未读与草稿、系统公告与管理员公告 |
| [军衔与军功](features/social/military-ranks.md) | 军衔晋升、军功来源、助攻、周榜/军需、战团功勋兑换与称号 |

#### 界面与质量

| 文档 | 内容 |
| --- | --- |
| [HUD 与面板](features/interface/hud-and-panels.md) | 头像/目标框、动作栏、菜单、弹窗与对话框、布局与缩放约定 |
| [音乐与音效](features/interface/audio.md) | 曲目、短声、事件映射、混音与素材来源 |
| [界面字体](features/interface/typography.md) | 字体分工、字号、字库裁剪、构建授权与检查 |
| [反脚本与人机验证](features/interface/anti-cheat.md) | 可疑信号、验证弹窗、超时锁定、开关与测试 |

### 参考与内容

| 文档 | 内容 |
| --- | --- |
| [玩家图鉴](reference/player-catalog.md) | 物品、装备、技能、怪物、地图与规则的玩家向速查 |
| [升级与装备成长](reference/growth-balance.md) | 经验曲线、升级节奏、换装与强化测算 |
| [主线设定](reference/story-setting.md) | 世界观、地名与后续章节设定（含剧透） |
| [《裂隙余烬》故事全文](reference/rift-embers.md) | 卷一完整故事 |

### 版本与历史

| 文档 | 内容 |
| --- | --- |
| [版本说明](RELEASE_NOTES.md) | 按版本记录玩家更新；最新版本须与 `GAME_VERSION` 一致（测试和部署脚本依赖此文件路径） |
| [历史归档](history/README.md) | 历史设计方案、旧验收记录、旧更新速览与截图资源 |

## 文档编写与同步约定

- **一个功能一篇文档**：新增系统时，在 `docs/features/<领域>/` 下新增文档，并在本索引登记；不要只把规则写进 README 或 AGENTS。
- **统一结构**：至少包含“定位与状态 / 现行规则 / 代码入口 / 协议与数据 / 测试 / 关联文档”。规则只写当前生效版本，历史方案放入 `history/`。
- **唯一事实来源**：规则常量和数值以 `packages/shared/src/` 为准；文档引用具体文件名、常量名和协议字段，改代码时同一提交更新对应文档。
- **跨文档同步**：改协议同步[协议、快照与存档](overview/protocol-and-persistence.md)；改数值同步[玩家图鉴](reference/player-catalog.md)和[成长测算](reference/growth-balance.md)；改素材同步[素材库与跨仓同步](overview/materials-pipeline.md)并核对图鉴仓库。
- **必须保留的路径**：`docs/RELEASE_NOTES.md` 被客户端构建、字体脚本、部署脚本和测试直接读取；`README.md` 必须保留 `当前游戏版本为 **v...**` 的格式；`docs/acceptance` 的历史资源已归档到 `docs/history/acceptance/`。
- **验收产物**：临时截图和日志放仓库根目录 `test/`（已忽略）；需要长期保留的验收材料放到 `docs/history/acceptance/`。
- **版本号**：发布前同步 `packages/shared/src/constants.ts` 的 `GAME_VERSION`、README 版本行和 `docs/RELEASE_NOTES.md` 首条记录；协议、地图和宝箱布局版本分别按需递增。
