# 开发、测试与验收

## 环境与常用命令

需要 Node.js 22+、pnpm 10、PostgreSQL 与 Redis（本地开发默认连接 `packages/server/.env` 指定的开发库与 Redis 1 号库）。所有命令在仓库根目录执行。

| 命令 | 作用 |
| --- | --- |
| `pnpm install` | 安装依赖 |
| `pnpm dev` / `pnpm dev:server` / `pnpm dev:client` | 同时或单独启动服务器（8080）与客户端（5173，被占用时自动顺延） |
| `pnpm start` | 启动服务器，不监听文件变化 |
| `pnpm typecheck` | 三个包的类型检查 |
| `pnpm test` | Vitest 单测，不需要数据库和 Redis；设置 `MMO_TEST_DATABASE_URL` 后可额外验证迁移/回滚/并发 |
| `pnpm build` | 构建客户端到 `packages/client/dist` |
| `pnpm balance` | 离线测算成长、战斗与装备花费，无需数据库 |
| `pnpm fonts:check` / `fonts:build` / `fonts:verify` | 检查/重建/比对网页字库，见[界面字体](../features/interface/typography.md) |
| `pnpm render:profile` | 已构建客户端的本机渲染回归，依赖 Chromium 与 `tools/models`，见[客户端渲染与性能](client-rendering.md) |
| `pnpm preview` | 内存世界本地预览（无需 DB/Redis），打开 `http://127.0.0.1:8791`，支持 `?faction=&class=&level=` 与 `/debug/*` 接口 |
| `pnpm bots --count N --duration S` | 机器人压测（需运行服务器，压测服设 `ANTI_CHEAT=off`） |
| `pnpm capacity --count 1000 --suite` | 分档/场景容量验收，严格标准见下文与[单世界性能](performance.md) |
| `(umask 022 && deploy/deploy.sh)` | 部署已提交代码到本机（仅用户明确要求时，见[部署与线上运维](deployment-and-operations.md)） |

浏览器测试按需安装 `tools/models` 依赖并设置 Chromium 路径环境变量（`MMO_AUTH_TEST_CHROMIUM`、`MMO_CHAT_TEST_CHROMIUM`、`MMO_WEBGPU_TEST_CHROMIUM`）；无头 Chromium 需要 `--use-angle=swiftshader --enable-unsafe-swiftshader` 才有 WebGL。声音听不了时可用 `addInitScript` 记录 `AudioBufferSourceNode.prototype.start` 的缓冲区/偏移/时长，对照 `assets/audio/cues.json` 与请求文件名核对；只是听感仍需人工确认。

### 本地预览与调试接口

`pnpm preview` 用内存 `World` 启动客户端与服务器（不连 PostgreSQL、Redis），默认端口 `8791`；可用 `PREVIEW_PORT`、`PREVIEW_SEED`、`PREVIEW_NEWYEAR=1`（时间固定到 2027-01-02 10:00 北京时间，并预置新年积分与任务进度）、`PREVIEW_SPRING=1`（时间固定到 2027-02-07 21:15 北京时间，高潮期年兽闹春进行中）、`PREVIEW_AFK_IDLE_MS`（缩短挂机猎手判定）和 `PREVIEW_ANTI_CHEAT=1`（开启反脚本）调整。地址参数 `?faction=&class=&level=` 只作用于下一次进场，初始角色默认 15 级、第一章、带装备与 3000 金币及测试材料（矿石、徽记、药水、钢锭、刻符文材料、传送符石、七种营建建材和一张余烬大屋图纸等）。调试接口操作最近入场的在线玩家，可用 `id` 参数指定：

