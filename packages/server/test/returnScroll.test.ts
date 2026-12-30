import { describe, expect, it, vi } from 'vitest';
import {
  CAPITAL_PORTAL_ID, defaultAppearance, emptyMap, ITEMS, RETURN_SCROLL_COOLDOWN_MS, RETURN_SCROLL_ITEM,
} from '@mmo/shared';
import type { Inventory, ServerMsg } from '@mmo/shared';
import { World } from '../src/world';

const PORTAL = { x: 362.5, z: 364.5 };
const WILD = { x: 50.5, z: 52.5 };

function makeWorld(spawn = WILD) {
  const map = { ...emptyMap(), sites: {
    objects: [{ id: CAPITAL_PORTAL_ID, kind: 'portal' as const, name: '初火台传送阵', model: 'item_rift_crystal',
      x: PORTAL.x, z: PORTAL.z, at: PORTAL }],
    props: [],
  } };
  const world = new World(map, () => .9);
  const join = (items: Inventory, characterId = 1) => {
    const messages: ServerMsg[] = [];
    const id = world.join(`回城卷测试${characterId}`, { send: msg => messages.push(msg) }, 0,
      spawn, 80, items, null,
      { characterId, faction: 'stonewatch', appearance: defaultAppearance('male') });
    return { id, messages };
  };
  return { world, join };
}

