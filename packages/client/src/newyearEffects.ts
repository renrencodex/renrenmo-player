import * as THREE from 'three';
import { CAPITAL_CITY, mulberry32 } from '@mmo/shared';

/**
 * 新年主城的两类三维场景特效：飘雪与烟花。
 * 两者都挂在世界场景中，使用世界坐标与深度测试，不是贴在镜头或屏幕上的覆盖层。
 */

const SNOW_MAX = 720;
const SNOW_EXTENT = 27;
const SNOW_HEIGHT = 23;
const SNOW_MIN_Y = 0.12;
const SNOW_LOW_RATIO = 0.42;

const FIREWORK_MAX = 760;
const FIREWORK_LOW_CAPACITY = 320;
const FIREWORK_LOW_RATIO = 0.58;
const ROCKET_GRAVITY = 2.4;
const TAU = Math.PI * 2;

// 朱红与鎏金、金橙、翡翠与浅金、桃粉与冰蓝、紫藤与青蓝、暖白与琥珀。
const PALETTES: readonly (readonly [number, number])[] = [
  [0xff4636, 0xffd36a],
  [0xffd27a, 0xff7a3c],
  [0x79f3c3, 0xffe28a],
  [0xff77ba, 0x9ce9ff],
  [0x9a8cff, 0x6df0ff],
  [0xfff2d2, 0xffb34c],
];

type FireworkStyle = 'peony' | 'chrysanthemum' | 'ring' | 'willow';

/** 主城四角与四门内侧的焰火发射点，全部是真实世界坐标。 */
export const FIREWORK_LAUNCH_POINTS: readonly (readonly [number, number, number])[] = [
  [324.0, 1.3, 336.2], [399.5, 1.3, 336.2], [347.5, 1.3, 335.0], [376.5, 1.3, 335.0],
  [324.0, 1.3, 387.2], [399.5, 1.3, 387.2], [347.5, 1.3, 388.4], [376.5, 1.3, 388.4],
];

function softTexture(size: number, power: number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x - half) / half, dy = (y - half) / half;
    const d = Math.min(1, Math.hypot(dx, dy));
    const alpha = Math.pow(1 - d, power);
    const i = (y * size + x) * 4;
    data[i] = 255; data[i + 1] = 255; data[i + 2] = 255;
    data[i + 3] = Math.round(alpha * 255);
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.NoColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

interface SnowFlake {
  x: number; y: number; z: number;
  fall: number; drift: number;
  phase: number; sway: number;
  size: number;
  sinPhase: number; cosPhase: number;
}

/** 三维飘雪：真实世界坐标、深度测试，只在本阵营主城附近显示。 */
export class Snowfall {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly flakes: SnowFlake[] = [];
  private readonly texture: THREE.DataTexture;
  private readonly matrices: Float32Array;
  private disposed = false;

