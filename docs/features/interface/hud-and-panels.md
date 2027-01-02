# HUD 与面板

## 定位

统一界面风格、HUD 布局、游戏菜单、各类功能面板、弹窗/对话框、触屏与窄屏适配、焦点与输入法处理。具体画面、操作与触控细节分别见[操作、触屏与镜头](../characters/controls-and-camera.md)、[世界地图](../world/world-map.md)、各功能文档。

## 界面风格（v1.51 沿用）

- **色板**（`style.css` 顶部 `:root` 唯一来源）：`--ink #0c100f`、面板渐变 `--metal`（`#34372d → #1c221e → #101512`）、暖金 `--gold #dfbc78`、古铜 `--bronze #7d623e`、羊皮纸字 `--cream #f0e7d2`、灰字 `--muted #b9b4a1`、语义绿 `--green #98d88f`、`--inset`、`--hud-shadow`；不另立色板，圆角克制 4–6px。深蓝「墨蓝金辉」方案已否，备份只在未跟踪 `test/ui-redesign-backup/`，不要恢复。
- **面板边框**：`public/ui/panel-frame.svg` 128×128 九宫格（切边 24），经 `--frame` 以 `border-image` 8–12px 拉伸；铁棕金属底 + 细金线 + 四角小菱形；世界地图保留木轴羊皮卷轴外观。
- **图标**：`public/ui/icons.svg` 统一 32 网格彩色徽章风（暖棕描边+渐变高光）；战士琥珀/骑士金白/法师紫蓝/游侠翠绿，功能图标黄铜羊皮纸质感；`crest` 保留 64 viewBox 品牌徽章，`close` 24；`close`/`rotate-*`/九个装备槽用 `currentColor` 线描。symbol 内渐变 id 必须唯一（`i-<icon>-<name>`，`gold`/`potion` 沿用原 id）；新增图标同步 `src/ui.ts` 的 `UiIcon` 联合类型；世界地图画布标记由 `worldMapArt.ts` 负责。
- **按钮与页签**：主行动按钮暖金实底深字（`#primary-button`、`.primary`、`.story-primary`、`.forge-submit`、`.village-transfer`）；次按钮橄榄底描边（`.story-secondary`）；`#menu-switch`/`#menu-logout` 暗红危险按钮。二级面板页签/筛选项统一橄榄底金边胶囊（`.forge-page-tab`、`.military-tabs button`、`.pack-filter`、`.armory-tab`、`.village-cat`、`.village-side-tabs button`、`.party-tabs .party-tab`、`.shop-bulk`），选中态 `aria-pressed="true"` 或 `.on` 用暖金渐变带金色下边；新增面板复用这些类名，不另造按钮/页签体系。世界地图、剧情对话、冒险日志、仓库、队伍、平台与每日任务面板保持原版羊皮纸/橄榄墨底。
- **字体**：标题/地名/物品名/剧情用思源宋体 SC，界面/按钮/聊天/战斗数字用思源黑体 SC；固定文案变动跑 `pnpm fonts:check`，规则见[界面字体](typography.md)和 `docs/overview/development-and-testing.md`。

## 游戏主 HUD

### 头像与目标框

