/**
 * 玩家自建建筑的静态目录与尺寸规则。客户端预览、服务端校验和后续动态地图都读这一份，
 * 不在任何一端硬编码部件尺寸、材料价格或解锁关系。
 */

export const BUILDING_SCHEMA_VERSION = 1;
/** 水平方向每个网格 1 米；垂直也按 1 米分层。 */
export const BUILDING_GRID = 1;
export const BUILDING_MAX_WIDTH = 12;
export const BUILDING_MAX_DEPTH = 12;
/** 两层 3 米墙再加 1–2 米屋顶，最高 8 米。 */
export const BUILDING_MAX_HEIGHT = 8;
export const BUILDING_MAX_LAYERS = BUILDING_MAX_HEIGHT;
export const BUILDING_MAX_PIECES = 600;
export const BUILDING_MAX_FLOORS = 2;
/** 两栋建筑各自外扩缓冲后不得重叠。 */
export const BUILDING_BUFFER = 2;
export const BUILDING_CHUNK_SIZE = 64;
export const BUILDING_MAX_PER_CHUNK = 3;
export const BUILDING_CHUNK_COVERAGE = 0.25;
/** 主动拆除返还一半材料；倒塌掉落比例在后续玩法中另行标定。 */
export const BUILDING_REMOVE_REFUND = 0.5;
/** 损毁体块达到总数的 70% 时整栋倒塌。 */
export const BUILDING_COLLAPSE_RATIO = 0.7;
export const BUILDING_MAX_INTERIOR_FURNITURE = 120;
/** 只统计玩家身高范围内的体块（0–2 米）参与地面寻路和视线阻挡。 */
export const BUILDING_BODY_HEIGHT = 2;
/** 门前方 2 格深的通道占用格数，与双扇门同宽。 */
export const BUILDING_DOOR_APPROACH_DEPTH = 2;

export type BuildingRotation = 0 | 1 | 2 | 3;

export interface BuildingBlueprintDef {
  readonly id: string;
  readonly name: string;
  readonly limited: boolean;
}

/** 基础套默认解锁；余烬套是活动限定绝版图纸，使用后消耗并永久解锁到账号。 */
export const BUILDING_BLUEPRINTS = {
  base: {
    id: 'base',
    name: '基础营造套件',
    limited: false,
  },
  ember: {
    id: 'ember',
    name: '余烬大屋',
    limited: true,
  },
  spring: {
    id: 'spring',
    name: '灯火归桥',
    limited: true,
  },
  springGarden: {
    id: 'springGarden',
    name: '花灯庭院',
    limited: true,
  },
} as const satisfies Record<string, BuildingBlueprintDef>;

export type BuildingBlueprintId = keyof typeof BUILDING_BLUEPRINTS;
export const BUILDING_BLUEPRINT_IDS = Object.keys(BUILDING_BLUEPRINTS) as BuildingBlueprintId[];
export const BASE_BUILDING_BLUEPRINTS: readonly BuildingBlueprintId[] = ['base'];

export interface BuildingMaterialDef {
  readonly id: string;
  readonly name: string;
  /** 商店每份材料价格，单位金币。 */
  readonly price: number;
}

export const BUILDING_MATERIALS = {
  wood: { id: 'wood', name: '木板', price: 3 },
  plaster: { id: 'plaster', name: '灰泥', price: 3 },
  stone: { id: 'stone', name: '石料', price: 4 },
  brick: { id: 'brick', name: '红石', price: 5 },
  tile: { id: 'tile', name: '顶片', price: 6 },
  iron: { id: 'iron', name: '铁件', price: 10 },
  glass: { id: 'glass', name: '玻璃', price: 8 },
} as const satisfies Record<string, BuildingMaterialDef>;

export type BuildingMaterialId = keyof typeof BUILDING_MATERIALS;
export const BUILDING_MATERIAL_IDS = Object.keys(BUILDING_MATERIALS) as BuildingMaterialId[];

