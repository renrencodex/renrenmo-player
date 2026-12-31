import fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { emptyMap, generateMap, NEWYEAR_CITY_START } from '@mmo/shared';
import { SceneModelLoader } from '../src/sceneModelLoader';
import { NewyearCity, newyearCityEnabled } from '../src/newyearCity';
import { FIREWORK_LAUNCH_POINTS, FireworkShow, Snowfall } from '../src/newyearEffects';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function cameraAt(x: number, y: number, z: number): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 1, 500);
  camera.position.set(x, y, z);
  camera.lookAt(362, 0, 362);
  camera.updateMatrixWorld(true);
  return camera;
}

describe('新年主城限时与装配', () => {
  it('只在标准主城地图且展示窗口内启用', () => {
    const map = generateMap(20261127);
    expect(newyearCityEnabled(map, NEWYEAR_CITY_START - 1)).toBe(false);
    expect(newyearCityEnabled(emptyMap(96, 1), NEWYEAR_CITY_START + 1000)).toBe(false);
    expect(newyearCityEnabled(map, NEWYEAR_CITY_START)).toBe(true);
    expect(newyearCityEnabled(map, Date.UTC(2027, 1, 14, 15, 59, 59, 999))).toBe(true);
    expect(newyearCityEnabled(map, Date.UTC(2027, 1, 14, 16))).toBe(false);
  });

  it('八处地面焰火架都落在主城可走地面，不埋进房屋、摊位或城墙', () => {
    const map = generateMap(20261127);
    const blocked = (x: number, z: number) => map.blocked[Math.floor(z) * map.size + Math.floor(x)] === 1;
    expect(FIREWORK_LAUNCH_POINTS).toHaveLength(8);
    for (const [x, , z] of FIREWORK_LAUNCH_POINTS) expect(blocked(x, z), `${x},${z}`).toBe(false);
  });

  it('加载装饰包、驱动三维飘雪与烟花，并在离场时释放全部场景对象', async () => {
    const fake = (() => {
      const root = new THREE.Group();
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ name: 'NewyearGold' }));
      mesh.name = 'NewyearStaticMesh';
      const garland = new THREE.Group();
      garland.name = 'NewyearGarland_0';
      garland.position.set(362, 5.15, 341);
      const lion = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshStandardMaterial({ name: 'NewyearBrocade' }));
      lion.name = 'NewyearLion_0';
      lion.position.set(341.3, 0.52, 363.6);
      const riddleMaterial = new THREE.MeshStandardMaterial({ name: 'NewyearRiddles' });
      const riddle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.03), [riddleMaterial, new THREE.MeshStandardMaterial()]);
      riddle.name = 'NewyearRiddle_0';
      riddle.position.set(376, 2.88, 351.95);
      const prayer = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.05), new THREE.MeshStandardMaterial({ name: 'NewyearFu' }));
      prayer.name = 'NewyearPrayerPlaque';
      prayer.position.set(352, 2.8, 387.82);
      const kongming = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.2, 0.8, 8), new THREE.MeshStandardMaterial({ name: 'NewyearLanternGold' }));
      kongming.name = 'NewyearKongming';
      root.add(mesh, garland, lion, riddle, prayer, kongming);
      return { scene: root, animations: [] } as unknown as GLTF;
    })();
    vi.spyOn(SceneModelLoader.prototype, 'loadAsync').mockResolvedValue(fake);
    const scene = new THREE.Scene();
    const map = generateMap(20261127);
    const city = new NewyearCity(scene, map, { now: NEWYEAR_CITY_START + 1000 });
    expect(scene.children).toContain(city.group);
    await Promise.resolve();
    await Promise.resolve();
    expect(city.isLoaded).toBe(true);
    expect(city.decor.children).toHaveLength(1);
    expect(city.snow.mesh.parent).toBe(city.effects);
    expect(city.fireworks.mesh.parent).toBe(city.effects);
    const camera = cameraAt(382, 19.5, 382);
    for (let i = 0; i < 20; i++) city.update(camera, 10 + i * 0.05, { x: 362, z: 365 }, 0.05, 1, false);
    expect(city.snow.mesh.visible).toBe(true);
    expect(city.decor.visible).toBe(true);
    expect(city.fireworks.activeParticles.length).toBeGreaterThan(0);
    expect(city.fireworks.mesh.count).toBeGreaterThan(0);
    expect(city.riddleCards).toHaveLength(1);
    expect(city.prayerPlaque).toBeDefined();
    expect(city.skyLanterns).toBeDefined();
    // 灯谜牌和祈福牌可以被点中，灯谜翻面，祈福放起一盏孔明灯。
    camera.position.set(376, 3.2, 361);
    camera.lookAt(376, 2.88, 351.95);
    camera.updateMatrixWorld(true);
    const riddleId = city.pickAt(500, 300, camera, 1000, 600);
    expect(riddleId).toBeLessThanOrEqual(-9000);
    expect(city.interact(riddleId)).toBe(true);
    for (let i = 0; i < 20; i++) city.update(camera, 15 + i * 0.05, { x: 376, z: 360 }, 0.05, 1, false);
    // 绕 Y 轴翻面 180° 后四元数 y 分量接近 ±1（Euler 分解可能落在等价表示上）。
    expect(Math.abs(city.riddleCards[0]!.quaternion.y)).toBeGreaterThan(.8);
    const beforeLanterns = city.skyLanterns!.activeCount;
    camera.position.set(352, 3.3, 380);
    camera.lookAt(352, 2.8, 387.82);
    camera.updateMatrixWorld(true);
    const prayerId = city.pickAt(500, 300, camera, 1000, 600);
    expect(prayerId).toBeLessThanOrEqual(-9000);
    expect(prayerId).not.toBe(riddleId);
    expect(city.interact(prayerId)).toBe(true);
    city.update(camera, 30, { x: 362, z: 380 }, 0.05, 1, false);
    expect(city.skyLanterns!.activeCount).toBeGreaterThanOrEqual(Math.min(beforeLanterns + 1, 18));
    // 走远后收起城内装饰与降雪，避免城外仍占绘制。
    city.update(camera, 20, { x: 80, z: 360 }, 0.05, 0, false);
    expect(city.group.visible).toBe(false);
    city.dispose();
    expect(city.group.parent).toBeNull();
    expect(city.snow.mesh.parent).toBeNull();
    expect(city.fireworks.mesh.parent).toBeNull();
    expect(city.skyLanterns!.mesh.parent).toBeNull();
  });

  it('过了 2 月 14 日自动收起，不再更新特效', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NEWYEAR_CITY_START + 1000);
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockRejectedValue(new Error('无须加载'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const city = new NewyearCity(new THREE.Scene(), generateMap(20261127), { now: Date.now() });
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(warn).toHaveBeenCalled();
    vi.setSystemTime(Date.UTC(2027, 1, 14, 16));
    const before = city.fireworks.activeParticles.length;
    city.update(cameraAt(382, 19.5, 382), 1, { x: 362, z: 365 }, 25, 1, false);
    expect(city.isExpired).toBe(true);
    expect(city.group.visible).toBe(false);
    city.update(cameraAt(382, 19.5, 382), 2, { x: 362, z: 365 }, 25, 1, false);
    expect(city.fireworks.activeParticles.length).toBe(before);
    city.dispose();
  });
});