- **本人栏与目标栏**：左上角，按 HUD 比例 2/3 显示；选中其他玩家时点头像打开玩家菜单（私聊/单挑等），触摸范围 ≥44×44；目标框显示血条、增益/减益状态、正在施放或引导的技能名（可打断会标注）、军衔/称号、怪物优缺点与图鉴入口；目标改变、离场或面板遮挡时关闭菜单。手机竖屏目标栏排在本人栏下方，横屏并排。
- **小地图与时段牌**：右上角；时段牌与小地图共用点击入口打开世界地图/小地图面板；阶段牌下沿与冒险日志避让（日志与操作条上沿至少 8px，不足 48px 临时隐藏日志）；每日任务徽章、岁启新元挂牌和春节「年兽闹春」挂牌挂在 HUD 根节点、小地图左侧（不塞进 `.hud-actions`，两活动挂牌共用竖式样式，活动期外隐藏）；矮横屏活动挂牌 2×2 字并与小地图顶对齐；触屏冒险日志默认收起为摘要条，点开右侧浮层、点外部收起，折叠保存本机。小地图按等级色显示附近怪物，精锐与稀有/梗怪用金紫菱形标记，春节活动期间追加年兽场地/福灯/灯谜阵/红包灯笼/舞狮动态标记；世界地图的怪物图标、汇总计数和刷新倒计时见[世界地图](../world/world-map.md)。春节 HUD 在场地内显示年兽首领栏与爆竹次数，携带灯芯时出现「就近点灯」，并可用「目标：…」按钮循环切换爆竹目标（年兽/祟）；离开场地后隐藏首领栏，只保留增益倒计时。
- **底栏与动作栏**：十个快捷格（1–0 绑定，电脑可拖拽换位；手机在系统设置/物品详情配置，编辑器提供「交换」依次点两格换位）；动作栏不参与 Tab 焦点，面板关闭不把焦点送回动作栏按钮。WASD 模式显示左右键两个鼠标技能格（`mouse` 独立图标），鼠标走位隐藏；普通攻击与技能图标独立唯一；武器格固定宽度显示图标/名称/强化/攻击力，游侠弹量/换弹/星火在栏上方，法师资源/专注条/资源条与 30 级大招按钮（30 级前不显示占位）；战技/联动提示只在状态生效时显示。
- **功能入口**：电脑底栏六入口为背包、菜单、邮箱、悬赏、市场、联盟，三列两行；手机竖屏两列三行，横屏「更多」浮层统一收起（打开时不隐藏技能格，点外部收起）；窄桌面（`pointer: fine` 且底栏容器 <840px）六入口改为动作栏下方一行六格、图标保持 16px；容器 <1004px 先隐藏武器信息。底栏不放音效按钮（移至游戏菜单标题栏右侧 `#menu-sound-toggle`）。
- **队伍与聊天**：队伍入口常驻左侧头像下方（非 `hud.panelOpen`、模态时隐藏），由 `PartyLayout` 按实际头像/聊天/视口排布；单人队伍触屏缩成小按钮；聊天与队伍收起/字号/触摸区规则见[聊天](../social/chat.md)；顶部前线卡片桌面常显、触屏事件变化展开约 4 秒后缩为小地图下方一行胶囊，点击打开对战面板。
- **弹窗与提示**：升级/系统提示/碎片等位置与触屏自动收缩一致；模态使用游戏内 `<dialog>` 与 `showModal()`，不能用浏览器 `alert/confirm/prompt`；不可撤销操作默认聚焦取消按钮；重塑/卸下等防连点保护见各功能文档。

## 游戏菜单与主要面板

