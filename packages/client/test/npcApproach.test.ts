import { describe, expect, it, vi } from 'vitest';
import { generateMap, isWalkable, MAP_SIZE, merchantPosition, Pathfinder, warehousePosition } from '@mmo/shared';
import { Game } from '../src/game';

describe('商人、仓库管理员远距离点击的站位', () => {
  const map = generateMap(20261127), pathfinder = new Pathfinder(map);

  function gameAt(x: number, z: number) {
    const game: Game = Object.create(Game.prototype);
    const moveToward = vi.fn((_x: number, _z: number) => true);
    Object.assign(game, {
      local: { x, z }, pathfinder, moveToward, moveGoal: null, jumpInput: 'none',
      headingToShop: null, headingToWarehouse: null, clearTarget: vi.fn(),
      platform: { show: vi.fn() }, relics: { openWarehouse: vi.fn() },
    });
    return { game, moveToward };
  }

  it.each([
    ['商人', merchantPosition(MAP_SIZE, 'stonewatch'), 309.5, 326.5],
    ['仓库管理员', warehousePosition(MAP_SIZE, 'stonewatch'), 381.5, 315.5],
  ] as const)('从墙后远处点击%s，沿路线退到可走的面前而不是落进墙里', (_name, at, x, z) => {
    const { game, moveToward } = gameAt(x, z);
    const npc = { at };
    if (_name === '商人') game['visitMerchant'](npc as never);
    else game['visitWarehouse'](npc as never);
    expect(moveToward).toHaveBeenCalledTimes(1);
    const [tx, tz] = moveToward.mock.calls[0]!;
    expect(isWalkable(map, tx, tz)).toBe(true);
    expect(pathfinder.findPath(x, z, tx, tz)).not.toBeNull();
    expect(Math.hypot(tx - at.x, tz - at.z)).toBeLessThanOrEqual(1.6 + 1e-6);
  });
});
