import * as THREE from 'three';
import { WorldLabel } from './worldLabels';
import { ANCIENT_DRAGON } from '@mmo/shared';
import type { BossCast, BossSkill, MonsterCastInfo, MonsterZoneInfo } from '@mmo/shared';

const FLOAT_SECONDS = 0.8;
const FLOAT_RISE = 1.1;

/** 选中目标脚下的圈，轻微地缩放提示“正在攻击它”。 */
export class TargetRing {
  readonly mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private age = 0;

  constructor() {
    const geometry = new THREE.RingGeometry(0.62, 0.78, 40);
    geometry.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    this.mesh.position.y = 0.05;
    this.mesh.visible = false;
  }

  /** 把圈放到 (x, z)。 */
  show(x: number, z: number): void {
    this.mesh.position.x = x;
    this.mesh.position.z = z;
    this.mesh.visible = true;
  }

  hide(): void {
    this.mesh.visible = false;
  }

  update(dt: number): void {
    if (!this.mesh.visible) return;
    this.age += dt;
    this.mesh.scale.setScalar(1 + Math.sin(this.age * 6) * 0.06);
  }
}

interface FloatingText {
  object: WorldLabel;
  age: number;
  baseY: number;
}

/** 伤害飘字：从被打中的角色头上冒出来，往上飘并淡出。 */
const MAX_POOLED_FLOATS = 32;

export class FloatingTexts {
  private readonly active: FloatingText[] = [];
  private readonly pool: WorldLabel[] = [];

  constructor(private readonly scene: THREE.Scene) {
    // 首次命中、击杀时直接复用开场准备的节点，不在战斗帧创建 DOM。
    for (let i = 0; i < 8; i++) this.pool.push(new WorldLabel(document.createElement('div')));
  }

  /** 在 (x, y, z) 冒出一段文字。className 用来区分“我打出的伤害”和“我受到的伤害”。 */
  spawn(x: number, y: number, z: number, text: string, className: string): void {
    let object = this.pool.pop();
    if (!object) {
      object = new WorldLabel(document.createElement('div'));
    } else {
      object.visible = true;
      object.position.y = 0;
    }
    const element = object.element;
    element.className = className;
    element.textContent = text;
    element.style.opacity = '1';
    element.style.display = '';
    // 稍微错开一点，连续几次命中的数字不会完全叠在一起。
    object.position.set(x + (Math.random() - 0.5) * 0.5, y, z);
    this.scene.add(object);
    this.active.push({ object, age: 0, baseY: y });
  }

  update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const item = this.active[i];
      item.age += dt;
      const t = item.age / FLOAT_SECONDS;
      if (t >= 1) {
        item.object.removeFromParent();
        item.object.element.remove();
        item.object.visible = false;
        item.object.element.style.opacity = '';
        if (this.pool.length < MAX_POOLED_FLOATS) this.pool.push(item.object);
        this.active.splice(i, 1);
        continue;
      }
      item.object.position.y = item.baseY + t * FLOAT_RISE;
      item.object.element.style.opacity = String(1 - t * t);
    }
  }
}

interface Telegraph {
  mesh: THREE.Mesh;
  outline: THREE.LineLoop;
  resolvesAt: number;
  warningMs: number;
}

const BOSS_WARNING: Record<BossSkill, number> = {
  breath: ANCIENT_DRAGON.breath.warningMs, slam: ANCIENT_DRAGON.slam.warningMs,
  lava: ANCIENT_DRAGON.lava.warningMs, tail: ANCIENT_DRAGON.tail.warningMs, roar: ANCIENT_DRAGON.roar.warningMs,
};
const BOSS_RADIUS: Partial<Record<BossSkill, number>> = {
  slam: ANCIENT_DRAGON.slam.radius, lava: ANCIENT_DRAGON.lava.radius,
  tail: ANCIENT_DRAGON.tail.radius, roar: ANCIENT_DRAGON.roar.radius,
};

interface CastShape {
  shape: 'circle' | 'cone' | 'line';
  x: number; z: number; yaw: number;
  radius: number; range: number; halfAngle: number; width: number;
  resolvesAt: number; warningMs: number; fx: string;
}

function castShape(cast: BossCast | MonsterCastInfo): CastShape {
  if ('shape' in cast) {
    return { shape: cast.shape, x: cast.x, z: cast.z, yaw: cast.yaw, radius: cast.radius, range: cast.range,
      halfAngle: cast.halfAngle, width: cast.width, resolvesAt: cast.resolvesAt, warningMs: cast.windupMs, fx: cast.fx };
  }
  const circle = cast.skill !== 'breath';
  return { shape: circle ? 'circle' : 'cone', x: cast.x, z: cast.z, yaw: cast.yaw,
    radius: BOSS_RADIUS[cast.skill] ?? ANCIENT_DRAGON.slam.radius,
    range: ANCIENT_DRAGON.breath.range, halfAngle: ANCIENT_DRAGON.breath.halfAngle, width: 1,
    resolvesAt: cast.resolvesAt, warningMs: BOSS_WARNING[cast.skill] ?? 1200, fx: cast.skill };
}

function fxColor(fx: string): number {
  if (fx === 'frost' || fx === 'phase') return 0x5fc8ff;
  if (fx === 'spore' || fx === 'acid' || fx === 'root') return 0x8fd45a;
  if (fx === 'curse' || fx === 'portal' || fx === 'leech') return 0xb37bff;
  if (fx === 'howl' || fx === 'shell' || fx === 'bone' || fx === 'roar') return 0xe7c26a;
  return 0xe33b24;
}

