import type { ItemId } from './items';
import type { BuildingBlueprintId, BuildingMaterialId } from './buildingCatalog';

/** 营建材料目录到实际商店物品的映射；蓝图用量和背包扣料共用。 */
export const BUILDING_MATERIAL_ITEMS: Readonly<Record<BuildingMaterialId, ItemId>> = {
  wood: 'mat_plank',
  plaster: 'mat_plaster',
  stone: 'mat_stone',
  brick: 'mat_brick',
  tile: 'mat_tile',
  iron: 'mat_iron',
  glass: 'mat_glass',
};

export const BUILDING_ITEM_MATERIALS: Readonly<Partial<Record<ItemId, BuildingMaterialId>>> = {
  mat_plank: 'wood',
  mat_plaster: 'plaster',
  mat_stone: 'stone',
  mat_brick: 'brick',
  mat_tile: 'tile',
  mat_iron: 'iron',
  mat_glass: 'glass',
};

/** 永久解锁账号图纸的消耗品映射；使用后物品消失，解锁记录保存到账号。 */
export const BUILDING_BLUEPRINT_ITEM_IDS: Readonly<Partial<Record<ItemId, BuildingBlueprintId>>> = {
  blueprint_ember: 'ember',
  blueprint_spring: 'spring',
  blueprint_spring_garden: 'springGarden',
};
