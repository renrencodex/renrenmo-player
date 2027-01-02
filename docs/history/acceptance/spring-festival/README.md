# 春节活动「年兽闹春」验收记录（2027-01-02）

本机验收环境：Node 24、无 PostgreSQL/Redis、无 `/root/workspace/renrenmmo-3dview` 素材库仓库；使用 `PREVIEW_SPRING=1` 内存预览世界和 Playwright 无头 Chromium（`--use-angle=swiftshader --enable-unsafe-swiftshader`）检查。

## 自动验证（v1.69.0 升级后）

- `pnpm typecheck`：三个包通过。
- `pnpm test`：全量 3455 项通过（143 项跳过；`drops.test.ts` 一次与构建并行时超时，单独复跑通过）。
- `pnpm fonts:check`：通过（首屏 261.1 KiB / 全部字体 1037.8 KiB；预算 300 KiB / 2.5 MiB）。
- `pnpm build`：客户端构建通过。
- 本机缺少图鉴仓库：`fonts:verify`、`materials:verify`、`extend:verify`、`generate:preview --check` 以及春节模型/字库/音频跨仓同步待补做。

## 浏览器检查（v1.69.0 升级后）

- 桌面 1280×800：`PREVIEW_SPRING=1`（固定在 2027-02-07 21:15 高潮期）登录进入世界，活动面板包含「动态标记与一键前往」、年兽场次、灯谜、福灯/舞狮/红包、初火台驱年榜与升级后的年货商店（驱年宗师、瑞狮踏春、福灯锦囊、花灯庭院图纸、春节烟花）；首领推送期间 `.spring-live-status` DOM 节点保持不变，确认只做局部刷新；点击「前往」按钮会关闭面板并开始寻路。
- 年兽场地（调试传送到迎炬门外）：年兽首领栏、年气/阶段/人数缩放、长明灯、爆竹 3/3、「目标：自动」切换按钮正常显示，控制台无错误。
- 手机竖屏 390×844 与横屏 844×390：场地 HUD 无横向溢出，爆竹与目标按钮可见（竖屏 40px 高，横屏 36px 高），活动面板完整可见可滚动、无横向溢出，控制台无错误。
- 世界地图/小地图新增春节动态标记与「春节活动」图例；桌面与手机截图保存在被忽略的 `test/spring2-*.png`，未纳入版本库。
- 预警表现（震地红圈、冲撞直线、吞福范围、停战边界、烟花/福袋/盗火祟光点）通过代码路径与类型/单测覆盖；浏览器未逐帧人工核对每种特效的视觉细节。

## 机器人压测（v1.69.0 升级后）

使用 `PREVIEW_SPRING=1 PREVIEW_OUTDOOR=1 PREVIEW_PORT=8794 pnpm --filter @mmo/server preview`（高潮期，出生点移到北门外以便接触怪物），再执行：

```bash
pnpm bots --count 20 --duration 25 --url ws://127.0.0.1:8794/ws
```

结果：在线 20/20，快照未知实体 0，`skippedTicks` 0，命中 104，击杀 16，拾取 4 堆（金币 17），服务端 tick 无跳步；每个机器人约 9.1–10 快照/秒。

## 待人工确认

- 新增合成音效（爆竹、锣鼓、铜锣、醒狮）只做了波形/峰值/时长自动检查，听感未人工确认；素材库音频同步与 `build-audio.mjs --check` 待跨仓补齐。
- 真机触控、硬件 GPU 帧率，以及预警圈/冲撞路径/烟花在真实显卡上的视觉观感。
- 驱年榜依赖的迁移 `050_spring_leaderboard.sql` 未在本机 PostgreSQL 上执行；数据库/Redis 相关迁移测试留待有环境时验证。