- `GET /stats`：返回在线人数、怪物/掉落数与世界战斗统计（预览按固定步长追帧，`skippedTicks` 为 0）。
- `GET /debug/state`、`/debug/players`、`/debug/monsters`：查看玩家、在场怪物与目标/资源状态。
- `GET /debug/antiCheat`、`/debug/verify`：查看反脚本统计或强制发一次人机验证（无玩家 404，已有待答验证或未开启反脚本 409）。
- `GET /debug/spawn?x=&z=&kind=&level=&elite=1&hp=&damage=`、`GET /debug/boss?hp=`：生成怪物或调整巨龙生命。
- `GET /debug/kill?id=`、`POST /debug/teleport`（JSON `{x,z}`）：使玩家倒地或直接传送（同步视野并请求关键帧）。
- `GET /debug/complete`、`/debug/reject`：把已接每周悬赏标成可交付，或尝试交付未完成条目以验证拒绝。
- `GET /debug/partner`（`?remove=1` 移除）：加入或移除一名 30 级陪练，每秒对玩家当前选中的怪物造成 15 点伤害，用于检查仇恨换目标。

## 新增功能的标准流程

1. **先定规则归属**：能公用的常量、公式、随机序列、消息校验放进 `packages/shared/src/`；不要只在一端实现。更新或新增对应 `shared/test` 用例。
2. **服务端权威与持久化**：在 `server/src/world.ts` 或对应服务模块实现同步判定；凡是改变背包/装备/金币/任务/世界资源的事务都要走现有 `commitInventory`/`transferLoot`/`queueLoot` 等有序事务，确认后再发布；新增表或字段写新的迁移 `.sql`，不要改旧迁移。
3. **协议与客户端**：在 `protocol.ts` 定义消息与严格解码；客户端只提交意图、在 `net.ts`/对应模块更新状态，新增面板/界面复用[界面风格与类名](../features/interface/hud-and-panels.md)，模态用游戏内 `<dialog>`；触屏与桌面布局都要走 `style.css` 的媒体查询与类名，不直接判断 UA。
4. **测试**：新增逻辑测试放对应包的 `test/`，文件名 `.test.ts`。至少覆盖共享纯函数、服务端校验/事务幂等和客户端交互/边界。改数值后跑 `pnpm balance`。
5. **素材同步**：涉及模型/骨骼/动作/材质/贴图/挂点/握姿/音乐/音效/字体时，按[素材库与跨仓同步](materials-pipeline.md)同时改 `renrenmmo-3dview` 仓库、重建预览并双向 `--check`；缺任一仓库或未核对时明确标注待同步/待验证。
6. **文档同步**：在 `docs/features/<领域>/` 新增或更新该功能文档（含规则、代码入口、协议/数据、测试、关联文档），更新 `docs/README.md`、[玩家图鉴](../reference/player-catalog.md)/[成长测算](../reference/growth-balance.md)（如涉及数值）和需要时的[协议、快照与存档](protocol-and-persistence.md)。文档改动与代码同一提交；提交信息标题和正文用中文。
7. **验证**：每次运行 `pnpm typecheck` 和 `pnpm test`；改服务器/协议/同步后跑机器人压测（未知实体为 0、`skippedTicks` 为 0、命中/拾取 > 0）；改客户端画面/交互时做浏览器检查（桌面 + 手机 390×844 竖屏 / 844×390 横屏），无法验证的画面明确说明；改状态栏/面板/输入还要检查手机尺寸与触控。

## 中途产物与验收记录

- 截图、日志、临时脚本、压测输出、导出数据放仓库根目录 `test/`（已忽略），不要放源码目录或用 `.tmp-*` 命名。
- 需要长期保留的验收截图和报告放 `docs/history/acceptance/`（旧记录已归档于此）；现行文档只链接历史记录作追溯。
- 文档与代码不一致时以 `packages/shared/src/` 常量和服务端实现为准，并在同一提交修正文档；旧规则与旧数值只允许出现在 `docs/history/` 或明确标注“历史”的小节。

## 改动后的验证清单