export interface BuildingToneDef {
  readonly id: number;
  readonly name: string;
  /** 客户端预览用于乘色的色调。 */
  readonly tint: number;
}

export const BUILDING_TONES = [
  { id: 0, name: '原色', tint: 0xffffff },
  { id: 1, name: '暖白', tint: 0xf4e7d2 },
  { id: 2, name: '深红', tint: 0xc97059 },
  { id: 3, name: '草绿', tint: 0x8fa67f },
  { id: 4, name: '湖蓝', tint: 0x83aec3 },
  { id: 5, name: '青灰', tint: 0x697b92 },
  { id: 6, name: '金黄', tint: 0xe0b85f },
  { id: 7, name: '深黑', tint: 0x55514c },
] as const satisfies readonly BuildingToneDef[];

export type BuildingPartShape =
  | 'box'
  | 'panel'
  | 'slab'
  | 'prism'
  | 'door'
  | 'window'
  | 'post'
  | 'fence'
  | 'lamp'
  | 'sign'
  | 'banner'
  | 'arch'
  | 'screen'
  | 'rack';

export type BuildingPartCategory = 'structure' | 'floor' | 'roof' | 'opening' | 'decor';

export interface BuildingPartDef {
  readonly id: string;
  readonly name: string;
  readonly blueprint: BuildingBlueprintId;
  readonly category: BuildingPartCategory;
  readonly shape: BuildingPartShape;
  /** 未旋转占用的格数：[宽, 高, 深]。 */
  readonly size: readonly [number, number, number];
  /** 占据玩家身高范围时是否阻挡地面移动。 */
  readonly movement: boolean;
  /** 占据玩家身高范围时是否阻挡视线。 */
  readonly sight: boolean;
  /** 主材允许范围。 */
  readonly materials: readonly BuildingMaterialId[];
  /** 主材用量，均为偶数，方便拆除正好返还一半。 */
  readonly units: number;
  /** 固定附加材料。 */
  readonly extra?: Readonly<Partial<Record<BuildingMaterialId, number>>>;
  /** 门的交互与正前方通道计算。 */
  readonly door?: true;
}

