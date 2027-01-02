import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BUILDING_MATERIALS, BUILDING_PART_DEFS, BUILDING_TONES, blueprintBounds, buildingPieceSize, isBuildingPartId, isBuildingMaterialId,
} from '@mmo/shared';
import type { BuildingBlueprint, BuildingBounds, BuildingMaterialId, BuildingPiece } from '@mmo/shared';

interface MaterialLook {
  color: number;
  roughness: number;
  metalness?: number;
  transparent?: boolean;
  opacity?: number;
}

const MATERIAL_LOOKS: Record<BuildingMaterialId, MaterialLook> = {
  wood: { color: 0x9c7a52, roughness: 0.88 },
  plaster: { color: 0xd6c7ad, roughness: 0.96 },
  stone: { color: 0x8f8d83, roughness: 0.92 },
  brick: { color: 0xa36248, roughness: 0.9 },
  tile: { color: 0x7f4c3e, roughness: 0.82 },
  iron: { color: 0x55585d, roughness: 0.55, metalness: 0.55 },
  glass: { color: 0x9fc9d1, roughness: 0.2, transparent: true, opacity: 0.55 },
};
const TONE_COLORS = BUILDING_TONES.map(tone => new THREE.Color(tone.tint));

interface RawGeometry {
  geometry: THREE.BufferGeometry;
  material: BuildingMaterialId;
  bottomAligned?: boolean;
}

function box(width: number, height: number, depth: number, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  return new THREE.BoxGeometry(width, height, depth).translate(x, y, z);
}