1. 类型检查 + 单测（`pnpm typecheck && pnpm test`）。
2. 服务器/协议/同步改动：机器人压测与必要的容量验收，确认未知实体、跳步、存档失败为 0。
3. 客户端渲染/界面改动：`pnpm build` 后浏览器实看桌面、手机竖屏与横屏；涉及 WebGL/WebGPU 时按[客户端渲染与性能](client-rendering.md)复测。
4. 数值改动：`pnpm balance` 复查并同步[成长测算](../reference/growth-balance.md)与玩家图鉴。
5. 文案改动：`pnpm fonts:check`；新版本改动同时更新 `GAME_VERSION`、README 版本行和 `docs/RELEASE_NOTES.md` 首条（部署测试会校验）。
6. 素材改动：双仓库变更、生成与验证结果写清；不能判定完成时明确列出待同步/待验证项。

## 重点界面/触屏回归清单

- 字体：固定文案变动后 `pnpm fonts:check`；标题/地名/物品名/剧情用思源宋体，界面/按钮/聊天/战斗数字用思源黑体；沿用 `style.css` 六个字体变量，Canvas 地图使用 `mapFonts.ts`；触屏日志操作文字比正文小 1px，手机按钮至少高 24px、平板至少高 26px。
- HUD：小地图下沿时段牌与地图共用点击入口；冒险日志按牌面实际包围盒避让，检查第一帧与重排后的上/中/下三个点击点；操作条与日志共用 HUD 生命周期，两者上沿至少 8px，可用高度不足 48px 临时隐藏日志；展开/进度条/关闭时复查遮挡与浏览器布局错误。窄桌面（`pointer: fine` 且底栏容器 <840px）六入口换到动作栏下方一行六格、图标 16px；容器 <1004px 先隐藏武器信息；鼠标左右键编辑图标为独立 `mouse`，不复用菜单齿轮。
- 玩家营建：用「营建」面板在野外放置、加入和拆除体块，检查材料成本行随背包变化、门正前方阻挡和同格不能站人；选择有门的自有建筑打开「屋内布置」，检查桌面与手机竖屏／横屏的 3D 舞台、家具摆放/移除、镜头拖动和触控点击；在行囊使用余烬大屋图纸，确认物品消耗、图纸提示和部件列表出现余烬顶板／彩绘板／余烬挂件；再用另一账号选择他人建筑点击「参观屋内」，确认只读界面只保留层号切换和镜头操作；清理普通树石后确认对应树木/石块消失且寻路恢复，周围随机物件外观不变。
- 触屏场景交互框：在 568×320 与 600×320 横屏将 HUD 调到 115%，让游侠装手枪、显示专注条并选中另一名玩家；打开营火操作条后确认目标头像能打开玩家菜单、操作按钮和聊天入口可点、显示护盾后不互相遮挡、关闭后恢复聊天记录高度。
- 底栏/操作栏：用真实字库回归 85%/100%/115%；触屏十格始终单页全显（横屏技能区 2×5、窄屏 4×3、竖屏底栏 2×5），四字技能名不裁剪、冷却数字清晰；背包与更多为两枚直达按钮，菜单/邮箱/悬赏/市场/联盟收在「更多」浮层（打开时不隐藏技能格，点外部收起）；快捷栏设置放菜单「系统设置」，编辑器「交换」依次点两格换位；30 级前不显示终极技能占位；触屏日志默认收起为摘要条并可点外部收起；单人队伍缩成小按钮；顶部前线卡片事件变化时展开约 4 秒后缩成小地图下方胶囊，点击打开对战面板。
- 移动端：Playwright `isMobile: true, hasTouch: true` 检查 390×844 与 844×390，另按 `docs/features/characters/controls-and-camera.md` 检查 568×320、761×362、768×540、768×1024、130% 文字、非对称安全区与三档 HUD；双指用 CDP `Input.dispatchTouchEvent` 发两个触点；旧版 WebView 检查 `MMO_AUTH_TEST_CHROMIUM` 下的 `legacyWebView.test.ts`、`viewportHeight.test.ts`；触屏聊天与布局用 `MMO_CHAT_TEST_CHROMIUM` 运行 `chatMobile.test.ts`。
- 无头 Chromium 画面检查参数加 `--use-angle=swiftshader --enable-unsafe-swiftshader`；声音可记录 `AudioBufferSourceNode.prototype.start` 的缓冲区采样率/声道/长度/偏移/时长，对照 `assets/audio/cues.json` 与请求文件名核对，听感需人工确认。截图、日志与临时脚本放 `test/`。