  constructor(seed = 0x51a0f1, center: readonly [number, number] = [CAPITAL_CITY.center.x, CAPITAL_CITY.center.z]) {
    const random = mulberry32(seed);
    for (let i = 0; i < SNOW_MAX; i++) {
      const phase = random() * Math.PI * 2;
      this.flakes.push({
        x: center[0] + (random() * 2 - 1) * SNOW_EXTENT,
        y: SNOW_MIN_Y + random() * SNOW_HEIGHT,
        z: center[1] + (random() * 2 - 1) * SNOW_EXTENT,
        fall: 0.95 + random() * 1.25,
        drift: 0.16 + random() * 0.28,
        phase,
        sway: 0.25 + random() * 0.45,
        size: 0.065 + random() * 0.115,
        sinPhase: Math.sin(phase),
        cosPhase: Math.cos(phase),
      });
    }
    this.texture = softTexture(32, 1.5);
    const material = new THREE.MeshBasicMaterial({
      map: this.texture, transparent: true, opacity: 0.9, depthWrite: false, depthTest: true,
      side: THREE.DoubleSide, blending: THREE.NormalBlending, toneMapped: true,
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, SNOW_MAX);
    this.mesh.name = 'NewyearSnowfall';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.matrices = this.mesh.instanceMatrix.array as Float32Array;
  }

  /** center 取本人当前显示位置；超出 2×EXTENT 的雪花会折回，保持总量不变。 */
  update(time: number, dt: number, centerX: number, centerZ: number, camera: THREE.Camera, reduced: boolean): void {
    if (this.disposed) return;
    const count = reduced ? Math.floor(SNOW_MAX * SNOW_LOW_RATIO) : SNOW_MAX;
    if (this.mesh.count !== count) this.mesh.count = count;
    const span = SNOW_EXTENT * 2;
    // 同一时刻所有雪花共用时间和镜头朝向；用和角公式把每片三次三角函数减为逐片乘加。
    const s1 = Math.sin(time * 1.3), c1 = Math.cos(time * 1.3);
    const s2 = Math.sin(time * 0.37), c2 = Math.cos(time * 0.37);
    const s3 = Math.sin(time * 0.31), c3 = Math.cos(time * 0.31);
    const q = camera.quaternion, x = q.x, y = q.y, z = q.z, w = q.w;
    const r00 = 1 - 2 * (y * y + z * z), r01 = 2 * (x * y - z * w), r02 = 2 * (x * z + y * w);
    const r10 = 2 * (x * y + z * w), r11 = 1 - 2 * (x * x + z * z), r12 = 2 * (y * z - x * w);
    const r20 = 2 * (x * z - y * w), r21 = 2 * (y * z + x * w), r22 = 1 - 2 * (x * x + y * y);
    const matrices = this.matrices;
    for (let i = 0; i < count; i++) {
      const flake = this.flakes[i]!;
      flake.y -= flake.fall * dt;
      if (flake.y < SNOW_MIN_Y) flake.y += SNOW_HEIGHT;
      // 绕中心盒平滑折回，不把雪花绑在镜头上；走到城边仍能感到同一场雪。
      let dx = flake.x - centerX + SNOW_EXTENT;
      if (dx < 0 || dx >= span) dx = ((dx % span) + span) % span;
      flake.x = centerX + dx - SNOW_EXTENT;
      let dz = flake.z - centerZ + SNOW_EXTENT;
      if (dz < 0 || dz >= span) dz = ((dz % span) + span) % span;
      flake.z = centerZ + dz - SNOW_EXTENT;
      const sin = flake.sinPhase, cos = flake.cosPhase;
      const sway = (s1 * cos + c1 * sin) * flake.sway;
      const driftX = flake.drift * (s2 * cos + c2 * sin);
      const driftZ = flake.drift * (c3 * cos - s3 * sin);
      const px = flake.x + sway + driftX, py = flake.y, pz = flake.z + driftZ;
      const size = flake.size;
      const o = i * 16;
      matrices[o] = r00 * size; matrices[o + 1] = r10 * size; matrices[o + 2] = r20 * size; matrices[o + 3] = 0;
      matrices[o + 4] = r01 * size; matrices[o + 5] = r11 * size; matrices[o + 6] = r21 * size; matrices[o + 7] = 0;
      matrices[o + 8] = r02 * size; matrices[o + 9] = r12 * size; matrices[o + 10] = r22 * size; matrices[o + 11] = 0;
      matrices[o + 12] = px; matrices[o + 13] = py; matrices[o + 14] = pz; matrices[o + 15] = 1;
    }
    const attr = this.mesh.instanceMatrix;
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count * 16);
    attr.needsUpdate = true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.texture.dispose();
    this.mesh.dispose();
  }
}

interface Rocket {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number; fuse: number;
  style: FireworkStyle;
  colorA: [number, number, number];
  colorB: [number, number, number];
  trailAt: number;
}

export interface Spark {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number; life: number;
  size: number;
  r: number; g: number; b: number;
  drag: number; gravity: number;
  twinkle: number; phase: number;
  trailColor?: [number, number, number];
  trailRate: number; trailLife: number; trailAt: number;
}

function colorTriplet(hex: number): [number, number, number] {
  const color = new THREE.Color(hex);
  return [color.r, color.g, color.b];
}

/**
 * 三维烟花秀：地面发射、带尾迹升空、空中炸开成牡丹/菊花/环形/垂柳，
 * 全部粒子带重力、阻力和渐隐，写入同一个带深度测试的实例网格。
 */