export const BUILDING_PARTS = {
  block: {
    id: 'block', name: '基础方块', blueprint: 'base', category: 'structure', shape: 'box',
    size: [1, 1, 1], movement: true, sight: true,
    materials: ['wood', 'plaster', 'stone', 'brick'], units: 2,
  },
  wall_panel: {
    id: 'wall_panel', name: '墙板', blueprint: 'base', category: 'structure', shape: 'panel',
    size: [1, 3, 1], movement: true, sight: true,
    materials: ['wood', 'plaster', 'stone', 'brick'], units: 4,
  },
  pillar: {
    id: 'pillar', name: '立杆', blueprint: 'base', category: 'structure', shape: 'post',
    size: [1, 3, 1], movement: true, sight: false,
    materials: ['wood', 'stone', 'brick'], units: 4,
  },
  floor_slab: {
    id: 'floor_slab', name: '层板', blueprint: 'base', category: 'floor', shape: 'slab',
    size: [2, 1, 2], movement: false, sight: false,
    materials: ['wood', 'stone', 'plaster'], units: 2,
  },
  floor_tile: {
    id: 'floor_tile', name: '地板', blueprint: 'base', category: 'floor', shape: 'slab',
    size: [1, 1, 1], movement: false, sight: false,
    materials: ['wood', 'stone', 'brick'], units: 2,
  },
  roof_flat: {
    id: 'roof_flat', name: '平屋顶', blueprint: 'base', category: 'roof', shape: 'slab',
    size: [2, 1, 2], movement: false, sight: false,
    materials: ['tile', 'wood', 'stone'], units: 4,
  },
  roof_slope: {
    id: 'roof_slope', name: '斜屋顶', blueprint: 'base', category: 'roof', shape: 'prism',
    size: [2, 1, 2], movement: false, sight: false,
    materials: ['tile', 'wood'], units: 4,
  },
  door: {
    id: 'door', name: '双扇门', blueprint: 'base', category: 'opening', shape: 'door',
    size: [2, 2, 1], movement: true, sight: true,
    materials: ['wood', 'stone'], units: 4, extra: { iron: 2 }, door: true,
  },
  window: {
    id: 'window', name: '采光板', blueprint: 'base', category: 'opening', shape: 'window',
    size: [1, 1, 1], movement: true, sight: false,
    materials: ['wood', 'plaster', 'stone'], units: 2, extra: { glass: 2 },
  },
  fence: {
    id: 'fence', name: '栅栏', blueprint: 'base', category: 'structure', shape: 'fence',
    size: [2, 1, 1], movement: true, sight: false,
    materials: ['wood', 'iron'], units: 2,
  },
  chimney: {
    id: 'chimney', name: '排气管', blueprint: 'base', category: 'structure', shape: 'box',
    size: [1, 2, 1], movement: true, sight: true,
    materials: ['brick', 'stone'], units: 4,
  },
  lantern: {
    id: 'lantern', name: '挂灯', blueprint: 'base', category: 'decor', shape: 'lamp',
    size: [1, 1, 1], movement: false, sight: false,
    materials: ['iron'], units: 2, extra: { glass: 2 },
  },
  sign: {
    id: 'sign', name: '招牌', blueprint: 'base', category: 'decor', shape: 'sign',
    size: [1, 1, 1], movement: false, sight: false,
    materials: ['wood'], units: 2,
  },
  ember_roof: {
    id: 'ember_roof', name: '余烬顶板', blueprint: 'ember', category: 'roof', shape: 'prism',
    size: [2, 1, 2], movement: false, sight: false,
    materials: ['tile'], units: 4, extra: { iron: 2 },
  },
  ember_window: {
    id: 'ember_window', name: '彩绘板', blueprint: 'ember', category: 'opening', shape: 'window',
    size: [1, 1, 1], movement: true, sight: false,
    materials: ['wood', 'stone'], units: 2, extra: { glass: 2 },
  },
  ember_banner: {
    id: 'ember_banner', name: '余烬挂件', blueprint: 'ember', category: 'decor', shape: 'banner',
    size: [1, 2, 1], movement: false, sight: false,
    materials: ['wood'], units: 2,
  },
  spring_lantern: {
    id: 'spring_lantern', name: '红灯笼', blueprint: 'spring', category: 'decor', shape: 'lamp',
    size: [1, 1, 1], movement: false, sight: false,
    materials: ['iron'], units: 2, extra: { glass: 2 },
  },
  spring_fu: {
    id: 'spring_fu', name: '福字牌', blueprint: 'spring', category: 'decor', shape: 'sign',
    size: [1, 1, 1], movement: false, sight: false,
    materials: ['wood'], units: 2,
  },
  spring_couplet: {
    id: 'spring_couplet', name: '春联挂幅', blueprint: 'spring', category: 'decor', shape: 'banner',
    size: [1, 2, 1], movement: false, sight: false,
    materials: ['wood'], units: 2,
  },
  spring_arch: {
    id: 'spring_arch', name: '花灯拱门', blueprint: 'springGarden', category: 'decor', shape: 'arch',
    size: [3, 3, 1], movement: true, sight: false,
    materials: ['wood', 'stone', 'iron'], units: 6, extra: { glass: 2 },
  },
  spring_screen: {
    id: 'spring_screen', name: '灯影屏风', blueprint: 'springGarden', category: 'decor', shape: 'screen',
    size: [2, 2, 1], movement: true, sight: true,
    materials: ['wood', 'plaster'], units: 4,
  },
  spring_firework_rack: {
    id: 'spring_firework_rack', name: '烟花架', blueprint: 'springGarden', category: 'decor', shape: 'rack',
    size: [2, 2, 1], movement: true, sight: false,
    materials: ['wood', 'iron'], units: 4,
  },
} as const satisfies Record<string, BuildingPartDef>;