describe('归桥城回城卷', () => {
  it('引导 3 秒后落到归桥城初火台传送阵旁并广播到达法阵', () => {
    const { world, join } = makeWorld();
    const p = join({ [RETURN_SCROLL_ITEM]: 2 });
    const observer = join({}, 2);
    p.messages.length = observer.messages.length = 0;
    const player = world['players'].get(p.id)!;
    expect(ITEMS[RETURN_SCROLL_ITEM]).toMatchObject({ name: '回城卷·归桥城', buyPrice: 30, sellPrice: 8 });
    expect(world.useItem(p.id, RETURN_SCROLL_ITEM, 6_000)).toBe(true);
    expect(world.getPlayer(p.id)!.items[RETURN_SCROLL_ITEM]).toBe(1);
    // 使用后先原地引导 3 秒（到 9_000 结束），期间不传送。
    expect(player.x).toBe(WILD.x);
    expect(player.z).toBe(WILD.z);
    expect(p.messages.filter((m): m is Extract<ServerMsg, { t: 'returnFx' }> => m.t === 'returnFx')).toEqual([
      { t: 'returnFx', id: p.id, phase: 'depart', x: WILD.x, z: WILD.z, until: 9_000 },
    ]);
    world.tick(8_999);
    expect(player.x).toBe(WILD.x);
    expect(player.z).toBe(WILD.z);
    expect(p.messages.some(m => m.t === 'returnFx' && m.phase === 'arrive')).toBe(false);

    world.tick(9_000);
    expect({ x: player.x, z: player.z }).toEqual(PORTAL);
    // 先广播原位置的引导法阵，再按离开/进入重排视野，最后在到达点广播到达法阵。
    const departAt = p.messages.findIndex(m => m.t === 'returnFx' && m.phase === 'depart');
    const enterAt = p.messages.findIndex(m => m.t === 'enter' && m.entities.some(e => e.id === p.id));
    const arriveAt = p.messages.findIndex(m => m.t === 'returnFx' && m.phase === 'arrive');
    expect(departAt).toBe(0);
    expect(enterAt).toBeGreaterThan(departAt);
    expect(arriveAt).toBeGreaterThan(enterAt);
    expect(p.messages[arriveAt]).toMatchObject({ t: 'returnFx', id: p.id, phase: 'arrive', x: PORTAL.x, z: PORTAL.z });
    // 留在原位置的旁观者在引导开始就收到法阵，传送时才看到玩家离开视野。
    const obsDepart = observer.messages.findIndex(m => m.t === 'returnFx' && m.id === p.id && m.phase === 'depart');
    const obsLeave = observer.messages.findIndex(m => m.t === 'leave' && m.ids.includes(p.id));
    expect(obsDepart).toBe(0);
    expect(obsLeave).toBeGreaterThan(obsDepart);
  });

  it('引导期间移动或受击会中断且不传送，卷轴不返还', () => {
    const { world, join } = makeWorld();
    const p = join({ [RETURN_SCROLL_ITEM]: 2 });
    const player = world['players'].get(p.id)!;
    p.messages.length = 0;
    expect(world.useItem(p.id, RETURN_SCROLL_ITEM, 6_000)).toBe(true);
    expect(p.messages).toContainEqual({ t: 'returnFx', id: p.id, phase: 'depart', x: WILD.x, z: WILD.z, until: 9_000 });
    expect(world.moveTo(p.id, 55.5, 52.5, 6_500)).toBe(true);
    expect(p.messages).toContainEqual(expect.objectContaining({
      t: 'returnFx', id: p.id, phase: 'cancel', text: '移动打断了回城卷引导。',
    }));
    expect(player.returnCast).toBeUndefined();
    world.tick(12_000);
    expect(p.messages.some(m => m.t === 'returnFx' && m.phase === 'arrive')).toBe(false);
    expect(world.getPlayer(p.id)!.items[RETURN_SCROLL_ITEM]).toBe(1);
    world['stopPlayer'](player);

    p.messages.length = 0;
    expect(world.useItem(p.id, RETURN_SCROLL_ITEM, 66_000)).toBe(true);
    p.messages.length = 0;
    const monsterId = world.spawnMonster(100.5, 100.5, 'wolf', 1);
    const monster = world['monsters'].find(m => m.id === monsterId)!;
    world['dealDamage'](monster, player, 5, 66_500);
    expect(p.messages).toContainEqual(expect.objectContaining({
      t: 'returnFx', id: p.id, phase: 'cancel', text: '受到攻击，回城卷引导已中断。',
    }));
    expect(player.returnCast).toBeUndefined();
    world.tick(70_000);
    expect(p.messages.some(m => m.t === 'returnFx' && m.phase === 'arrive')).toBe(false);
  });

  it('安全区、战斗、切磋、物资、位移和冷却状态会拒绝使用且不消耗', () => {
    // 安全区内（归桥城）直接拒绝。
    const safe = makeWorld({ x: 362.5, z: 362.5 });
    const safeP = safe.join({ [RETURN_SCROLL_ITEM]: 1 });
    expect(safe.world.useItem(safeP.id, RETURN_SCROLL_ITEM, 6_000)).toBe(false);
    expect(safeP.messages).toContainEqual({ t: 'useError', item: RETURN_SCROLL_ITEM, reason: 'safeZone' });

    const { world, join } = makeWorld();
    const p = join({ [RETURN_SCROLL_ITEM]: 4 });
    const player = world['players'].get(p.id)!;

    // 普通战斗需脱战满 6 秒，PvP 交火需等待 15 秒。
    player.lastCombatAt = 4_000;
    expect(world.useItem(p.id, RETURN_SCROLL_ITEM, 9_999)).toBe(false);
    expect(p.messages).toContainEqual({ t: 'useError', item: RETURN_SCROLL_ITEM, reason: 'inCombat' });
    p.messages.length = 0;
    player.lastCombatAt = -Infinity;
    player.lastPvpAt = 1_000;
    expect(world.useItem(p.id, RETURN_SCROLL_ITEM, 15_999)).toBe(false);
    expect(p.messages).toContainEqual({ t: 'useError', item: RETURN_SCROLL_ITEM, reason: 'inCombat' });
    p.messages.length = 0;
    player.lastPvpAt = -Infinity;

    const duel = vi.spyOn(world['duels'], 'opponentId').mockReturnValue(99);
    expect(world.useItem(p.id, RETURN_SCROLL_ITEM, 16_000)).toBe(false);
    expect(p.messages).toContainEqual({ t: 'useError', item: RETURN_SCROLL_ITEM, reason: 'duel' });
    duel.mockRestore();
    p.messages.length = 0;

    const relic = vi.spyOn(world['relics'], 'hasOrAcquiring').mockReturnValue(true);
    expect(world.useItem(p.id, RETURN_SCROLL_ITEM, 17_000)).toBe(false);
    expect(p.messages).toContainEqual({ t: 'useError', item: RETURN_SCROLL_ITEM, reason: 'relic' });
    relic.mockRestore();
    p.messages.length = 0;

    player.motion = { skill: 'dodge', from: { x: player.x, z: player.z }, to: { x: player.x + 2, z: player.z }, start: 18_000, until: 18_300 };
    expect(world.useItem(p.id, RETURN_SCROLL_ITEM, 18_000)).toBe(false);
    expect(p.messages).toContainEqual({ t: 'useError', item: RETURN_SCROLL_ITEM, reason: 'busy' });
    player.motion = undefined;
    p.messages.length = 0;

    expect(world.getPlayer(p.id)!.items[RETURN_SCROLL_ITEM]).toBe(4);
    expect(player.x).toBe(WILD.x);
    expect(player.z).toBe(WILD.z);
    expect(p.messages.some(m => m.t === 'returnFx')).toBe(false);
  });

  it('使用后冷却 60 秒，引导被打断也消耗卷轴并进入冷却', () => {
    const { world, join } = makeWorld();
    const p = join({ [RETURN_SCROLL_ITEM]: 2 });
    const player = world['players'].get(p.id)!;
    expect(world.useItem(p.id, RETURN_SCROLL_ITEM, 6_000)).toBe(true);
    // 引导仍在持续时重复使用按当前动作处理，不消耗第二张。
    expect(world.useItem(p.id, RETURN_SCROLL_ITEM, 6_500)).toBe(false);
    expect(p.messages).toContainEqual({ t: 'useError', item: RETURN_SCROLL_ITEM, reason: 'busy' });
    p.messages.length = 0;
    world['cancelReturnCast'](player, '测试打断');
    // 卷轴已消耗并进入 60 秒冷却，共用补给冷却结束后仍然不能立即再用。
    expect(world.useItem(p.id, RETURN_SCROLL_ITEM, 7_000)).toBe(false);
    expect(p.messages).toContainEqual({ t: 'useError', item: RETURN_SCROLL_ITEM, reason: 'cooldown' });
    p.messages.length = 0;
    expect(world.useItem(p.id, RETURN_SCROLL_ITEM, 12_000)).toBe(false);
    expect(p.messages).toContainEqual({ t: 'useError', item: RETURN_SCROLL_ITEM, reason: 'cooldown' });
    p.messages.length = 0;
    expect(world.useItem(p.id, RETURN_SCROLL_ITEM, 6_000 + RETURN_SCROLL_COOLDOWN_MS - 1)).toBe(false);
    expect(world.useItem(p.id, RETURN_SCROLL_ITEM, 6_000 + RETURN_SCROLL_COOLDOWN_MS)).toBe(true);
    expect(world.getPlayer(p.id)!.items[RETURN_SCROLL_ITEM]).toBeUndefined();
  });
});