export class FireworkShow {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly texture: THREE.DataTexture;
  private readonly random = mulberry32(0x20261231);
  private readonly rockets: Rocket[] = [];
  private readonly particles: Spark[] = [];
  private readonly dragCache = new Map<number, number>();
  private readonly matrices: Float32Array;
  private readonly colors: Float32Array;
  private readonly color = new THREE.Color();
  private readonly center = new THREE.Vector2(CAPITAL_CITY.center.x, CAPITAL_CITY.center.z);
  private clock = 0;
  private nextLaunch = 0.15;
  private disposed = false;
  private qualityLow = false;
  private otherBurstDelay = 0;

  constructor() {
    this.texture = softTexture(48, 2.2);
    const material = new THREE.MeshBasicMaterial({
      map: this.texture, transparent: true, opacity: 1, depthWrite: false, depthTest: true,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, FIREWORK_MAX);
    this.mesh.name = 'NewyearFireworks';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, this.color.setRGB(1, 1, 1));
    this.matrices = this.mesh.instanceMatrix.array as Float32Array;
    this.colors = this.mesh.instanceColor!.array as Float32Array;
    // 初始先演练一小段，入场时第一眼就能看到正在绽开的烟花。
    this.warmup(2.6);
  }

  warmup(seconds: number): void {
    const step = 1 / 30;
    for (let elapsed = 0; elapsed < seconds; elapsed += step) this.simulate(step, 1);
  }

  /** 更新模拟并写出实例。lamps 是场景的夜间程度（0 白天，1 夜晚）。 */
  update(dt: number, lamps: number, reduced: boolean, camera: THREE.Camera): void {
    if (this.disposed) return;
    this.qualityLow = reduced;
    this.simulate(Math.min(0.1, Math.max(0, dt)), lamps);
    this.write(camera);
  }

  private simulate(dt: number, lamps: number): void {
    if (dt <= 0) return;
    this.clock += dt;
    this.nextLaunch -= dt;
    if (this.nextLaunch <= 0) {
      this.launch();
      const night = THREE.MathUtils.clamp(lamps, 0, 1);
      this.nextLaunch = (night > 0.35 ? 0.92 : 1.7) + this.random() * (night > 0.35 ? 0.66 : 1.0);
      this.otherBurstDelay = 0;
    }
    // 偶尔追加一发稍后升空的礼花，让夜空有疏密变化。
    if (this.otherBurstDelay > 0) {
      this.otherBurstDelay -= dt;
      if (this.otherBurstDelay <= 0) this.launch();
    } else if (this.random() < dt * 0.12 && this.clock > 4) {
      this.otherBurstDelay = 0.35 + this.random() * 0.3;
    }

    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const rocket = this.rockets[i]!;
      rocket.age += dt;
      rocket.x += rocket.vx * dt;
      rocket.y += rocket.vy * dt;
      rocket.z += rocket.vz * dt;
      rocket.vy -= ROCKET_GRAVITY * dt;
      rocket.trailAt -= dt;
      if (rocket.trailAt <= 0) {
        rocket.trailAt = 0.022;
        this.spawn({
          x: rocket.x + (this.random() - .5) * .08, y: rocket.y + (this.random() - .5) * .08, z: rocket.z + (this.random() - .5) * .08,
          vx: -rocket.vx * .08 + (this.random() - .5) * .5, vy: -rocket.vy * .08 - .3, vz: -rocket.vz * .08 + (this.random() - .5) * .5,
          age: 0, life: .28 + this.random() * .15, size: .14 + this.random() * .07,
          r: 1, g: .72, b: .3, drag: 1.5, gravity: 1.3, twinkle: 0, phase: 0, trailRate: 0, trailLife: 0, trailAt: 0,
        }, false);
      }
      if (rocket.age >= rocket.fuse) {
        this.explode(rocket);
        this.rockets.splice(i, 1);
      }
    }