- **游戏菜单 `#game-menu`**（`src/gameMenu.ts`）：宽 640px，顶部 `.menu-tabs` 五个带 17px 图标页签：账号 / 系统设置 / 操作指南 / 怪物图鉴 / 关于；标题栏右侧音效开关 `#menu-sound-toggle`。每日任务已移到 HUD 日历徽章，菜单没有每日任务页。操作指南为 `.guide-grid` 2×2 `.guide-card`（细金边橄榄底），键位 `<kbd>`；桌面 `.desktop-card`、触屏 `.touch-card`；≤680px 隐藏页签图标、指南单列；左右/上下方向键切页，新增页签需同步 `MenuPage`、`index.html`、样式。账号页含角色资料、修改密码、村庄造型编辑器、退出切号、外观佩戴/卸下/坐骑上下马（活动结束后仍可用）；系统设置包含音量、画质、帧率上限、HUD 大小、操作方式/预设、空格动作、自动攻击/拾取、镜头、快捷栏设置、性能信息开关；怪物图鉴页从共享怪物数据生成各等级技能、优缺点与抗性（`menu-bestiary`）；关于页含来源/许可。
- **独立面板**：每日任务 `#daily-panel`（每日任务/长期成就/每周悬赏）、岁启新元 `festivalPanel.ts`、春节活动 `springPanel.ts`（阶段、年兽场次、动态标记与一键前往、灯谜走灯阵、寻福灯、舞狮、红包灯笼、增益、当期驱年榜与年货商店；首领状态局部刷新，阶段/日期切换时重绘）、平台 `platformPanel.ts`（悬赏/市场/联盟/邮箱四入口共用外壳与两页签/右上角主操作+弹层）、组队 `partyPanel.ts`、世界地图 `worldMap.ts`、仓库/商店共用格、背包 `bag.ts`、铁匠 `EnhancePanel`/`SmithPanel`、天赋 `talentPanel.ts`、技能 `skillPanel.ts`（技能页独占整栏显示，桌面详情在右、手机改单列；加减按钮在技能行内，草稿未保存时才启用「确认保存」，降低已保存技能时弹窗确认金币并默认聚焦返回）、决斗/对战 `duelPanel.ts`/`pvpPanel.ts`、角色编辑与重塑确认（`characterEditor.ts`）、系统确认弹窗（`discardDialog.ts`、`equipCompareDialog.ts`、`itemTooltip.ts`）。平台入口与页签细节见各功能文档；切换面板页签重置滚动位置。
- **焦点与输入**：底部动作栏、快捷格、常规 HUD 不参与 Tab 导航且不保留鼠标/触摸/程序焦点；关闭面板释放焦点延到下一任务，不能取消按下事件或在焦点事件/微任务里立即 blur；设置窗口内控件正常聚焦；输入法组词不触发快捷键/发送。
- **设置与本地保存**：音量（五滑杆）、音效/配乐独立开关 `sfxEnabled`/`musicEnabled`、画质（自动/流畅/精细/超清，超清仅手动）、帧率上限（跟随屏幕/120/60/30）、HUD 大小（85/100/115%）、操作方式与预设、镜头俯角/距离、语言字体、性能面板（`?profile`）等存在 `mmo25d.settings.*`，按浏览器保存；“恢复默认设置”恢复默认值；旧 `muted` 只作为缺项默认值。设置界面、移动端和 WebView 兼容见[操作、触屏与镜头](../characters/controls-and-camera.md)与[客户端渲染与性能](../../overview/client-rendering.md)。

## 代码入口

- 客户端：`packages/client/index.html`、`src/style.css`、`src/ui.ts`、`src/hud.ts`、`src/gameMenu.ts`、`src/settings.ts`、`src/dailyPanel.ts`、`src/festivalPanel.ts`、`src/platformPanel.ts`、`src/bag.ts`、`src/bagActions.ts`、`src/partyPanel.ts`、`src/partyLayout.ts`、`src/questView.ts`、`src/storyDialog.ts`、`src/characterEditor.ts`、`src/enhancePanel.ts`、`src/smithPanel.ts`、`src/talentPanel.ts`、`src/skillPanel.ts`、`src/duelPanel.ts`、`src/pvpPanel.ts`、`src/worldMap.ts`、`src/minimap.ts`、`src/mapFonts.ts`、`src/actionBar.ts`、`src/actionBindings.ts`、`src/touchControls.ts`、`src/viewportHeight.ts`、`src/framePacing.ts`、`src/controlIntro.ts`。
- 资源：`public/ui/panel-frame.svg`、`public/ui/icons.svg`、`public/ui/*`、`src/assets/fonts/`、`public/licenses/fonts/`。
- 测试：`hudLayout.test.ts`、`hudContextMenu.test.ts`、`hudBrowser.ts`、`interactionPanel.test.ts`、`villageForgeUi.test.ts`、`villageForgeBrowser.test.ts`、`partyLayout.test.ts`、`questLayout.test.ts`、`daily`/`festival`/`platform` 相关测试、`viewportHeight.test.ts`、`legacyWebView.test.ts`、`framePacing.test.ts`、`settings.test.ts`、`targetMenu.test.ts`、`itemTooltip.test.ts`、`loginRelease.test.ts`。

## 关联文档

- [操作、触屏与镜头](../characters/controls-and-camera.md)
- [世界地图](../world/world-map.md)
- [聊天](../social/chat.md)、[组队](../social/party.md)
- [平台与邮箱总览](../economy/platforms.md)
- [每日任务与元旦活动](../quests/daily-and-newyear.md)
- [音乐与音效](audio.md)、[界面字体](typography.md)
- [客户端渲染与性能](../../overview/client-rendering.md)
