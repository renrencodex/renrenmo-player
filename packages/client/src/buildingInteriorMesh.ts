import * as THREE from 'three';
import { BUILDING_FURNITURE, BUILDING_TONES, buildingFurnitureSize } from '@mmo/shared';
import type { BuildingInterior, BuildingInteriorFurniture, BuildingFurnitureId } from '@mmo/shared';

export interface InteriorMeshResult {
  group: THREE.Group;
  triangles: number;
  dispose(): void;
}

interface PieceBuild {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  triangles: number;
}

function tinted(base: number, tone: number): number {
  const tint = BUILDING_TONES[tone]?.tint ?? 0xffffff;
  const color = new THREE.Color(base).multiply(new THREE.Color(tint));
  return color.getHex();
}

function boxMesh(build: PieceBuild, width: number, height: number, depth: number,
  x: number, y: number, z: number, material: THREE.Material): THREE.Mesh {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  build.geometries.push(geometry);
  if (!build.materials.includes(material)) build.materials.push(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  build.triangles += geometry.index ? geometry.index.count / 3 : geometry.getAttribute('position').count / 3;
  return mesh;
}

function standard(color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.86, ...extra });
}

function addFurniture(group: THREE.Group, build: PieceBuild, furniture: BuildingInteriorFurniture): void {
  const [width, depth] = buildingFurnitureSize(furniture.item, furniture.rotation);
  const holder = new THREE.Group();
  holder.position.set(furniture.x + width / 2, 0, furniture.z + depth / 2);
  const tone = furniture.tone;
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material) =>
    holder.add(boxMesh(build, w, h, d, x, y, z, material));

  switch (furniture.item as BuildingFurnitureId) {
    case 'bed': {
      const frame = standard(tinted(0x846344, tone));
      const linen = standard(tinted(0xd8cbb0, tone), { roughness: 0.96 });
      const pillow = standard(tinted(0xf0eadf, tone), { roughness: 0.98 });
      add(width, 0.24, depth, 0, 0.16, 0, frame);
      add(width - 0.16, 0.22, depth - 0.16, 0, 0.39, 0, linen);
      add(width - 0.32, 0.12, 0.42, 0, 0.56, -depth / 2 + 0.38, pillow);
      break;
    }
    case 'table': {
      const wood = standard(tinted(0x96734c, tone));
      add(width, 0.12, depth, 0, 0.72, 0, wood);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        add(0.12, 0.68, 0.12, sx * (width / 2 - 0.18), 0.34, sz * (depth / 2 - 0.12), wood);
      }
      break;
    }
    case 'chair': {
      const wood = standard(tinted(0x866442, tone));
      add(width * 0.82, 0.1, depth * 0.82, 0, 0.44, 0, wood);
      add(width * 0.82, 0.62, 0.1, 0, 0.78, depth * 0.36, wood);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        add(0.09, 0.44, 0.09, sx * width * 0.3, 0.22, sz * depth * 0.3, wood);
      }
      break;
    }
    case 'shelf': {
      const wood = standard(tinted(0x7c5d3d, tone));
      add(width, 1.9, 0.12, 0, 0.95, -depth / 2 + 0.1, wood);
      add(0.12, 1.9, depth, -width / 2 + 0.12, 0.95, 0, wood);
      add(0.12, 1.9, depth, width / 2 - 0.12, 0.95, 0, wood);
      for (const y of [0.12, 0.72, 1.32, 1.86]) add(width, 0.1, depth, 0, y, 0, wood);
      break;
    }
    case 'display_case': {
      const wood = standard(tinted(0x70553a, tone));
      add(width, 0.48, depth, 0, 0.24, 0, wood);
      const glass = standard(tinted(0x9fc9d1, 0), { roughness: 0.18, transparent: true, opacity: 0.42 });
      add(width - 0.14, 0.88, depth - 0.14, 0, 0.92, 0, glass);
      add(width, 0.08, depth, 0, 1.4, 0, wood);
      break;
    }
    case 'chest': {
      const wood = standard(tinted(0x7e5a39, tone));
      const iron = standard(0x4e5053, { roughness: 0.55, metalness: 0.45 });
      add(width * 0.88, 0.58, depth * 0.82, 0, 0.33, 0, wood);
      add(width * 0.9, 0.12, depth * 0.84, 0, 0.68, 0, wood);
      for (const x of [-width * 0.26, width * 0.26]) add(0.12, 0.7, depth * 0.86, x, 0.39, 0, iron);
      break;
    }
    case 'lantern': {
      const iron = standard(0x4c4e51, { roughness: 0.5, metalness: 0.5 });
      const glow = standard(tinted(0xf2c774, tone), { emissive: 0x8a5718, emissiveIntensity: 0.55, roughness: 0.4 });
      add(0.14, 1.45, 0.14, 0, 0.72, 0, iron);
      add(0.42, 0.1, 0.42, 0, 1.42, 0, iron);
      add(0.32, 0.4, 0.32, 0, 1.72, 0, glow);
      add(0.44, 0.08, 0.44, 0, 1.98, 0, iron);
      break;
    }
    case 'rug': {
      const cloth = standard(tinted(0xc8a06a, tone), { roughness: 0.98 });
      add(width * 0.94, 0.045, depth * 0.94, 0, 0.03, 0, cloth);
      break;
    }
    default: {
      // 目录新增家具尚未建模时保留简单占位，不影响旧蓝图打开。
      const placeholder = standard(tinted(0x95724c, tone));
      add(width * 0.86, 0.62, depth * 0.86, 0, 0.31, 0, placeholder);
    }
  }
  group.add(holder);
}