describe('三维飘雪与三维烟花场景特效', () => {
  it('飘雪是带深度测试的世界实例网格，数量随画质降低并围绕城内收放', () => {
    const snow = new Snowfall(77);
    const scene = new THREE.Scene();
    scene.add(snow.mesh);
    const camera = cameraAt(382, 19.5, 382);
    expect(snow.mesh.material.depthTest).toBe(true);
    expect(snow.mesh.material.depthWrite).toBe(false);
    expect(snow.mesh.material.transparent).toBe(true);
    expect(snow.mesh.material.blending).toBe(THREE.NormalBlending);
    expect(snow.mesh.parent).not.toBe(camera);
    snow.update(1.5, 0.1, 362, 365, camera, false);
    expect(snow.mesh.count).toBeGreaterThan(600);
    const m = new THREE.Matrix4(), pos = new THREE.Vector3();
    let inside = 0;
    for (let i = 0; i < snow.mesh.count; i++) {
      snow.mesh.getMatrixAt(i, m);
      pos.setFromMatrixPosition(m);
      if (Math.abs(pos.x - 362) <= 28 && Math.abs(pos.z - 365) <= 28 && pos.y >= 0.1 && pos.y <= 24) inside++;
    }
    expect(inside).toBe(snow.mesh.count);
    snow.update(1.6, 0.5, 362, 365, camera, true);
    expect(snow.mesh.count).toBeLessThan(450);
    expect(snow.mesh.instanceMatrix.updateRanges).toEqual([{ start: 0, count: snow.mesh.count * 16 }]);
    snow.update(1.7, 0.5, 362, 365, camera, true);
    expect(snow.mesh.instanceMatrix.updateRanges).toHaveLength(1);
    expect(snow.mesh.parent).toBe(scene);
    snow.dispose();
    expect(snow.mesh.parent).toBeNull();
  });

  it('烟花从城内发射点在可见空域三维炸开，全部粒子位于世界坐标并受深度遮挡', () => {
    const show = new FireworkShow();
    const scene = new THREE.Scene();
    scene.add(show.mesh);
    const camera = cameraAt(382, 19.5, 382);
    expect(show.mesh.material.depthTest).toBe(true);
    expect(show.mesh.material.depthWrite).toBe(false);
    expect(show.mesh.material.blending).toBe(THREE.AdditiveBlending);
    expect(show.mesh.parent).not.toBe(camera);
    expect(FIREWORK_LAUNCH_POINTS.every(([x, , z]) => x > 314 && x < 410 && z > 330 && z < 394)).toBe(true);
    expect(show.activeParticles.length).toBeGreaterThan(0);
    const seen = new Set<string>();
    for (let i = 0; i < 180; i++) {
      show.update(0.08, 1, false, camera);
      for (const p of show.activeParticles) {
        expect(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)).toBe(true);
        expect(p.x).toBeGreaterThan(300);
        expect(p.x).toBeLessThan(425);
        expect(p.z).toBeGreaterThan(316);
        expect(p.z).toBeLessThan(408);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(19);
      }
      const lead = show.activeParticles[Math.floor(show.activeParticles.length / 2)];
      if (lead) seen.add(`${lead.x.toFixed(1)}:${lead.y.toFixed(1)}:${lead.z.toFixed(1)}`);
    }
    expect(seen.size).toBeGreaterThan(20);
    expect(show.mesh.count).toBeGreaterThan(0);
    show.update(0.05, 0.2, true, camera);
    expect(show.mesh.count).toBeLessThanOrEqual(320);
    expect(show.mesh.instanceMatrix.updateRanges).toEqual([{ start: 0, count: show.mesh.count * 16 }]);
    expect(show.mesh.instanceColor!.updateRanges).toEqual([{ start: 0, count: show.mesh.count * 3 }]);
    show.dispose();
    expect(show.mesh.parent).toBeNull();
    expect(show.activeParticles).toHaveLength(0);
  });
});

