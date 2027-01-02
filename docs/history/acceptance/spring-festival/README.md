# 春节活动「年兽闹春」验收记录（2027-01-02）

本机验收环境：Node 24、无 PostgreSQL/Redis；`/root/workspace/renrenmmo-3dview` 素材库仓库已克隆并安装依赖（含 `sharp@0.35.5`），但基础包 `material-store/`（约 12 GB）和扩展包 `material-store-extend/` 仍未安装；使用 `PREVIEW_SPRING=1` 内存预览世界和 Playwright 无头 Chromium（`--use-angle=swiftshader --enable-unsafe-swiftshader`）检查。

## 素材升级验收（v1.69.0，2027-01-02）

- **跨仓同步**　图鉴 `scripts/spring-festival.mjs` 重做四份模型与五张界面图并输出到 `generated/spring-festival/`（含 `manifest.json`）；游戏 `tools/models/build-spring-festival.mjs` 同步到 `public/models/` 与 `public/ui/`。`node scripts/spring-festival.mjs --check`（10 份文件）与 `MATERIAL_VIEWER=/root/workspace/renrenmmo-3dview node tools/models/build-spring-festival.mjs --check` 通过；图鉴 `generated/game-baseline.json` 已登记四份春节模型及既有春节/新年模型（319 份 GLB、10 份旧路径兼容），`node --test test/spring-festival.test.js test/game-baseline.test.js` 4 项通过、1 项按条件跳过；游戏 `tools/models/check-baseline.mjs` 已接入 `build-spring-festival.mjs --output` 重建。
- **模型规格**　年兽 112,032 三角、20 节点、14 材质、4 贴图、`Idle/Walk/Move/Attack/Hit/Cast/Death`；祟 37,242 三角、12 节点、11 材质、2 贴图、同七段动作；瑞狮踏春 96,370 三角、21 节点、13 材质、4 贴图、`Idle/Walk/Gallop/Move`；福灯锦囊 12,326 三角、8 材质、2 贴图；五张 PNG 界面图（透明中心头像框、金漆称号、红漆牌匾与两张目标头像）。
- **自动验证**　`pnpm typecheck`、`pnpm fonts:check`（首屏 261.1 KiB / 全部 1037.8 KiB）、`pnpm build` 通过。`pnpm test` 全量 3453 项通过、143 项跳过，`armorMasterLOD.test.ts`（180 秒）与 `itemAssets.test.ts` 两项用例（60 秒）三项重型测试在全量并行下超时；随后 `springFestival.test.ts`（含新增清单摘要测试）、`armorMasterLOD.test.ts`、`itemAssets.test.ts` 单独复跑 17 项全部通过（15 秒）。图鉴仓库 `node --test test/spring-festival.test.js test/game-baseline.test.js` 4 项通过、1 项按条件跳过。
- **浏览器检查**　无头 Chromium 1280×800 / 1024×640 使用 `PREVIEW_SPRING=1` 登录：活动面板正常打开；菜单「账号」页头像框 `spring-frame.png` 显示在头像外圈且透明中心不遮挡头像，`springMaster-title.png` 加载为 512×192，账号页列出「瑞狮迎春 / 驱年宗师 / 福灯锦囊 / 瑞狮踏春」并可切换佩戴/骑乘；骑乘「瑞狮踏春」后骑手坐在鞍座上，坐骑与骑手比例正常；传送到迎炬门外年兽场地后年兽模型与首领栏正常显示，Tab 选中「年兽」与「祟」时目标框分别显示 `spring-nian.png`、`spring-su.png` 头像；控制台无错误。另用无头 Chromium 单独渲染了年兽、祟、坐骑、背饰的正/侧/背面与背饰挂到角色 `spine_02` 的背面/侧面效果（背饰向背部贴近 6 cm），未见缺面。为验收临时加过的预览调试接口已从 `packages/server/scripts/preview.ts` 撤回，不在提交中。
- **手机布局**　390×844 与 844×390 触屏视口登录后活动面板无横向溢出（`scrollWidth - clientWidth = 0`），面板完整可见可滚动；账号菜单无横向溢出，控制台无错误。截图存于被忽略的 `test/spring-assets-portrait-*.png`、`test/spring-assets-landscape-*.png`。
- **待验证**　图鉴基础包与扩展包未安装，`materials:verify`、`extend:verify`、`generate:preview --check`、`fonts:verify` 尚未执行；图鉴仓库本地提交尚未推送到上游（当前 gh 令牌对 `renrencodex/renrenmmo-3dview` 无写权限，且上游 HEAD 已前移）。春节合成音效听感未人工确认；迁移 `050_spring_leaderboard.sql` 未在本机 PostgreSQL 执行。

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