function shapeGeometry(shape: CastShape, outline: boolean): THREE.BufferGeometry {
  if (shape.shape === 'circle') {
    const radius = Math.max(.3, shape.radius);
    if (!outline) { const geometry = new THREE.RingGeometry(0, radius, 48); geometry.rotateX(-Math.PI / 2); return geometry; }
    const pts: number[] = [];
    for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; pts.push(Math.sin(a) * radius, 0, Math.cos(a) * radius); }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); return geometry;
  }
  if (shape.shape === 'cone') {
    const range = Math.max(.5, shape.range), halfAngle = shape.halfAngle, segments = 24;
    if (outline) {
      const pts: number[] = [0, 0, 0];
      for (let i = 0; i <= segments; i++) { const a = -halfAngle + i / segments * halfAngle * 2; pts.push(Math.sin(a) * range, 0, Math.cos(a) * range); }
      const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); return geometry;
    }
    const vertices: number[] = [0, 0, 0];
    for (let i = 0; i <= segments; i++) { const a = -halfAngle + i / segments * halfAngle * 2; vertices.push(Math.sin(a) * range, 0, Math.cos(a) * range); }
    const indices: number[] = [];
    for (let i = 1; i <= segments; i++) indices.push(0, i, i + 1);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals(); return geometry;
  }
  const range = Math.max(.5, shape.range), half = Math.max(.1, shape.width / 2);
  if (outline) {
    const pts = [-half, 0, 0, half, 0, 0, half, 0, range, -half, 0, range];
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); return geometry;
  }
  const vertices = [-half, 0, 0, half, 0, 0, half, 0, range, -half, 0, range];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex([0, 2, 1, 0, 3, 2]); geometry.computeVertexNormals(); return geometry;
}

/** 通用怪物与首领技能预警及持续地面区域。只解释服务端下发的范围，不参与伤害判定。 */
export class BossTelegraphs {
  private readonly active = new Map<number, Telegraph>();
  private readonly zones = new Map<number, { mesh: THREE.Mesh; outline: THREE.LineLoop; until: number }>();

  constructor(private readonly scene: THREE.Scene) {}

  set(id: number, cast: BossCast | MonsterCastInfo | null): void {
    this.remove(id);
    if (!cast) return;
    const shape = castShape(cast);
    const geometry = shapeGeometry(shape, false);
    const material = new THREE.MeshBasicMaterial({
      color: fxColor(shape.fx), transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(shape.x, .065, shape.z);
    mesh.rotation.y = shape.yaw;
    const outline = new THREE.LineLoop(shapeGeometry(shape, true), new THREE.LineBasicMaterial({
      color: 0xffb27a, transparent: true, opacity: .9, depthWrite: false,
    }));
    if (shape.shape === 'line') {
      // LineLoop 首尾自动闭合，矩形只需四个角。
      outline.position.y = .014;
    } else outline.position.y = .014;
    mesh.add(outline);
    this.scene.add(mesh);
    this.active.set(id, { mesh, outline, resolvesAt: shape.resolvesAt, warningMs: Math.max(100, shape.warningMs) });
  }

  setZone(zone: MonsterZoneInfo | null): void {
    if (!zone) return;
    this.removeZone(zone.id);
    const shape: CastShape = { shape: 'circle', x: zone.x, z: zone.z, yaw: 0, radius: zone.radius, range: 0,
      halfAngle: 0, width: 0, resolvesAt: zone.until, warningMs: 1, fx: zone.fx };
    const mesh = new THREE.Mesh(shapeGeometry(shape, false), new THREE.MeshBasicMaterial({
      color: fxColor(zone.fx), transparent: true, opacity: .12, depthWrite: false, side: THREE.DoubleSide,
    }));
    mesh.position.set(zone.x, .055, zone.z);
    const outline = new THREE.LineLoop(shapeGeometry(shape, true), new THREE.LineBasicMaterial({
      color: fxColor(zone.fx), transparent: true, opacity: .5, depthWrite: false,
    }));
    outline.position.y = .01;
    mesh.add(outline);
    this.scene.add(mesh);
    this.zones.set(zone.id, { mesh, outline, until: zone.until });
  }

  removeZone(id: number): void {
    const zone = this.zones.get(id);
    if (!zone) return;
    zone.mesh.removeFromParent();
    zone.outline.geometry.dispose();
    (zone.outline.material as THREE.LineBasicMaterial).dispose();
    zone.mesh.geometry.dispose();
    (zone.mesh.material as THREE.Material).dispose();
    this.zones.delete(id);
  }

  update(serverNow: number): void {
    for (const { mesh, outline, resolvesAt, warningMs } of this.active.values()) {
      const left = Math.max(0, resolvesAt - serverNow);
      const progress = 1 - Math.min(1, left / warningMs);
      (mesh.material as THREE.MeshBasicMaterial).opacity = .14 + .16 * progress + .04 * Math.sin(serverNow / 85);
      (outline.material as THREE.LineBasicMaterial).opacity = .58 + .34 * progress;
      mesh.visible = Math.floor(left / 110) % 2 === 0 || left > 420;
    }
    for (const [id, zone] of [...this.zones]) {
      if (serverNow >= zone.until) { this.removeZone(id); continue; }
      (zone.mesh.material as THREE.MeshBasicMaterial).opacity = .09 + .04 * Math.sin(serverNow / 240);
    }
  }

  remove(id: number): void {
    const telegraph = this.active.get(id);
    if (!telegraph) return;
    telegraph.mesh.removeFromParent();
    telegraph.outline.geometry.dispose();
    (telegraph.outline.material as THREE.LineBasicMaterial).dispose();
    telegraph.mesh.geometry.dispose();
    (telegraph.mesh.material as THREE.Material).dispose();
    this.active.delete(id);
  }

  dispose(): void {
    for (const id of [...this.active.keys()]) this.remove(id);
    for (const id of [...this.zones.keys()]) this.removeZone(id);
  }
}