## 机器人压测

服务器运行时执行：

```bash
pnpm bots --count 200 --duration 30
```

脚本会让 N 个机器人登录并在地图上随机走动，附近有怪物时上去打，地上有东西就去捡，血量低于一半时喝药水，捡到武器就拿在手里，离商人不远时去卖掉多余的武器、买药水。每 5 秒报告在线数、视野内的实体数和掉落物数、每个机器人收到的快照数和流量，以及累计的命中、击杀、死亡、拾取、喝药水、装备武器和买卖的次数，结束时打印服务器的统计。

- 机器人的账号是“机器人1”“机器人2”……，第一次运行时自动注册。服务端故意把密码哈希算得慢，200 个账号登录大约要十几秒，登录完才开始计时。
- 这些账号用的是公开的默认密码，只适合本地。对着公开的服务器跑时用 `--password` 换一个。
- `--url` 可以指定别的服务器地址，`--duration 0` 表示一直运行到按 Ctrl+C，`--peaceful` 让机器人只走路、不主动打怪。
- 加上 `--chat` 可让机器人在移动和战斗时轮流发附近、世界、同盟和私聊消息，并统计收到的消息和拒绝次数。
- 机器人很多时会把怪物打光，而且几乎不会死，也用不着喝药水，每个机器人分到的金币也不够买东西。想看死亡、复活、喝药水和买卖，用很少的机器人（比如 30 个跑一分钟），或者自己进游戏试。
- 机器人不带浏览器握手和客户端心跳，开着反脚本时约 20 秒后会收到人机验证并在超时后被断开。压测前请在启动服务器时设置 `ANTI_CHEAT=off`，详见[反脚本与人机验证](../features/interface/anti-cheat.md)。

服务器运行时也可以直接访问 <http://localhost:8080/stats> 看在线人数、活着的怪物数、地上的物品数、命中次数、累计掉落、拾取和买卖的数量，以及 tick 耗时。`/stats` 还返回 `process`（CPU、RSS、事件循环与各 worker 活跃时间）、`dbPool`、`moveWaitMs`、`skippedTicks`、`network`、`gateway`、`saves`、`world.stats`（施法、护盾、药水、枪械、换弹、仇恨等计数）、`chat`（各频道与失败/限流计数）、`growth`、`monsterPathfinds` 和 `antiCheat`；加 `?hist=1` 附带各计时的累计直方图。有玩家在线时，服务端每 5 秒向日志输出一行 `[stats] players=... tick avg/max... skipped=... monsters=... hits=... drops=...`，运维排障可先看 `/stats` 再结合该日志。

排查技能长时间无法使用时，先查看 `/stats` 中的存档指标。

| 指标 | 含义 |
| --- | --- |
| `unsavedCharacters` | 待保存的角色数，另有世界结算待写时加 1 |
| `pendingPvpTransfers` | 共用物品队列长度，包含拾取、用药、换装和世界结算等操作 |
| `saves.oldestPendingTransferMs` | 队列内最早一笔事务已等待的毫秒数 |
| `saves.failedFlushes` | 本进程累计失败的存档批次数 |
| `saves.failingForMs` | 自连续失败开始经过的毫秒数，恢复后归零 |

`workers` 显示实际配置（`pipeline` 为 1 表示启用双组）。`stagesMs` 提供分段耗时，部分阶段重叠，不能相加：

