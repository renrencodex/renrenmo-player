# 素材库与跨仓同步

> 本文是素材来源、生成规则、模型/音频/字体/动作导入与两仓同步的总说明；功能侧的素材使用见各功能文档。游戏只发布经工具生成并核对过的资源，原始素材与扩展预览保留在图鉴仓库。

## 工具接入约定（先看）

- 基础库固定为 `/root/workspace/renrenmmo-3dview/material-store/`，只读；`MATERIAL_ROOT` 只指向它。扩展目录固定为 `/root/workspace/renrenmmo-3dview/material-store-extend/`，与基础库分开；游戏预览、试听、缩略图分别由生成器写入 `game-preview/`、`audio/`、`thumbnails/` 并更新 `manifest.json`，不得手改扩展成品或把工具输出指向这两个目录。
- 按完整分类相对路径区分同名模型；通过 `.manifest.json` 的 `entries[].input` 和 `output` 追溯原件，缺项明确说明。公开仓库保留 `packages/client/combat-manifest.json` 和构建工具；专用动作默认输出到已忽略的 `local-assets/combat/`，不要把 GLB 放进 `public/`。Vite、单测、部署共用清单校验，可用 `RENRENMMO_COMBAT_DIR` 指向动作包绝对路径或设为 `off`；未安装时沿用基础动作，安装不完整或摘要不符会停止构建。
- 通用人物动作见 `动作/UAL1.glb`；双手持物与法师施法动作在查看器项目 `generated/animations/TwoHandAxe/`、`generated/animations/Staff/` 的清单与 GLB。
- 离线工具统一使用 `tools/models/material-store.mjs` 的 `materialOutput`（默认输出目录传文件 URL，命令行路径保留原文），通过 `write` 写文件；清理旧产物前用 `file` 校验路径，避免通过链接改动原素材。
- 读取整理库文件时用 `store.read` / `store.readOutput` 校验实际用于生成的字节；关联的模型、图标、清单与旧文件清理共用一个 `materialBatch`，全部校验通过后再 `commit()`。调整静态发型先在独立目录运行 `--hair-candidate`，确认后再 `--accept-hair` 复核并采用，再同步图鉴基准与预览；日常构建保留摘要校验。
- 图鉴 `generated/game-baseline.json` 登记游戏成品摘要、静态发型来源与烛台法线；盾牌按 `generated/shield-grips.json` 全精度值重建。改动模型后按[核对游戏模型基准](#核对游戏模型基准)验收，不能用扩展包恢复的发型冒充独立重建；全量重建用 `MATERIAL_ORIGINALS` 指向独立原始工程，不改 `MATERIAL_ROOT` 含义。
- 字库制作规则、固定来源和预览在图鉴 `scripts/fonts/`，缓存放图鉴 `.material-work/fonts/`；游戏提交 `src/assets/fonts/` 的字体/清单/CSS 与 `public/licenses/fonts/` 授权。字体原件不得写入基础库或扩展包。
- 素材变更范围包括模型、骨骼、动作、材质、贴图、装备挂点或握姿、音乐、音效、字体及会改变这些效果的生成参数；仅玩法/数值/界面改动不影响素材时免同步。缺少任一仓库、文件不一致或关键检查未执行时，明确标记为待同步或待验证。

材质图鉴项目默认位于 `/root/workspace/renrenmmo-3dview/`。选材时查只读基础库，核对游戏效果时查图鉴扩展包。下表中的路径均相对图鉴项目根目录。

| 目录 | 内容与用途 |
| --- | --- |
| `material-store/` | 只读原件，含通用动作 `动作/UAL1.glb`。同名模型按完整分类路径区分，通过 `.manifest.json` 的 `entries[].input` 和 `output` 追溯来源。 |
| `material-store-extend/game-preview/` | 从游戏导入的职业模型、装配表 `equipment.json`、图标及角色、服装与地表贴图。 |
| `scripts/fonts/` | 网页字体的来源、摘要、生成规则和预览模板。下载缓存和预览产物位于离线目录 `.material-work/fonts/`。 |
| `material-store-extend/audio/` | 图鉴播放器使用的 `catalog.json` 和试听音轨。 |
| `material-store-extend/thumbnails/` | 根据基础库模型的相对路径和 SHA-256 匹配的预览缩略图。 |
| `generated/` | Git 维护的专用动作 `animations/TwoHandAxe/`、`animations/Staff/`，持盾数据 `shield-grips.json`、横移数据 `side-steps.json`，以及春节原创模型 `spring-festival/`（年兽、祟、瑞狮踏春坐骑、福灯锦囊与五张界面图）。 |
| `.material-work/audio/release/` | 游戏的 `build-audio.mjs` 读取的音频成品和时间表。 |

`MATERIAL_ROOT` 只指定基础库。扩展目录固定在图鉴项目根目录下，两库不能互相嵌套。扩展包的 `manifest.json` 记录基础库清单的版本、SHA-256 和各扩展文件的摘要。仅安装基础库时仍可浏览原件。更换基础库后，须配套更新扩展包才能恢复完整预览。

素材库供离线选材和构建使用。游戏运行和部署无需启动查看器或复制整库。公开仓库包含基础动作，专用持械动作包在本机单独安装。开发中改动素材时，请遵守[素材同步与验收](materials-pipeline.md#素材同步与验收)。

登录背景采用美国国家美术馆公开的公有领域画作 [The Departure](https://www.nga.gov/artworks/166439-departure)（Thomas Cole，1837 年）。界面头像从下方的人物与怪物模型渲染。

`packages/client/public/models/` 里的人物、怪物、装备、道具和精选自然模型来自 [Quaternius](https://quaternius.com)。人物身体、`hair/` 下的发型、穿戴部件和各类怪物按需下载；树木、岩石和植被分别打包加载，在整个可见区域使用相同的精细模型。

| 素材包 | 用到的内容 | 授权 |
| --- | --- | --- |
| [Universal Base Characters（Source）](https://quaternius.itch.io/universal-base-characters) | 男女各三种身体、32 种成人与少年发型、眼睛和皮肤贴图 | CC0 1.0 |
| [Universal Animation Library（Pro）](https://quaternius.itch.io/universal-animation-library) | 保留 22 段通用动作，包括持械前跑、横移、转弯、饮用和倒地等 | CC0 1.0 |
| 男性人物动作、女性人物动作 | 18 段游戏动作与 3 组采集时序 | 项目方提供，原件授权单独管理 |
| [Stylized Nature MegaKit（Pro）](https://quaternius.itch.io/stylized-nature-megakit) | 15 种树、12 种岩石及 29 种灌木、蘑菇、花草 | CC0 1.0 |
| [Ultimate Animated Animal Pack（Standard）](https://quaternius.com/packs/ultimateanimatedanimals.html) | 灰脊狼、荒原蛮牛及其骨骼动作 | CC0 1.0 |
| [TextureCan：Mink Fur Coat](https://www.texturecan.com/details/399/) / [Fur Texture of Animals](https://www.texturecan.com/details/266/) | 狼的长毛、蛮牛的短毛颜色与微表面细节，烘焙到原有模型 | CC0 1.0 |
| [Ultimate Monsters](https://quaternius.com/packs/ultimatemonsters.html) | 软泥与带刺软泥、菇怪与菇王、两种幽魂、恶魔与蓝色恶魔、幼龙与进化巨龙及其骨骼动作 | CC0 1.0 |
| [Old Parchment Paper（cron）](https://opengameart.org/content/old-parchment-paper) | 世界地图的磨损纸边、折痕和底纹。将透明版 `parchment_alpha.png` 转为本地 `map-parchment.webp` | CC0 1.0 |
| [Fantasy Props MegaKit（Pro）](https://quaternius.com/packs/fantasypropsmegakit.html) | 30 种物品、冒险者告示牌，以及 31 个营地、宝箱与商铺道具，保留宝箱开合动画。纸张笔触贴图 `T_Page_Noise.png` 用于世界地图的 `map-wash.webp` | CC0 1.0（随包许可证） |
| [Ultimate Gun Pack](https://quaternius.com/packs/ultimategun.html) | Pistol_1–6 源模型，映射为游侠七档普通手枪、七档魔铳和巨龙传奇手铳 | CC0 1.0 |
| [Quaternius Staff（Poly Pizza）](https://poly.pizza/m/PnGRvO4Lwd) | 七阶法杖的源木杖，烘平节点缩放后缩到 1.9 米、按阶染色并输出 GLB 和图标 | CC0 1.0 |
| [Ultimate RPG Pack](https://quaternius.com/packs/ultimaterpg.html) | 八件补给与材料的真实 OBJ/MTL 模型 | CC0 1.0 |
| [LowPoly Medieval Weapons](https://quaternius.itch.io/lowpoly-medieval-weapons) | 剑、斧、锤和盾的源造型，映射为 26 个装备等级 | CC0 1.0 |
| [Modular Character Outfits - Fantasy（Source）](https://quaternius.itch.io/modular-character-outfits-fantasy) | NPC 农夫套装、法师布甲、游侠皮甲、骑士板甲及头盔、两类肩甲；旧 Standard 资源保留兼容 | CC0 1.0（随包许可证） |

春节活动「年兽闹春」的原创模型与界面图以图鉴仓库 `scripts/spring-festival.mjs` 为制作源：年兽（`monster_nian.glb`，112,032 三角，七段动作）、祟（`monster_su.glb`，37,242 三角，七段动作）、瑞狮踏春坐骑（`mount_spring.glb`，96,370 三角，`Idle/Walk/Gallop/Move`）、福灯锦囊背饰（`back_spring_lantern.glb`，12,326 三角），以及头像框「瑞狮迎春」、称号「驱年人」/「驱年宗师」和年兽/祟目标头像。制作源输出到图鉴 `generated/spring-festival/`（含 `manifest.json` 的配方摘要、SHA-256、三角面、节点、材质与动作），在图鉴运行 `npm run generate:spring` 或 `node scripts/spring-festival.mjs --check` 重建/核对；游戏运行 `node tools/models/build-spring-festival.mjs`（`MATERIAL_VIEWER` 可指定图鉴路径，支持 `--check` 与 `--output`）写入 `public/models/` 四份 GLB、`spring-festival-manifest.json` 与 `public/ui/` 五张 PNG，已接入 `tools/models/check-baseline.mjs` 完整重建。图鉴 `generated/game-baseline.json` 已同步登记这四份模型及既有春节/新年模型，共 319 份 GLB。图鉴基础包 `material-store/` 与扩展包尚未安装，全量 `materials:verify`、`extend:verify`、`generate:preview --check`、`fonts:verify` 仍待补做。春节爆竹、锣鼓、铜锣与醒狮音效由客户端 `synth.ts` 本地程序合成，未新增外部音频文件，素材库音频同步与听感确认待补做。

生成文件不手工编辑。人物使用 `tools/models/build.mjs`，自然资源使用 `build-nature.mjs`，怪物与告示牌使用 `build-creatures.mjs`，物品、中世纪武器、手枪、高阶补给和服装分别使用 `build-items.mjs`、`build-weapons.mjs`、`build-firearms.mjs`、`build-advanced-items.mjs` 和 `build-outfits.mjs`，法杖模型使用 `build-staff.mjs`。持械动作使用 `build-combat.mjs`，文件清单、来源、动作名称和 SHA-256 见 [`packages/client/combat-manifest.json`](../../packages/client/combat-manifest.json)。

`packages/client/public/models/creatures-manifest.json`、`items-manifest.json`、`weapons-manifest.json`、`firearms-manifest.json`、`advanced-items-manifest.json` 和 `outfits-v2/manifest.json` 记录源文件、SHA-256、三角形数、体积与 CC0 标记，便于复现和审计。服装清单还记录源 glTF、二进制数据、贴图、构建脚本与部件配置的哈希，许可证副本位于同目录的 `LICENSE.txt`。怪物清单还记录两种动物的毛皮来源、源图哈希、烘焙参数与内嵌图集哈希。

上述 Quaternius 原始素材的授权以素材包内的 `License_Source.txt`、`License_Pro.txt`、`License_Standard.txt`、`License.txt` 及官方素材页标注为准。另行引入的持械动作来自人人大陆素材库，相关来源与许可见[素材声明](../../THIRD_PARTY_NOTICES.md#人人大陆持械动作)。

人物的加工由 `tools/models/build.mjs` 完成，它做了这些事：

- 原始人物只穿内衣。脚本先沿用原有皮肤、上衣、裤子、鞋分区完成压缩，再将上衣拆成躯干、上臂、前臂，将双手从皮肤分离。旧材质名保留供装备遮盖与 NPC 配色使用；分区只改变索引归属，保留原有顶点、法线、蒙皮和动作，清理阶段也必须保留各分区共用的完整 UV。玩家在运行时用材质副本复用原皮肤贴图，未装备时显示身体和素材自带内衣；NPC 仅在农夫服未就绪时显示原来的纯色服装配色。
- 身体和发型分开导出。客户端把共用的发型挂到对应头部节点，身体带有换算到自身骨架的动作。
- 在右手的骨头下面加一个叫 `Weapon_R` 的空节点，位置在握拳的手心，方向顺着手里握的东西。基础动作把近战武器和法杖挂在此节点，专用动作分别使用 `AxeSocket`、`StaffSocket`。手枪使用独立的 `Pistol_R` 节点，枪管沿 +Z，枪口火光定位于原模型的 `Muzzle` 节点。
- 左手使用 `Shield_L` 挂点，由 `shield-socket.mjs` 按六种体型的手掌和手指计算。挂点的 `shieldGripPose` 保存从待机动作提取并调整的 15 个左手手指局部旋转；客户端在原动画之后叠加握把手型，卸盾时平滑恢复，保留手腕、手臂和身体动作。
- 贴图缩小并转成 WebP，去掉用不到的数据。脚本生成共享的造型目录，选角界面和服务端都从中读取实际存在的造型。
- 从两类动作库抽取游戏会用到的 40 段无根位移动作，避免动画自己改变权威位置。左右转弯、倒跑和待机张望隔帧取样。侧跑保留按体型校准的双腿完整旋转轨道，其余轨道隔帧取样。六种身体各自低于 1.6 MiB。

六个身体输出到 `models/characters-v2/`；旧路径的身体文件不覆盖也不删除，保证旧页面的延迟加载兼容。使用 `node tools/models/build.mjs --complete --bodies-only` 同时更新身体与 `packages/client/src/runGaits.json`，不会重建发型或改写共享造型目录。身体导出还会读取素材库仓库的 `generated/side-steps.json` 和 `src/lib/runGaits.json`，两个目录应与 `material-store/` 同级。

已有基础 GLB 和清单时，可用 `node tools/models/build-creatures.mjs --variants-only` 单独重建六个新增形态。等级配色、体型及对应 GLB 集中在 `packages/client/src/creatureLooks.json`。

普通怪物沿用原始走跑方式。狼、蛮牛、恶魔和菇王按平滑后的速度比例切换走路与跑步。软泥和小菇使用模型自带的弹跳，幽魂保持悬浮，巨龙沿用原动作。不同体型共用播放倍率。

所有怪物共用当前连接的显示时钟。客户端根据收到有效快照时的时间差，为下一份快照预留 100 毫秒和 40 毫秒抖动余量。快照意外迟到时，怪物在最后一小段已知路线上减速，长时间断流时停在已知位置。连续直行时，每个显示点最多修正 2 厘米的坐标取整偏差。停步、急转和大幅变速使用原坐标。追击仍读取最新快照，血量和死亡即时生效，服务器移速、寻路和战斗判定保持不变。

怪物脚本直接读取动物包和怪物包里的真实骨骼模型，只保留游戏需要的待机、移动、攻击、受击、施法和死亡动作，再统一尺寸、去重并量化；不会用程序拼装替代怪物。委托台同样来自 Fantasy Props MegaKit，并把贴图缩小后转换成 WebP。

狼和蛮牛额外通过 `watlas` 展开 UV，再由 `tools/models/creature-skins/bake.mjs` 把 TextureCan 毛皮图投射到绑定姿态，烘焙为每种动物各三张共享图集：1024 像素颜色、1024 像素法线、512 像素粗糙度。颜色使用 WebP，数据贴图使用无损 PNG；两组纹理连同 mipmap 的 RGBA8 显存预算约 24 MiB，八个物种及其六个新增模型的下载总量为 6.67 MiB，上限为 8 MiB。源图、许可和重建说明见 [毛皮素材说明](../../tools/models/creature-skins/README.md)，运行构建不需要联网或调用 AI。

河谷昼夜的时间曲线、天空调色、日影方向和灯火由图鉴 `src/lib/valleyClock.ts`、`valleyLight.ts`、`campEffects.ts` 维护，游戏通过 `node tools/models/import-isle.mjs` 同步到共享包和客户端。图鉴「铁心洲 · 组合预览」可在「村屋灯火」切换四个时段，核对外窗、门口与铁匠壁灯。村窗构件在图鉴 `scripts/village.mjs` 中选定，在游戏运行 `node tools/models/build-village.mjs` 重建，改动后同时更新游戏模型基准与图鉴预览。

自然世界使用图鉴的 `src/lib/ecology.ts` 维护湿度、树冠、草丛、车辙、风和近岸反射数据。固定视角对照使用图鉴铁心洲预览的「林间浅滩」。游戏地图线程和不支持离屏画布的设备走同一份生成规则。

草地花卉由图鉴 `src/lib/meadowFlowers.json` 维护。游戏运行 `node tools/models/import-isle.mjs` 同步[花卉清单](../../packages/client/src/meadowFlowers.json)，再用 `node tools/models/build-nature.mjs` 重建自然模型。合包、加载和地图选花共用清单。替换花型时保留原来的顺序和数量，让相同种子的其他植物保持原位。浅杏和淡紫花丛可在图鉴「村屋灯火」的右窗下查看。

铁心洲的河岸、水流、精铁矿脉、矿场和营地组合规则由图鉴 `src/lib/isleSurface.ts`、`isleOre.ts`、`isleScenery.ts` 维护。在游戏运行 `node tools/models/import-isle.mjs` 同步到客户端和共享包，追加 `--check` 逐字节核对。场景复用自然、营地与精铁矿模型。组合预览和原件追溯见[铁心洲验收](../history/acceptance/iron-isle/README.md)。

采矿素材使用 Quaternius 的 Fantasy Props MegaKit [Pro] 与 Ultimate RPG Items Pack，两个素材包的原件均为 CC0 1.0。按图鉴 `scripts/mining.mjs` 选取两把镐、青铜伐木斧、木段、矿石、金属锭、水晶及符文，`src/lib/miningPose.ts` 维护六种体型的双手挥镐与挥斧动作。`isleOre.ts` 取真实矿晶顶点，`forestScene.ts` 管理树桩、劈柴木墩和支护木，`campEffects.ts` 管理火光，`harvestFx.ts` 控制碎屑，这些规则随 `node tools/models/import-isle.mjs` 导入。四类凿击、伐木、劈柴和倒树的声音配方与音量由图鉴 `scripts/audio/foley.json` 维护。运行 `node tools/models/build-mining.mjs` 导入游戏侧 27 份 GLB、27 张物品图标、动作代码及 `models/mining-manifest.json`。该清单记录分类路径、原件、配方和摘要。预览与同步步骤见图鉴仓库的 `新增素材记录.md`。

30 种 Quaternius 道具由 `tools/models/build-items.mjs` 处理。脚本按原 UV 将颜色烘到顶点，将粗糙度和金属度压入极小的共享调色板，因此不会在每个 GLB 中重复几张大图集。武器脚本把官方 OBJ/MTL 转成保留原网格和材质分区的 GLB；剑、斧、锤和盾各等级都有 Quaternius 源模型，不再使用程序拼出的替代物。

客户端在 `drops.ts` 中按落地姿态测量模型的长、宽、高。最长边超过上限时，按比例缩小地面副本。药水上限为 0.42 米，其他非装备物品为 0.60 米。头部、腰带和足部装备为 0.55 米，肩部和腿部为 0.75 米，胸部和手部为 0.80 米，副手为 0.85 米，主手为 1.05 米。名称沿屏幕上方留出间距，穿戴、手持、背包图标和拾取距离保持不变。

五种盾牌分别在 `build-weapons.mjs` 中按量化后的实际顶点标定背面握把中段的截面中心，通过场景的 `shieldGrip` 导出位置和旋转。挂载时将该坐标系对准左手握点，盾面朝手背外侧，另一条握带朝向前臂；网格原点、量化缩放、掉落姿态与图标保持兼容。调整盾牌时须配套核对人物握点和手型。此调整只改善装备显示，不增加举盾防御动作或格挡规则。

[成年男女防具](materials-pipeline.md#成年男女防具)使用新画稿与独立模型。普通防具、少年用的基础款和 NPC 衣物来自 Modular Character Outfits - Fantasy Source。构建保留男女农夫、法师、游侠和骑士共八个原版包，另有男女锁甲两个衍生包，输出到 `models/outfits-v2/`；农夫包用于 NPC，新客户端的玩家出生、预览和脱装均不再请求农夫包。NPC 四个部位作为整套绑定，完整校验通过后才遮盖基础身体；加载或绑定失败时保留原完整外观，衣物不进入装备格或背包。布甲用法师服、游侠兜帽和游侠肩甲，皮甲用游侠服，板甲用骑士甲、Armet 头盔和一阶圆肩甲或高阶尖肩甲。胸甲只装配胸部节点。护肩和腰带各自绑定，卸下时保留衣身和腿甲。

基础款在图鉴的 `scripts/outfit-catalog.json` 维护部件和染色，`scripts/outfit-parts.mjs` 维护网格拆分和腰带贴合。游侠和法师按原件节点拆出腰带，女法师使用适配后的男款。板甲和锁甲的腰带来自骑士内衬的两个独立连通片。游戏的 `build-outfits.mjs` 同步生成 `packages/client/src/outfitCatalog.json`，`build-professions.mjs` 共用同一拆分规则生成锁甲，合并后只保留一个包含骨架和网格的装配场景。原有图集 `ui/quaternius-outfits-v2.webp` 保持格序，新增图标见 `ui/*_shoulders_*.webp` 和 `ui/*_belt_*.webp`。

服装保留原网格、蒙皮、颜色、法线和 ORM 贴图，GLB 内嵌贴图最长边缩为 512 像素并转为 WebP，不保留服装附带的演示动作。八包合计约 7.76 MiB，单包上限 3 MiB，总上限 12 MiB，按需加载并缓存。运行时将整件衣物的全部子网格校验后绑定到当前人物同名骨骼，成功才隐藏对应身体分区；卸装或装备加载失败时显示完整基础身体。玩家全身皮肤和装备露肤共用肤色设置，等级染色不再改变未装备的身体，也不覆盖装备原有金属与粗糙度分区。地图保留天光反射。旧 `models/outfits/` 与 `ui/quaternius-outfits.webp` 保留，供已打开旧页面的客户端延迟加载。

增强贴图由 `tools/models/build-surfaces.mjs` 从素材库单独导出，来源及 SHA-256 见 [贴图清单](../../packages/client/public/models/surfaces-v1/manifest.json)。四套服装各用三张 1024×1024 的颜色、法线和 ORM 贴图，男女共用，每套首次额外下载约 237–482 KiB。六种体型各用两张 512×512 的法线与表面数据图，沿用角色原有底色和肤色。原皮肤粗糙度图只有绿色通道有效，构建时按身体绑定姿势烘焙局部环境遮蔽，存入红色通道。24 张 WebP 合计约 1.71 MiB，按实际出现的体型和套装加载。单个渲染器若同时使用全部图集，按 RGBA8 含 mipmap 估算最多额外占用 80 MiB 纹理显存。

| 场景画质 | 人物与装备 | 选角、造型与装备预览 |
| --- | --- | --- |
| 超清 | 沿用精细档贴图，地图阴影图为 4096×4096 | 主光阴影图为 2048×2048，保留摄影棚环境反射和接触阴影 |
| 精细 | 在内嵌材质上按需加载增强贴图，地图阴影图为 2048×2048 | 主光阴影图为 1024×1024，保留摄影棚环境反射和接触阴影 |
| 自动 | 桌面端从精细开始，降档时释放增强图，恢复后按需重载。触屏主指针使用内嵌材质 | 预览独立升降档，触屏默认用轻量天光和接触阴影 |
| 流畅 | 只用内嵌材质，保留服装原有的遮蔽细节 | 轻量天光和低频接触阴影，旋转时同步刷新 |

浏览器支持时直接从压缩文件异步解码增强贴图。地图每帧最多预上传一张增强图或调整一张村屋、摊位贴图的采样。整套增强图上传完成后再替换，失败时沿用内嵌图并有限重试。WebGL 2 从已加载的模型中选取代表，分帧准备岩石、铁矿、摊位、灯火、衣物和怪物的着色程序。帧时间有余量时再准备碎石与木箱。村屋陈设可复用外墙的着色程序，让初次靠近时少等着色器链接。

默认选择「自动」，只在这个档位动态调整分辨率。地图先将阴影图从 2048 降至 1024 并减少特效，持续慢帧才降低像素比上限。触屏地图从 2.5 倍逐档降至 2 倍、1.5 倍，电脑地图从 2 倍逐档降至 1.5 倍、1.25 倍、1 倍。地图实际像素比不超过设备像素比。画面恢复时先提高分辨率，最后恢复阴影和特效。等效档位会跳过，触屏预览只调分辨率。

系统设置中的「帧率上限」默认为「不限」，按屏幕刷新率运行，不人为压缩流畅度；也可选择 120、60 或 30 帧，游戏世界与人物预览共用。自动档按所选上限调整慢帧判断：选择 30 帧时，正常的 33 毫秒帧不会触发降档，真的慢于目标才会降档，稳定后仍会恢复分辨率。

自动档预热 1.8 秒后，每 1.6 秒统计一次平均帧耗时。电脑地图连续 3 次超过 30 毫秒时降一档，连续 5 次低于 20 毫秒时升一档。触屏地图和人物预览的两个阈值分别为 38 和 24 毫秒（选择较低帧率上限时按目标间隔放宽到约四分之一余量）。升档后 10 秒内又降档时，至少等 60 秒才重试刚才的档位。页面进入后台或帧间隔超过 3 秒时重新采样。手动切换画质会清除重试等待。

默认用 WebGL 2 进入游戏。要试用 WebGPU 主场景，在 HTTPS 或本机游戏网址后加 `?renderer=webgpu&profile=1`。面板会显示实际使用的后端。浏览器或设备无法初始化 WebGPU 时会自动用 WebGL 2 进入。运行中设备丢失时，点「重新进入」恢复到 WebGL 2。选角和独立试穿预览仍用 WebGL 2。实验开关不写入账号或本机设置。详见[WebGPU 实验说明和同场景测试](client-rendering.md#webgpu-实验)。

「精细」「超清」「流畅」保持固定预算。精细档地图的像素比上限为手机 3 倍、电脑 2 倍。超清档上限为 4 倍，只能手动开启，可能增加显存占用和耗电。流畅档地图在触屏上最高 1.5 倍，电脑上按设备像素比与 1.25 的较小值乘以 0.76 绘制。画质不改变镜头距离或界面大小。排查偶发卡顿时，可在游戏网址后加 `?profile=1`。面板保留最近十次刷新的帧间隔、主线程和快照间隔峰值，也显示绘制量与分辨率。读数含义和村边到桥区的往返测试见[浏览器渲染与性能回归](client-rendering.md)。

整套贴图成功加载后才会一起切换。下载失败时沿用原材质，依次等待 1、4、15 秒重试，最多自动重试三次。同一渲染器内的同套装备或同种体型共用一次请求。切回内嵌材质、卸下最后一件或关闭预览会取消等待。若三次重试均失败，之后新穿戴同套装备仍可重新加载。

预览中的套装光环和粒子保留发光效果，不参与脚底阴影计算。调整音量等其他设置不会重设游戏画布。不支持浮点颜色缓冲的设备使用场景灯光。房屋和交互道具复用已有 ORM 图的红通道。村庄和野外装饰共用四层着色器，未用的层复用已有纹理，每个像素仍只采样一层。画质档位不影响装备属性、骨骼、动作或视野内模型的完整性。

自然资源由 `tools/models/build-nature.mjs` 精选、合并、量化，并把贴图缩放后转为 WebP。生成的三个 GLB 合计上限为 8 MB。客户端按 16 米区块合并实例，裁剪画面外的物件时也计算它们的投影范围。外围地图按 64 米区块加载，优先构建镜头内的区块，分帧预备镜头边缘和人物周围的景物。离开保留范围的区块立即隐藏，每帧最多释放一个，邻近区块共享几何和材质。个别素材加载失败时，树木和岩石使用对应的备用模型，花草保留基础草丛，其余素材照常显示。

#### 地表资源重建

游戏和材质图鉴共用地表着色参数与脚印图集。制作规则在查看器的 `scripts/ground.mjs` 和 `src/lib/groundSurface.js` 中维护。游戏工具从两种脚底网格提取接触深度，结合现有底图、树叶透明通道生成坡度图和落叶遮罩。生成的三张 WebP、着色参数和[来源清单](../../packages/client/src/assets/landscape/ground-manifest.json)随客户端发布。缺少细节图时保留基础地表，缺少脚印图时关闭足印。

首次重建前，在游戏根目录运行 `npm --prefix tools/models install --no-package-lock`，在查看器根目录运行 `npm ci`。游戏运行和常规构建直接使用仓库内的地表资源，无需安装这两套制作工具。

从游戏根目录开始执行下列命令。使用其他素材库位置时，给 `build-ground.mjs` 传入查看器根目录下的 `material-store` 路径。图鉴会整组导入预览，首次导入前先按[四职业素材与专项验证](materials-pipeline.md#四职业素材与专项验证)导出装备快照。最后两行在查看器根目录执行，将参数替换为游戏仓库的绝对路径。

```bash
node tools/models/build-ground.mjs
node tools/models/build-ground.mjs --check

cd /root/workspace/renrenmmo-3dview
npm run generate:preview -- /root/workspace/default
npm run generate:preview -- /root/workspace/default --check
```

### 素材同步与验收

**游戏和素材库共用的素材，必须在同一次开发任务中完成双向同步。** 从任一仓库开始修改都适用。范围包括音乐、音效、模型、骨骼、动作、材质、贴图、挂点和握姿，也包括会改变这些效果的生成参数。纯玩法、数值和界面改动不影响素材时，无需同步。

保留 `material-store/` 中的原始素材，在 `renrenmmo-3dview` 维护可复用的改进和预览。每项数据应有一个明确的维护位置，另一边通过生成或导入取得。

当前由开发者按改动类型运行脚本，提交、拉取和部署都不会自动同步两个仓库。后续自动化需分别提供同步命令和只读的一致性检查命令。检查发现缺失、过期或不匹配的文件时，应列出具体路径并返回非零退出码。

| 改动 | 同步顺序 | 核对内容 |
| --- | --- | --- |
| 配乐、环境声与短音 | 按[七桥之声](../features/interface/audio.md#文件与制作)在素材库重建，从游戏执行 `node tools/models/build-audio.mjs`，再回图鉴用 `python scripts/audio/preview.py --game /游戏仓库绝对路径` 更新试听 | 素材库 `python scripts/audio/verify.py` 验证时间、音量与接缝，游戏 `node tools/models/build-audio.mjs --check` 检查时间表、来源指纹与 MP3 |
| 人物、怪物、建筑、植被或道具 | 在素材库保留原件与改进版的制作规则，更新预览，再用[对应工具](materials-pipeline.md#从素材库重建)重建游戏资源 | 按完整路径追溯来源，核对尺寸、朝向、骨骼和材质分区 |
| [成年男女防具](materials-pipeline.md#成年男女防具) | 图鉴 `npm run generate:armor` 读取画稿和制作文件，游戏 `node tools/models/build-armor.mjs` 导出。再导出装配表并在图鉴导入预览 | 两边执行 `--check`，核对 104 个防具模型、两款成年女体、364 个图标、七个部位和动作适配文件 |
| 人物远景网格 | 图鉴维护 `src/lib/playerLod*.ts`，游戏运行 `node tools/models/import-player-lod.mjs`，基础库和图鉴分开放置时设置 `MATERIAL_ROOT` 和 `MATERIAL_VIEWER` | 加 `--check` 比对规则。在图鉴「职业装备」的「视角与显示设置」内切换「远景网格」，再用游戏 `pnpm render:profile --scene mixed --quality low --gpu` 复测 |
| 怪物移动动画 | 图鉴维护 `src/lib/creatureGait.ts`，游戏运行 `node tools/models/import-creature-gait.mjs` | 同命令追加 `--check`，图鉴核对游戏预览。游戏 `entityAnimation.test.ts` 用真实 GLB 检查走跑切换、短暂停包、原始弹跳和停步 |
| 跑步节奏、横移与斜跑 | 在素材库维护 `src/lib/runGaits.json`、`src/lib/stridePose.ts` 和 `scripts/bake-gaits.mjs`，运行 `npm run generate:gaits`。在游戏运行 `node tools/models/build.mjs --complete --bodies-only` | 在素材库运行 `npm run generate:gaits -- --check`。比对两仓的步频表和斜跑姿势代码，游戏用 `footprints.test.ts` 检查六种体型四向跑步及左右偏转 45° 的落脚滑移 |
| 双手剑、斧、锤或持杖施法动作 | 在查看器运行受影响的 `npm run generate:axe` 或 `npm run generate:staff`，改共用骨架时两者都运行。随后在游戏根目录运行 `node tools/models/build-combat.mjs` | 对照 `packages/client/combat-manifest.json`，用 `sourceSha256` 校验查看器源动作，用 `sha256` 校验游戏动作包。检查六种体型的挂点和动作时序 |
| 河道与铁心洲 | 从图鉴导入 `node tools/models/import-isle.mjs`，在图鉴运行 `npm run generate:preview -- /游戏仓库绝对路径` | 两条命令分别追加 `--check`，打开图鉴 `?preview=iron-isle` 和游戏，核对河湾、矿石采尽前后、碎石林与营地 |
| 地表与脚印 | 按[地表资源重建](#地表资源重建)同步两个仓库 | 核对两次 `--check`，在查看器比较五种地面及鞋子缺失时的裸足回退，在游戏检查本人和旁观者落点、拒绝跳跃、淡出和画质切换 |
| 皮肤和服装贴图 | 更新游戏侧生成工具或来源，增强贴图用 `node tools/models/build-surfaces.mjs` 重建，再同步查看器预览 | 核对 `surfaces-v1/manifest.json` 的来源和文件摘要，在高清、流畅两档检查皮肤遮蔽和装备表面 |
| 盾牌握点或手型 | 握把变动时在游戏运行 `node tools/models/build-weapons.mjs --shield-grips`。手型变动时重新导出人物模型。随后同步查看器预览 | 核对 `shieldGrip`、`Shield_L` 和手指姿势，逐款检查掌心与握把是否贴合 |

**同步图鉴预览**时，在 `renrenmmo-3dview` 根目录运行 `npm run generate:preview -- /游戏仓库绝对路径`，更新 `material-store-extend/game-preview/` 和 `generated/shield-grips.json`。追加 `--check` 可只读比对游戏产物。缩略图由 `npm run generate:thumbnails` 生成。各组生成器会更新扩展清单，勿手改成品。仅更新贴图时重新扫描并刷新页面，着色器、握点或手型变化时重新构建并重启查看器。

**校验资源包**时，在图鉴根目录运行 `npm run materials:verify` 核对基础库。已安装完整扩展包时运行 `npm run extend:verify`，核对三组文件与基础库清单的对应关系。首次从旧版迁移可用 `npm run extend:prepare` 补齐缺少的分组。分发扩展包时运行 `npm run extend:pack`，得到 `.material-work/material-store-extend.zip`。

提交前逐项确认以下内容。

- [ ] 两边均能从记录的来源重建。相同文件比对 SHA-256，经过裁剪或压缩的文件分别按来源和产物清单校验。删除或替换时清理失效引用。
- [ ] 游戏运行 `pnpm typecheck`、`pnpm test`、`pnpm build`，查看器运行 `npm test`、`npm run build`。涉及原始素材时另运行 `npm run materials:verify`。缺少动作包而跳过的测试不能计为动作验收通过。
- [ ] 在游戏和查看器中用相同的体型、装备、动作和画质对照受影响的效果。记录两仓文件、执行命令、结果和待验证项。仍有差异时说明原因并处理，未验证的改动不得标记为已同步。
- [ ] 分别检查两个仓库的变更，提交时各自包含相关源码、受跟踪的生成物、清单和文档。图鉴的基础库、扩展包、`.material-work/` 和游戏的 `local-assets/` 保持在 Git 之外。

### 核对游戏模型基准

图鉴维护 `generated/game-baseline.json`。当前基准登记 300 个公开模型、12 份独立持械动作和 10 个旧路径兼容模型。兼容模型只核对摘要。图鉴的 `material-store/` 仍是只读的原始素材库。游戏成品和原件可以有不同的网格、材质和挂点。

先安装两仓依赖、[模型工具依赖](materials-pipeline.md#从素材库重建)、基础库和持械动作包。第一步比对游戏文件、清单和专用动作来源。图鉴还会调用游戏的 `build-items.mjs`，在游戏的 `test/` 下从 Pro 原件独立生成未校准烛台，重新计算并核对法线差异。第二步需要另行安装原始工程，路径按本机调整。它将模型、图标和相关清单重建到 `test/`，逐字节比对。两步都会清理各自的临时目录，保留原有基准和发布文件。

```bash
VIEWER=/root/workspace/renrenmmo-3dview
npm --prefix "$VIEWER" run baseline -- "$PWD" --check
MATERIAL_ORIGINALS=/root/workspace/material-archive-20261213 node tools/models/check-baseline.mjs
```

- 身体工具从原始工程中读取 `Hairstyles/Origin at 0` 的静态发型。静态版和骨骼绑定版在整理库里共用同一路径，需要按原始输入和依赖摘要区分。单独运行 `build.mjs --complete` 且未设置 `MATERIAL_ORIGINALS` 时，从匹配的图鉴扩展包恢复 32 份成品，核对扩展清单、基础库版本和游戏模型摘要。只有从原始工程构建才能验收重建流程。仅更新身体仍可用 `--bodies-only`。
- 普通物品默认读取基础库的 Fantasy Props MegaKit Pro。黄铜烛台保留游戏原有的 11 处顶点法线，输入或输出摘要变化时中止。五个盾牌使用图鉴从游戏导入的完整精度握点，重建测量值偏差须小于 0.1 毫米。
- 法师动作、怪物与告示牌、场景道具、建筑和普通物品的清单同时记录 `input`、`inputSha256`、`source`、`sourceSha256`。前一对对应原始包的入口文件，后一对对应工具读取的基础库文件。分离式 glTF 的缓冲区及贴图另查基础库清单的 `dependencies`。
- 需要接受新的模型时，先核对具体差异，同步两边的源数据与制作规则，再按图鉴 README 的「游戏模型基准」更新记录、预览和两份对照表。不要用重新登记代替差异排查。

#### 试做和采用新发型

修改静态发型来源或制作规则后，先在游戏仓库根目录生成候选。候选模式核对当前基础库清单、原始 glTF、缓冲区和贴图，允许结果与旧基准不同。它只写入独立目录下的 `hair/`，其中已有文件时会中止。普通构建仍要求匹配原基准。

```bash
VIEWER=/root/workspace/renrenmmo-3dview
export MATERIAL_VIEWER="$VIEWER"
export MATERIAL_ORIGINALS=/root/workspace/material-archive-20261213
mkdir -p test
WORK=$(mktemp -d "$PWD/test/hair.XXXXXXXX")
node tools/models/build.mjs "$VIEWER/material-store" "$WORK" --hair-candidate
diff -qr packages/client/public/models/hair "$WORK/hair"
```

检查差异并预览候选，确认要采用后，在同一终端执行下一条命令。工具会从原始工程再次生成全部 32 份发型，核对候选文件名和每个文件的内容。缺失、多出或有任何字节不同时，游戏文件保持原样。

```bash
node tools/models/build.mjs "$VIEWER/material-store" "$WORK" --accept-hair
```

采用后只更新游戏发型。按图鉴 README 的「游戏模型基准」登记新摘要，更新预览、扩展包和对照表，再独立重建核对。两种模式都必须指定原始工程，不能从扩展包恢复候选。

### 从素材库重建

在游戏仓库根目录安装一次工具依赖，按需选择下面的命令。以下九个脚本默认读取只读基础库，可通过 `MATERIAL_ROOT` 或第一个路径参数指定基础库，命令行路径优先。第二个路径参数指定输出目录，应放在基础库和扩展包之外。省略输出目录会更新游戏发布资源，持械动作单独输出到本机并更新仓库里的清单。

身体、普通道具、持械动作、地表和音频工具还会从基础库的父目录查找图鉴项目文件。使用 `build-professions.mjs` 时，`MATERIAL_VIEWER` 指向图鉴项目根目录。`--output test/职业重建` 将客户端的 public 和 src 产物写入独立目录。

写入前工具会检查目录和文件的实际路径，拒绝经符号链接写回基础库或覆盖有多个硬链接的文件。项目和输出路径可含中文、空格和 `#`，在命令行中请用引号包住路径。

人物与法师动作、怪物、自然模型、建筑、场景道具、普通物品、武器和职业预览工具会将单次运行的写入和旧文件清理放在同一批次。来源、产物和目标路径全部通过校验后才开始写盘。写入过程中捕获到错误时会尝试还原这一批文件，若还原失败会明确报错。

```bash
npm --prefix tools/models install --no-package-lock
node tools/models/build.mjs --complete     # 六种身体、32 种发型和 40 段动作
node tools/models/build-surfaces.mjs       # 四套服装与六种体型的增强贴图
node tools/models/build-combat.mjs         # 六种身体各两套独立持械动作
node tools/models/build-creatures.mjs      # 怪物、形态和告示牌
node tools/models/import-creature-gait.mjs # 怪物走跑切换和播放倍率
node tools/models/build-nature.mjs         # 树木、岩石和植被
node tools/models/build-village.mjs        # 房屋与室内陈设
node tools/models/build-props.mjs          # 营地、商铺与铁匠铺等交互道具
node tools/models/build-items.mjs          # 30 种普通物品和图标
node tools/models/build-effects.mjs        # 粒子贴图及其许可证

# 仅在临时目录验证贴图，不更新游戏发布资源
node tools/models/build-effects.mjs "/root/workspace/renrenmmo-3dview/material-store" "test/特效 预览"
```

五款盾牌可以直接从游戏现有 GLB 重新测量握把。运行 `node tools/models/build-weapons.mjs --shield-grips` 会逐款校验，按量化后的模型顶点更新场景中的 `shieldGrip` 和资源清单，保留网格、材质和地面姿态。守桥鸢盾和遗迹塔盾各有独立握点。可选的第二个参数是已有五个盾牌模型和 `weapons-manifest.json` 的工作目录。

中世纪装备、手枪、高阶补给和服装工具仍读取原始工程中的分离式 glTF 或 OBJ/MTL。请把原始工程目录作为第一个参数。普通物品的 `build-items.mjs` 另兼容旧版 Standard 和 Pro 原包，当前来源清单按基础库生成。完整验收见[核对游戏模型基准](materials-pipeline.md#核对游戏模型基准)。

### 男女角色动作

全部 250 段动作保存在游戏仓库 `packages/client/src/assets/human-actions/`，分为常用 21、移动 60、武器 52、战斗 37、日常 80，共约 5.34 MiB。游戏按实际玩法触发动作。`CharacterAssets.loadHumanAction(appearance, id)` 按 ID 读取对应分包，返回适配角色体型的独立片段，登录、打开背包和试穿无需下载这些分包。逐个查看、搜索或试播请使用[素材库的人物搭配](http://127.0.0.1:4173/?motion=Human_Jog&body=Regular_Male&game=1)。背包保留装备试穿和人物旋转。

素材库的 `generated/animations/Human/` 中五个分包和清单由 `男性人物动作.glb` 和 `女性人物动作.glb` 共同生成。两份源文件的 250 个片段关键帧相同，绑定姿态分别保留。每个身体离线适配 18 段，另有 22 段沿用原素材库。普通前跑使用 `Jog_Free_Loop`，双手武器的专用携行动作继续以 `Jog_Fwd_Loop` 为基础。开宝箱使用 `Chest_Open`，其他交互仍使用 `Interact`。旧身体缺少新片段时使用原有前跑和交互。

采矿、伐木和木墩劈柴从三个源片段提取抬腕、屈膝和转身时序。游戏读取 `workMotion.json`，按角色骨长、工具尺寸及落点解算双手，保留每秒挥动一次和第 0.82 秒击中的节拍。采集时显示对应工具并对齐资源点。完整分包和采集轨道独立于六种角色模型。

在素材库用 `npm run generate:human -- /原件目录 --check` 核对派生包。日常构建只需派生包和整理库。设置 `MATERIAL_ROOT` 后在游戏根目录运行以下命令。

```sh
node tools/models/build.mjs --complete --bodies-only
node tools/models/import-mining-pose.mjs
node tools/models/import-mining-pose.mjs --check
node tools/models/import-human-actions.mjs
node tools/models/import-human-actions.mjs --check
pnpm --filter @mmo/server exec tsx ../../tools/models/export-atlas.mts
```

导入工具逐包核对摘要和轨道，将四元数压缩成归一化 16 位整数，并从图鉴同步 `src/lib/retarget.ts` 到游戏 `packages/client/src/humanRetarget.ts`。中文名由图鉴维护。`humanActions.test.ts` 覆盖六种身体全部 1,500 组绑定、分包缓存和失败重试。

核对游戏模型基准并同步图鉴职业预览。六种身体的步频、双手握点和交互切换见 `footprints.test.ts`、`weaponMotions.test.ts`、`miningPose.test.ts` 和 `entityAnimation.test.ts`。图鉴的 `profession-preview.test.js` 按同一动作进度比较两端挂点。

### 持械动作包

直接克隆仓库即可运行、测试和构建。没有动作包时，法杖沿用基础施法动作，双手剑、斧、锤沿用基础挥击。客户端不会请求专用动作文件。装备限制、伤害和冷却保持一致。

安装动作包后，战士装备 1–7 阶斧或断翼龙斧时，非战斗状态下的站立、前跑、转弯、侧移、后退和营火休息都用右手持斧。前跑时右臂随左腿前摆，手肘收起，回摆时自然放松。横移和后退各自匹配步伐，坐下和起身时右手避开腿甲。出手攻击敌人、受到攻击或成功嘲讽后改用双手，最后一次交战满 6 秒恢复单手。

双手持斧前跑时，上身略向前倾，脚落地时肩膀微沉，手肘屈伸缓冲斧头的起落。左右转弯时身体顺势侧倾，横移和后退时缩小摆幅。非战斗单手持斧斜跑时，右臂随步向略向外展，给抬起的膝盖留出空间。换握时右手从腿甲外侧抬起，移动挥击后接着当前脚步继续跑。只锁定目标不会进入戒备，对空挥击只在出手时双手持斧。倒地立即解除交战姿势，复活后从单手持斧开始。装备预览默认单手，副手限制和战斗数值不变。

双手剑和双手锤在非战斗跑动时由右手携带，左臂自然摆动。剑尖随手臂后摆向下，锤的摆幅更小，屈肘更明显。停步时保留双手待机，交战时双手持械跑动。四向动作由 `packages/client/src/weaponCarry.json` 对应到各自的基础步态，转弯复用前跑右臂。游戏按脚步进度切换武器、方向和握姿。

安装动作包后，六种体型装备任一阶法杖直线前跑时播放独立全身循环 `Staff_Run`。动作每轮 28 帧，按 30 FPS 计时、60 Hz 采样。正常移速下，客户端按体型以 1.20 至 1.28 倍速播放，减速时步频随之降低。停步时平滑切回 `Staff_Idle`。转向、横移、后退和移动施法沿用分层动画，按跑步周期的完成比例衔接。动作来源、制作和验收记录见查看器仓库的 `新增素材记录.md`。

在有素材库的机器上安装上述游戏工具依赖，运行 `node tools/models/build-combat.mjs`。六种体型全部读取 `material-store` 同级的 `generated/animations/{Staff,TwoHandAxe}/` 中的清单与 12 份 GLB，无需安装查看器依赖。旧库缺少 `Staff_Run` 时，先在新版查看器目录执行 `npm ci` 和 `npm run generate:staff`。双手动作包每个体型导出 18 段，包含 4 段斧锤共用的待机与挥击、6 段双手持斧跑动和 8 段单手持斧动作。导出工具和客户端共用[单手持斧对应表](../../packages/client/src/axeCarry.json)与[双手跑动对应表](../../packages/client/src/axeGuard.json)，生成时核对基础步态和换手过渡。缺少体型、`Axe_1H_*`、`Axe_2H_Run*` 或挂点的 `gripArc` 数据时，在新版查看器中执行 `npm run generate:axe` 后重新导出。游戏只做挂点转换、片段编排与压缩，全部体型处理完成后才开始写文件。默认输出到已被 Git 忽略的 `local-assets/combat/`，同时更新仓库的动作清单。指定第二个参数可试导出到其他目录，仓库清单保持不变。

| 使用场景 | 操作 |
| --- | --- |
| 本机开发、测试、部署 | 将动作包保留在 `local-assets/combat/`，或将 `RENRENMMO_COMBAT_DIR` 设为含 `staff/` 和 `two-hand/` 的目录绝对路径。更换动作包后重启开发服务器或重新构建 |
| 验证基础版 | 运行 `RENRENMMO_COMBAT_DIR=off pnpm test` 和 `RENRENMMO_COMBAT_DIR=off pnpm build` |
| 核对动作文件 | `pnpm test weaponMotions.test.ts` 校验六种体型的骨架与握点。未安装时跳过六项真实文件检查 |

开发服务器和构建过程按清单核对每个文件的长度和 SHA-256。完整构建只向 `packages/client/dist/models/combat/` 输出清单列出的 12 个 GLB。游戏按体型和装备加载，法杖每份约 280–283 KiB，双手剑、斧、锤共用的近战包每份约 376–378 KiB。具体大小见[动作清单](../../packages/client/combat-manifest.json)。

### 怪物头像、声音与场景特效

怪物头像使用已经生成的 `monster_*.glb`，无需重新下载源素材。先在仓库根目录完成 `pnpm install`，再在 `tools/models` 执行 `npm install --no-package-lock`。已有 Chromium 时，回到仓库根目录运行：

```bash
node tools/models/build-portraits.mjs --chromium /path/to/chromium
```

也可以在 `tools/models` 运行 `npx playwright-core install chromium` 安装匹配的浏览器，之后从仓库根目录运行 `node tools/models/build-portraits.mjs`；环境变量 `CHROMIUM_PATH` 也可指定浏览器。脚本自动启动仅监听本机的临时渲染页，结束后关闭；生成图片和来源清单位于 `packages/client/src/assets/monster-portraits/`。取景参数在 `tools/models/portrait-settings.mjs`，复用客户端 `CreatureMaterials` 的毛皮处理。修改模型、材质或取景后需重建并提交图片与清单，常规 `pnpm build` 和部署不运行此步骤，也不需要 Chromium。

[七桥之声](../features/interface/audio.md)的分段音乐、环境声、音效和时间表随游戏仓库发布，位于 `packages/client/src/assets/audio/`。制作时在素材库运行 `scripts/audio/` 下的离线工具，再用 `node tools/models/build-audio.mjs` 同步，加 `--check` 逐文件核对。无需额外音频服务，常规构建无需重新制作。采样来源见[素材声明](../../THIRD_PARTY_NOTICES.md#七桥之声)。

场景交互资源使用 `pnpm --dir tools/models build:props` 构建，清单和许可证位于 `packages/client/public/models/props/`。四包合计约 4.15 MiB，优先加载核心交互包。村庄摊位和营地的装饰就近按材质合批，所有画质都保留小摆件。远处的宝箱也会完整播放开盖和关盖动作。距离宝箱、营火或铁砧不足 48 米时才显示名称并接受点选，实际操作仍需走近。详见[场景道具与性能验收](../features/world/camps-chests-and-interactions.md#资源与性能预算)。营火、锻造与战技特效使用 Kenney Particle Pack 的 CC0 贴图，七张 256×256 的火焰、火星、斩光、符文环、光圈与柔光贴图的来源哈希见 `public/effects/manifest.json`，可运行 `node tools/models/build-effects.mjs` 重新生成；技能范围预显示、游侠箭矢光束、法师四系法术、圣骑士与战士职业纹章另用十张 256×256 的生成并校形贴图（`range_cone.png`、`range_line.png`、`range_circle.png`、`ranger_shot.png`、`mage_fire.png`、`mage_frost.png`、`mage_arcane.png`、`mage_star.png`、`paladin_sigil.png`、`warrior_sigil.png`），与原有贴图一起按贴图合批，不新增材质或灯光。战技粒子高／低画质分别最多增强 8／4 名其他玩家，瞬时效果上限 32／12 组，粒子上限 256／96。Bestiary 包不在本次资源构建中。

### 成年男女防具

四个职业各有六套职业装和七套军装。大师版包含 24 套职业装、28 套军装，分成年男款和女款，共 104 款、728 个可独立装卸的部件。素材库的 `scripts/armor/` 维护 104 份版型的制作规则，含两款成年女性基础体型。游戏按现有 364 个物品 ID 选择性别版、七个节点和图标。常规和健壮体型复用同性别的版型，按各自的骨架驱动，少年沿用原版分件。拾荒者、银狼卫、普通防具、传奇防具和村民仍用原有映射。女靴设计跟高为游侠 3、战士 4、骑士 5、法师 6 厘米。人物动画、武器和技能按原体型名加载。

成年女性玩家在选角、换装和场景中共用重建后的身体。标准女性用 `armor-v1/human_female_regular_fit.glb`，健壮女性用 `armor-v1/human_female_fit.glb`。标准版按「女性角色-模特比例-腿长修正版.png」的正面轮廓制作，健壮版保留较宽的肩背和腿围。近景精修版（`runway-v3`）保留颈肩蒙皮、腰胯和腿长，细化面部、眉睫、手足与关节。每款身体的七个分区共用一张 2048 × 2048 贴图。两款保留 65 根骨骼、40 段动作、头发与武器挂点及七个身体材质分区。发型仍按角色选择单独装入。成年女性的披肩发 `hair/long.glb` 使用独立发束和可染色的发丝纹理。男性、少年体型和非玩家角色的模型选择规则不变。

两款成年女性的掌指绕握持中心收小，平伸时从手腕到中指尖分别约 17.6 和 17.8 厘米。空手待机时手指自然垂下，装备主手或副手后恢复相应握姿。手套在装配时读取女体的 `gloveFit` 贴合掌指。法杖握姿另按杖柄半径适配，武器和盾牌沿用原挂点。

标准女性、健壮女性和少女的护肩按实际穿戴的款式和衣层贴合。少女仍使用按材质选出的普通护肩，游侠单肩款保持在左侧。更换胸甲或手甲时，肩甲和束带会给已穿上的衣袖留出空间。详见[肩甲装配与检查](client-rendering.md#女款肩甲装配)。

身体从 `characters-v2/` 中的两款基础女体生成。修改时先在图鉴里更新 `scripts/armor/figure-sculpt.mjs` 的截面、`figure-detail.mjs` 的局部曲面、`figure-portrait.mjs` 的眼眉与睫毛、`figure-surface.mjs` 的贴图和 `fit-body.mjs` 的骨架与接地修正。生成身体贴图使用本仓库 `tools/models` 固定版本的 sharp。披肩发配方在图鉴 `scripts/long-hair.mjs`，按[试做和采用新发型](#试做和采用新发型)的流程独立重建。已具备大师版工作库时，可在图鉴运行 `npm run generate:armor -- --game "$GAME" --bodies-only` 独立重建核对，首次建库仍需整套原画。按下文同步后运行 `pnpm exec vitest run packages/client/test/femaleBody.test.ts packages/client/test/armorMotion.test.ts packages/client/test/armorCatalog.test.ts`。在选角中切换两种成年女性，检查待机和跑步，再在背包中混搭、卸下七个防具部位。

先在图鉴按「男女职业装和军装」重建并核对独立工作库。默认使用相邻的 `renrenmmo-3dview`。若目录不同，另设 `MATERIAL_VIEWER` 指向图鉴根目录，`MATERIAL_ROOT` 仍指向只读基础库。以下命令从游戏根目录执行。

```bash
node tools/models/build-armor.mjs
node tools/models/build-armor.mjs --check
node tools/models/import-player-lod.mjs
node tools/models/import-player-lod.mjs --check
pnpm --filter @mmo/server exec tsx ../../tools/models/export-atlas.mts
pnpm --filter @mmo/server exec tsx ../../tools/models/export-atlas.mts --check
```

`build-armor.mjs` 调用 `armor-master.cjs`，按素材库的 `master-v3` 登记核对模型、体型、图标和装配索引。可用 `--output /独立客户端目录` 试做。每款在 `packages/client/public/models/armor-v1/` 内有一个 GLB，包含七个蒙皮节点、一张 1024 × 1536 颜色图、一张 512 × 768 法线图和同尺寸的遮蔽、粗糙度、金属度合图。清单在同级 `armor-v1-manifest.json`。保留 `packages/client/src/armorCatalog.json` 的物品映射和 `packages/client/public/ui/armor-*.webp` 路径。男女共用每件物品的图标和地面模型。游戏从图鉴同步 `armorMotion.ts` 和 `armorFocus.ts` 以校准女体落脚与近看取景。

背包的角色装备栏与「军衔套装」预览在装备头部防具时显示「近看」。切到头部后可拖动角色或用左右旋转按钮，点「全身」可保留朝向回到原距离。关闭窗口或卸下头饰会恢复全身。近看的镜头跟随头骨，以当前头饰的量化框和实际顶点计算留白，并在调整窗口大小时避让装备格和控件。合批时保留首件的顶点数，避免将其他部件一并量入头盔。切换镜头复用当前模型。

客户端需要支持 `EXT_texture_webp` 与 `KHR_mesh_quantization`。位置量化按部位进行，逆绑定矩阵含解码变换。摆放、掉落或计算边界时按蒙皮后的顶点测量。单款客户端 GLB 仍小于 3 MiB。归档 `GLB/近景/` 提供浮点位置和法线，适合检查头部细节。核对实际客户端时使用 `GLB/游戏/`。详见[服装与景物](client-rendering.md#服装与景物)。

生成后在图鉴核对变更的游戏模型基准，再按[素材同步与验收](materials-pipeline.md#素材同步与验收)刷新预览并核对两份对照表。回归时在选角、人物装备窗和地图分别检查露发头冠、全盔、单独卸肩、卸腰带、换靴、混搭和掉落。新装保留画稿配色。军衔光效和计件规则仍依据头、胸、手、腿、脚。动作、贴图缓存和换装验证见[客户端渲染](client-rendering.md#服装与景物)。

#### 在 Blender 里调一件护肩

用 Blender 5.3.1 复制大师版 `Blender/` 中的单款工程，在编辑模式调整网格并另存。设置 `BLENDER_BIN` 指向可执行程序。保留七个网格、物品属性、骨架、顶点组、材质槽、原画、纹样、表面图和法线图。每个顶点最多有四个非零权重，合计为 1。工程中的 4K 遮蔽与分区图使用第二层 UV，拓扑变化后另行展开并重烘。

```bash
BOOK=/path/to/人人大陆·防具大师版
node tools/models/armor-from-blend.mjs --check --archive "$BOOK"
node tools/models/armor-from-blend.mjs --key CM2F --blend /path/to/霜语修改副本.blend --output /path/to/新目录
```

第一条命令回读 104 个工程，对照登记源、归档近景与游戏模型、客户端 GLB 和 364 张共用图标。可加 `--key CM2F` 只检查一款。第二条命令在仓库外生成制作源、试穿用近景模型、客户端游戏模型及转换记录。可在离线归档「打开3D试穿.html」的「试改对照」载入本机模型，比较动作、视角和分件。

正式模型按大师版登记的贴图和制作规则验收。试改只写入新目录，修改过的男款用 `armor-pack.mjs` 临时生成预览图标。正式采用时先把修改同步到图鉴制作规则，重建、比对和试穿后再更新基准。

### 四职业素材与专项验证

职业模型、动作与分件接缝由素材库的 `scripts/professions.mjs`、`src/lib/professionPose.ts`、`src/lib/skinSeams.ts` 维护。重建游戏的七阶弓、箭袋、男女锁甲、缩略图与动作后，在素材库导入预览，再做双向核对。按实际路径设置两个仓库的位置。

```bash
GAME="$PWD"
VIEWER=/root/workspace/renrenmmo-3dview
MATERIAL_VIEWER="$VIEWER" node tools/models/import-military.mjs
MATERIAL_VIEWER="$VIEWER" node tools/models/import-military.mjs --check
MATERIAL_VIEWER="$VIEWER" node tools/models/build-professions.mjs
MATERIAL_VIEWER="$VIEWER" node tools/models/build-professions.mjs --check
MATERIAL_VIEWER="$VIEWER" node tools/models/build-armor.mjs --check
pnpm --filter @mmo/server exec tsx ../../tools/models/export-atlas.mts
pnpm --filter @mmo/server exec tsx ../../tools/models/export-atlas.mts --check
(cd "$VIEWER" && npm run generate:preview -- "$GAME" && npm run generate:preview -- "$GAME" --check)
```

[银狼卫](../reference/player-catalog.md#银狼卫战士锁甲)为 15 级战士锁甲。图鉴仓库保留确认稿 `generated/wolf-guard/male_wolf_guard.glb` 和分件脚本 `scripts/wolf-guard.mjs`。该脚本统一调整战盔和甲片的贴合度，生成披风的骨骼权重及形态键。披风动作由图鉴 `src/lib/wolfMantle.ts` 维护，重建时同步到 `packages/client/src/wolfMantle.ts`。跑动时随步频、斜跑角度和起停状态摆动。跳跃时按 `Jump_Start`、`Jump_Loop`、`Jump_Land` 的连续进度展开和收回。图鉴内的「跳起竖劈」另有专用曲线，游戏未启用这个攻击片段。在游戏根目录运行 `node tools/models/build-wolf-guard.mjs`，加 `--check` 可复核。依赖安装在 `tools/models`，图鉴路径沿用 `MATERIAL_VIEWER`。肩甲取自 W03，腰带取自 W05，披风留在胸甲。七件装备使用 `outfits-v2/wolf_guard.glb` 的七个独立节点和 `ui/wolf_guard_*.webp`。模型、图标、配方和确认稿摘要见 `public/models/wolf-guard-manifest.json`。角色穿戴时按骨名绑定，掉落时复制单件子树。全盔只隐藏头颈、眼睛和头发，保留衣物接缝。更新后重新导出装备快照、核对模型基准并同步图鉴预览。

装备快照由 `tools/models/export-atlas.mts` 读取共享物品表和客户端穿戴逻辑生成，使用工作区已有的 tsx 和模型工具依赖。产物为本地 `local-assets/atlas/manifest.json` 和青铜剑图标。更新职业归属、套装、模型、图标、握点或穿戴变换后重新导出并在图鉴中校验。第 2 版快照覆盖六种体型、24 个职业散件系列、28 套军装、拾荒者和银狼卫，共 565 件装备，另含军用钢锭及所需的发布文件摘要。套装物品导出 `countsForSet` 标记，预览用它计算光效。该格式要求数字等级，军装导出为 1 表示从建角起只按职业与军衔解锁，游戏内不显示等级要求。成年防具附带 `armor` 款号、`teenWorn` 少年分件、头饰露发规则及女靴跟高。女体的 `fit` 路径指向调整后的骨架。基础款军装配色、图标滤镜、镶边和共用光效从图鉴 `src/lib/militaryStyles.ts`、`militaryFabric.ts`、`militaryGlow.ts` 导入，两仓校验要同时通过。预览不需要访问游戏服务器或连接数据库。

只在使用 dev schema 和 Redis 1 的独立测试服执行四职业混合压测。每两名机器人轮换一次职业，带 30 级装备入场，使用普通攻击与对应技能。脚本只处理本轮新建的开发账号。

```bash
pnpm capacity --count 1000 --duration 60 --scenario mixed --professions --local-cleanup
```

### 法师素材与专项验证

法术沿用 Universal Base Characters 六种体型及现有布甲、法杖。Universal Animation Library[Pro] 的八个 `Spell_*` 动作按身体静止姿势重定向，独立输出到 `models/mage/`，每份约 199 KiB，只有法师按需加载；原人物模型保持原有大小。两种法力药水来自 Ultimate RPG Items Pack 的 `Potion2_Filled`、`Potion8_Filled`，液体改为蓝色，来源及哈希见 `mage-items-manifest.json`。特效复用 Kenney 粒子贴图，批次与数量有上限，不在释放时创建模型或灯光。

```bash
node tools/models/build.mjs --complete --mage-only
pnpm capacity --count 50 --duration 60 --mages --local-cleanup
```

专项压测使用独立开发服、`dev` schema 和 Redis 1，为本次新建测试账号按一半战士、一半 15 级法师准备装备与药水，法师轮流使用初星法杖、霜语法杖和裂界法杖。退出后清理测试账号，禁止对线上执行。除原有快照、掉帧、命中和拾取指标，还输出法术开始、完成、中断、命中、护盾吸收和法力药水使用量。混合场景还要确认小数法力更新次数 `fractionalManaUpdates` 大于 0，存档失败次数 `failedFlushes` 为 0。正式上线前运行类型检查、单测、构建，以及桌面和手机竖横屏验收。职业迁移后的回退要求见[升级与恢复](../features/characters/professions.md#升级与恢复)。
