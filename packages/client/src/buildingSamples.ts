import { BUILDING_SCHEMA_VERSION } from '@mmo/shared';
import type {
  BuildingBlueprint, BuildingBlueprintId, BuildingInteriorFurniture, BuildingMaterialId, BuildingPartId,
  BuildingPiece, BuildingRotation,
} from '@mmo/shared';

export interface BuildingSample {
  id: string;
  name: string;
  unlocked: BuildingBlueprintId[];
  blueprint: BuildingBlueprint;
}

type Add = (part: BuildingPartId, material: BuildingMaterialId, x: number, y: number, z: number,
  rotation?: BuildingRotation, tone?: number) => void;

function createBuilder() {
  const pieces: BuildingPiece[] = [];
  const add: Add = (part, material, x, y, z, rotation = 0, tone = 0) => {
    pieces.push({ part, material, tone, x, y, z, rotation });
  };
  return { pieces, add };
}

function perimeter(x0: number, z0: number, width: number, depth: number) {
  const cells: { x: number; z: number; rotation: BuildingRotation }[] = [];
  for (let z = z0; z < z0 + depth; z++) for (let x = x0; x < x0 + width; x++) {
    const edgeX = x === x0 || x === x0 + width - 1;
    const edgeZ = z === z0 || z === z0 + depth - 1;
    if (!edgeX && !edgeZ) continue;
    cells.push({ x, z, rotation: edgeZ ? 0 : 1 });
  }
  return cells;
}

interface CottageOptions {
  x0: number;
  z0: number;
  width: number;
  depth: number;
  floors: 1 | 2;
  lowerMaterial: BuildingMaterialId;
  lowerTone: number;
  upperMaterial: BuildingMaterialId;
  upperTone: number;
  floorMaterial: BuildingMaterialId;
  roof: 'gable' | 'flat';
  roofMaterial: BuildingMaterialId;
  roofTone: number;
  doorMaterial: BuildingMaterialId;
  doorTone: number;
  windowMaterial: BuildingMaterialId;
}

function cottage(options: CottageOptions): BuildingBlueprint {
  const {
    x0, z0, width, depth, floors, lowerMaterial, lowerTone, upperMaterial, upperTone,
    floorMaterial, roof, roofMaterial, roofTone, doorMaterial, doorTone, windowMaterial,
  } = options;
  const { pieces, add } = createBuilder();
  const x1 = x0 + width - 1, z1 = z0 + depth - 1;
  const doorX = x0 + width / 2 - 1;
  const doorCells = new Set([`${doorX},${z1}`, `${doorX + 1},${z1}`]);
  const groundWindows = new Set([`${x0 + 1},${z1}`, `${x0 + width - 2},${z1}`]);
  const upperWindows = floors === 2 ? new Set([`${x0 + 2},${z1}`, `${x0 + width - 3},${z1}`]) : new Set<string>();

  add('door', doorMaterial, doorX, 0, z1, 0, doorTone);
  add('block', lowerMaterial, doorX, 2, z1, 0, lowerTone);
  add('block', lowerMaterial, doorX + 1, 2, z1, 0, lowerTone);
  for (const key of groundWindows) {
    const [x, z] = key.split(',').map(Number) as [number, number];
    add('block', lowerMaterial, x, 0, z, 0, lowerTone);
    add('window', windowMaterial, x, 1, z, 0, 0);
    add('block', lowerMaterial, x, 2, z, 0, lowerTone);
  }
  if (upperWindows.size) for (const key of upperWindows) {
    const [x, z] = key.split(',').map(Number) as [number, number];
    add('block', upperMaterial, x, 3, z, 0, upperTone);
    add('window', windowMaterial, x, 4, z, 0, 0);
    add('block', upperMaterial, x, 5, z, 0, upperTone);
  }

  for (const cell of perimeter(x0, z0, width, depth)) {
    const key = `${cell.x},${cell.z}`;
    if (!doorCells.has(key) && !groundWindows.has(key)) {
      add('wall_panel', lowerMaterial, cell.x, 0, cell.z, cell.rotation, lowerTone);
    }
    if (floors === 2 && !upperWindows.has(key)) {
      add('wall_panel', upperMaterial, cell.x, 3, cell.z, cell.rotation, upperTone);
    }
  }

  for (let floor = 0; floor < floors; floor++) {
    const y = floor * 3;
    for (let x = x0 + 1; x < x1; x += 2) for (let z = z0 + 1; z < z1; z += 2) {
      add('floor_slab', floorMaterial, x, y, z, 0, 0);
    }
  }

  const roofBase = floors * 3;
  if (roof === 'flat') {
    for (let x = x0; x <= x1; x += 2) for (let z = z0; z <= z1; z += 2) {
      add('roof_flat', roofMaterial, x, roofBase, z, 0, roofTone);
    }
  } else {
    const rows = depth / 2;
    for (let row = 0; row < rows; row++) {
      const north = row < rows / 2;
      const z = z0 + row * 2;
      const nearRidge = north ? row === rows / 2 - 1 : row === rows / 2;
      const y = roofBase + (nearRidge ? 1 : 0);
      const rotation: BuildingRotation = north ? 0 : 2;
      for (let x = x0; x <= x1; x += 2) add('roof_slope', roofMaterial, x, y, z, rotation, roofTone);
    }
  }

  for (const x of [doorX - 1, doorX + 2]) {
    if (x >= x0 && x <= x1) add('lantern', 'iron', x, 2, z1 + 1, 0, 0);
  }
  return { version: BUILDING_SCHEMA_VERSION, pieces };
}