    const count = this.particles.length;
    const dragDt = dt;
    const dragCache = this.dragCache;
    dragCache.clear();
    for (let i = count - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.age += dt;
      if (p.age >= p.life) {
        const last = this.particles.pop()!;
        if (i < this.particles.length) this.particles[i] = last;
        continue;
      }
      if (p.trailColor && p.age < p.life * .78) {
        p.trailAt -= dt;
        if (p.trailAt <= 0) {
          p.trailAt = 1 / p.trailRate;
          const [tr, tg, tb] = p.trailColor;
          this.spawn({
            x: p.x, y: p.y, z: p.z,
            vx: p.vx * .1 + (this.random() - .5) * .45, vy: p.vy * .12 + (this.random() - .5) * .35, vz: p.vz * .1 + (this.random() - .5) * .45,
            age: 0, life: p.trailLife * (.7 + this.random() * .5), size: p.size * .52,
            r: tr, g: tg, b: tb, drag: 2.2, gravity: 1.1, twinkle: 0, phase: 0, trailRate: 0, trailLife: 0, trailAt: 0,
          }, false);
        }
      }
      let drag = dragCache.get(p.drag);
      if (drag === undefined) {
        drag = Math.exp(-p.drag * dragDt);
        dragCache.set(p.drag, drag);
      }
      p.vx *= drag; p.vy *= drag; p.vz *= drag;
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
    // 防止旧环境切换时粒子无限积压，超出上限直接丢掉最老的余烬。
    const cap = FIREWORK_MAX;
    if (this.particles.length > cap) this.particles.splice(0, this.particles.length - cap);
  }

  private launch(): void {
    const random = this.random;
    const start = FIREWORK_LAUNCH_POINTS[Math.floor(random() * FIREWORK_LAUNCH_POINTS.length)]!;
    const styleRoll = random();
    const style: FireworkStyle = styleRoll < .34 ? 'peony' : styleRoll < .62 ? 'chrysanthemum' : styleRoll < .84 ? 'ring' : 'willow';
    const palette = PALETTES[Math.floor(random() * PALETTES.length)]!;
    // 从发射架斜向城心一侧升空，炸点仍落在主城屋顶上方 7.4–10 米的可见空域。
    let tx = (start[0] + this.center.x) / 2 + (random() * 2 - 1) * 12;
    let tz = (start[2] + this.center.y) / 2 + (random() * 2 - 1) * 11;
    tx = THREE.MathUtils.clamp(tx, this.center.x - 22, this.center.x + 22);
    tz = THREE.MathUtils.clamp(tz, this.center.y - 19, this.center.y + 19);
    const ty = 7.4 + random() * 2.6;
    const x = start[0], y = start[1], z = start[2];
    const fuse = Math.min(1.38, 0.78 + Math.hypot(tx - x, tz - z) / 55 + random() * 0.15);
    this.rockets.push({
      x, y, z,
      vx: (tx - x) / fuse, vy: (ty - y) / fuse + .5 * ROCKET_GRAVITY * fuse, vz: (tz - z) / fuse,
      age: 0, fuse, style,
      colorA: colorTriplet(palette[0]), colorB: colorTriplet(palette[1]), trailAt: 0,
    });
  }

