# AGENTS.md

给在这个仓库里工作的 AI 编程助手看的开发约束与索引。项目介绍、运行步骤和全部文档入口见 [README.md](README.md) 与 [docs/README.md](docs/README.md)。

## 项目结构

- `packages/shared`：客户端和服务器共用的协议、常量与游戏规则（直接引用 TS 源码，无构建步骤）。
- `packages/server`：权威游戏服务器（Node.js + `ws`，`tsx` 运行），PostgreSQL 存账号/角色，Redis 存会话与登录/反脚本记录。
- `packages/client`：浏览器客户端（Three.js + Vite）。
- `docs/`：**唯一系统文档来源**，每个功能有独立文档；`docs/history/` 为历史归档，不作为现行规则依据。
- `docs/RELEASE_NOTES.md`、`README.md` 版本行被构建/字体/部署/测试直接读取，路径和格式不能改。

## 先读什么

| 任务 | 必读文档 |
| --- | --- |
| 了解全貌 | [玩法总览](docs/overview/gameplay-overview.md)、[架构与工作原理](docs/overview/architecture.md) |
| 改代码/测试/提交 | [开发、测试与验收](docs/overview/development-and-testing.md) |
| 改协议、快照、数据库/迁移 | [协议、快照与存档](docs/overview/protocol-and-persistence.md) |
| 改画面/性能/网络 | [客户端渲染与性能](docs/overview/client-rendering.md)、[网络同步与合批](docs/overview/network-sync.md)、[单世界性能](docs/overview/performance.md) |
| 改界面/操作/触屏 | [HUD 与面板](docs/features/interface/hud-and-panels.md)、[操作、触屏与镜头](docs/features/characters/controls-and-camera.md) |
| 改素材/模型/音频/字体 | [素材库与跨仓同步](docs/overview/materials-pipeline.md)、[界面字体](docs/features/interface/typography.md)、[音乐与音效](docs/features/interface/audio.md) |
| 发布/线上 | [部署与线上运维](docs/overview/deployment-and-operations.md)（只有用户明确要求才部署） |
| 春节活动 | [春节活动「年兽闹春」](docs/features/quests/spring-festival.md) |
| 具体功能 | [功能文档索引](docs/README.md#功能文档) |

## 命令与验证

都在仓库根目录执行：

```bash
pnpm install
pnpm dev          # 服务器 (8080) + 客户端 (5173)
pnpm typecheck    # 三个包类型检查（还必须保持 noUnusedLocals/noUnusedParameters/verbatimModuleSyntax 通过）
pnpm test         # Vitest，不需要数据库和 Redis
pnpm balance      # 离线成长、战斗与装备测算
pnpm build        # 构建客户端
pnpm fonts:check  # 改固定文案/菜单/指南/版本摘要后检查字库
pnpm render:profile --scene battle --device landscape  # 已构建客户端的本机渲染回归
pnpm bots --count 50 --duration 15   # 机器人压测，需要服务器运行；压测服设 ANTI_CHEAT=off
pnpm capacity --count 1000 --suite   # 独立测试服常规验收，标准见 docs/overview/performance.md
(umask 022 && deploy/deploy.sh)      # 仅用户明确要求时部署本机
```

每次改动后至少运行 `pnpm typecheck` 和 `pnpm test`。服务器/协议/同步改动还要跑机器人压测，确认“快照里的未知实体”和 `skippedTicks` 都为 0 且命中/拾取 > 0。客户端画面/交互改动要做无头 Chromium 检查（WebGL 需 `--use-angle=swiftshader --enable-unsafe-swiftshader`），状态栏/面板/输入还要看手机 390×844 与 844×390；做不了就在回复里明确说画面没有验证过。声音听感无法自动验证，改了合成参数要说明没有听过。完整测试矩阵和验收步骤见[开发、测试与验收](docs/overview/development-and-testing.md)。

## 文档同步（硬要求）

- 每次改代码都在**同一提交**更新受影响的文档：至少检查 `README.md`、`docs/` 和本文件相关说明、数值、命令、示例与验收记录。
- 每个功能有独立文档在 `docs/features/<领域>/`；统一包含定位、现行规则、代码入口、协议与数据、测试、关联文档，并在 `docs/README.md` 登记。不要把详细规则只写进 README/AGENTS。
- 改掉率、价格、等级段、协议、命令或目录结构时全局搜索旧值并替换；旧机制/旧数值只允许放进 `docs/history/` 或明确标历史的小节。
- 文档与代码冲突时以 `packages/shared/src/` 常量和服务器实现为准。无法验证的文档项在回复和文档里明确写出。

## 提交与产物

- Git 提交信息标题和正文用中文（文件名/代码标识符可保留原文）。
- 截图、日志、临时脚本、压测输出、中间数据统一放仓库根目录 `test/`（已忽略），不要放源码目录、不要用 `.tmp-*` 命名。
- 需要长期保留的验收截图和报告放 `docs/history/acceptance/`，不留临时目录。
- 不提交 `packages/server/.env`（含数据库密码，已忽略）。

## 必须遵守的工程红线

**服务器权威与协议**

- 客户端只发送意图（`moveTo`、`target`、`attack`、`skill`、`use`、`equip`、`unequip`、`buy`、`sell`、平台/任务/社交等），位置、血量、法力、背包、装备、金币、任务、掉落、冷却一律由服务器计算；禁止新增“客户端上报位置/伤害/拾取/存活”的消息。
- 每种客户端消息都必须在 `packages/shared/src/protocol.ts` 的 `decodeClientMsg` 严格校验字段类型和范围，校验不过就丢弃。协议、地图布局、宝箱布局、快照版本各自独立递增（见[协议、快照与存档](docs/overview/protocol-and-persistence.md)）。
- `World.tick` 及调用链必须同步，不访问数据库/Redis；`server/src/index.ts` 的 `enter()` 读完会话/存档后到 `world.join` 之间不能插入 `await`。`World` 不依赖 `ws`/`pg`/`redis`，`CharacterStore` 只依赖 `Queryable`。

**移动、战斗与同步**

- 普通移动只有 `moveTo` 一个入口；追击由客户端 `targeting.ts` 发 `moveTo`，服务端不替玩家追目标。技能位移必须走 `combatMotion` 与共享曲线。客户端停步/保持距离常量必须小于服务端射程。
- 血量和死亡以快照为准，`hit`/`heal`/`attackMiss`/`threatState` 等只做表现，可丢弃；可靠控制消息必须先于引用实体编号的二进制快照提交。慢连接积压按 1 MiB/8 MiB 限制丢弃/断开。
- 共享规则/常量/寻路/随机序列只在 `packages/shared/src/` 维护；不在一端硬编码另一份。掉落随机数顺序固定，新增掉落必须放在原有读取顺序之后。
- 服务器事务在数据库确认后才发布结果；失败用同一凭据幂等重试；只对明确数据错误（SQLSTATE 22 类/23514）隔离重试。迁移只新增更大编号 `.sql`，不改旧迁移；查询一律参数占位符。
- 账号/安全：密码只存 scrypt 哈希，Redis 只存令牌哈希并以 `KEY_PREFIX` 命名键；改密/封禁按 `auth_version` 原子失效旧会话；不把密码、令牌、连接串写进日志或错误信息。Redis 的键只操作带 `mmo:` 前缀的键；不要对共用数据库/Redis 执行 `DROP`/`TRUNCATE`/`FLUSHALL` 或重启服务。

**界面与素材**

- 配色/面板边框/图标风格/按钮类名沿用 `style.css` v1.51 原版橄榄墨绿主题层，不另立色板；新增图标同步 `UiIcon`；不恢复 `test/ui-redesign-backup/`。详见[HUD 与面板](docs/features/interface/hud-and-panels.md)。
- 游戏内提示/确认/输入用游戏样式 `<dialog>` + `showModal()`，禁止 `alert`/`confirm`/`prompt`；模态默认聚焦取消按钮；不可撤销操作设置防连点保护。
- 触屏布局用 `style.css` 末尾的 `pointer: coarse`/`orientation: landscape` 媒体查询，不在脚本判断手机；旧版 Android WebView 兼容（`--viewport-height`、不使用必须的 `:has()`/容器查询/原生 `dvh`）见[操作、触屏与镜头](docs/features/characters/controls-and-camera.md)。
- **素材变更必须同步两个仓库**：因游戏需求新增/替换/修改/移除音乐、音效、模型、骨骼、动作、材质、贴图、装备挂点或握姿时，同一任务同步 `/root/workspace/renrenmmo-3dview`（含脚本参数变化）。素材库先改游戏所用资源时也要同步游戏。按[素材库与跨仓同步](docs/overview/materials-pipeline.md)做双向生成与 `materials:verify`/`extend:verify`/`generate:preview --check` 核对；缺任一仓库、文件不一致或检查未执行时明确标注待同步/待验证。禁止手改生成物或把字体原件写进素材库；游戏发布资源只由工具生成。
- 固定文案/菜单/指南/版本摘要变更后运行 `pnpm fonts:check`，缺字按[界面字体](docs/features/interface/typography.md)重建并双向核对。UI 文本使用 `style.css` 六个字体变量与 `mapFonts.ts`；具体字号/触控尺寸约束见该文档。

**发布与线上**

- 发布前递增 `packages/shared/src/constants.ts` 的 `GAME_VERSION` 小版本号，同步 `README.md` 版本行，并在 `docs/RELEASE_NOTES.md` 顶部新增玩家说明（格式见[部署与线上运维](docs/overview/deployment-and-operations.md)）。尚未上线的版本写 `待发布`；部署脚本只替换最新一版的 `待发布`，已上线版本保留实际切换时间。
- **仅当用户明确要求时才部署或重启线上服务**（会断开在线玩家）。线上代码在 `/opt/renrenmmo/current`，配置 `/etc/renrenmmo/env`（0600），systemd 服务 `renrenmmo`，监听 `[::1]:5173`。部署用 `(umask 022 && deploy/deploy.sh)`，只能修改脚本不手改 systemd 单元。
- 本机开发 `.env` 必须指 `dev` schema 与 Redis 1 号库；线上是 `mmo` 数据库 `public` schema 与 Redis 0 号库，手工操作前先确认连接串。部署脚本已登记的 027–038 不兼容迁移会在切换前自动备份；039–048 尚未纳入自动备份，首次跨越前须按[部署与线上运维](docs/overview/deployment-and-operations.md)手工备份数据库和地图种子。不要启动旧发布目录中的部署脚本或直接回退不支持新存档的版本。

**代码风格**

- `tsconfig` 开启 `verbatimModuleSyntax`（类型导入写 `import type`）、`noUnusedLocals`、`noUnusedParameters`。
- 注释、日志和玩家文案用中文；注释解释“为什么这样做”而非复述代码。
- 日志错误信息用 `server/src/errors.ts` 的 `errorText`（`err.message` 常为空）。
- 新增逻辑测试放对应包 `test/`，文件名 `.test.ts`；数据库/Redis 测试用完清理创建的账号，测试账号只用公开默认密码在本地环境。
