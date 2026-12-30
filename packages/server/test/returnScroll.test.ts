import { describe, expect, it, vi } from 'vitest';
import { defaultAppearance, emptyMap, ITEMS, SPAWN_RADIUS, villagePosition } from '@mmo/shared';
import type { Inventory, ServerMsg } from '@mmo/shared';
import { World } from '../src/world';

function join(world: World, items: Inventory, characterId = 1) {
  const messages: ServerMsg[] = [];
  const id = world.join(`回城卷测试${characterId}`, { send: msg => messages.push(msg) }, 0,
    { x: 50.5, z: 52.5 }, 80, items, null,
    { characterId, faction: 'stonewatch', appearance: defaultAppearance('male') });
  return { id, messages };
}

describe('回城卷', () => {
  it('商人出售两种回城卷，引导 3 秒后在对应村庄的出生范围到达并广播对应色系的法阵', () => {
    expect(ITEMS.return_scroll_shixi.buyPrice).toBeGreaterThan(0);
    expect(ITEMS.return_scroll_chendu.buyPrice).toBeGreaterThan(0);
    const world = new World(emptyMap(), () => .9);
    const p = join(world, { return_scroll_chendu: 2, return_scroll_shixi: 1 });
    const observer = join(world, {}, 2);
    p.messages.length = observer.messages.length = 0;
    const player = world['players'].get(p.id)!;
    expect(world.useItem(p.id, 'return_scroll_chendu', 6_000)).toBe(true);
    expect(world.getPlayer(p.id)!.items.return_scroll_chendu).toBe(1);
    expect(world.getPlayer(p.id)!.items.return_scroll_shixi).toBe(1);
    // 使用后先原地引导 3 秒（到 9_000 结束），期间不传送。
    expect(player.x).toBe(50.5);
    expect(player.z).toBe(52.5);
    expect(p.messages.filter((m): m is Extract<ServerMsg, { t: 'returnFx' }> => m.t === 'returnFx')).toEqual([
      { t: 'returnFx', id: p.id, village: 'tidebound', phase: 'depart', x: 50.5, z: 52.5, until: 9_000 },
    ]);
    world.tick(8_999);
    expect(player.x).toBe(50.5);
    expect(player.z).toBe(52.5);
    expect(p.messages.some(m => m.t === 'returnFx' && m.phase === 'arrive')).toBe(false);

    world.tick(9_000);
    const tide = villagePosition(world.map.size, 'tidebound');
    expect(Math.hypot(player.x - tide.x, player.z - tide.z)).toBeLessThanOrEqual(SPAWN_RADIUS + 1e-6);
    // 先广播原位置的引导法阵，再按离开/进入重排视野，最后在到达点广播到达法阵。
    const departAt = p.messages.findIndex(m => m.t === 'returnFx' && m.phase === 'depart');
    const enterAt = p.messages.findIndex(m => m.t === 'enter' && m.entities.some(e => e.id === p.id));
    const arriveAt = p.messages.findIndex(m => m.t === 'returnFx' && m.phase === 'arrive');
    expect(departAt).toBe(0);
    expect(enterAt).toBeGreaterThan(departAt);
    expect(arriveAt).toBeGreaterThan(enterAt);
    expect(p.messages[arriveAt]).toMatchObject({ t: 'returnFx', id: p.id, village: 'tidebound', phase: 'arrive', x: player.x, z: player.z });
    // 留在原位置的旁观者在引导开始就收到法阵，传送时才看到玩家离开视野。
    const obsDepart = observer.messages.findIndex(m => m.t === 'returnFx' && m.id === p.id && m.phase === 'depart');
    const obsLeave = observer.messages.findIndex(m => m.t === 'leave' && m.ids.includes(p.id));
    expect(obsDepart).toBe(0);
    expect(obsLeave).toBeGreaterThan(obsDepart);

    expect(world.useItem(p.id, 'return_scroll_shixi', 16_000)).toBe(true);
    expect(world.getPlayer(p.id)!.items.return_scroll_shixi).toBeUndefined();
    world.tick(18_999);
    expect(Math.hypot(player.x - tide.x, player.z - tide.z)).toBeLessThanOrEqual(SPAWN_RADIUS + 1e-6);
    world.tick(19_000);
    const stone = villagePosition(world.map.size, 'stonewatch');
    expect(Math.hypot(player.x - stone.x, player.z - stone.z)).toBeLessThanOrEqual(SPAWN_RADIUS + 1e-6);
    const last = p.messages.filter((m): m is Extract<ServerMsg, { t: 'returnFx' }> => m.t === 'returnFx').at(-1)!;
    expect(last).toMatchObject({ t: 'returnFx', id: p.id, village: 'stonewatch', phase: 'arrive', x: player.x, z: player.z });
  });

  it('引导期间移动或受击会中断且不传送，卷轴不返还', () => {
    const world = new World(emptyMap());
    const p = join(world, { return_scroll_shixi: 2 });
    const player = world['players'].get(p.id)!;
    p.messages.length = 0;
    expect(world.useItem(p.id, 'return_scroll_shixi', 6_000)).toBe(true);
    expect(p.messages).toContainEqual({ t: 'returnFx', id: p.id, village: 'stonewatch', phase: 'depart', x: 50.5, z: 52.5, until: 9_000 });
    expect(world.moveTo(p.id, 55.5, 52.5, 6_500)).toBe(true);
    expect(p.messages).toContainEqual(expect.objectContaining({
      t: 'returnFx', id: p.id, village: 'stonewatch', phase: 'cancel', text: '移动打断了回城卷引导。',
    }));
    expect(player.returnCast).toBeUndefined();
    world.tick(12_000);
    expect(p.messages.some(m => m.t === 'returnFx' && m.phase === 'arrive')).toBe(false);
    expect(world.getPlayer(p.id)!.items.return_scroll_shixi).toBe(1);

    p.messages.length = 0;
    expect(world.useItem(p.id, 'return_scroll_shixi', 20_000)).toBe(true);
    p.messages.length = 0;
    const monsterId = world.spawnMonster(100.5, 100.5, 'wolf', 1);
    const monster = world['monsters'].find(m => m.id === monsterId)!;
    world['dealDamage'](monster, player, 5, 20_500);
    expect(p.messages).toContainEqual(expect.objectContaining({
      t: 'returnFx', id: p.id, village: 'stonewatch', phase: 'cancel', text: '受到攻击，回城卷引导已中断。',
    }));
    expect(player.returnCast).toBeUndefined();
    world.tick(24_000);
    expect(p.messages.some(m => m.t === 'returnFx' && m.phase === 'arrive')).toBe(false);
  });

  it('战斗、切磋、携带物资或技能位移中拒绝使用且不消耗，也不改变位置', () => {
    const world = new World(emptyMap());
    const p = join(world, { return_scroll_shixi: 3 });
    const player = world['players'].get(p.id)!;
    player.lastCombatAt = 4_000;
    expect(world.useItem(p.id, 'return_scroll_shixi', 5_000)).toBe(false);
    expect(p.messages).toContainEqual({ t: 'useError', item: 'return_scroll_shixi', reason: 'inCombat' });

    player.lastCombatAt = -Infinity;
    const duel = vi.spyOn(world['duels'], 'opponentId').mockReturnValue(99);
    expect(world.useItem(p.id, 'return_scroll_shixi', 6_000)).toBe(false);
    expect(p.messages).toContainEqual({ t: 'useError', item: 'return_scroll_shixi', reason: 'duel' });
    duel.mockRestore();

    const relic = vi.spyOn(world['relics'], 'hasOrAcquiring').mockReturnValue(true);
    expect(world.useItem(p.id, 'return_scroll_shixi', 7_000)).toBe(false);
    expect(p.messages).toContainEqual({ t: 'useError', item: 'return_scroll_shixi', reason: 'relic' });
    relic.mockRestore();

    player.motion = { skill: 'dodge', from: { x: player.x, z: player.z }, to: { x: player.x + 2, z: player.z }, start: 8_000, until: 8_300 };
    expect(world.useItem(p.id, 'return_scroll_shixi', 8_000)).toBe(false);
    expect(p.messages).toContainEqual({ t: 'useError', item: 'return_scroll_shixi', reason: 'busy' });

    expect(world.getPlayer(p.id)!.items.return_scroll_shixi).toBe(3);
    expect(player.x).toBe(50.5);
    expect(player.z).toBe(52.5);
    expect(p.messages.some(m => m.t === 'returnFx')).toBe(false);
  });

  it('冷却未结束时不能连续使用', () => {
    const world = new World(emptyMap());
    const p = join(world, { return_scroll_shixi: 2 });
    expect(world.useItem(p.id, 'return_scroll_shixi', 6_000)).toBe(true);
    expect(world.useItem(p.id, 'return_scroll_shixi', 7_000)).toBe(false);
    expect(world.getPlayer(p.id)!.items.return_scroll_shixi).toBe(1);
  });
});