  private explode(rocket: Rocket): void {
    const { x, y, z, style, colorA, colorB } = rocket;
    const random = this.random;
    const ratio = this.qualityLow ? FIREWORK_LOW_RATIO : 1;
    const sphereDirection = () => {
      const u = random() * 2 - 1, theta = random() * TAU, r = Math.sqrt(Math.max(0, 1 - u * u));
      return [r * Math.cos(theta), u, r * Math.sin(theta)] as const;
    };
    if (style === 'peony' || style === 'chrysanthemum') {
      const main = (style === 'peony' ? 88 : 60) * ratio;
      const n = Math.max(24, Math.round(main));
      for (let i = 0; i < n; i++) {
        const dir = sphereDirection();
        const inner = i % 4 === 0;
        const speed = (style === 'peony' ? 4.8 : 4.5) + random() * 1.25 + (inner ? -1.1 : 0);
        const size = (inner ? .46 : .36 + random() * .14) * (style === 'peony' ? 1 : .86);
        const maxLife = style === 'peony' ? 1.65 + random() * .45 : 2.05 + random() * .5;
        this.spawn({
          x, y, z, vx: dir[0] * speed, vy: dir[1] * speed, vz: dir[2] * speed,
          age: 0, life: maxLife, size,
          r: (inner ? colorB : colorA)[0], g: (inner ? colorB : colorA)[1], b: (inner ? colorB : colorA)[2],
          drag: style === 'peony' ? 1.42 : 1.18, gravity: style === 'peony' ? 2.3 : 2.7,
          twinkle: random() < .22 ? 1 : 0, phase: random() * TAU,
          trailColor: style === 'chrysanthemum' ? colorB : undefined,
          trailRate: style === 'chrysanthemum' ? 8 : 0, trailLife: .42, trailAt: random() * .06,
        }, true);
      }
      // 中心亮核
      for (let i = 0; i < 8; i++) {
        const dir = sphereDirection(); const speed = .8 + random() * .8;
        this.spawn({
          x, y, z, vx: dir[0] * speed, vy: dir[1] * speed, vz: dir[2] * speed,
          age: 0, life: .5 + random() * .25, size: .62, r: 1, g: .92, b: .7,
          drag: 2.2, gravity: .8, twinkle: 0, phase: 0, trailRate: 0, trailLife: 0, trailAt: 0,
        }, true);
      }
    } else if (style === 'ring') {
      const ringCount = Math.max(28, Math.round(54 * ratio));
      // 随机倾斜的圆环
      const tilt = random() * Math.PI * .8 - .4, spin = random() * TAU;
      const nx = Math.cos(spin) * Math.cos(tilt), ny = Math.sin(tilt), nz = Math.sin(spin) * Math.cos(tilt);
      const ux = -Math.sin(spin), uy = 0, uz = Math.cos(spin);
      const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
      for (let i = 0; i < ringCount; i++) {
        const a = i / ringCount * TAU, speed = 4.9 + random() * .4;
        const dx = Math.cos(a) * ux + Math.sin(a) * vx, dy = Math.cos(a) * uy + Math.sin(a) * vy, dz = Math.cos(a) * uz + Math.sin(a) * vz;
        this.spawn({
          x, y, z, vx: dx * speed, vy: dy * speed, vz: dz * speed,
          age: 0, life: 1.75 + random() * .28, size: .38 + random() * .07,
          r: i % 5 === 0 ? colorB[0] : colorA[0], g: i % 5 === 0 ? colorB[1] : colorA[1], b: i % 5 === 0 ? colorB[2] : colorA[2],
          drag: 1.3, gravity: 2.1, twinkle: random() < .15 ? 1 : 0, phase: random() * TAU,
          trailRate: 0, trailLife: 0, trailAt: 0,
        }, true);
      }
      for (let i = 0; i < Math.round(24 * ratio); i++) {
        const dir = sphereDirection(), speed = 1.5 + random() * 1.5;
        this.spawn({
          x, y, z, vx: dir[0] * speed, vy: dir[1] * speed, vz: dir[2] * speed,
          age: 0, life: 1.15 + random() * .35, size: .42,
          r: colorB[0], g: colorB[1], b: colorB[2], drag: 1.8, gravity: 1.8,
          twinkle: 1, phase: random() * TAU, trailRate: 0, trailLife: 0, trailAt: 0,
        }, true);
      }
    } else {
      // 垂柳：金色长尾向下垂落
      const n = Math.max(18, Math.round(44 * ratio));
      for (let i = 0; i < n; i++) {
        const dir = sphereDirection();
        const speed = 3.1 + random() * 1.3;
        this.spawn({
          x, y, z, vx: dir[0] * speed, vy: dir[1] * speed + .7, vz: dir[2] * speed,
          age: 0, life: 2.4 + random() * .7, size: .3 + random() * .08,
          r: colorA[0], g: colorA[1], b: colorA[2], drag: 1.42, gravity: 3.5,
          twinkle: random() < .2 ? 1 : 0, phase: random() * TAU,
          trailColor: colorB, trailRate: 7, trailLife: .68, trailAt: random() * .08,
        }, true);
      }
    }
  }

  private spawn(spark: Spark, burst = false): void {
    if (this.particles.length >= FIREWORK_MAX) {
      if (!burst) return;
      // 礼花粒子优先于余烬，挤掉最老的粒子。
      this.particles.splice(0, Math.min(8, this.particles.length));
    }
    this.particles.push(spark);
  }