- `tickPaths`、`tickMonsters`、`tickPickupPlan`、`tickPlayers`、`tickEvents` 分别覆盖步首与路径处理、怪物、拾取规划、玩家循环、其余场景与定时事件。`gc` 记录主线程垃圾回收，`chatDispatch` 只计聊天同步处理。
- `pathDispatch` 是移动请求到提交后台，`pathQueue` 是线程池排队，`pathCompute` 为批次计算，`pathRoundTrip` 包含计算及跨线程往返，`pathApply` 是结果返回后到下一步应用。
- `syncCollect`、`syncPack`、`syncCompute`、`syncRoundTrip`、`syncQueue` 区分世界采集、共享缓冲写入、线程计算、线程往返和结果返回后的排队。`syncWait` 是提交到各投递批次开始，`syncDelivery` 是主线程投递一批的时间。控制帧与快照计数见[网络合批说明](network-sync.md)。
- `transferQueue` 记录首次入队到每次派发，分为等候本轮取批的 `transferBatchWait` 和批内等待派发的 `transferDispatch`。`transferWrite` 记录一次写库调用的往返，`transferWait` 记录首次入队到成功确认回调开始（含等待和重试），`transferConfirm` 单列回调执行耗时。普通背包按角色有序并发，遇到军功、世界结算、退装待领或共享资源事务先等在途写入完成。

持续失败时每 10 秒最多记录一次错误。待存档数据只在当前进程内，数据库备份只包含已提交的进度。遇到持续积压时，保留进程并排查日志，确认原队列完成后再切换版本。

### 单机容量验收

使用独立测试世界和独立发压机。发压器把角色分到多个进程，用真实账号、WebSocket、移动、战斗和聊天消息进场。最后一组角色也收到快照后才开始稳态计时。先用短测确认环境，再运行整套验收。

```bash
pnpm capacity --url ws://127.0.0.1:8080/ws --count 50 --duration 60 --scenario mixed --local-cleanup
pnpm capacity --url ws://127.0.0.1:8080/ws --count 2000 --duration 60 --scenario mixed --local-cleanup
pnpm capacity --url ws://测试服地址:8080/ws --count 3750 --suite
```

复测同端口网关时，先核对本机开发库 `dev` 和 Redis 1，在两个终端分别启动测试服和发压器。禁止在生产服压测。

```bash
HOST=::1 PORT=18125 MAX_PLAYERS=3000 WS_GATEWAY_SHARED_PORT=1 WS_GATEWAY_PORT=0 WS_GATEWAY_EARLY_ACK=0 PATH_WORKERS=4 PATH_BATCH_SIZE=32 SYNC_WORKER=4 SYNC_PIPELINE=1 SAVE_CONCURRENCY=4 SYNC_WORKER_VIEWS=0 SYNC_DELTA_REPAIR=0 WORLD_PROFILE=0 ANTI_CHEAT=off pnpm start
pnpm capacity --url 'ws://[::1]:18125/ws' --count 3000 --duration 60 --scenario mixed --local-cleanup
```

分端口模式只用于本机对照。`/ws` 移至指定端口，原端口仍提供 HTTP、账号接口和统计。

```bash
HOST=127.0.0.1 PORT=18080 WS_GATEWAY_PORT=18081 MAX_PLAYERS=3000 WORLD_PROFILE=1 ANTI_CHEAT=off pnpm start
pnpm capacity --url ws://127.0.0.1:18080/ws --gateway-port 18081 --count 2000 --duration 60 --scenario mixed --local-cleanup
```

`--url` 保留原端口，`--gateway-port` 只改变 WebSocket 目的端口。直连对照组将 `WS_GATEWAY_SHARED_PORT` 和 `WS_GATEWAY_PORT` 都设为 0 后重启测试服。同端口与直连均不传 `--gateway-port`。`bots` 也支持同一参数。网关拒收、过载断开、重启或没有写入批次时本档不通过。详见[网关与合批](network-sync.md)。

