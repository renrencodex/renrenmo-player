# renrenmo-player

前往 [renrencodex/renrenmo-player](https://github.com/renrencodex/renrenmo-player) 浏览《人人大陆1》的源码或参与开发。原仓库 PR 记录已归档到[历史归档](docs/history/plans/PULL_REQUESTS.md)。

**《人人大陆·裂隙余烬》**（《人人大陆1》）是 [人人Codex 平台](https://renrencodex.com/) 开发的开源产品，主要用于技术交流和品牌推广。这是一款奇幻冒险 3D 网页 MMO 原型，采用 pnpm workspaces 单仓库，全部用 TypeScript 编写。

项目目前处于原型阶段，当前游戏版本为 **v1.69.0**（工作区代码版本，线上版本以实际部署与游戏性能栏为准）。近期更新和老角色注意事项见[版本说明](docs/RELEASE_NOTES.md)。

> **文档入口：完整开发文档、新人阅读路线和全部功能文档见 [docs/README.md](docs/README.md)。**
> 玩家规则速查：[玩家图鉴](docs/reference/player-catalog.md)；成长测算：[升级与装备成长](docs/reference/growth-balance.md)；故事设定：[主线设定](docs/reference/story-setting.md)与[故事全文](docs/reference/rift-embers.md)。

## 快速了解

- **文档导航**　[整体文档](docs/README.md#整体文档)（架构、协议与存档、渲染、网络同步、性能、开发测试、部署运维、素材）和[功能文档](docs/README.md#功能文档)（每个功能一篇）。
- **世界观**　现行布局 21：724×724 米七桥河谷中央是唯一主城**归桥城**（96×64 米石砌城墙、四门、八栋可进入商铺、城心初火台），城外有石溪遗境、晨渡遗境与分级刷怪、铁心洲、南三桥等。见[世界地图](docs/features/world/world-map.md)与[主线设定](docs/reference/story-setting.md)。
- **角色与战斗**　四职业（战士/骑士/法师/游侠）各有资源、天赋路线、技能等级与 30 级终极技能；电脑支持鼠标走位与 WASD/方向键八种预设，支持鼠标技能格，手机支持竖屏点地与横屏双拇指。见[四职业](docs/features/characters/professions.md)、[天赋与技能](docs/features/characters/talents-and-skills.md)、[操作与镜头](docs/features/characters/controls-and-camera.md)。
- **成长与装备**　30 级累计 79,170 经验；九装备位、职业散件、军衔套装、符文/宝石、铁匠强化；装备可跨职业穿戴但只生效基础攻防。见[装备与套装](docs/features/progression/equipment-and-sets.md)、[铁匠强化与宝石](docs/features/progression/enhancement-and-gems.md)。
- **战斗内容**　七种野怪 + 4 只稀有精英 + 26 个网络梗怪刷新位、南三桥巨龙、仇恨与组队掉落分配、1v1 决斗场、裂隙前线与悬赏热度；世界地图按等级与物种标出怪物和稀有怪刷新倒计时。见[怪物系统](docs/features/combat/monsters.md)、[仇恨与掉落](docs/features/combat/threat-and-loot.md)、[PvP](docs/features/combat/pvp.md)。
- **世界玩法**　昼夜与环境、传送阵、采集/林场/共享宝箱/营火、北二桥物资争夺、玩家营建、主线八章与委托、每周悬赏、每日任务、元旦活动与春节活动「年兽闹春」。见[世界地图](docs/features/world/world-map.md)、[营地与交互](docs/features/world/camps-chests-and-interactions.md)、[玩家营建](docs/features/world/player-buildings.md)、[主线与委托](docs/features/quests/story-and-quests.md)。
- **经济与社交**　仓库、系统补给/回收、玩家市场与砍价、邮箱、悬赏平台、联盟、组队、聊天、军衔与军功。见[平台与邮箱总览](docs/features/economy/platforms.md)、[组队](docs/features/social/party.md)、[聊天](docs/features/social/chat.md)。
- **技术与运维**　服务器权威 20Hz 模拟、共享规则、二进制快照与网关合批；浏览器 Three.js（默认 WebGL 2，可试 WebGPU）与离线素材/字库/音频流水线。见[架构](docs/overview/architecture.md)、[协议与存档](docs/overview/protocol-and-persistence.md)、[客户端渲染](docs/overview/client-rendering.md)、[部署运维](docs/overview/deployment-and-operations.md)。

## 安卓 APP 下载与联系我们

[下载人人大陆安卓 APP 1.0（APK）](https://download.renrencodex.com/renren-land-player.apk)。在游戏登录页和介绍站首页点击「下载 APK」或扫码即可下载，无需先登录。APP 1.0 是安装包版本，游戏版本见登录页版本说明。

欢迎交流玩法、源码学习和二次开发。使用微信扫描下方二维码添加作者个人微信或加入交流群；点击图片可查看原图。

| 作者个人微信 | 微信交流群 |
| --- | --- |
| [<img src="docs/images/author-wechat.jpg" alt="作者个人微信二维码" width="320">](docs/images/author-wechat.jpg) | [<img src="docs/images/wechat-group.jpg" alt="人人Codex 微信交流群二维码" width="320">](docs/images/wechat-group.jpg) |

**如果微信群二维码过期，请先添加作者个人微信，再联系作者加入交流群。**

## 技术栈与环境要求

| 部分 | 用到的技术 |
| --- | --- |
| 客户端 | TypeScript、Three.js、Vite |
| 服务器 | TypeScript、Node.js、`ws`、`tsx` |
| 存储 | PostgreSQL（账号、角色、平台状态）、Redis（登录会话、反脚本计数） |
| 工程 | pnpm workspaces、Vitest |

- Node.js 22 或更高（开发用 24）
- pnpm 10
- PostgreSQL（开发用 18）
- Redis 7 或更高（开发用 8）

## 快速开始

1. 安装依赖：`pnpm install`
2. 在 PostgreSQL 中建账号和数据库：

   ```sql
   CREATE ROLE mmo LOGIN PASSWORD '换成你的密码';
   CREATE DATABASE mmo OWNER mmo;
   ```

3. 复制 `packages/server/.env.example` 为 `packages/server/.env` 并填写连接信息。表结构不用手建，服务器启动时自动执行 `packages/server/migrations/`。
4. 启动：`pnpm dev`（同时启动服务器 8080 与客户端 5173；线上占用 5173 时开发客户端会自动换端口）。
5. 用两个无痕窗口或不同浏览器打开 <http://localhost:5173>，各注册一个账号即可互相看到。

登录/注册等待上限 20 秒；登录页和继续游戏页空闲时不加载 Three.js。完整账号、入场加载和触屏布局说明见[账号与登录](docs/features/characters/account-and-auth.md)、[客户端渲染与性能](docs/overview/client-rendering.md#从登录到入场)。

## 常用命令

都在仓库根目录执行。完整说明、测试矩阵和验收流程见[开发、测试与验收](docs/overview/development-and-testing.md)。

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` / `pnpm dev:server` / `pnpm dev:client` | 同时 / 单独启动服务器与客户端 |
| `pnpm start` | 启动服务器，不监听文件变化 |
| `pnpm typecheck` | 三个包的类型检查 |
| `pnpm test` | Vitest 单测（无需数据库和 Redis） |
| `pnpm build` | 构建客户端到 `packages/client/dist` |
| `pnpm balance` | 离线成长、战斗与装备测算 |
| `pnpm fonts:check` / `fonts:build` / `fonts:verify` | 检查/重建/比对网页字库 |
| `pnpm render:profile` | 已构建客户端的本机浏览器渲染回归 |
| `pnpm preview` | 内存世界本地预览（`http://127.0.0.1:8791`，无需 DB/Redis） |
| `pnpm bots --count 50 --duration 15` | 机器人压测（需运行服务器，压测服设 `ANTI_CHEAT=off`） |
| `pnpm capacity --count 1000 --suite` | 分档/场景容量验收，标准见[单世界性能](docs/overview/performance.md) |
| `(umask 022 && deploy/deploy.sh)` | 部署已提交代码到本机（仅用户明确要求时，需要 root） |

## 配置

服务器读取环境变量，本地先加载 `packages/server/.env`，已存在的环境变量优先。常用项：`DATABASE_URL`（必填）、`REDIS_URL`（必填）、`PORT`（默认 8080）、`HOST`、`STATIC_DIR`、`MAP_SEED`（默认 20261127）、`MAX_PLAYERS`、网关与线程/存档并发开关、`ANTI_CHEAT`。完整表格、线上环境和备份回退规则见[部署与线上运维](docs/overview/deployment-and-operations.md#环境变量服务器)和[开发、测试与验收](docs/overview/development-and-testing.md)。游戏参数在 `packages/shared/src/constants.ts`，怪物在 `monsters.ts`，物品与价格在 `items.ts`。

## 目录结构

```text
packages/
  shared/   客户端与服务器共用的协议、常量、物品、地图、寻路与各系统规则
  server/   权威服务器：入口/主循环、世界模拟、怪物 AI、视野与快照、账号与存档
            migrations/ 数据库迁移（只增不改）；scripts/ 压测与平衡脚本
  client/   浏览器客户端：场景、镜头、输入、背包/面板、音效、网络预测与登录
            public/ 模型资源；src/assets/audio/ 配乐与音效
docs/       完整文档（入口 docs/README.md；history/ 为历史归档）
deploy/     部署脚本（仅用户要求时执行）
tools/      素材/模型/音频/字体构建脚本
```

## 测试、部署与素材

- 开发/测试/验收流程与新增功能步骤：[开发、测试与验收](docs/overview/development-and-testing.md)
- 发布与线上运维：[部署与线上运维](docs/overview/deployment-and-operations.md)
- 渲染与性能回归：[客户端渲染与性能](docs/overview/client-rendering.md)、[网络同步](docs/overview/network-sync.md)、[单世界性能](docs/overview/performance.md)
- 素材库与跨仓同步：[素材库与跨仓同步](docs/overview/materials-pipeline.md)（模型、动作、音频、字体规则和构建命令见该文档）
- 反脚本：[反脚本与人机验证](docs/features/interface/anti-cheat.md)

## 源码许可与署名

《人人大陆》采用 **MITNC-1.0 + 人人Codex 附加许可协议**（MITNC-1.0 with RenrenCodex Additional Terms）。[MIT + NO CLAUDE 主许可](LICENSE)、[附加署名协议](ATTRIBUTION.md) 和[商业运营附加协议](COMMERCIAL.md) 三者同时适用。这是本项目制定的源码可用许可，适用于人人Codex 拥有版权或获准按这些条款发布的原创代码、界面素材和合成声效实现。

- **商业运营**　以直接或间接获取经济利益为目的提供游戏服务时，须在人人Codex平台部署并持续运行负责游戏世界状态和战斗等最终判定的核心服务端。平台外商业运营须事先取得相关权利人的明确书面授权。商业运营附加协议中的平台要求优先于主许可的一般授权。
- **使用和分发**　获授权者可学习、修改、分发和非商业开服，自行选择开发工具和部署环境。复制或分发整份作品或实质性部分时，须保留版权声明、三份协议全文（含主许可第 2 条）及 [NOTICE](NOTICE) 中的原作署名。可合并为接收者能读取的一份文件。
- **游戏内署名**　向公众提供游戏或有用户界面的衍生版本时，请在登录页、「关于」或用户可直接查看的版权页至少一处标明原作《人人大陆》、开发者人人Codex 和官网。可以并列署名自己的修改，品牌使用规则见 [TRADEMARKS.md](TRADEMARKS.md)。
- **授权范围**　[MITNC-1.0 原文](https://github.com/the-shop/mitnc/blob/c60939f0d38bcd3368c16680de33d2cf96adb87a/LICENSE) 第 2 条排除 Anthropic、其关联方及该条列出的其他主体。独立开发者使用工具的条件见第 2(c) 条。本项目的许可不符合 [OSI 开源定义](https://opensource.org/osd)。此前已获授权的版本仍按原条款执行，第三方内容继续适用各自的许可。

登录页和游戏菜单的「关于」均可查看许可与署名。开发服务器和客户端构建通过 Vite 从仓库文件生成 `/licenses/renrenmmo.txt`。单独分发网页客户端时请保留 `licenses/` 目录。

游戏站点的 [robots.txt](packages/client/public/robots.txt) 对 [Anthropic 公布的三种抓取程序](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler)（`ClaudeBot`、`Claude-User`、`Claude-SearchBot`）及许可中列出的 `Claude-Web`、`anthropic-ai` 声明禁止抓取全站，其他爬虫不受这些规则限制。部署后应能从游戏域名根路径 `/robots.txt` 读取该文件。规则依赖爬虫主动遵守，服务器不会据此拒绝请求。

Quaternius 的人物、基础动作、怪物、自然模型、三维道具和装备模型，以及第三方动物毛皮贴图和登录背景，适用各自的 CC0 或公有领域条款。可选的持械动作包适用人人大陆素材库随附的专有内容许可。游戏内附的思源和 Noto 字体子集使用 SIL 开源字体许可 1.1。完整清单见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

欢迎提交 Issue 和 Pull Request。新贡献的授权和第三方内容登记要求见 [CONTRIBUTING.md](CONTRIBUTING.md)。
