import { describe, expect, it } from 'vitest';
import { ARENA, PVP_WEEKLY, defaultAppearance, emptyMap, totalXpForLevel } from '@mmo/shared';
import type { Faction, ServerMsg } from '@mmo/shared';
import type { Player } from '../src/entity';
import { World } from '../src/world';

function setup() {
  const map = emptyMap(256);
  let wall = 1_000_000;
  let now = 0;
  const world = new World(map, () => .5, undefined, undefined, undefined, () => .5, () => .5, () => wall);
  let nextCharacter = 1;
  const join = (name: string, faction: Faction, x: number, z: number, level = 30) => {
    const messages: ServerMsg[] = [];
    const id = world.join(name, { send: msg => messages.push(msg) }, now, { x, z }, undefined, undefined, null,
      { characterId: nextCharacter++, faction, appearance: defaultAppearance('male'), xp: totalXpForLevel(level) });
    return { id, p: world['players'].get(id)! as Player, messages };
  };
  const latest = <T extends ServerMsg['t']>(messages: ServerMsg[], t: T) =>
    messages.filter((msg): msg is Extract<ServerMsg, { t: T }> => msg.t === t).at(-1);
  const advance = (target: number) => {
    while (now < target) {
      const step = Math.min(50, target - now);
      now += step; wall += step;
      world.tick(now);
    }
  };
  return { world, join, latest, advance, get now() { return now; }, get wall() { return wall; } };
}

