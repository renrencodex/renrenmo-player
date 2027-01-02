# 春节活动「年兽闹春」验收记录（2027-01-02）

本机验收环境：Node 24、无 PostgreSQL/Redis、无 `/root/workspace/renrenmmo-3dview` 素材库仓库；使用 `PREVIEW_SPRING=1` 内存预览世界和 Playwright 无头 Chromium（`--use-angle=swiftshader --enable-unsafe-swiftshader`）检查。

## 自动验证

- `pnpm typecheck`：三个包通过。
- `pnpm test`：全量通过（详见最终提交前运行记录）。
- `pnpm fonts:check`：通过（首屏 246.6 KiB / 全部字体 1026.4 KiB；预算 300 KiB / 2.5 MiB）。
- `pnpm build`：客户端构建通过。
- 本机缺少图鉴仓库：`fonts:verify`、`materials:verify`、`extend:verify`、`generate:preview --check` 以及春节模型/字库跨仓同步待补做。

## 浏览器检查

- 桌面 1280×800：`PREVIEW_SPRING=1` 登录进入世界，HUD 显示「年兽闹春」挂牌、年兽首领栏、爆竹次数与倒计时；点击挂牌打开活动面板，包含阶段横幅、年兽场次、三题灯谜、福灯/舞狮/红包说明、增益与年货商店；控制台无错误或警告。
- 手机竖屏 390×844 与横屏 844×390：活动面板完整可见、可滚动，无横向溢出，控制台无错误。
- 传送到迎炬门外年兽场地：年兽模型、长明灯、铜柱、场地首领栏与「爆竹 3/3」按钮正常显示；年兽会移动并攻击，击败后倒地复活流程正常。
- 临时截图保存在被忽略的 `test/spring-*.png`，未纳入版本库。

## 机器人压测

使用 `PREVIEW_SPRING=1 PREVIEW_OUTDOOR=1 PREVIEW_PORT=8794 pnpm --filter @mmo/server preview`（活动进行中，出生点移到北门外以便接触怪物），再执行：

```bash
pnpm bots --count 20 --duration 25 --url ws://127.0.0.1:8794/ws
```

结果：在线 20/20，快照未知实体 0，`skippedTicks` 0，命中 105，击杀 16，拾取 6 堆（金币 19），服务端 tick 无跳步；每个机器人平均约 10.7 快照/秒。

## 待人工确认

- 声音听感（爆竹、年兽吼声与守岁提示沿用现有音效，无新增音频素材）。
- 真机触控与硬件 GPU 帧率。
