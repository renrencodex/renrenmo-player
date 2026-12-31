import * as THREE from 'three';
import {
  CAPITAL_CITY, newyearCityActive, newyearCityWindow,
} from '@mmo/shared';
import type { GameMap, Point } from '@mmo/shared';
import { FireworkShow, KongmingLanterns, Snowfall } from './newyearEffects';
import { takeSceneModel, type SceneModels } from './entryModels';
import { freezeTransforms } from './scenery';
import type { WorldReflections } from './daylight';

const CITY_CENTER = new THREE.Vector3(CAPITAL_CITY.center.x, 0, CAPITAL_CITY.center.z);
/** 城内下雪范围，稍宽于归桥城石板地，走到门外仍能看到一程。 */
const SNOW_ZONE = {
  minX: CAPITAL_CITY.ground.x - 10, maxX: CAPITAL_CITY.ground.x + CAPITAL_CITY.ground.w + 10,
  minZ: CAPITAL_CITY.ground.z - 10, maxZ: CAPITAL_CITY.ground.z + CAPITAL_CITY.ground.d + 10,
};
const STATIC_VISIBLE_DISTANCE = 155;
const FIREWORK_VISIBLE_DISTANCE = 190;
const SEASON_CHECK_SECONDS = 20;
/** 节庆可点击物件占用一组固定负数编号，避开玩家、怪物、掉落和场景交互点。 */
const PICK_BASE = -9000;
const PICK_DISTANCE = 58;

export interface NewyearCityOptions {
  reflections?: WorldReflections;
  models?: SceneModels;
  now?: number;
  seed?: number;
}

interface SwayNode {
  node: THREE.Object3D;
  base: THREE.Quaternion;
  phase: number;
  strength: number;
}

interface LionNode {
  node: THREE.Object3D;
  baseY: number;
  base: THREE.Quaternion;
  phase: number;
  scale: number;
}

interface FloatNode {
  node: THREE.Object3D;
  basePosition: THREE.Vector3;
  base: THREE.Quaternion;
  phase: number;
}

interface SpinNode {
  node: THREE.Object3D;
  base: THREE.Quaternion;
  baseY: number;
  speed: number;
  phase: number;
  bob: number;
}

interface RiddleNode {
  node: THREE.Object3D;
  base: THREE.Quaternion;
  phase: number;
  target: number;
  angle: number;
}

interface PrayerNode {
  node: THREE.Object3D;
  base: THREE.Quaternion;
  swing: number;
}

interface Pickable {
  id: number;
  kind: 'riddle' | 'prayer';
  index: number;
  point: THREE.Vector3;
}

/**
 * 限时新年主城：归桥城内的对联、牌楼、花灯、年货摊、许愿树、醒狮戏台、雪人与屋顶积雪，
 * 加上主题花灯、灯谜与祈福互动、孔明灯、三维飘雪与三维烟花。
 * 由 WorldScene 在每年 12 月 31 日至次年 2 月 14 日启用。
 */
export class NewyearCity {
  readonly group = new THREE.Group();
  readonly decor = new THREE.Group();
  readonly effects = new THREE.Group();
  readonly snow: Snowfall;
  readonly fireworks: FireworkShow;
  private kongming?: KongmingLanterns;
  private readonly models?: SceneModels;
  private readonly reflections?: WorldReflections;
  private readonly sway: SwayNode[] = [];
  private readonly lions: LionNode[] = [];
  private readonly floaters: FloatNode[] = [];
  private readonly spinners: SpinNode[] = [];
  private readonly riddles: RiddleNode[] = [];
  private readonly prayers: PrayerNode[] = [];
  private readonly pickables: Pickable[] = [];
  private readonly projectPoint = new THREE.Vector3();
  private prayerCooldown = 0;
  private readonly seasonEnd: number;
  private loaded = false;
  private disposed = false;
  private expired = false;
  private checkAt = SEASON_CHECK_SECONDS;
  private visibleRange = true;
  private deltaQuat = new THREE.Quaternion();
  private deltaEuler = new THREE.Euler();