export type BuildingPartId = keyof typeof BUILDING_PARTS;
export const BUILDING_PART_IDS = Object.keys(BUILDING_PARTS) as BuildingPartId[];
/** 按统一接口读取的目录，避免 `as const` 把可选字段收窄成不存在。 */
export const BUILDING_PART_DEFS: Readonly<Record<BuildingPartId, BuildingPartDef>> = BUILDING_PARTS;

export interface BuildingFurnitureDef {
  readonly id: string;
  readonly name: string;
  readonly width: number;
  readonly depth: number;
}

export const BUILDING_FURNITURE = {
  bed: { id: 'bed', name: '睡板', width: 2, depth: 2 },
  table: { id: 'table', name: '长台', width: 2, depth: 1 },
  chair: { id: 'chair', name: '木座', width: 1, depth: 1 },
  shelf: { id: 'shelf', name: '置物架', width: 2, depth: 1 },
  display_case: { id: 'display_case', name: '展示架', width: 2, depth: 1 },
  chest: { id: 'chest', name: '物品箱', width: 1, depth: 1 },
  lantern: { id: 'lantern', name: '落地灯', width: 1, depth: 1 },
  rug: { id: 'rug', name: '地布', width: 2, depth: 2 },
} as const satisfies Record<string, BuildingFurnitureDef>;

export type BuildingFurnitureId = keyof typeof BUILDING_FURNITURE;
export const BUILDING_FURNITURE_IDS = Object.keys(BUILDING_FURNITURE) as BuildingFurnitureId[];

export interface BuildingPiece {
  part: BuildingPartId;
  material: BuildingMaterialId;
  /** 调色板下标。 */
  tone: number;
  /** 旋转后的占地最小角，相对建筑本地网格。 */
  x: number;
  y: number;
  z: number;
  rotation: BuildingRotation;
}

export interface BuildingInteriorFurniture {
  item: BuildingFurnitureId;
  x: number;
  z: number;
  rotation: BuildingRotation;
  tone: number;
}

export interface BuildingInteriorFloor {
  floor: 0 | 1;
  furniture: BuildingInteriorFurniture[];
}

export interface BuildingInterior {
  floors: BuildingInteriorFloor[];
}

export interface BuildingBlueprint {
  version: typeof BUILDING_SCHEMA_VERSION;
  pieces: BuildingPiece[];
  /** 门后的独立室内布置，不参与主世界碰撞。 */
  interior?: BuildingInterior;
}

export function isBuildingBlueprintId(value: unknown): value is BuildingBlueprintId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(BUILDING_BLUEPRINTS, value);
}

export function isBuildingMaterialId(value: unknown): value is BuildingMaterialId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(BUILDING_MATERIALS, value);
}

export function isBuildingPartId(value: unknown): value is BuildingPartId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(BUILDING_PARTS, value);
}

export function isBuildingFurnitureId(value: unknown): value is BuildingFurnitureId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(BUILDING_FURNITURE, value);
}

export function isBuildingRotation(value: unknown): value is BuildingRotation {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

export function rotatedBuildingSize(size: readonly [number, number, number], rotation: BuildingRotation): [number, number, number] {
  return rotation % 2 === 0 ? [size[0], size[1], size[2]] : [size[2], size[1], size[0]];
}

export function buildingPartSize(part: BuildingPartId, rotation: BuildingRotation): [number, number, number] {
  return rotatedBuildingSize(BUILDING_PARTS[part].size, rotation);
}

export function buildingPieceSize(piece: BuildingPiece): [number, number, number] {
  return buildingPartSize(piece.part, piece.rotation);
}

export function buildingFurnitureSize(item: BuildingFurnitureId, rotation: BuildingRotation): [number, number] {
  const def = BUILDING_FURNITURE[item];
  return rotation % 2 === 0 ? [def.width, def.depth] : [def.depth, def.width];
}
