import { describe, expect, it } from 'vitest';
import {
  BUILDING_MAX_PIECES, blueprintBounds, blueprintCost, blueprintOccupancy, blueprintProblem,
} from '@mmo/shared';
import { BUILDING_SAMPLES } from '../src/buildingSamples';
import { buildBuildingMesh } from '../src/buildingMesh';

describe('建筑预设与离线网格', () => {
  for (const sample of BUILDING_SAMPLES) {
    it(`${sample.name} 通过共享规则校验并生成按材料合批的网格`, () => {
      expect(sample.blueprint.pieces.length).toBeGreaterThan(20);
      expect(sample.blueprint.pieces.length).toBeLessThanOrEqual(BUILDING_MAX_PIECES);
      expect(blueprintProblem(sample.blueprint, { unlocked: sample.unlocked, requireDoor: true })).toBeNull();
      const bounds = blueprintBounds(sample.blueprint);
      expect(bounds?.width).toBeLessThanOrEqual(12);
      expect(bounds?.depth).toBeLessThanOrEqual(12);
      expect(bounds?.height).toBeLessThanOrEqual(8);
      const occupancy = blueprintOccupancy(sample.blueprint);
      expect(occupancy.movement.length).toBeGreaterThan(8);
      expect(occupancy.sight.length).toBeGreaterThan(8);
      expect(occupancy.doors.length).toBeGreaterThan(0);
      const cost = blueprintCost(sample.blueprint);
      expect(cost.gold).toBeGreaterThan(0);
      const built = buildBuildingMesh(sample.blueprint);
      expect(built.group.children.length).toBeGreaterThan(0);
      expect(built.stats.drawCalls).toBeGreaterThan(0);
      expect(built.stats.triangles).toBeGreaterThan(0);
      expect(built.stats.pieces).toBe(sample.blueprint.pieces.length);
      built.dispose();
      expect(built.group.children).toHaveLength(0);
    });
  }

  it('余烬预设只在解锁后生效', () => {
    const ember = BUILDING_SAMPLES.find(sample => sample.id === 'ember_pavilion')!;
    expect(blueprintProblem(ember.blueprint, { requireDoor: true })?.code).toBe('lockedPart');
    expect(blueprintProblem(ember.blueprint, { unlocked: ember.unlocked, requireDoor: true })).toBeNull();
  });
});
