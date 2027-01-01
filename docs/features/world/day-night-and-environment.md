# 昼夜与自然环境

## 定位

覆盖服务器统一的昼夜时钟、客户端天色/阴影/局部灯光、地表与生态表现、区域环境音以及它们与战斗和采集的关系。玩家可见的昼夜说明见[世界地图](world-map.md#河谷昼夜)，本文侧重现行规则与实现入口。

## 现行规则

- **时间来源**：`welcome` 携带服务器单调时刻 `serverTime` 与按整点计算的 `dayPhaseMs`（0 至 3,600,000ms，不含上限）。`DayClock` 用 `serverNow()` 平滑校正小误差，切回前台/重连重新对齐；**不能用客户端日历时间计算昼夜**，也不能把天色校正写回战斗、动作或冷却时钟。
- **周期**：每小时一个完整昼夜循环，整点开始新一轮（0–5 分钟黎明、5–40 分钟白昼、40–45 分钟黄昏、45–60 分钟夜晚）。小地图下沿显示当前时段牌；时段牌和地图共用点击入口（小地图打开世界地图）。
- **表现与规则分离**：昼夜只影响画面、阴影、门窗灯光和环境音，不改变战斗、视野、掉落、怪物刷新或采集规则。
- **光照与阴影**：日月共用一张阴影图，`clipShadowFrustum` 只作用于地图日月阴影，并按镜头视锥与光照方向裁剪，给风摆和阴影过滤留余量。地块、实例和采集模型裁剪考虑光源方向与地面投影。村屋只给外墙玻璃副本加暖光，进屋保留透明；门口、铁匠和营火共用一盏无阴影点光；无照明时强度为零但保留节点避免重编译着色器；流畅档关闭局部照明和门前光斑。夜晚环境音切换也要检查倒地声时序。
- **地表细节**：泥路杂草碎石、林下蕨类落叶、湿岸泥沙光泽、草地/泥路/湿岸脚印（3/4/6 秒淡出）来自图鉴维护的 `groundSurface.js`、`ecology.ts`、`isleSurface.ts`。跳跃双脚印只读服务器确认的 `combatMotion.to` 与 `until`，在动作自然结束、切回跑步前取脚势，远端额外等 `INTERP_DELAY_MS`；预测期间或进入 `Jump_Land` 时不盖印，视野中断/死亡/传送/取消预测时清理待显示印迹。不可用音效计时器或逐帧移动快照盖印。
- **环境音**：`valleyAudio.ts` 按本地位置、交战事件与服务器巨龙时钟选择曲目/环境声；曲目和环境声的切后台、静音、取消和恢复规则见[音乐与音效](../interface/audio.md)。

## 代码入口

- 共享：`packages/shared/src/valleyClock.ts`（昼夜相位与时段），`map.ts`/`worldLayout.ts`（地形与光照相关数据），`worldObjects.ts`。
- 服务端：`packages/server/src/index.ts`、`world.ts`（`welcome` 携带 `serverTime`/`dayPhaseMs`）。
- 客户端：`packages/client/src/dayClock.ts`、`daylight.ts`、`valleyLight.ts`、`valleyAudio.ts`、`footprints.ts`、`groundCover.ts`、`isleSurface.ts`、`ecology.ts`、`landscape.ts`、`landscapeChunks.ts`、`terrain.ts`、`sky` 相关。
- 素材维护：图鉴 `src/lib/valleyClock.ts`、`valleyLight.ts`、`campEffects.ts`、`isleSurface.ts`、`scripts/ground.mjs`；同步命令见[素材库与跨仓同步](../../overview/materials-pipeline.md)。

## 协议与数据

- 不新增周期广播；只使用 `welcome` 的 `serverTime`、`dayPhaseMs` 与现有快照/重连流程。时间不落库，重启后由服务器当前时钟重新计算。
- 地表、植被、水系与光照的预计算遮罩在客户端 Worker 中准备，不参与服务器判定；客户端只读地图种子和共享布局，改动生成规则需递增 `MAP_LAYOUT_VERSION`（见[协议、快照与存档](../../overview/protocol-and-persistence.md)）。

## 测试与验收

- 共享/客户端：`packages/shared/test/valleyClock.test.ts`、`package.json` 的 `pnpm render:profile --scene newyear`/`--scene travel` 等；客户端 `daylight.test.ts`、`footprints.test.ts`、`ecology.test.ts`、`valleyAudio.test.ts`、`landscape.test.ts`、`landscapeChunks` 相关、`renderer.test.ts`。
- 历史实景与验收记录见 `docs/history/acceptance/nature/README.md`。

## 关联文档

- [世界地图](world-map.md)
- [音乐与音效](../interface/audio.md)
- [客户端渲染与性能](../../overview/client-rendering.md)
- [素材库与跨仓同步](../../overview/materials-pipeline.md)