describe('1v1 决斗场与战功商店', () => {
  it('排队匹配后传送到决斗点，外人无法介入，结束后回原位并结算战绩与战功', () => {
    const s = setup();
    const a = s.join('甲', 'stonewatch', 60.5, 60.5);
    const b = s.join('乙', 'stonewatch', 64.5, 60.5);
    const outsider = s.join('丙', 'tidebound', 68.5, 60.5);
    s.world.arenaAction(a.id, 'queue', 0);
    expect(s.world['arena'].view(a.p, 0)).toMatchObject({ phase: 'queued' });
    s.world.arenaAction(b.id, 'queue', 0);
    s.advance(100);
    const arenaA = s.world['arena'].view(a.p, s.now)!;
    expect(arenaA).toMatchObject({ phase: 'active', opponentId: b.id, opponentName: '乙' });
    expect(a.p.x).not.toBe(60.5);
    expect(Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z)).toBeGreaterThanOrEqual(ARENA.spawnGap - 1);
    // 双方获得交锋授权（同阵营也能对战），且同一时刻开始对决。
    expect(a.p.targetId).toBe(0);
    expect(s.world.setTarget(a.id, b.id, 1, false, true)).toBe(true);
    expect(s.world.setTarget(b.id, a.id, 1, false, true)).toBe(true);
    // 外人不能伤害场内的任何一方，场内双方也不能攻击外人。
    expect(s.world['dealDamage'](outsider.p, a.p, 999, 100)).toBe(false);
    expect(s.world['dealDamage'](a.p, outsider.p, 999, 100)).toBe(false);
    // 怪物也无法攻击决斗场中的玩家。
    expect(s.world['dealDamage']({ ...a.p, kind: 'monster', id: 9999 } as never, a.p, 999, 100)).toBe(false);
    // 把对手打到 1 点生命：甲获胜，按切磋保护结束并回到原位。
    expect(s.world['dealDamage'](a.p, b.p, 999, 150)).toBeGreaterThan(0);
    s.advance(200);
    const viewA = s.world['arena'].view(a.p, s.now)!;
    expect(viewA).toMatchObject({ phase: 'ended', result: 'win', opponentName: '乙', rewardPoints: ARENA.winPoints });
    const viewB = s.world['arena'].view(b.p, s.now)!;
    expect(viewB).toMatchObject({ phase: 'ended', result: 'loss', rewardPoints: ARENA.lossPoints });
    expect(a.p.x).toBe(60.5); expect(a.p.z).toBe(60.5);
    expect(b.p.x).toBe(64.5); expect(b.p.z).toBe(60.5);
    expect(s.world.platforms.arenaRecord(a.p.characterId)).toEqual({ wins: 1, losses: 0, draws: 0 });
    expect(s.world.platforms.arenaRecord(b.p.characterId)).toEqual({ wins: 0, losses: 1, draws: 0 });
    expect(s.world.platforms.pvpWeekStatus(a.p.characterId, s.wall).points).toBe(ARENA.winPoints);
    expect(s.world.platforms.pvpWeekStatus(b.p.characterId, s.wall).points).toBe(ARENA.lossPoints);
    // 结束后无法再互相伤害。
    expect(s.world['dealDamage'](a.p, b.p, 999, 250)).toBe(false);
  });

  it('取消排队与等级差等待展开，重复排队不会重复匹配', () => {
    const s = setup();
    const a = s.join('甲', 'stonewatch', 60.5, 60.5, 30);
    const b = s.join('乙', 'tidebound', 64.5, 60.5, 10);
    const c = s.join('丙', 'stonewatch', 70.5, 70.5, 30);
    s.world.arenaAction(a.id, 'queue', 0);
    s.world.arenaAction(b.id, 'queue', 0);
    s.advance(100);
    expect(s.world['arena'].view(a.p, s.now)).toMatchObject({ phase: 'queued', queueSize: 2 });
    s.advance(ARENA.waitExpandMs + 100);
    expect(s.world['arena'].view(a.p, s.now)).toMatchObject({ phase: 'active', opponentId: b.id });
    // 再按排队不会改变正在进行的对战或重复创建对局。
    s.world.arenaAction(a.id, 'queue', s.now);
    expect(s.world['arena'].view(a.p, s.now)).toMatchObject({ phase: 'active', opponentId: b.id });
    // 取消等待：丙排队后离开，不再被匹配。
    s.world.arenaAction(c.id, 'queue', s.now);
    expect(s.world['arena'].view(c.p, s.now)).toMatchObject({ phase: 'queued' });
    s.world.arenaAction(c.id, 'leave', s.now);
    expect(s.world['arena'].view(c.p, s.now)).toBeNull();
    expect(s.latest(c.messages, 'pvpNotice')?.text).toContain('取消决斗场排队');
  });

  it('决斗中离线判对手获胜，离线一方不拿战功且不会留下决斗点坐标', () => {
    const s = setup();
    const a = s.join('甲', 'stonewatch', 60.5, 60.5);
    const b = s.join('乙', 'tidebound', 64.5, 60.5);
    s.world.arenaAction(a.id, 'queue', 0);
    s.world.arenaAction(b.id, 'queue', 0);
    s.advance(100);
    expect(s.world['arena'].view(b.p, s.now)).toMatchObject({ phase: 'active' });
    s.world.disconnect(a.id, s.now);
    const viewB = s.world['arena'].view(b.p, s.now)!;
    expect(viewB).toMatchObject({ phase: 'ended', result: 'win', rewardPoints: ARENA.winPoints });
    const viewA = s.world['arena'].view(a.p, s.now)!;
    expect(viewA).toMatchObject({ phase: 'ended', result: 'loss', rewardPoints: 0 });
    expect(s.world.platforms.arenaRecord(b.p.characterId).wins).toBe(1);
    expect(s.world.platforms.arenaRecord(a.p.characterId).losses).toBe(1);
    expect(s.world.platforms.pvpWeekStatus(b.p.characterId, s.wall).points).toBe(ARENA.winPoints);
    expect(s.world.platforms.pvpWeekStatus(a.p.characterId, s.wall).points).toBe(0);
    expect(s.world.getSaveState(b.id)).toMatchObject({ x: 64.5, z: 60.5 });
    expect(s.world.getSaveState(a.id)).toMatchObject({ x: 60.5, z: 60.5 });
  });

  it('本周战功可兑换商店物品并通过邮箱发放，切周清零余额', () => {
    const s = setup();
    const a = s.join('甲', 'stonewatch', 60.5, 60.5);
    const insufficient = s.world.pvpShop(a.id, 'potion5');
    expect(insufficient).toBe(false);
    expect(s.latest(a.messages, 'pvpNotice')?.text).toContain('本周战功不足');
    s.world.platforms.addPvpPoints(a.p.characterId, a.p.name, 45, s.wall);
    expect(s.world.pvpShop(a.id, 'potion5')).toBe(true);
    expect(s.world.platforms.pvpWeekStatus(a.p.characterId, s.wall)).toMatchObject({ points: 45, balance: 30, next: 80 });
    const mail = s.latest(a.messages, 'mailState')!.state.inbox.find(m => m.text.includes('对战商店兑换成功'));
    expect(mail?.items.find(item => item.item === 'potion')?.count).toBe(5);
    expect(s.world.pvpShop(a.id, 'potion5')).toBe(true);
    expect(s.world.pvpShop(a.id, 'potion5')).toBe(true);
    expect(s.world.platforms.pvpWeekStatus(a.p.characterId, s.wall).balance).toBe(0);
    expect(s.world.pvpShop(a.id, 'potion5')).toBe(false);
    // 跨周后本周战功和余额重新开始。
    expect(s.world.platforms.pvpWeekStatus(a.p.characterId, s.wall + 7 * 86_400_000).points).toBe(0);
    expect(PVP_WEEKLY.thresholds[0]!.points).toBe(30);
  });
});
