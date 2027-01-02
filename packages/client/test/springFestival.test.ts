import fs from 'node:fs';
import { createHash } from 'node:crypto';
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
  }, 20_000);

  it('春节模型清单与高精度发布物逐字节一致', () => {
    const manifest = JSON.parse(fs.readFileSync(new URL('../public/models/spring-festival-manifest.json', import.meta.url), 'utf8'));
    const sha = (data: Buffer) => createHash('sha256').update(data).digest('hex');
    const minTriangles: Record<string, number> = {
      'monster_nian.glb': 100_000, 'monster_su.glb': 30_000, 'mount_spring.glb': 90_000, 'back_spring_lantern.glb': 10_000,
    };
    for (const [file, min] of Object.entries(minTriangles)) {
      const entry = manifest.files[file];
      expect(entry.triangles).toBeGreaterThanOrEqual(min);
      const bytes = fs.readFileSync(new URL(`../public/models/${file}`, import.meta.url));
      expect(entry.bytes).toBe(bytes.length);
      expect(entry.sha256).toBe(sha(bytes));
      const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
      expect(json.images.length).toBeGreaterThan(0);
      expect(json.materials.some((m: { pbrMetallicRoughness?: { baseColorTexture?: unknown } }) => m.pbrMetallicRoughness?.baseColorTexture)).toBe(true);
    }
    for (const file of ['spring-frame.png', 'spring-title.png', 'springMaster-title.png', 'spring-nian.png', 'spring-su.png']) {
      const entry = manifest.files[file];
      const bytes = fs.readFileSync(new URL(`../public/ui/${file}`, import.meta.url));
      expect(entry.bytes).toBe(bytes.length);
      expect(entry.sha256).toBe(sha(bytes));
    }
  }, 20_000);
});