function emberPavilion(): BuildingBlueprint {
  const { pieces, add } = createBuilder();
  const x0 = 3, z0 = 3, width = 6, depth = 6;
  const x1 = x0 + width - 1, z1 = z0 + depth - 1;
  const doorX = x0 + width / 2 - 1;
  const groundWindows = new Set([`${x0 + 1},${z1}`, `${x1 - 1},${z1}`]);
  add('door', 'wood', doorX, 0, z1, 0, 2);
  add('block', 'stone', doorX, 2, z1, 0, 0);
  add('block', 'stone', doorX + 1, 2, z1, 0, 0);
  for (const key of groundWindows) {
    const [x, z] = key.split(',').map(Number) as [number, number];
    add('block', 'stone', x, 0, z, 0, 0);
    add('ember_window', 'wood', x, 1, z, 0, 2);
    add('block', 'stone', x, 2, z, 0, 0);
  }
  for (const cell of perimeter(x0, z0, width, depth)) {
    const key = `${cell.x},${cell.z}`;
    if (doorX <= cell.x && cell.x <= doorX + 1 && cell.z === z1) continue;
    if (groundWindows.has(key)) continue;
    add('wall_panel', 'stone', cell.x, 0, cell.z, cell.rotation, 0);
  }
  for (let x = x0 + 1; x < x1; x += 2) for (let z = z0 + 1; z < z1; z += 2) {
    add('floor_slab', 'stone', x, 0, z, 0, 0);
  }
  for (let x = x0; x <= x1; x += 2) for (let z = z0; z <= z1; z += 2) {
    add('ember_roof', 'tile', x, 3, z, 0, 6);
  }
  add('ember_banner', 'wood', x0 + 1, 1, z1 + 1, 0, 6);
  add('ember_banner', 'wood', x1 - 1, 1, z1 + 1, 0, 6);
  add('lantern', 'iron', x0, 2, z1 + 1, 0, 0);
  add('lantern', 'iron', x1, 2, z1 + 1, 0, 0);
  return { version: BUILDING_SCHEMA_VERSION, pieces };
}

function sampleInterior(): BuildingBlueprint['interior'] {
  const furniture: BuildingInteriorFurniture[] = [
    { item: 'bed', x: 3, z: 3, rotation: 0, tone: 1 },
    { item: 'table', x: 6, z: 6, rotation: 0, tone: 0 },
    { item: 'chair', x: 5, z: 6, rotation: 1, tone: 0 },
    { item: 'lantern', x: 4, z: 7, rotation: 0, tone: 6 },
  ];
  return { floors: [{ floor: 0, furniture }] };
}

const woodCottage = cottage({
  x0: 2, z0: 2, width: 8, depth: 8, floors: 1,
  lowerMaterial: 'wood', lowerTone: 0, upperMaterial: 'plaster', upperTone: 1,
  floorMaterial: 'wood', roof: 'gable', roofMaterial: 'tile', roofTone: 2,
  doorMaterial: 'wood', doorTone: 2, windowMaterial: 'wood',
});
woodCottage.interior = sampleInterior();

const stoneManor = cottage({
  x0: 1, z0: 1, width: 10, depth: 10, floors: 2,
  lowerMaterial: 'stone', lowerTone: 0, upperMaterial: 'plaster', upperTone: 1,
  floorMaterial: 'wood', roof: 'flat', roofMaterial: 'tile', roofTone: 5,
  doorMaterial: 'wood', doorTone: 2, windowMaterial: 'wood',
});
stoneManor.interior = {
  floors: [
    { floor: 0, furniture: [
      { item: 'rug', x: 4, z: 4, rotation: 0, tone: 2 },
      { item: 'table', x: 4, z: 7, rotation: 0, tone: 0 },
      { item: 'chair', x: 6, z: 7, rotation: 3, tone: 0 },
      { item: 'chest', x: 2, z: 8, rotation: 0, tone: 5 },
    ] },
    { floor: 1, furniture: [
      { item: 'bed', x: 2, z: 2, rotation: 0, tone: 3 },
      { item: 'shelf', x: 7, z: 2, rotation: 0, tone: 0 },
      { item: 'display_case', x: 7, z: 7, rotation: 0, tone: 6 },
    ] },
  ],
};

export const BUILDING_SAMPLES: readonly BuildingSample[] = [
  {
    id: 'wood_cottage',
    name: '林间小屋',
    unlocked: ['base'],
    blueprint: woodCottage,
  },
  {
    id: 'stone_manor',
    name: '双层石屋',
    unlocked: ['base'],
    blueprint: stoneManor,
  },
  {
    id: 'ember_pavilion',
    name: '余烬小厅',
    unlocked: ['base', 'ember'],
    blueprint: emberPavilion(),
  },
];