  private write(camera: THREE.Camera): void {
    const capacity = this.qualityLow ? FIREWORK_LOW_CAPACITY : FIREWORK_MAX;
    const count = Math.min(this.particles.length, capacity, FIREWORK_MAX);
    if (this.mesh.count !== count) this.mesh.count = count;
    const q = camera.quaternion, x = q.x, y = q.y, z = q.z, w = q.w;
    const r00 = 1 - 2 * (y * y + z * z), r01 = 2 * (x * y - z * w), r02 = 2 * (x * z + y * w);
    const r10 = 2 * (x * y + z * w), r11 = 1 - 2 * (x * x + z * z), r12 = 2 * (y * z - x * w);
    const r20 = 2 * (x * z - y * w), r21 = 2 * (y * z + x * w), r22 = 1 - 2 * (x * x + y * y);
    const matrices = this.matrices, colors = this.colors;
    for (let i = 0; i < count; i++) {
      const p = this.particles[i]!;
      const t = Math.min(1, p.age / p.life);
      const fadeIn = Math.min(1, p.age / 0.06);
      const fade = fadeIn * Math.pow(1 - t, 1.35);
      let bright = fade * 1.38;
      if (p.twinkle) bright *= .58 + .42 * (0.5 + 0.5 * Math.sin(p.age * 58 + p.phase));
      const size = bright <= 0.004 ? 0.0001 : p.size * (1 + .22 * (1 - t));
      const o = i * 16;
      matrices[o] = r00 * size; matrices[o + 1] = r10 * size; matrices[o + 2] = r20 * size; matrices[o + 3] = 0;
      matrices[o + 4] = r01 * size; matrices[o + 5] = r11 * size; matrices[o + 6] = r21 * size; matrices[o + 7] = 0;
      matrices[o + 8] = r02 * size; matrices[o + 9] = r12 * size; matrices[o + 10] = r22 * size; matrices[o + 11] = 0;
      matrices[o + 12] = p.x; matrices[o + 13] = p.y; matrices[o + 14] = p.z; matrices[o + 15] = 1;
      const c = i * 3;
      colors[c] = p.r * bright; colors[c + 1] = p.g * bright; colors[c + 2] = p.b * bright;
    }
    const matricesAttr = this.mesh.instanceMatrix;
    matricesAttr.clearUpdateRanges();
    matricesAttr.addUpdateRange(0, count * 16);
    matricesAttr.needsUpdate = true;
    if (this.mesh.instanceColor) {
      const colorsAttr = this.mesh.instanceColor;
      colorsAttr.clearUpdateRanges();
      colorsAttr.addUpdateRange(0, count * 3);
      colorsAttr.needsUpdate = true;
    }
  }

  /** 可见粒子的世界坐标，用于单测确认烟花确实位于世界中。 */
  get activeParticles(): readonly Readonly<Spark>[] { return this.particles; }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.texture.dispose();
    this.mesh.dispose();
    this.particles.length = 0;
    this.rockets.length = 0;
  }
}


interface SkyLantern {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number; life: number;
  phase: number; size: number;
  active: boolean;
}

const KONGMING_SPOTS: readonly (readonly [number, number])[] = [
  [339.5, 350.2], [386.5, 346.8], [334.2, 358.2], [371.0, 372.0],
  [362.0, 361.0], [352.0, 387.2], [376.0, 351.8], [341.2, 364.4],
];