比较确认策略时保持网关端口不变，仅切换 `WS_GATEWAY_EARLY_ACK=0/1` 并重启测试服。核对 `gateway.earlyAck`、`earlyConfirmed` 和 `unconfirmedBases`。网关忙时每组至多保留一次补采，按 `gatewayCatchups` 统计实际补采次数，`unpostedSnapshots` 应为零。同时比较实收频率、同步等待、Tick、带宽和跳步。提前确认不是客户端收讫，不能当作额外发送量。结果见[单世界性能回归](performance.md)。

| 场景 | 运行方式与观察项 |
| --- | --- |
| 混合玩法 `mixed` | 两阵营分散探索、打怪、拾取和聊天，检查命中和拾取 |
| 村口聚集 `village` | 在归桥城中心集合点集中移动，各档位集结率至少 70%，同时检查视野人数、消息顺序和流量 |
| 热点团战 `battle` | 两方赶往归桥城中心附近集合点，1,000 人档集结率至少 60%（600 人），其他档位至少 70%。必须有 PvP 命中 |

集结率按计时结束时距集结点 16 米以内的角色数除以本档目标人数计算。单场和 `--suite` 使用相同标准，所有场景仍须全员在线。

`--count` 支持 1–4000 人，默认 1000。测试服的 `MAX_PLAYERS` 须覆盖目标人数。`--suite` 按 50、200、500、1000、2000、2500、3000、3500、3750 人依次运行低于目标的档位，再运行目标人数一次，均为混合玩法，每档 10 分钟。首个失败档之后停止升档，从已通过的最高档向下尝试村口 10 分钟、混合玩法 60 分钟和热点团战 60 分钟，直到同一档全部通过。

每份报告分别给出两项判定：

- `ok` 是常规验收，决定升降档与退出码。Tick p95/p99 ≤30/40 ms，移动排队 p95 ≤150 ms，跳帧、未知实体、断链快照、慢连接断开和存档失败均为 0，并通过在线人数、场景、视野和网络等检查。
- 常规验收在 **3000 人档**另要求人均实收快照 ≥9 Hz 且同步等待 `syncWait` P95 ≤130 ms，覆盖单场和 `--suite` 的所有场景。本档没有同步等待样本时不通过。按 `receivedSnapshots` 除以设定的稳态秒数再除以目标人数计算，用取整前的数值判断。60 秒内至少要收到 1,620,000 帧。`snapshotsPerPlayerSecond` 保留两位小数供展示。服务端发送目标仍是 10 Hz。
- `strictOk` 要求 `ok` 通过，且 Tick p95/p99 ≤20/35 ms、移动排队 p95 ≤80 ms、调度延迟 p99 ≤25 ms、人均实收快照 ≥9 Hz（按未取整值判定）、`syncWait` p95 ≤100 ms、完整修复占比 <10%、`transferWait` p99 ≤500 ms。任一必要指标没有本档样本时不通过，不能把未发生的事务当作零延迟。