function emptyResult(): InteriorMeshResult {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  return {
    group, triangles: 0,
    dispose() { for (const geometry of geometries) geometry.dispose(); for (const material of materials) material.dispose(); },
  };
}

export function buildInteriorRoom(): InteriorMeshResult {
  const result = emptyResult();
  const build: PieceBuild = { geometries: [], materials: [], triangles: 0 };
  const floor = standard(0x6d5840, { roughness: 0.95 });
  const wall = standard(0x8c7b63, { roughness: 0.94, transparent: true, opacity: 0.58 });
  build.materials.push(floor, wall);
  result.group.add(boxMesh(build, 12, 0.18, 12, 6, -0.09, 6, floor));
  // 只保留后侧两面矮墙，前面让开镜头。
  result.group.add(boxMesh(build, 12, 3, 0.22, 6, 1.5, 0.11, wall));
  result.group.add(boxMesh(build, 0.22, 3, 12, 0.11, 1.5, 6, wall));
  result.triangles = build.triangles;
  return {
    group: result.group, triangles: result.triangles,
    dispose() {
      for (const geometry of build.geometries) geometry.dispose();
      for (const material of build.materials) material.dispose();
      result.group.removeFromParent();
      result.group.clear();
    },
  };
}

export function buildInteriorFurniture(interior: BuildingInterior | undefined, floor: 0 | 1): InteriorMeshResult {
  const result = emptyResult();
  const build: PieceBuild = { geometries: [], materials: [], triangles: 0 };
  const group = new THREE.Group();
  const selected = interior?.floors.find(entry => entry.floor === floor);
  for (const furniture of selected?.furniture ?? []) addFurniture(group, build, furniture);
  result.group = group;
  result.triangles = build.triangles;
  return {
    group, triangles: build.triangles,
    dispose() {
      for (const geometry of build.geometries) geometry.dispose();
      for (const material of build.materials) material.dispose();
      group.removeFromParent();
      group.clear();
    },
  };
}

export function furnitureDisplayName(id: BuildingFurnitureId): string {
  return BUILDING_FURNITURE[id]?.name ?? id;
}
