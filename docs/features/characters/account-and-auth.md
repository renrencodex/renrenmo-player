# 账号与登录

## 定位

负责从打开页面、注册/登录、选角或建角，到进入世界、顶号、断线重连和修改密码的完整账号链路。所有角色数据和背包以服务器存档为准，客户端本地只保存会话令牌引用与界面设置。

## 现行规则

- **注册与登录**：HTTP 接口 `POST /api/register`、`/api/login`。账号名先做 NFKC 归一化并去首尾空白，长度 2–16 个字符，只允许文字、数字和下划线；密码 6–72 位（不做去空格或归一化），服务端只保存 scrypt 哈希。登录状态 7 天内免密码进入，每次用令牌进入游戏会重新计时。Redis 只存令牌哈希（`mmo:session:<sha256>`）、登录尝试计数（`mmo:login-attempts:<小写账号名>`）、改密尝试计数（`mmo:password-attempts:<账号 ID>`）和反脚本记录（`mmo:anticheat:<账号 ID>`），所有键带 `KEY_PREFIX`，不存明文令牌或密码。
- **登录限流与错误**：同一账号名 15 分钟内最多尝试登录 10 次，超限返回 429 `too_many_attempts`，成功登录后清零；修改密码同一账号 15 分钟内最多尝试 5 次，超限同样返回 429。账号不存在与密码错误统一返回 401 `bad_credentials`，不泄露账号是否存在；注册接口暂无频率限制。HTTP 请求体上限 2048 字节，JSON 响应带 `cache-control: no-store`。
- **登出与 HTTP 入口**：`POST /api/logout` 携带 Bearer 令牌时撤销该会话，没有有效令牌也返回 204；客户端先清本地会话，再用 `keepalive` 通知服务端。`POST /api/password` 修改密码，`GET /stats` 返回监控统计；错误响应为 `{ error, message }`，服务暂不可用返回 503 `unavailable`。
- **角色槽位**：一个账号一个角色；登录后显示当前账号、角色与「进入世界 / 切换账号」。未完成职业重塑的旧角色进入重塑流程（见[四职业](professions.md)）。
- **顶号与入场串行**：
  - 同一账号在别处登录时旧连接被顶下线，新连接接管在线角色。
  - `AccountEntries` 按账号串行处理登录、建角、重塑确认、离线读档、矿脉查询和待领补发；离线时并发入场不会用旧存档覆盖已确认的背包/矿脉进度。
  - 入口段（校验会话并读档后到 `world.join`）中间不能插入 `await`，避免同账号两连接交错。
- **进入世界与重连编号**：
  - 手动进入生成新的 32 位十六进制 `join.entryId`；只有自动重连沿用原编号并带 `reconnect: true`。编号不是权限凭据。
  - 旧页面只能在编号一致时接回自己的临时断线连接；不同编号或无编号的新连接视为手动进入，可接管角色。
  - 客户端临时断线最多自动重试 6 次；回前台先检查原连接；点「取消重连」回账号入口；认证失败、版本不兼容、被顶号时按提示处理，不重放旧操作。
- **修改密码**：游戏菜单 → 账号 → 修改密码，需当前密码与两次新密码（6–72 位，不能与当前密码相同）。通过 `auth_version` 原子更新并撤销所有旧会话；写入结果不确定时先撤销连接并只提高数据库会话版本确认失效，恢复前不放行，不直接重试覆盖密码。
- **账号封禁**：管理员在本机通过服务端工具禁用/解禁账号；禁用账号不能登录，在线连接会在约 1 秒内断开，解禁后旧会话仍失效。账号管理脚本在 `packages/server/scripts/accounts.ts`。
- **系统公告入口**：运维公告只从 `RENRENMMO_ADMIN_SOCKET` 指定的 Unix 套接字（目录 0700、套接字 0600）进入，调用 `World.announceSystem`；不提供公开 HTTP 管理接口，见[聊天](../social/chat.md)。
- **反脚本**：进入世界后的行为会由反作弊信号累计评估，详见[反脚本与人机验证](../interface/anti-cheat.md)。

### 登录页与表单

- 默认登录，可在登录与注册间切换；切换模式不自动提交。输入框即时做与服务端相同的账号名、密码和确认密码校验，支持密码显示／隐藏、大写锁定提示，输入法组词期间不会误提交；提交中锁定按钮和输入框，避免重复请求。
- 认证请求超时 20 秒，超时或网络失败分别提示重试或结果未确认（注册结果未确认时建议检查后尝试登录）；进入世界加载超过 30 秒显示手动「重新加载」入口。静态表单在脚本初始化完成前保持禁用，`<noscript>` 时提示启用 JavaScript；会话令牌保存在 `localStorage` 的 `mmo25d.session`，跨标签页同步登录状态与本机设置的变化。
- 登录页在表单外展示最近三个不同已发布版本的版本号、北京时间与 1–3 条摘要（最新版待发布时显示「待发布」；旧版待发布、缺摘要或在同版重复记录中较早的记录会被跳过），并展示安卓 APP 1.0 下载卡片与二维码；版本摘要与下载规则见[部署与线上运维](../../overview/deployment-and-operations.md)，登录页不加载 Three.js。

## 代码入口

- 服务端：`packages/server/src/index.ts`（HTTP/WS 入口、`enter()` 入场段）、`auth.ts`、`password.ts`、`redis.ts`、`http.ts`、`accountEntries.ts`、`characters.ts`、`adminNotice.ts`、`packages/server/scripts/accounts.ts`。
- 共享：`packages/shared/src/account.ts`、`protocol.ts`、`constants.ts`。
- 客户端：`packages/client/src/authScreen.ts`、`authState.ts`、`api.ts`、`gameEntry.ts`、`gameSelect.ts`、`reconnect.ts`、`passwordForm.ts`、`main.ts`。
- 客户端入口资源按需加载：登录页不加载 Three.js，认证通过后再加载 `gameEntry.ts` 与场景模块，见[客户端渲染与性能](../../overview/client-rendering.md)。

## 协议与存档

- 账号表与角色表由迁移维护；`characters` 保存角色身份、位置、外观、阵营、职业、经验、任务、背包与装备等（迁移 001 起，职业/天赋/技能见各功能文档）。
- HTTP 返回会话令牌；WebSocket `join` 校验令牌与协议版本，成功后服务器发送 `welcome`、视野内实体、任务/背包/装备/天赋/技能等私有快照，客户端回 `syncReady`。
- 登出/切换账号清理本页角色缓存、HUD 状态与本地待确认标记；密码修改、封禁与顶号都会使旧连接失效。

## 测试与验收

- 服务端：`auth.test.ts`、`password.test.ts`、`http.test.ts`、`accountEntries.test.ts`、`adminNotice.test.ts`、`connection.test.ts`、`sharedGateway.test.ts`。
- 客户端：`authState.test.ts`、`api.test.ts`、`authBootstrap.test.ts`、`loginRelease.test.ts`、`reconnect.test.ts`、`reconnectBrowser.test.ts`、`controlIntro.test.ts`（需 `MMO_AUTH_TEST_CHROMIUM`）。
- 入场加载与断线重连的渲染回归见[客户端渲染与性能](../../overview/client-rendering.md)和[网络同步与合批](../../overview/network-sync.md#断线重连与排查)。

## 关联文档

- [角色创建与外观](character-and-appearance.md)
- [四职业](professions.md)
- [开发、测试与验收](../../overview/development-and-testing.md)
- [部署与线上运维](../../overview/deployment-and-operations.md)