[12 月 20 日整改验收](performance.md#整改后分档验收2026-12-20)接受了 3000 人普通网关混合玩法短测中实收中位数 8.84 Hz 与 9 Hz 的偏差。后续[视野名单与快照复测](performance.md#视野名单与快照复测2026-12-21)在相同门槛下对比了原版、主线程索引和同步线程候选复用的耗时及峰值内存。主线程按世界分配固定大小的索引，分片只保留当轮实体。在线上限、视野人数和快照目标频率均未调整。

报告按稳态起止的累计直方图差值计算样本数和分位数，主指标样本数见 `tickSamples`、`loopSamples`、`moveSamples`，其他阶段见 `stagesMs` 中的 `count`。服务端提供时，`stagesMs.gc` 显示垃圾回收耗时，`eventLoopUtilization`、`workerUtilization` 为主线程、各工作线程的事件循环活跃时间增量除以实际采样时长。`peakPending`、`oldestPendingMs` 与 `peakPoolWaiters`（数据库连接池等待人数）取稳态起止及每 5 秒采样最大值，不能反映两次采样之间的瞬时峰值。参见[单世界性能回归](performance.md)。

已知测试环境的有效出口带宽时，传 `--egress-mbps 数值`，报告会检查游戏消息峰值是否低于出口的 70%。公网链路、代理开销与真实桌面和手机帧率需要分别测量。建议按通过的长稳测试人数预留 20% 容量。本服按短测结果配置的 3000 人上限尚未验证这项余量。测试端口连接开发库 `dev` 和 Redis 1 时，可以用 `--local-cleanup` 清理本次新建的账号。脚本会等角色存档写完、场上掉落消失后再清理，下一轮可以复用同一个测试世界。

报告中的 `snapshotsPerPlayerSecond` 来自机器人实际收到的快照。服务端按本档增量统计：`repairedFrames` 是完整修复尝试数，`sentRepairedFrames` 仅计成功提交给 WebSocket 的完整修复帧。`fullRepairRatio` 为后者除以同期成功提交的全部快照数 `sentSnapshots`，不把被丢弃的修复或局部修复计入分子。缺少发送计数、没有快照发出、计数回退或相互矛盾时比值为 `null`，不通过严格验收。

`snapshotRates` 按每个发压进程实际稳态时长计算逐人实收频率（最低、P5、中位数），合并同一玩家相邻快照间隔统计 P95/P99。`maxGapMs` 还计入首尾等待，零帧玩家按整个窗口停更。缺进程或样本不一致时整组为 `null`。`revisionCauses` 拆分视野版本失效导致的完整修复，`membershipRepairs` 是 `partialRepairs` 中新增的局部修复次数。开启采样时另有 `profile`，直连可看 `stagesMs.controlWait`，网关模式看 `stagesMs.gatewayInput` 和 `stagesMs.gatewayAck`。三档对照见[单世界性能回归](performance.md)。

`World` 执行权威模拟，`VisibilityManager` 维护实际可见关系，`SnapshotPublisher` 在模拟后发布只读状态。`ReplicationService` 校验后台结果，先提交可靠进出再发快照，`MessageDispatcher` 按已生效的视野广播。开启 `SYNC_WORKER_VIEWS` 时，用 `preparedViews`、`appliedViews` 和 `patchedEntries` 分别核对后台名单差分准备数、采用数和就地修补的进场记录数。它与 `SYNC_DELTA_REPAIR` 独立，均默认关闭。

同步线程忙时保留最近一次同步需求，线程就绪后立刻读取当前世界。若多个同步时刻合并，`coalescedFrames` 会计数。游戏循环跳过的模拟步另记在 `skippedTicks`。消息带宽峰值按 5 秒窗口统计。

手枪混合回归可运行 `pnpm capacity --count 1000 --duration 60 --scenario mixed --pistols --local-cleanup`，团战改成 `--scenario battle`。仅允许本地开发服、dev schema 和 Redis 1，为本次新注册的约一半账号选游侠并预置手枪，两个阵营都有近战和手枪角色；结束后会清理测试账号。报告增加 `pistolShots` 与 `reloadsCompleted`，启用手枪时必须实际发生射击和完整换弹。短时回归不等同于上述长稳容量验收。


v0.9.0 于 2026-12-04 完成本机回环短时回归，使用正常服务器入口、默认两个寻路线程；两场均为 1000 人、约半数持枪，全员进场后各运行 60 秒：

| 场景 | Tick P99 | 移动排队 P95 | 实际射击 | 完成换弹 | 消息带宽峰值 |
| --- | --- | --- | --- | --- | --- |
| 混合玩法 | 12 ms | 95 ms | 948 | 294 | 163.0 Mbps |
| 热点团战 | 18 ms | 61 ms | 1665 | 515 | 160.0 Mbps |

两场的跳帧、未知实体、断链快照和慢连接断开均为 0；测试账号及其会话已清理。此结果用于功能回归，不能替代一小时长稳、公网出口与真实设备性能验收。此次将绕墙寻路批次调整为每线程 32 个，并对可靠控制消息的发送设置每轮时间和数量上限；二进制快照仍会先提交该连接的进出场等可靠消息。
