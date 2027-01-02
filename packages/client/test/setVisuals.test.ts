import { describe, expect, it } from 'vitest';
import { EQUIPMENT_SETS, SET_PIECE_SLOTS } from '@mmo/shared';
import type { Equipment, SetId } from '@mmo/shared';
import { bestSetGlow } from '../src/setVisuals';

const gear = (set: SetId, pieces: number, extra: Equipment = {}): Equipment => ({
  ...Object.fromEntries(SET_PIECE_SLOTS.slice(0, pieces).map(slot => [slot, EQUIPMENT_SETS[set].items[slot]])),
  ...extra,
});

describe('客户端套装发光分级', () => {
  it('军装七件全计入：高阶护肩和腰带两件即点亮，不与低阶散件拼凑层数', () => {
    const { shoulders, belt } = EQUIPMENT_SETS.mil_knight_7.items;
    const pair = bestSetGlow({ shoulders, belt });
    expect(pair).toMatchObject({ set: 'mil_knight_7', pieces: 2 });
    for (let count = 1; count <= 5; count++) {
      const core = gear('mil_knight_3', count);
      expect(bestSetGlow({ ...core, shoulders, belt })).toEqual(pair);
    }
  });

  it('一件不发光，零光效套装即使满套也不发光', () => {
    expect(bestSetGlow(gear('mil_adventurer_2', 1))).toBeNull();
    expect(bestSetGlow(gear('mil_adventurer_1', 5))).toBeNull();
    expect(bestSetGlow(gear('scavenger', 5))).toBeNull();
  });

  it('按人物阶级递增，混搭显示阶位更高的一套', () => {
    expect(bestSetGlow(gear('mil_adventurer_2', 2))).toMatchObject({ set: 'mil_adventurer_2', pieces: 2, glow: { layers: 1 } });
    expect(bestSetGlow(gear('mil_adventurer_7', 4))).toMatchObject({ set: 'mil_adventurer_7', pieces: 4, glow: { layers: 6 } });
    const mixed = gear('mil_adventurer_6', 2, { chest: 'mil_adventurer_7_chest', hands: 'mil_adventurer_7_hands' });
    expect(bestSetGlow(mixed)).toMatchObject({ set: 'mil_adventurer_7', pieces: 2, glow: { color: 0xffb725 } });
  });

  it('六件套的发光信息包含额外层所需的地面环与粒子', () => {
    const full = bestSetGlow(gear('mil_adventurer_7', 6));
    expect(full?.glow.rings).toBe(2);
    expect(full?.glow.particles).toBe(20);
    expect(full?.glow.intensity).toBeGreaterThan(bestSetGlow(gear('mil_adventurer_6', 6))!.glow.intensity);
  });
});
