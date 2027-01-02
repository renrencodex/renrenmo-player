import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { emptyMap, generateMap } from '@mmo/shared';
import { springFestivalSceneEnabled } from '../src/springFestivalScene';

describe('春节活动客户端资源', () => {
  it('只在标准主城地图启用春节场景', () => {
    expect(springFestivalSceneEnabled(generateMap(20261127))).toBe(true);
    expect(springFestivalSceneEnabled(emptyMap(96, 1))).toBe(false);
  });

  it('年兽与祟模型包含战斗所需动作，界面图片存在', () => {
    for (const [file, node] of [['monster_nian.glb', 'Body'], ['monster_su.glb', 'Body']] as const) {
      const path = new URL(`../public/models/${file}`, import.meta.url);
      const bytes = fs.readFileSync(path);
      expect(bytes.subarray(0, 4).toString()).toBe('glTF');
      const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
      expect(json.nodes.map((n: { name?: string }) => n.name)).toContain(node);
      const names = json.animations.map((a: { name?: string }) => a.name);
      expect(names).toEqual(expect.arrayContaining(['Idle', 'Move', 'Walk', 'Attack', 'Hit', 'Cast', 'Death']));
    }
    for (const file of ['mount_spring.glb', 'back_spring_lantern.glb']) {
      const bytes = fs.readFileSync(new URL(`../public/models/${file}`, import.meta.url));
      expect(bytes.subarray(0, 4).toString()).toBe('glTF');
      const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
      expect(json.nodes.length).toBeGreaterThan(0);
    }
    const mountBytes = fs.readFileSync(new URL('../public/models/mount_spring.glb', import.meta.url));
    const mountJson = JSON.parse(mountBytes.subarray(20, 20 + mountBytes.readUInt32LE(12)).toString());
    expect(mountJson.animations.map((a: { name?: string }) => a.name)).toEqual(expect.arrayContaining(['Idle', 'Walk', 'Gallop']));
    for (const file of ['spring-frame.png', 'spring-title.png', 'springMaster-title.png', 'spring-nian.png', 'spring-su.png']) {
      const bytes = fs.readFileSync(new URL(`../public/ui/${file}`, import.meta.url));
      expect(bytes.subarray(0, 4).toString('hex')).toBe('89504e47');
    }
  });
});
