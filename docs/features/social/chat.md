# 聊天

## 定位

覆盖左下角综合聊天记录、频道规则、头顶气泡、私聊、系统公告、未读/草稿/失败重试、管理员公告入口与队伍/联盟聊天。聊天不参与任何战斗或经济判定，所有频道服务端投递并共用有序编号。

## 频道与投递

| 频道 | 范围与规则 |
| --- | --- |
| 附近 | 同阵营且 32 米内；发言者头顶显示 5 秒对话气泡，新一句替换上一句；其他频道不显示气泡 |
| 世界 | 两阵营在线玩家；每 10 秒最多 1 条 |
| 队伍 | 服务器当前队伍编号内的在线成员；未组队可看到入口但不能发送；队聊只走 `ChatSession`，离队/换队/退出清理旧记录、草稿、未读与失败消息 |
| 同盟 | 按服务器保存的阵营（石溪守望/晨潮同盟）全图投递，不能信任客户端指定队伍或阵营；与联盟面板内的联盟频道不同 |
| 私聊 | 双方阵营在线玩家均可互发，不受距离限制；只投递收发双方；不触发头顶气泡 |
| 系统 | 只读公告频道，玩家 `chatSend` 不能提交 `system`；与玩家消息共用有序编号；综合记录也显示公告，选「系统」时只显示公告 |

- 每条最多 160 个字符（`CHAT_TEXT_LIMIT` 与 `protocol.ts` 的 `readChatText` 校验，含管理员公告）；所有频道合计每 10 秒最多 5 条，其中世界最多 1 条。队伍/同盟共用普通聊天限额。输入法组词期间不得发送，不误触快捷键。
- **系统公告**：服务器公告通过 `World.announceSystem` 发送 `systemNotice`，与玩家聊天共用编号；运维公告只从 `RENRENMMO_ADMIN_SOCKET`（目录 0700、套接字 0600）进入，返回排队发送的在线连接数，不提供公开 HTTP 管理接口，不创建玩家账号，`World.tick` 不等待 I/O（`packages/server/src/adminNotice.ts`）。
- 附近/私聊/目标的头像与名字交互：右键或点击目标玩家头像可打开菜单→「私聊」，只调用 `ChatPanel.openWhisper` 填入收件人，不自动发送；也可点聊天记录玩家名、手填在线角色名或最近联系人；在收件人栏回车确认名字再输入正文。两种阵营均可私聊。

## 客户端交互与持久状态

- 按 Enter 或点「聊天」展开输入栏；回车发送后可继续输入，空行回车收起；按 Esc、点「收起」或点地图保留草稿（鼠标走位下点击地图移动键/手机点地图仍可移动）。用左侧频道选择发送范围。
- 记录保留本次在线期间每个频道最近 100 条（历史上限与可见条数分开），滚动回看时用 `ChatLog.preservePosition` 保留位置（切字号/横屏键盘改变栏宽时），点「回到最新」继续跟随；点私聊/队伍未读定位消息。
- 发送失败的消息记录原文与原因，入口提示失败条数，可「重试」（发往原频道/原收件人）或「放弃」删除。未读在对应记录实际可见后清零（队伍消息在聊天记录可见后清除，不能在 `partyState` 刷新时直接清零）。切换频道不丢其他频道草稿与未读。
- 聊天记录区只在控件上接收滚动/点击/输入，空白处交给地图；`#hud.panel-open` 时整块拦截；聊天输入框保留系统右键菜单和其他输入框的复制粘贴，地图右键由 HUD 捕获阻止。
- 移动端：聊天收起时字号 ≥9px、行高 ≥13px，入口/未读/回到最新各保留 ≥36px 独立触摸区；发送失败提示不挤占相邻按钮；软键盘判断保留输入聚焦前窗口尺寸并兼容两种视口缩小方式，不把双指缩放当键盘；展开后恢复常规字号与行高。

## 代码入口

- 共享：`packages/shared/src/constants.ts`（`CHAT_NEARBY_RADIUS`、`CHAT_TEXT_LIMIT`、`CHAT_HISTORY_LIMIT`、`CHAT_WINDOW_MS`、`CHAT_WINDOW_LIMIT`）、`protocol.ts`（聊天类型与 `readChatText` 校验）。
- 服务端：`packages/server/src/chat.ts`、`world.ts`（`announceSystem`/有序编号/投递）、`adminNotice.ts`（Unix 套接字工具）、`messageDispatcher.ts`。
- 客户端：`packages/client/src/chatLog.ts`、`chatPanel.ts`、`chatSession.ts`、`speechBubble.ts`、`targetMenu.ts`、`hud.ts`、`partyPanel.ts`、`platformPanel.ts`（联盟频道）、`style.css`。

## 协议与数据

- 客户端 `chatSend` 严格校验频道、收件人、正文；服务端 `chatMessage`/`chatError` 与 `systemNotice` 投递，未读/草稿只在客户端本地会话保存，不落库。
- 聊天历史只保留当前在线会话（每频道 100 条）；离线消息由[邮箱](../economy/mail.md)承担。系统公告不需持久化，重启后回看只保留当前连接收到的内容。聊天发送含行为反脚本信号（见[反脚本与人机验证](../interface/anti-cheat.md)）。

## 测试与验收

- 共享：`packages/shared/test/chat.test.ts`；服务端：`chat.test.ts`、`adminNotice.test.ts`、`antiCheat.test.ts`。
- 客户端：`chatLog.test.ts`、`chatPanel.test.ts`、`chatMobile.test.ts`、`chatSession.test.ts`、`targetMenu.test.ts`、`speechBubble.test.ts`、`hudContextMenu.test.ts`。
- 触屏聊天布局/输入法与软键盘回归需设置 `MMO_CHAT_TEST_CHROMIUM`/`MMO_AUTH_TEST_CHROMIUM` 运行 `chatMobile.test.ts`、`hudLayout.test.ts`；临时截图放 `test/`。

## 关联文档

- [组队](party.md)
- [平台与邮箱总览](../economy/platforms.md)
- [HUD 与面板](../interface/hud-and-panels.md)
- [操作、触屏与镜头](../characters/controls-and-camera.md)