/** 三角截面屋顶：低边在 -Z，高边在 +Z，便于按旋转方向拼出坡屋顶。 */
function prism(width: number, height: number, depth: number): THREE.BufferGeometry {
  const x0 = -width / 2, x1 = width / 2;
  const y0 = -height / 2, y1 = height / 2;
  const z0 = -depth / 2, z1 = depth / 2;
  const positions = [
    // 斜面
    x0, y0, z0, x1, y0, z0, x1, y1, z1,
    x0, y0, z0, x1, y1, z1, x0, y1, z1,
    // 高边背面
    x0, y0, z1, x1, y0, z1, x1, y1, z1,
    x0, y0, z1, x1, y1, z1, x0, y1, z1,
    // 底面
    x0, y0, z0, x1, y0, z1, x1, y0, z0,
    x0, y0, z0, x0, y0, z1, x1, y0, z1,
    // 两侧三角
    x0, y0, z0, x0, y1, z1, x0, y0, z1,
    x1, y0, z0, x1, y0, z1, x1, y1, z1,
  ];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function windowParts(piece: BuildingPiece, raw: RawGeometry[], width: number, height: number): void {
  const thickness = 0.16;
  const frameW = width * 0.9, frameH = height * 0.88;
  const bar = 0.09;
  raw.push(
    { geometry: box(frameW, bar, thickness, 0, frameH / 2 - bar / 2, 0), material: piece.material },
    { geometry: box(frameW, bar, thickness, 0, -frameH / 2 + bar / 2, 0), material: piece.material },
    { geometry: box(bar, frameH, thickness, -frameW / 2 + bar / 2, 0, 0), material: piece.material },
    { geometry: box(bar, frameH, thickness, frameW / 2 - bar / 2, 0, 0), material: piece.material },
    { geometry: box(frameW - bar * 2, frameH - bar * 2, 0.05), material: 'glass' },
  );
}

function pieceGeometry(piece: BuildingPiece): RawGeometry[] {
  if (!isBuildingPartId(piece.part) || !isBuildingMaterialId(piece.material)) return [];
  const part = BUILDING_PART_DEFS[piece.part];
  // 几何体先按未旋转尺寸生成，再由调用方统一绕 Y 轴旋转并平移到旋转后的外框中心。
  const [sx, sy, sz] = part.size;
  const raw: RawGeometry[] = [];
  switch (part.shape) {
    case 'box':
      raw.push({ geometry: box(sx * 0.97, sy * 0.98, sz * 0.97), material: piece.material });
      break;
    case 'panel':
      raw.push({ geometry: box(sx * 0.94, sy * 0.97, Math.min(sz * 0.22, 0.22)), material: piece.material });
      break;
    case 'slab':
      raw.push({ geometry: box(sx * 0.97, 0.16, sz * 0.97), material: piece.material, bottomAligned: true });
      break;
    case 'prism':
      raw.push({ geometry: prism(sx * 0.96, sy * 0.94, sz * 0.98), material: piece.material });
      break;
    case 'door':
      raw.push({ geometry: box(sx * 0.96, sy * 0.94, 0.18), material: piece.material });
      break;
    case 'window':
      windowParts(piece, raw, sx, sy);
      break;
    case 'post':
      raw.push({ geometry: box(0.24, sy * 0.96, 0.24), material: piece.material });
      break;
    case 'fence': {
      const post = 0.14;
      raw.push(
        { geometry: box(post, sy * 0.92, post, -sx / 2 + 0.12, 0, 0), material: piece.material },
        { geometry: box(post, sy * 0.92, post, sx / 2 - 0.12, 0, 0), material: piece.material },
        { geometry: box(sx * 0.94, 0.12, 0.08, 0, 0.2, 0), material: piece.material },
        { geometry: box(sx * 0.94, 0.12, 0.08, 0, -0.18, 0), material: piece.material },
      );
      break;
    }
    case 'lamp':
      raw.push(
        { geometry: box(0.38, 0.12, 0.38, 0, 0.24, 0), material: piece.material },
        { geometry: box(0.38, 0.10, 0.38, 0, -0.25, 0), material: piece.material },
        { geometry: box(0.24, 0.34, 0.24), material: 'glass' },
      );
      break;
    case 'sign':
      raw.push({ geometry: box(0.82, 0.56, 0.12), material: piece.material });
      break;
    case 'banner':
      raw.push({ geometry: box(0.72, sy * 0.88, 0.06), material: piece.material });
      break;
    case 'arch': {
      const post = 0.18;
      raw.push(
        { geometry: box(post, sy * 0.94, post, -sx / 2 + post / 2, 0, 0), material: piece.material },
        { geometry: box(post, sy * 0.94, post, sx / 2 - post / 2, 0, 0), material: piece.material },
        { geometry: box(sx * 0.96, 0.2, 0.24, 0, sy * 0.44, 0), material: piece.material },
        { geometry: box(0.26, 0.34, 0.26, 0, sy * 0.28, 0), material: 'glass' },
        { geometry: box(0.34, 0.08, 0.34, 0, sy * 0.44, 0), material: 'glass' },
      );
      break;
    }
    case 'screen': {
      raw.push(
        { geometry: box(sx * 0.94, 0.14, 0.18, 0, sy * 0.44, 0), material: piece.material },
        { geometry: box(sx * 0.94, 0.14, 0.18, 0, -sy * 0.44, 0), material: piece.material },
        { geometry: box(0.14, sy * 0.9, 0.18, -sx * 0.42, 0, 0), material: piece.material },
        { geometry: box(0.14, sy * 0.9, 0.18, sx * 0.42, 0, 0), material: piece.material },
        { geometry: box(sx * 0.78, sy * 0.74, 0.06), material: 'glass' },
      );
      break;
    }
    case 'rack': {
      raw.push(
        { geometry: box(sx * 0.94, 0.14, 0.3, 0, -sy * 0.42, 0), material: piece.material },
        { geometry: box(0.12, sy * 0.86, 0.12, -sx * 0.4, 0, 0), material: piece.material },
        { geometry: box(0.12, sy * 0.86, 0.12, sx * 0.4, 0, 0), material: piece.material },
        { geometry: box(sx * 0.86, 0.1, 0.12, 0, sy * 0.4, 0), material: piece.material },
      );
      for (let i = 0; i < 3; i++) {
        raw.push({
          geometry: new THREE.CylinderGeometry(0.07, 0.09, sy * 0.55, 8).translate(-sx * 0.25 + i * sx * 0.25, -sy * 0.08, 0),
          material: 'glass',
        });
      }
      break;
    }
  }
  return raw;
}

function finishGeometry(geometry: THREE.BufferGeometry, material: BuildingMaterialId, tone: number): THREE.BufferGeometry {
  let result = geometry;
  if (result.index) {
    const nonIndexed = result.toNonIndexed();
    result.dispose();
    result = nonIndexed;
  }
  if (!result.getAttribute('normal')) result.computeVertexNormals();
  for (const name of Object.keys(result.attributes)) {
    if (name !== 'position' && name !== 'normal') result.deleteAttribute(name);
  }
  const look = MATERIAL_LOOKS[material] ?? MATERIAL_LOOKS.wood;
  const tint = TONE_COLORS[tone] ?? TONE_COLORS[0]!;
  const color = new THREE.Color(look.color).multiply(tint);
  const count = result.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  result.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return result;
}

export interface BuildingMeshStats {
  pieces: number;
  triangles: number;
  drawCalls: number;
  bounds: BuildingBounds | null;
}

export interface BuildingMeshResult {
  group: THREE.Group;
  stats: BuildingMeshStats;
  dispose(): void;
}

/**
 * 把共享蓝图变成可渲染网格。外观体块按材料合并批次；正式版再按子块做隐藏面剔除，
 * 阶段 0 先以稳定的按材料合批验证编辑器、拾取和尺寸规则。
 */
export function buildBuildingMesh(blueprint: BuildingBlueprint, options: { castShadow?: boolean } = {}): BuildingMeshResult {
  const group = new THREE.Group();
  group.name = 'building';
  const bins = new Map<BuildingMaterialId, THREE.BufferGeometry[]>();
  for (const piece of blueprint.pieces) {
    if (!isBuildingPartId(piece.part)) continue;
    const [sx, sy, sz] = buildingPieceSize(piece);
    const centerX = piece.x + sx / 2;
    const centerZ = piece.z + sz / 2;
    const centerY = piece.y + sy / 2;
    for (const raw of pieceGeometry(piece)) {
      const geometry = raw.geometry;
      geometry.rotateY(piece.rotation * Math.PI / 2);
      geometry.translate(centerX, raw.bottomAligned ? piece.y + 0.08 : centerY, centerZ);
      const colored = finishGeometry(geometry, raw.material, piece.tone);
      const list = bins.get(raw.material);
      if (list) list.push(colored);
      else bins.set(raw.material, [colored]);
    }
  }
  const materials: THREE.Material[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  let triangles = 0;
  let drawCalls = 0;
  for (const [materialId, list] of bins) {
    const merged = list.length === 1 ? list[0]! : mergeGeometries(list, false);
    if (list.length > 1) for (const geometry of list) geometry.dispose();
    if (!merged) continue;
    const look = MATERIAL_LOOKS[materialId];
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: look.roughness,
      metalness: look.metalness ?? 0,
      transparent: look.transparent ?? false,
      opacity: look.opacity ?? 1,
    });
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = `building_${materialId}`;
    mesh.castShadow = (options.castShadow ?? true) && !look.transparent;
    mesh.receiveShadow = true;
    group.add(mesh);
    materials.push(material);
    geometries.push(merged);
    triangles += merged.getAttribute('position').count / 3;
    drawCalls++;
  }
  const stats: BuildingMeshStats = {
    pieces: blueprint.pieces.length,
    triangles,
    drawCalls,
    bounds: blueprintBounds(blueprint),
  };
  return {
    group,
    stats,
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      geometries.length = 0;
      materials.length = 0;
      group.removeFromParent();
      group.clear();
    },
  };
}

/** 预览面板用的材料展示名，避免客户端另写一份目录。 */
export function buildingMaterialName(material: BuildingMaterialId): string {
  return BUILDING_MATERIALS[material]?.name ?? material;
}