  constructor(scene: THREE.Scene, _map: GameMap, options: NewyearCityOptions = {}) {
    const now = options.now ?? Date.now();
    this.seasonEnd = newyearCityWindow(now)?.end ?? 0;
    this.models = options.models;
    this.reflections = options.reflections;
    this.group.name = 'NewyearCity';
    this.decor.name = 'NewyearCityDecor';
    this.effects.name = 'NewyearCityEffects';
    this.group.matrixAutoUpdate = false;
    this.decor.matrixAutoUpdate = false;
    this.effects.matrixAutoUpdate = false;
    this.group.add(this.decor, this.effects);
    scene.add(this.group);
    this.snow = new Snowfall((options.seed ?? 0x51a0f1) ^ 0x1212);
    this.fireworks = new FireworkShow();
    this.effects.add(this.snow.mesh, this.fireworks.mesh);
    this.load();
  }

  private load(): void {
    void takeSceneModel('newyear-city/festival.glb', this.models).then(gltf => {
      if (this.disposed) {
        disposeObject(gltf.scene, true);
        return;
      }
      const root = gltf.scene;
      root.name = 'NewyearCityPack';
      this.reflections?.lightItem(root);
      // 节日装饰合批网格很大，不进入平行光阴影通道，保留原有建筑、人物和地形投影。
      root.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return;
        node.castShadow = false;
        node.receiveShadow = true;
      });
      let kongmingSource: THREE.Mesh | null = null;
      for (const child of [...root.children]) {
        if (child.name.startsWith('NewyearGarland_')) {
          const index = Number(child.name.split('_').pop()) || 0;
          this.sway.push({ node: child, base: child.quaternion.clone(), phase: index * 1.37 + .4, strength: .025 + (index % 3) * .004 });
        } else if (child.name.startsWith('NewyearLion_')) {
          const index = Number(child.name.split('_').pop()) || 0;
          this.lions.push({
            node: child, baseY: child.position.y, base: child.quaternion.clone(),
            phase: index * Math.PI, scale: child.scale.x || 1,
          });
        } else if (child.name.startsWith('NewyearKoi_')) {
          const index = Number(child.name.split('_').pop()) || 0;
          this.floaters.push({ node: child, basePosition: child.position.clone(), base: child.quaternion.clone(), phase: index * 1.9 + .5 });
        } else if (child.name === 'NewyearDragon') {
          this.spinners.push({ node: child, base: child.quaternion.clone(), baseY: child.position.y, speed: .17, phase: .6, bob: .055 });
        } else if (child.name === 'NewyearLanternWheel') {
          this.spinners.push({ node: child, base: child.quaternion.clone(), baseY: child.position.y, speed: .36, phase: 0, bob: 0 });
        } else if (child.name.startsWith('NewyearRiddle_')) {
          const index = this.riddles.length;
          this.riddles.push({ node: child, base: child.quaternion.clone(), phase: index * 1.31, target: 0, angle: 0 });
          // glTF 量化把节点原点放在网格包围盒中心，点击中心直接取节点位置。
          this.pickables.push({
            id: PICK_BASE - this.pickables.length, kind: 'riddle', index,
            point: child.position.clone(),
          });
        } else if (child.name === 'NewyearPrayerPlaque') {
          const index = this.prayers.length;
          this.prayers.push({ node: child, base: child.quaternion.clone(), swing: 0 });
          this.pickables.push({
            id: PICK_BASE - this.pickables.length, kind: 'prayer', index,
            point: child.position.clone(),
          });
        } else if (child.name === 'NewyearKongming') {
          child.updateMatrixWorld(true);
          child.traverse(node => { if (!kongmingSource && node instanceof THREE.Mesh) kongmingSource = node; });
          child.removeFromParent();
        }
      }
      if (kongmingSource) {
        const source = kongmingSource as THREE.Mesh;
        const geometry = source.geometry.clone();
        geometry.applyMatrix4(source.matrixWorld);
        const material = Array.isArray(source.material) ? source.material[0]! : source.material;
        this.kongming = new KongmingLanterns(geometry, material);
        this.effects.add(this.kongming.mesh);
        source.geometry.dispose();
      }
      // 会摆动或旋转的装饰只保留节点自身的局部矩阵更新，网格子节点局部变换固定。
      for (const list of [this.sway, this.lions, this.floaters, this.spinners, this.riddles, this.prayers])
        for (const entry of list) for (const child of [...entry.node.children]) freezeTransforms(child);
      root.matrixAutoUpdate = false;
      root.updateMatrix();
      const staticMesh = root.getObjectByName('NewyearStatic');
      if (staticMesh) freezeTransforms(staticMesh);
      this.decor.add(root);
      this.loaded = true;
      this.reflections?.surfaces.programs?.queue('newyear-city', root);
    }).catch(error => {
      if (!this.disposed) console.warn('新年主城场景包加载失败，保留飘雪与花灯。', error);
    });
  }

  /** 每帧由 WorldScene 调用。时间来自渲染循环，位置是本人当前显示位置。 */
  update(camera: THREE.Camera, seconds: number, local: Point, dt: number, lamps: number, reduced: boolean): void {
    if (this.disposed || this.expired) return;
    this.checkAt -= dt;
    if (this.checkAt <= 0) {
      this.checkAt = SEASON_CHECK_SECONDS;
      if (this.seasonEnd > 0 && Date.now() >= this.seasonEnd) {
        this.expired = true;
        this.group.visible = false;
        return;
      }
    }
    const dx = local.x - CITY_CENTER.x, dz = local.z - CITY_CENTER.z;
    const centerDistance = Math.hypot(dx, dz);
    const nearStatic = centerDistance <= STATIC_VISIBLE_DISTANCE;
    const nearEffects = centerDistance <= FIREWORK_VISIBLE_DISTANCE;
    this.visibleRange = nearEffects;
    this.group.visible = nearEffects;
    this.decor.visible = nearStatic;
    this.effects.visible = nearEffects;
    if (!nearEffects) return;

    const snowing = local.x >= SNOW_ZONE.minX && local.x <= SNOW_ZONE.maxX &&
      local.z >= SNOW_ZONE.minZ && local.z <= SNOW_ZONE.maxZ;
    this.snow.mesh.visible = snowing;
    if (snowing) this.snow.update(seconds, dt, local.x, local.z, camera, reduced);
    this.fireworks.update(dt, lamps, reduced, camera);
    this.kongming?.update(seconds, dt, reduced);
    this.prayerCooldown = Math.max(0, this.prayerCooldown - Math.max(0, dt));
    if (nearStatic) this.animateDecor(seconds, Math.min(0.1, Math.max(0, dt)));
  }

  private animateDecor(seconds: number, dt: number): void {
    for (const item of this.sway) {
      const swing = Math.sin(seconds * 1.25 + item.phase);
      const gust = Math.sin(seconds * 0.53 + item.phase * .7) * .5;
      this.deltaEuler.set((swing * .65 + gust * .35) * item.strength, 0, Math.sin(seconds * 1.7 + item.phase * 1.4) * item.strength * .6, 'YXZ');
      this.deltaQuat.setFromEuler(this.deltaEuler);
      item.node.quaternion.copy(item.base).multiply(this.deltaQuat);
    }
    for (const lion of this.lions) {
      const beat = seconds * 3.1 + lion.phase;
      const bounce = Math.max(0, Math.sin(beat)) ** 2;
      lion.node.position.y = lion.baseY + bounce * .105;
      this.deltaEuler.set(Math.sin(beat * .5) * .055, Math.sin(beat * .5 + 1.1) * .09, Math.sin(beat) * .085, 'YXZ');
      this.deltaQuat.setFromEuler(this.deltaEuler);
      lion.node.quaternion.copy(lion.base).multiply(this.deltaQuat);
      lion.node.scale.setScalar(lion.scale);
    }
    for (const koi of this.floaters) {
      koi.node.position.copy(koi.basePosition);
      koi.node.position.y += Math.sin(seconds * 1.05 + koi.phase) * .11;
      this.deltaEuler.set(Math.sin(seconds * .8 + koi.phase) * .055, Math.sin(seconds * .55 + koi.phase) * .08, Math.cos(seconds * .9 + koi.phase) * .07, 'YXZ');
      this.deltaQuat.setFromEuler(this.deltaEuler);
      koi.node.quaternion.copy(koi.base).multiply(this.deltaQuat);
    }
    for (const spin of this.spinners) {
      this.deltaEuler.set(0, seconds * spin.speed + spin.phase, 0, 'YXZ');
      this.deltaQuat.setFromEuler(this.deltaEuler);
      spin.node.quaternion.copy(spin.base).multiply(this.deltaQuat);
      if (spin.bob) spin.node.position.y = spin.baseY + Math.sin(seconds * 1.12 + spin.phase) * spin.bob;
    }
    const blend = Math.min(1, dt * 7.5);
    for (const riddle of this.riddles) {
      riddle.angle += (riddle.target - riddle.angle) * blend;
      if (Math.abs(riddle.target - riddle.angle) < .002) riddle.angle = riddle.target;
      const sway = Math.sin(seconds * 1.3 + riddle.phase) * .035;
      this.deltaEuler.set(sway, riddle.angle, 0, 'YXZ');
      this.deltaQuat.setFromEuler(this.deltaEuler);
      riddle.node.quaternion.copy(riddle.base).multiply(this.deltaQuat);
    }
    for (const prayer of this.prayers) {
      prayer.swing = Math.max(0, prayer.swing - dt * .42);
      const angle = prayer.swing * Math.sin(seconds * 4.8) * .32;
      this.deltaEuler.set(angle, 0, Math.sin(seconds * 5.2) * .018 * prayer.swing, 'YXZ');
      this.deltaQuat.setFromEuler(this.deltaEuler);
      prayer.node.quaternion.copy(prayer.base).multiply(this.deltaQuat);
    }
  }

  /** 屏幕点选灯谜牌或祈福牌；只在主城场景可见时生效。 */
  pickAt(px: number, py: number, camera: THREE.Camera, width: number, height: number, touch = false): number {
    if (!this.loaded || this.disposed || this.expired || !this.visibleRange) return 0;
    let best = 0, bestDistance = touch ? 42 : 28;
    for (const target of this.pickables) {
      if (camera.position.distanceToSquared(target.point) > PICK_DISTANCE * PICK_DISTANCE) continue;
      this.projectPoint.copy(target.point).project(camera);
      if (this.projectPoint.z < -1 || this.projectPoint.z > 1) continue;
      const sx = (this.projectPoint.x * .5 + .5) * width;
      const sy = (-this.projectPoint.y * .5 + .5) * height;
      const distance = Math.hypot(sx - px, sy - py);
      if (distance <= bestDistance) { bestDistance = distance; best = target.id; }
    }
    return best;
  }

  /** 处理灯谜翻面与祈福放孔明灯；非节庆编号返回 false。 */
  interact(id: number): boolean {
    if (!this.loaded || this.disposed || this.expired) return false;
    const target = this.pickables.find(entry => entry.id === id);
    if (!target) return false;
    if (target.kind === 'riddle') {
      const riddle = this.riddles[target.index];
      if (riddle) riddle.target = riddle.target > 0 ? 0 : Math.PI;
      return true;
    }
    const prayer = this.prayers[target.index];
    if (!prayer) return false;
    prayer.swing = 1;
    if (this.prayerCooldown <= 0) {
      this.prayerCooldown = .55;
      this.kongming?.releaseAt(target.point.x, target.point.y + .1, target.point.z);
    }
    return true;
  }

  get isLoaded(): boolean { return this.loaded; }
  get isExpired(): boolean { return this.expired; }
  get inVisibleRange(): boolean { return this.visibleRange; }
  get riddleCards(): readonly THREE.Object3D[] { return this.riddles.map(entry => entry.node); }
  get prayerPlaque(): THREE.Object3D | undefined { return this.prayers[0]?.node; }
  get skyLanterns(): KongmingLanterns | undefined { return this.kongming; }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.snow.dispose();
    this.fireworks.dispose();
    this.kongming?.dispose();
    disposeObject(this.decor, true);
    this.decor.removeFromParent();
    this.effects.removeFromParent();
    this.group.removeFromParent();
    this.sway.length = 0;
    this.lions.length = 0;
    this.floaters.length = 0;
    this.spinners.length = 0;
    this.riddles.length = 0;
    this.prayers.length = 0;
    this.pickables.length = 0;
  }
}

/** 清理静态装饰包中的几何体、材质和材质引用的贴图。 */
function disposeObject(root: THREE.Object3D, disposeMaterials: boolean): void {
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();
  const textures = new Set<THREE.Texture>();
  root.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    geometries.add(node.geometry);
    const list = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of list) {
      materials.add(material);
      if (disposeMaterials) {
        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) textures.add(value);
        }
      }
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
}

/** 标准主城且处在北京时间 12 月 31 日至次年 2 月 14 日的展示窗口内。 */
export function newyearCityEnabled(map: GameMap, now = Date.now()): boolean {
  return newyearCityActive(now) && map.obstacles.some(obstacle => obstacle.kind === 'wall' && obstacle.cityWall);
}