describe('新年主城装饰资源包', () => {
  it('包含静态装饰、八道花灯绳与双狮节点，贴图与体积控制在预算内', () => {
    const dir = new URL('../public/models/newyear-city/', import.meta.url);
    const bytes = fs.readFileSync(new URL('festival.glb', dir));
    expect(bytes.subarray(0, 4).toString()).toBe('glTF');
    expect(bytes.length).toBeLessThanOrEqual(9 * 1024 * 1024);
    const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
    const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', dir), 'utf8'));
    expect(manifest.bytes).toBe(bytes.length);
    expect(manifest.triangles).toBeGreaterThan(250_000);
    expect(manifest.triangles).toBeLessThan(310_000);
    expect(json.nodes.map((n: { name?: string }) => n.name)).toEqual(expect.arrayContaining([
      'NewyearStatic', 'NewyearGarland_0', 'NewyearGarland_7', 'NewyearLion_0', 'NewyearLion_1',
      'NewyearKoi_0', 'NewyearKoi_1', 'NewyearDragon', 'NewyearLanternWheel', 'NewyearKongming',
      'NewyearRiddle_0', 'NewyearRiddle_1', 'NewyearRiddle_2', 'NewyearPrayerPlaque',
    ]));
    expect(json.nodes.filter((n: { name?: string }) => n.name?.startsWith('NewyearGarland_'))).toHaveLength(8);
    expect(json.nodes.filter((n: { name?: string }) => n.name?.startsWith('NewyearRiddle_'))).toHaveLength(3);
    expect(manifest.riddleCount).toBe(3);
    expect(json.images.length).toBeGreaterThanOrEqual(12);
    expect(json.materials.some((m: { name: string }) => m.name === 'NewyearCalligraphyCouplets')).toBe(true);
    expect(json.materials.some((m: { name: string }) => m.name === 'NewyearLanternRed')).toBe(true);
    expect(json.materials.some((m: { name: string }) => m.name === 'NewyearRiddles')).toBe(true);
    expect(json.materials.some((m: { name: string }) => m.name === 'NewyearShadowWheel')).toBe(true);
    expect(manifest.fireworkSites).toHaveLength(FIREWORK_LAUNCH_POINTS.length);
    for (const [i, site] of manifest.fireworkSites.entries()) {
      const [x, , z] = FIREWORK_LAUNCH_POINTS[i]!;
      expect(site.x).toBeCloseTo(x, 5);
      expect(site.z).toBeCloseTo(z, 5);
    }
  });
});
