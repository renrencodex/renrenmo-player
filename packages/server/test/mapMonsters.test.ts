import { describe, expect, it } from 'vitest';
import { generateMap, MAP_MONSTER_RARE, MONSTER_COUNT } from '@mmo/shared';
import type { ServerMsg } from '@mmo/shared';
import { World } from '../src/world';

function setup() {
  const world = new World(generateMap(20261127));
  expect(world.spawnMonsters(MONSTER_COUNT)).toBe(MONSTER_COUNT);
  const messages: ServerMsg[] = [];
  const id = world.join('地图验收', { send: msg => messages.push(msg) }, 0, { x: 362, z: 362 });
  return { world, id, messages };
}

describe('世界地图怪物标记', () => {
  it('打开地图立即返回常驻怪物，死亡稀有怪保留重生时间，临时怪不进地图', () => {
    const { world, id, messages } = setup();
    const before = world['monsters'].length;
    world.spawnMonster(120.5, 120.5, 'demon', 25, null, false, false, { surge: true });
    world.setMapMonstersOpen(id, true, 0);
    const reply = messages.filter((msg): msg is Extract<ServerMsg, { t: 'mapMonsters' }> => msg.t === 'mapMonsters').at(-1)!;
    expect(reply.now).toBe(0);
    expect(reply.marks).toHaveLength(before); // 排除额外生成的涌动怪，常驻 446 只全量下发
    expect(reply.marks.every(mark => mark[1] >= 0 && mark[1] <= 6 && mark.length >= 6)).toBe(true);
    const rare = world['monsters'].find(m => m.rare && !m.memeSlot)!;
    rare.dead = true; rare.hp = 0;
    world['ai'].onDeath(rare, 0);
    world.setMapMonstersOpen(id, false, 100);
    world.setMapMonstersOpen(id, true, 300);
    const after = messages.filter((msg): msg is Extract<ServerMsg, { t: 'mapMonsters' }> => msg.t === 'mapMonsters').at(-1)!;
    const mark = after.marks.find(entry => entry[0] === rare.id)!;
    expect(mark[5] & MAP_MONSTER_RARE).toBe(MAP_MONSTER_RARE);
    expect(mark).toHaveLength(7);
    expect(mark[6]).toBeGreaterThan(300);
  });

  it('地图打开期间定时推送，关闭后停止推送', () => {
    const { world, id, messages } = setup();
    const count = () => messages.filter(msg => msg.t === 'mapMonsters').length;
    world.setMapMonstersOpen(id, true, 0);
    expect(count()).toBe(1);
    world.tick(1000);
    expect(count()).toBe(1);
    world.tick(2000);
    expect(count()).toBe(2);
    world.setMapMonstersOpen(id, false, 2100);
    world.tick(5000);
    expect(count()).toBe(2);
    // 重新打开时再次立即回复，并恢复周期推送。
    world.setMapMonstersOpen(id, true, 5100);
    expect(count()).toBe(3);
    world.tick(5200 + 2000);
    expect(count()).toBe(4);
  });

  it('短时间内重复请求被节流，不会放大内存或消息量', () => {
    const { world, id, messages } = setup();
    world.setMapMonstersOpen(id, true, 0);
    world.setMapMonstersOpen(id, true, 50);
    world.setMapMonstersOpen(id, true, 100);
    expect(messages.filter(msg => msg.t === 'mapMonsters')).toHaveLength(1);
    world.setMapMonstersOpen(id, true, 260);
    expect(messages.filter(msg => msg.t === 'mapMonsters')).toHaveLength(2);
  });
});
