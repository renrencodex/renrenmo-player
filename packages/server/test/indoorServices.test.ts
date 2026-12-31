import { describe, expect, it } from 'vitest';
import {
  defaultAppearance, generateMap, MAP_SIZE, mentorPosition, Pathfinder, questSnapshot, readQuestState,
  totalXpForLevel, weeklyOffers,
} from '@mmo/shared';
import type { Point, ServerMsg } from '@mmo/shared';
import type { Player } from '../src/entity';
import { World } from '../src/world';

class Conn {
  readonly messages: ServerMsg[] = [];
  send(message: ServerMsg): void { this.messages.push(message); }
}

function joinAt(world: World, point: Point, characterId: number, level = 15, storyChapter = 0): number {
  const quests = readQuestState(undefined, level);
  quests.storyChapter = storyChapter;
  return world.join('屋内测试', new Conn(), 0, point, undefined, {}, null, {
    characterId, faction: 'stonewatch', appearance: defaultAppearance('male'),
    xp: totalXpForLevel(level), quests,
  });
}

describe('归桥城屋内服务交互', () => {
  const map = generateMap(MAP_SIZE);
  const finder = new Pathfinder(map);

  it('同屋贴墙站在导师旁可以接令，屋外隔墙仍被拒绝', () => {
    const world = new World(map), mentor = mentorPosition(map.size, 'stonewatch');
    const indoor = { x: 343.5, z: 340.8 };
    expect(finder.lineOfSight(indoor.x, indoor.z, mentor.x, mentor.z)).toBe(false);
    const here = joinAt(world, indoor, 900101);
    expect(world.acceptStory(here, 0)).toBe(true);

    const outside = { x: 342.5, z: 337.5 };
    expect(finder.lineOfSight(outside.x, outside.z, mentor.x, mentor.z)).toBe(false);
    const blocked = joinAt(world, outside, 900102);
    expect(world.acceptStory(blocked, 0)).toBe(false);
  });

  it('同屋站在告示牌旁可以接取委托', () => {
    const world = new World(map), spot = { x: 384.2, z: 339.2 };
    const board = { x: 384.5, z: 339.5 };
    expect(finder.lineOfSight(spot.x, spot.z, board.x, board.z)).toBe(false);
    const id = joinAt(world, spot, 900103);
    const state = world.getPlayer(id)!;
    const offer = questSnapshot(state.quests, 900103, 15).offers[0]!;
    expect(world.contract(id, 'accept', offer.id)).toBe(true);
  });

  it('同屋站在悬赏官旁可以接取本周悬赏', () => {
    const world = new World(map), spot = { x: 384.2, z: 339.2 };
    const officer = { x: 385.5, z: 340.5 };
    expect(finder.lineOfSight(spot.x, spot.z, officer.x, officer.z)).toBe(false);
    const id = joinAt(world, spot, 900104, 15, 1);
    const state = world.getPlayer(id)!;
    const offer = weeklyOffers(state.quests.weekly, 900104)
      .find(entry => entry && (entry.minLevel === undefined || entry.minLevel <= 15) && entry.kind !== 'dragon')!;
    expect(world.weekly(id, 'accept', offer.id)).toBe(true);
  });

  it('同屋站在铁匠旁可以打开并使用工坊，不被家具和墙的视线误挡', () => {
    const world = new World(map), spot = { x: 329.2, z: 340.2 };
    const forge = map.sites!.objects.find(object => object.id === 'forge_stonewatch')!;
    expect(finder.lineOfSight(spot.x, spot.z, forge.at.x, forge.at.z)).toBe(false);
    const id = joinAt(world, spot, 900105);
    const p = (world as unknown as { players: Map<number, Player> }).players.get(id)!;
    expect(world.interactions.forgeProblem(p, forge.id, 100_000)).toBeNull();
  });
});