/** 主城上空缓慢升空的孔明灯。实例网格使用装饰包里的孔明灯网格与暖光纸材质。 */
export class KongmingLanterns {
  readonly mesh: THREE.InstancedMesh;
  private readonly lanterns: SkyLantern[] = [];
  private readonly random = mulberry32(0x20271231);
  private readonly quaternion = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly matrices: Float32Array;
  private nextSpawn = 2.4;
  private disposed = false;
  private readonly maxActive = 18;
  private readonly maxLow = 8;

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material) {
    this.mesh = new THREE.InstancedMesh(geometry, material, this.maxActive);
    this.mesh.name = 'NewyearKongmingLanterns';
    this.mesh.matrixAutoUpdate = false;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
    this.matrices = this.mesh.instanceMatrix.array as Float32Array;
    for (let i = 0; i < 9; i++) {
      const [spotX, spotZ] = KONGMING_SPOTS[i % KONGMING_SPOTS.length]!;
      this.launch(spotX + (this.random() - .5) * 4, 4.2 + this.random() * 6.2, spotZ + (this.random() - .5) * 4, this.random() * 10);
    }
  }

  private launch(x: number, y: number, z: number, age = 0): boolean {
    let lantern = this.lanterns.find(entry => !entry.active);
    if (!lantern) {
      if (this.lanterns.length >= this.maxActive) return false;
      lantern = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0, phase: 0, size: 1, active: false };
      this.lanterns.push(lantern);
    }
    const random = this.random;
    lantern.x = x; lantern.y = y; lantern.z = z;
    lantern.vx = (random() - .5) * .32;
    lantern.vz = (random() - .5) * .28;
    lantern.vy = .42 + random() * .22;
    lantern.age = age;
    lantern.life = 19 + random() * 7;
    lantern.phase = random() * TAU;
    lantern.size = .82 + random() * .24;
    lantern.active = true;
    return true;
  }

  /** 点击祈福牌时从祈福墙升起一盏新的孔明灯；满额时回收最旧的一盏。 */
  releaseAt(x: number, y: number, z: number): boolean {
    if (this.launch(x, y, z, 0)) return true;
    const oldest = this.lanterns.reduce((best, entry) => entry.age > best.age ? entry : best, this.lanterns[0]!);
    oldest.active = false;
    return this.launch(x, y, z, 0);
  }

  update(time: number, dt: number, reduced: boolean): void {
    if (this.disposed) return;
    const step = Math.min(0.1, Math.max(0, dt));
    const max = reduced ? this.maxLow : this.maxActive;
    this.nextSpawn -= step;
    if (step > 0 && this.nextSpawn <= 0) {
      this.nextSpawn = (reduced ? 7 : 3.8) + this.random() * 3.2;
      const [spotX, spotZ] = KONGMING_SPOTS[Math.floor(this.random() * KONGMING_SPOTS.length)]!;
      this.launch(spotX + (this.random() - .5) * 3, 2.2 + this.random() * 1.4, spotZ + (this.random() - .5) * 3);
    }
    let count = 0;
    for (const lantern of this.lanterns) {
      if (!lantern.active) continue;
      lantern.age += step;
      if (lantern.age >= lantern.life || lantern.y > 15.6) { lantern.active = false; continue; }
      const sway = Math.sin(time * .45 + lantern.phase);
      lantern.x += (lantern.vx + sway * .12) * step;
      lantern.z += (lantern.vz + Math.cos(time * .38 + lantern.phase * .7) * .1) * step;
      lantern.y += (lantern.vy + Math.sin(time * 1.1 + lantern.phase) * .03) * step;
      if (lantern.x < 326) lantern.vx = Math.abs(lantern.vx);
      if (lantern.x > 398) lantern.vx = -Math.abs(lantern.vx);
      if (lantern.z < 338) lantern.vz = Math.abs(lantern.vz);
      if (lantern.z > 390) lantern.vz = -Math.abs(lantern.vz);
      if (count >= max) continue;
      const fadeIn = Math.min(1, lantern.age / .9);
      const fadeOut = Math.min(1, (lantern.life - lantern.age) / 2.4);
      const altitudeFade = Math.min(1, (15.6 - lantern.y) / 1.4);
      const scale = lantern.size * Math.max(0, Math.min(fadeIn, fadeOut, altitudeFade));
      this.euler.set(Math.sin(time * .5 + lantern.phase) * .08, lantern.phase + time * .16, Math.cos(time * .43 + lantern.phase) * .08, 'YXZ');
      const q = this.quaternion.setFromEuler(this.euler), x = q.x, y = q.y, z = q.z, w = q.w;
      const x2 = x + x, y2 = y + y, z2 = z + z;
      const xx = x * x2, xy = x * y2, xz = x * z2;
      const yy = y * y2, yz = y * z2, zz = z * z2;
      const wx = w * x2, wy = w * y2, wz = w * z2;
      const o = count++ * 16, m = this.matrices;
      m[o] = (1 - (yy + zz)) * scale; m[o + 1] = (xy + wz) * scale; m[o + 2] = (xz - wy) * scale; m[o + 3] = 0;
      m[o + 4] = (xy - wz) * scale; m[o + 5] = (1 - (xx + zz)) * scale; m[o + 6] = (yz + wx) * scale; m[o + 7] = 0;
      m[o + 8] = (xz + wy) * scale; m[o + 9] = (yz - wx) * scale; m[o + 10] = (1 - (xx + yy)) * scale; m[o + 11] = 0;
      m[o + 12] = lantern.x; m[o + 13] = lantern.y + Math.sin(time * .9 + lantern.phase) * .12; m[o + 14] = lantern.z; m[o + 15] = 1;
    }
    this.mesh.count = count;
    const attr = this.mesh.instanceMatrix;
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count * 16);
    attr.needsUpdate = true;
  }

  get activeCount(): number { return this.lanterns.filter(entry => entry.active).length; }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
    this.lanterns.length = 0;
  }
}
