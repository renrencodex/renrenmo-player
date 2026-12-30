import * as THREE from 'three';
import { RETURN_SCROLL_CAST_MS } from '@mmo/shared';
import type { Faction } from '@mmo/shared';

export type ReturnFxPhase = 'depart' | 'arrive';

/**
 * 两座村庄的回城特效配色。主色保持紫/蓝区分，暖金只做纹饰描边，贴近村庄灯火与界面金边。
 * - 石溪村（紫）：星芒与符文；
 * - 晨渡村（蓝）：水波与潮纹。
 */
export const RETURN_FX_LOOK: Record<Faction, { primary: number; deep: number; core: number; gold: number }> = {
  stonewatch: { primary: 0x965fe2, deep: 0x371c69, core: 0xf1e6ff, gold: 0xd8ad55 },
  tidebound: { primary: 0x4fa9d2, deep: 0x124366, core: 0xe3f6ff, gold: 0xd8ad55 },
};

/** 离场是原地 3 秒引导，到达是短暂的绽放。 */
export const RETURN_FX_DURATION: Record<ReturnFxPhase, number> = { depart: RETURN_SCROLL_CAST_MS / 1000, arrive: 1.7 };

const CIRCLE_FRAG = `
  uniform float uT;
  uniform float uVariant;
  uniform float uPhase;
  uniform vec3 uA;
  uniform vec3 uB;
  uniform vec3 uC;
  uniform vec3 uGold;
  varying vec2 vUv;
  float ring(float x, float at, float w) { return smoothstep(w, 0.0, abs(x - at)); }
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float ang = atan(p.y, p.x);
    float appear = smoothstep(0.0, 0.08, uT);
    float fade = 1.0 - smoothstep(0.86, 1.0, uT);
    float tt = uT * (1.0 + uPhase * 1.8);
    // 到达时从中心向外铺开，离开时向中心收束。
    float grow = mix(smoothstep(0.0, 0.45, uT), 1.0 - 0.55 * smoothstep(0.0, 0.9, uT), uPhase);
    float rr = r / max(0.2, mix(0.54, 1.03, grow));
    if (rr > 1.0) discard;
    // 古老符文阵：暖金外沿、十二向刻度、缓慢转动的八芒星纹。
    float a1 = ang + tt * 0.55;
    float star = ring(rr, 0.22 + 0.52 * pow(abs(cos(a1 * 4.0)), 1.7), 0.028);
    float star2 = ring(rr, 0.22 + 0.38 * pow(abs(cos((a1 + 0.3927) * 4.0)), 1.7), 0.020) * 0.75;
    float gaps = smoothstep(0.12, 0.32, abs(sin(ang * 3.0 + tt * 0.25)));
    float rim = (ring(rr, 0.90, 0.028) + ring(rr, 0.845, 0.012) * 0.8) * mix(0.45, 1.0, gaps);
    float rim2 = ring(rr, 0.66, 0.018) * 0.8;
    float ticks = step(0.88, abs(cos(ang * 12.0 + tt * 0.3))) * ring(rr, 0.75, 0.055) * 0.85;
    float nodes = step(0.988, abs(cos((ang + tt * 0.25) * 4.0))) * ring(rr, 0.75, 0.036);
    float glow = exp(-rr * rr * 5.5) * 0.6;
    float detail = star + star2 + rim2 + ticks * 0.8 + nodes * 0.95;
    float gold = rim + nodes * 0.95 + ticks * 0.28;
    vec3 col = mix(uB, uA, clamp(detail * 0.9 + glow * 0.5, 0.0, 1.0));
    col = mix(col, uGold, clamp(gold, 0.0, 1.0) * 0.8);
    col = mix(col, uC, clamp(glow * 0.35 + detail * detail * 0.2, 0.0, 1.0));
    float alpha = clamp(glow * 0.5 + detail, 0.0, 1.0) * appear * fade;
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }`;

