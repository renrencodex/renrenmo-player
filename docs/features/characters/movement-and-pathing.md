# 移动、寻路与停步

## 定位

覆盖玩家普通移动的唯一入口 `moveTo`、客户端预测、服务器分段结算、短途绕障、停步确认、位置纠正，以及镜头跟随所需的每帧位移。攻击位移（冲锋/后跃/翻滚/震退）另走 `combatMotion`（见[战斗规则](../combat/combat-rules.md)）。

## 现行规则

- **唯一普通移动入口**：客户端只发 `moveTo`。追击由客户端 `targeting.ts` 发 `moveTo` 把角色带到目标旁，再发一次到自身位置停步；服务器不替玩家追目标。
- **输入标记互斥**：键盘 WASD/Q/E 的 `moveTo` 带 `keyboard: true`；横屏摇杆带 `joystick: true`；点地/追击不带标记。服务端只用自己的收包时间，不等待客户端时钟。
- **分段与步长**：世界每步 50ms；键盘/摇杆起停、改向与跑跳续行共用两端各自的单调时钟，服务端从上一段实际终点逐段检查，单步最多移动 50ms。`keyboardSettledThrough` 记录已结算/不能再移动的时间边界，迟到续报不能回退边界；完全迟到且未结算的轻点仍按收包时长计算。每段共用直线检查额度 `MAX_DIRECT_MOVES_PER_TICK`，额度耗尽保留未处理部分，下步按原收包时长继续。
- **停步**：键盘/摇杆停步用 `target.stopMove` 与递增 `seq`；服务端处理完所有待结算路段后才向本人可靠发送 `moveStopped`。排队期间再按方向只确认最后一次松键；换路线、技能位移、断线时清旧队列。客户端只接受对应序号，等待最多 1 秒；换路线、技能位移、重新放置时撤销等待。
- **寻路预算**：服务端每步只为同一玩家最后一个落点寻路；100ms 常规间隔内，只有距当前位置 ≤6 米且服务端验证可直达的落点可提前生效。后台 `PathJobSeq` 保留命令序号，过期结果不得应用；寻路在线程池 `ComputePool` 计算（每线程待派发最多预留两批），主线程与应用前复核命令序号和视野版本。
- **短途绕障**：方向键与摇杆按输入方向选前方 4 米落点，阻挡时尝试横向 1–2 米落点，路径总长最多 8 米，允许侧向绕行但拒绝逆输入的段，无法绕过即停在障碍前。持续按键/摇杆/镜头转动/无路重试按 150ms 节流，每个候选最多扩展 256 格；多段路线保留拐点、每次提交一段。首段从实际站位校验，贴墙可向拐点侧平移 0.6 米；末段贴墙可改试终点格中心；同向重算仅剩墙前直线时保留可续走的绕行路线；距拐点 0.35 米内且下一段可直达时沿原路线续走，不再运行 A*，必要时沿来路回看最多 0.25 米。当前路段有效、方向与设备未变时不重发相同拐点。松键、改向、位置纠正、确认技能位移后不能续走过期拐点。
- **客户端预测与纠正**：客户端与服务器共用 `shared/src/pathfinding.ts`、`movement.ts`、`map.ts`；预测偏差超过阈值时改为沿可走路线分段跟随，保持原朝向，不把回拉解释为转身/加速。站定后已显示位置与落点相距 2–20 厘米时可保留画面位置，再走时每米最多消除 25 厘米，消除偏差前核对直达；更大的校正按可走路线逐段跟随。客户端只把“是否可直达/目标点”交给服务器，服务器仍用共享寻路 `moveTo` 校验。
- **镜头跟随**：普通跑动与寻路时镜头逐帧跟随位移，站定后同步停止；技能位移保留平滑过渡。镜头缩放/旋转/回正规则见[操作、触屏与镜头](controls-and-camera.md#调整镜头)。
- **动态营建阻挡**：`Pathfinder` 接受可选的 `PathObstacleOverlay`，主世界由 `BuildingWorld` 提供动态体块与已清理树石覆盖：寻路与平滑只读移动阻挡，战斗/交互视线另读视线阻挡（采光板只挡移动不挡视线）。服务端玩家寻路、怪物寻路、客户端预测和寻路 worker 共用同一覆盖层；建筑或清理变化后，worker 接收增量覆盖，客户端按 64 米区块同步并立即用于后续预测。详见[玩家营建](../world/player-buildings.md)。
- **其他约束**：角色之间没有碰撞，怪物仅软分离（`server/src/separation.ts`），不推玩家；技能位移走 `combatMotion`，期间拒绝新移动，忽略位移前的迟到快照，结束后沿用最新目标。任务/自动拾取导航走同一 `moveTo`，不能提高单次移动上限。

## 代码入口

- 共享：`packages/shared/src/movement.ts`、`pathfinding.ts`、`map.ts`、`worldLayout.ts`、`buildingWorld.ts`、`constants.ts`（速度、攻击距离等常量）。
- 服务端：`packages/server/src/world.ts`（移动队列、结算、停步确认）、`compute.ts`、`workerTask.ts`、`pathfind` 相关、`separation.ts`、`combatMotion` 逻辑。
- 客户端：`packages/client/src/localPlayer.ts`、`keyboardMovement.ts`、`gestures.ts`、`virtualJoystick.ts`、`pointer`/`input.ts`、`targeting.ts`、`autoAttack.ts`、`autoPickup.ts`、`questNavigation.ts`、`longRoute.ts`、`camera.ts`、`cameraRig` 相关。
- 同步：`net.ts`、`interpolation.ts`（其他玩家/怪物显示时间线）。

## 协议与数据

- 消息：`moveTo`（目标坐标，可选 `keyboard` / `joystick`）、`moveStopped`、`stopMove`、`combatMotion`；坐标与时间字段由 `protocol.ts` 校验范围。
- 玩家位置/朝向只存在服务器与角色存档中；移动路径、寻路任务与软分离不落库。重连/位置校正时撤销旧等待，重新按最新快照同步。
- 服务端寻路与怪物寻路分开：玩家寻路器与共享地图一致；怪物寻路器把安全区格视为障碍，不能把普通追击改成技能位移。

## 测试与验收

- 共享：`packages/shared/test/pathfinding.test.ts`、`map.test.ts`、`movement` 相关（如存在）；服务端：`packages/server/test/world.test.ts`、`computePool.test.ts`、`separation.test.ts`、`keyboardMovement.test.ts`、`combat.test.ts`。
- 客户端：`packages/client/test/keyboardMovement.test.ts`、`localPlayer.test.ts`、`gestures.test.ts`、`camera.test.ts`、`questNavigation.test.ts`、`longRoute` 相关（如有）、`autoAttack.test.ts`、`autoPickup.test.ts`。
- 画面/性能：`docs/overview/client-rendering.md` 中的走位、停步、帧回调与 `pnpm render:profile --scene travel` 等场景。

## 关联文档

- [操作、触屏与镜头](controls-and-camera.md)
- [自动战斗、自动拾取与导航](automation-and-navigation.md)
- [玩家营建](../world/player-buildings.md)
- [战斗规则](../combat/combat-rules.md)
- [协议、快照与存档](../../overview/protocol-and-persistence.md)
