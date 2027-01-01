import { describe, expect, it } from 'vitest';
import { BUILDING_FURNITURE_IDS } from '@mmo/shared';
import { BUILDING_SAMPLES } from '../src/buildingSamples';
import { buildInteriorFurniture, buildInteriorRoom, furnitureDisplayName } from '../src/buildingInteriorMesh';

describe('屋内布置网格', () => {
  it('房间网格可建立和释放，带家具的楼层生成不同材质道具', () => {
    const room = buildInteriorRoom();
    expect(room.group.children.length).toBeGreaterThan(1);
    expect(room.triangles).toBeGreaterThan(0);
    room.dispose();
    expect(room.group.children).toHaveLength(0);

    const manor = BUILDING_SAMPLES.find(sample => sample.id === 'stone_manor')!;
    const ground = buildInteriorFurniture(manor.blueprint.interior, 0);
    const upper = buildInteriorFurniture(manor.blueprint.interior, 1);
    expect(ground.group.children.length).toBe(4);
    expect(upper.group.children.length).toBe(3);
    expect(ground.triangles).toBeGreaterThan(upper.triangles / 4);
    const empty = buildInteriorFurniture(undefined, 0);
    expect(empty.group.children).toHaveLength(0);
    ground.dispose(); upper.dispose(); empty.dispose();
    expect(ground.group.children).toHaveLength(0);
  });

  it('全部家具目录都有可渲染的占位造型和显示名', () => {
    for (const item of BUILDING_FURNITURE_IDS) {
      expect(furnitureDisplayName(item).length).toBeGreaterThan(0);
      const interior = { floors: [{ floor: 0 as const, furniture: [{ item, x: 0, z: 0, rotation: 0 as const, tone: 2 }] }] };
      const result = buildInteriorFurniture(interior, 0);
      expect(result.group.children.length, item).toBeGreaterThan(0);
      expect(result.triangles, item).toBeGreaterThan(0);
      result.dispose();
    }
  });
});