const BEAM_VERT = `
  varying vec2 vUv;
  varying float vH;
  void main() {
    vUv = uv;
    vH = position.y / 5.4;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const BEAM_FRAG = `
  uniform float uT;
  uniform float uPhase;
  uniform float uVariant;
  uniform vec3 uA;
  uniform vec3 uB;
  uniform vec3 uC;
  uniform vec3 uGold;
  varying vec2 vUv;
  varying float vH;
  void main() {
    float appear = smoothstep(0.0, 0.12, uT);
    float vanish = 1.0 - smoothstep(mix(0.55, 0.86, uPhase), 1.0, uT);
    float tt = uT * (1.0 + uPhase * 1.8);
    float h = clamp(vH, 0.0, 1.0);
    // 柔和光柱：细竖纹与若隐若现的金边。
    float sw1 = sin(vUv.x * 31.415926 + h * 8.0 - tt * 6.0) * 0.5 + 0.5;
    float sw2 = sin(-vUv.x * 31.415926 + h * 8.0 - tt * 6.0) * 0.5 + 0.5;
    float edge = mix(0.6, 1.0, sin(vUv.x * 3.1415926) * 0.5 + 0.5);
    float streak = (pow(max(sw1, sw2), 3.5) * 0.8 + 0.22) * edge;
    float vertical = pow(1.0 - h, 1.5) * (1.0 - smoothstep(0.62, 1.0, h)) + 0.08 * (1.0 - h);
    float alpha = appear * vanish * vertical * streak * 0.88;
    vec3 col = mix(uB, uA, clamp(streak, 0.0, 1.0));
    col = mix(col, uGold, 0.35 * smoothstep(0.5, 1.0, streak));
    col = mix(col, uC, smoothstep(0.72, 1.0, streak) * 0.3);
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }`;

const POINT_VERT = `
  uniform float uT;
  uniform float uVariant;
  uniform float uPhase;
  varying float vFade;
  varying float vTone;
  void main() {
    vec3 seed = position;
    float p = clamp((uT - seed.x * 0.12) * 1.35, 0.0, 1.0);
    float fade = sin(p * 3.14159);
    float r = mix(mix(0.15, 1.45, p), mix(1.45, 0.12, p), uPhase);
    float turns = mix(2.6, 0.5, uVariant) * mix(1.0, -1.0, uPhase);
    float ang = seed.x * 6.2831853 + p * turns;
    float top = 0.9 + seed.z * 2.6;
    float height = mix(0.06 + top * p, 0.06 + top * (1.0 - p), uPhase);
    float wobble = sin(p * 12.0 + seed.x * 20.0) * 0.16 * step(0.5, uVariant);
    vec3 local = vec3(cos(ang) * (r + wobble), height, sin(ang) * (r + wobble));
    vec4 mv = modelViewMatrix * vec4(local, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(230.0 * (0.5 + seed.y) * mix(1.0, 0.75, uPhase) / max(1.0, -mv.z), 1.0, 26.0);
    vFade = fade;
    vTone = seed.z;
  }`;

const POINT_FRAG = `
  uniform vec3 uA;
  uniform vec3 uB;
  uniform vec3 uC;
  uniform vec3 uGold;
  varying float vFade;
  varying float vTone;
  void main() {
    // 符文暖光：柔和圆粒，金与紫/蓝交错。
    vec2 q = gl_PointCoord - vec2(0.5);
    float d = length(q);
    float core = pow(max(0.0, 1.0 - d * 2.0), 2.2);
    vec3 col = mix(uGold, mix(uA, uC, core * 0.5), step(0.68, vTone) * 0.65);
    gl_FragColor = vec4(col, core * vFade);
    #include <colorspace_fragment>
  }`;

interface Slot {
  root: THREE.Group;
  circle: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  beam: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  materials: THREE.ShaderMaterial[];
  geometries: (THREE.BufferGeometry | undefined)[];
  age: number;
  duration: number;
  active: boolean;
  phase: ReturnFxPhase;
  /** 释放者实体编号，用于引导被打断时只停掉本人的法阵。 */
  ownerId: number;
}

const POINTS_FULL = 44;
const POINTS_REDUCED = 16;
const BEAM_WIDTH = 0.78;

/** 回城卷传送法阵（古朴符文阵）：按村庄分紫/蓝，按阶段分 3 秒引导与到达绽放。 */
export class ReturnScrollFx {
  private readonly root = new THREE.Group();
  private readonly slots: Slot[] = [];
  private reduced = false;

  constructor(scene: THREE.Scene) {
    scene.add(this.root);
    for (let i = 0; i < 6; i++) this.slots.push(this.createSlot());
  }

  private createSlot(): Slot {
    const tint = (hex: number) => new THREE.Color(hex);
    const uniforms = () => ({
      uT: { value: 0 }, uPhase: { value: 0 }, uVariant: { value: 0 },
      uA: { value: tint(RETURN_FX_LOOK.stonewatch.primary) },
      uB: { value: tint(RETURN_FX_LOOK.stonewatch.deep) },
      uC: { value: tint(RETURN_FX_LOOK.stonewatch.core) },
      uGold: { value: tint(RETURN_FX_LOOK.stonewatch.gold) },
    });
    const circleGeo = new THREE.PlaneGeometry(7.0, 7.0).rotateX(-Math.PI / 2);
    const circleMat = new THREE.ShaderMaterial({
      uniforms: uniforms(), transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: CIRCLE_FRAG,
    });
    const circle = new THREE.Mesh(circleGeo, circleMat);
    circle.position.y = 0.06;

    const beamGeo = new THREE.CylinderGeometry(0.62, 1.15, 5.4, 26, 8, true).translate(0, 2.7, 0);
    const beamMat = new THREE.ShaderMaterial({
      uniforms: uniforms(), transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide,
      vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);

    const seeds = new Float32Array(POINTS_FULL * 3);
    for (let i = 0; i < POINTS_FULL; i++) {
      // 黄金角分布 + 固定半径/高度变化，避免每次使用都重算随机序列。
      seeds[i * 3] = ((i * 0.61803398875) % 1 + 1) % 1;
      seeds[i * 3 + 1] = (i * 0.37) % 1;
      seeds[i * 3 + 2] = ((i * 0.731) % 1);
    }
    const pointsGeo = new THREE.BufferGeometry();
    pointsGeo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    const pointsMat = new THREE.ShaderMaterial({
      uniforms: uniforms(),
      transparent: true, depthWrite: false, blending: THREE.NormalBlending,
      vertexShader: POINT_VERT, fragmentShader: POINT_FRAG,
    });
    const points = new THREE.Points(pointsGeo, pointsMat);
    points.frustumCulled = false;
    circle.frustumCulled = false;
    beam.frustumCulled = false;

    const root = new THREE.Group();
    root.add(circle, beam, points);
    root.visible = false;
    this.root.add(root);
    return { root, circle, beam, points, materials: [circleMat, beamMat, pointsMat],
      geometries: [circleGeo, beamGeo], age: 0, duration: 1, active: false, phase: 'arrive', ownerId: 0 };
  }

  /** 在 (x, z) 播放一次法阵。village 决定紫色/蓝色，phase 决定 3 秒引导或到达绽放。 */
  spawn(at: { x: number; z: number }, village: Faction, phase: ReturnFxPhase, reduced = this.reduced, ownerId = 0): void {
    const slot = this.slots.find(s => !s.active) ?? this.slots.reduce((a, b) => (a.age >= b.age ? a : b));
    slot.active = true;
    slot.age = 0;
    slot.phase = phase;
    slot.ownerId = ownerId;
    slot.duration = RETURN_FX_DURATION[phase];
    slot.root.position.set(at.x, 0, at.z);
    slot.root.visible = true;
    const look = RETURN_FX_LOOK[village];
    const variant = village === 'stonewatch' ? 0 : 1;
    for (const material of slot.materials) {
      const u = material.uniforms;
      u.uT.value = 0;
      u.uPhase.value = phase === 'depart' ? 1 : 0;
      u.uVariant.value = variant;
      if (u.uA) u.uA.value.setHex(look.primary);
      if (u.uB) u.uB.value.setHex(look.deep);
      if (u.uC) u.uC.value.setHex(look.core);
      if (u.uGold) u.uGold.value.setHex(look.gold);
    }
    slot.beam.scale.set(BEAM_WIDTH, 0.35, BEAM_WIDTH);
    slot.points.geometry.setDrawRange(0, reduced ? POINTS_REDUCED : POINTS_FULL);
  }

  /** 引导被打断：立刻停掉该玩家正在播放的离场法阵。 */
  cancel(ownerId: number): boolean {
    let stopped = false;
    for (const slot of this.slots) {
      if (!slot.active || slot.phase !== 'depart' || slot.ownerId !== ownerId) continue;
      slot.active = false;
      slot.root.visible = false;
      stopped = true;
    }
    return stopped;
  }

  private apply(slot: Slot, t: number, reduced: boolean): void {
    for (const material of slot.materials) material.uniforms.uT.value = t;
    // 光柱从地面升起，引导和到达都先立起再随法阵淡出。
    slot.beam.scale.y = 0.35 + 0.65 * Math.min(1, t / (slot.phase === 'arrive' ? 0.22 : 0.35));
    slot.points.geometry.setDrawRange(0, reduced ? POINTS_REDUCED : POINTS_FULL);
  }

  update(dt: number, reduced = false): void {
    this.reduced = reduced;
    if (!(dt > 0)) return;
    for (const slot of this.slots) {
      if (!slot.active) continue;
      slot.age += dt;
      const t = Math.min(1, slot.age / slot.duration);
      this.apply(slot, t, reduced);
      if (t >= 1) {
        slot.active = false;
        slot.root.visible = false;
      }
    }
  }

  get activeCount(): number {
    return this.slots.filter(slot => slot.active).length;
  }

  dispose(): void {
    for (const slot of this.slots) {
      for (const material of slot.materials) material.dispose();
      for (const geometry of slot.geometries) geometry?.dispose();
      slot.points.geometry.dispose();
    }
    this.root.removeFromParent();
  }
}