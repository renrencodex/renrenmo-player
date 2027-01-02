import * as THREE from 'three';
import {
  CAPITAL_CITY, SPRING_ARENA, SPRING_LANTERNS, SPRING_NIAN, SPRING_PILLARS, SPRING_RED_PACKET_LANTERNS,
  SPRING_RIDDLE_STANDS, SPRING_SHOP, springBeijingDate, springBlessSpotFor,
  springDailyRiddles, springFestivalAt, springParadePosition,
  type GameMap, type Point, type QuestSnapshot, type SpringEventView, type SpringFxMessage,
  type SpringLeaderboardEntry, type SpringOp, type SpringSelfView,
} from '@mmo/shared';

const PICK_BASE = -11000;
const PICK_DISTANCE = 70;

interface Pickable {
  id: number;
  kind: 'riddleBoard' | 'riddleLantern' | 'bless' | 'redPacket' | 'arenaLantern';
  index: number;
  board?: number;
  point: THREE.Vector3;
  mesh?: THREE.Object3D;
}

interface WickMesh {
  mesh: THREE.Mesh;
  used: boolean;
}

interface FxVisual {
  group: THREE.Group;
  until: number;
  fadeFrom: number;
  material?: THREE.MeshBasicMaterial;
  material2?: THREE.MeshBasicMaterial;
  opacity1?: number;
  opacity2?: number;
  pulse?: boolean;
  followNian?: boolean;
}

interface Burst {
  points: THREE.Points;
  velocities: Float32Array;
  start: number;
  duration: number;
  material: THREE.PointsMaterial;
  gravity: number;
}

interface MarkerMesh {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
}

/** 判断标准主城地图是否启用春节活动场景物件。 */
export function springFestivalSceneEnabled(map: GameMap): boolean {
  return map.obstacles.some((obstacle) => obstacle.kind === 'wall' && obstacle.cityWall);
}

function disposeTree(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.geometry.dispose();
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) material.dispose();
    }
    if (node instanceof THREE.Points) {
      node.geometry.dispose();
      (node.material as THREE.Material).dispose();
    }
  });
  root.removeFromParent();
}

/** 春节活动在主城与迎炬门外场景里的可点击物件与动态表现。 */
export class SpringFestivalScene {
  readonly group = new THREE.Group();
  private readonly city = new THREE.Group();
  private readonly arena = new THREE.Group();
  private readonly riddleBoardMeshes: THREE.Mesh[] = [];
  private readonly riddleAnswerMeshes: THREE.Mesh[] = [];
  private readonly riddleAnswerMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly redPacketMeshes: THREE.Mesh[] = [];
  private readonly redPacketMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly arenaLanternMeshes: THREE.Mesh[] = [];
  private readonly arenaLanternMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly wickMeshes: WickMesh[] = [];
  private readonly bagMarkers: MarkerMesh[] = [];
  private readonly suMarkers: MarkerMesh[] = [];
  private readonly pickables: Pickable[] = [];
  private readonly fxVisuals: FxVisual[] = [];
  private readonly bursts: Burst[] = [];
  private blessMesh!: THREE.Mesh;
  private blessMaterial!: THREE.MeshStandardMaterial;
  private lion!: THREE.Group;
  private truceRing!: THREE.Mesh;
  private truceFill!: THREE.Mesh;
  private localWick!: THREE.Mesh;
  private leaderboardCanvas!: HTMLCanvasElement;
  private leaderboardTexture?: THREE.CanvasTexture;
  private readonly projectPoint = new THREE.Vector3();
  private active = false;
  private checkAt = 0;
  private lastDay = '';
  private disposed = false;
  private event: SpringEventView | null = null;
  private leaderboard: SpringLeaderboardEntry[] = [];
  onAction: (op: SpringOp, a?: number, b?: number) => void = () => {};
  onNotice: (text: string) => void = () => {};

  constructor(scene: THREE.Scene) {
    this.group.name = 'SpringFestivalScene';
    this.city.name = 'SpringCity';
    this.arena.name = 'SpringArena';
    this.group.add(this.city, this.arena);
    scene.add(this.group);
    this.buildCity();
    this.buildArena();
    this.syncWindow(Date.now());
  }

  private lantern(color: number, scale = 1, emissive = 0.45): { mesh: THREE.Mesh; material: THREE.MeshStandardMaterial } {
    const material = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: emissive, roughness: 0.55, metalness: 0.08,
    });
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.34 * scale, 14, 10), material);
    body.scale.y = 1.15;
    const capMat = new THREE.MeshStandardMaterial({ color: 0xdcb35d, roughness: 0.35, metalness: 0.7 });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * scale, 0.16 * scale, 0.1 * scale, 10), capMat);
    top.position.y = 0.4 * scale;
    const bottom = top.clone();
    bottom.position.y = -0.4 * scale;
    const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * scale, 0.015 * scale, 0.32 * scale, 6),
      new THREE.MeshStandardMaterial({ color: 0xd8a340, roughness: 0.6 }));
    tassel.position.y = -0.62 * scale;
    group.add(body, top, bottom, tassel);
    group.position.y = 1.6 * scale;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), material);
    mesh.visible = false;
    group.add(mesh);
    return { mesh: group as unknown as THREE.Mesh, material };
  }

  private labelSprite(text: string, color = '#fff3c4'): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 64; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(20,15,12,.72)';
      ctx.beginPath(); ctx.arc(32, 32, 29, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = color;
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, 32, 35);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
    sprite.scale.set(0.9, 0.9, 1);
    return sprite;
  }

  private buildCity(): void {
    const wood = new THREE.MeshStandardMaterial({ color: 0x5b3a22, roughness: 0.8 });
    const paper = new THREE.MeshStandardMaterial({ color: 0xf1e3c0, roughness: 0.8 });
    const answerColors = [0xd94b3d, 0xe7b94c, 0x4fa9a3];
    const labels = ['A', 'B', 'C'];
    SPRING_RIDDLE_STANDS.forEach((stand, board) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.1, 8), wood);
      post.position.set(stand.x, 1.05, stand.z);
      const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.9, 0.14), paper);
      boardMesh.position.set(stand.x, 2.25, stand.z);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.05, 0.08), wood);
      frame.position.set(stand.x, 2.25, stand.z - 0.04);
      this.city.add(post, frame, boardMesh);
      this.riddleBoardMeshes.push(boardMesh);
      this.pickables.push({ id: PICK_BASE - this.pickables.length, kind: 'riddleBoard', index: board, board, point: new THREE.Vector3(stand.x, 2.25, stand.z) });
      stand.lanterns.forEach(([lx, lz], choice) => {
        const built = this.lantern(answerColors[choice]!, 0.72, 0.5);
        built.mesh.position.set(lx, 0, lz);
        built.material.emissive.setHex(answerColors[choice]!);
        this.city.add(built.mesh);
        const label = this.labelSprite(labels[choice]!);
        label.position.set(lx, 2.55, lz);
        this.city.add(label);
        this.riddleAnswerMeshes.push(built.mesh);
        this.riddleAnswerMaterials.push(built.material);
        this.pickables.push({
          id: PICK_BASE - this.pickables.length, kind: 'riddleLantern', index: choice, board,
          point: new THREE.Vector3(lx, 1.6, lz), mesh: built.mesh,
        });
      });
    });
    // 每日福灯（位置随日期更新）。
    const bless = this.lantern(0xffd36a, 1.1, 0.85);
    this.blessMesh = bless.mesh;
    this.blessMaterial = bless.material;
    this.city.add(this.blessMesh);
    this.pickables.push({ id: PICK_BASE - this.pickables.length, kind: 'bless', index: 0, point: new THREE.Vector3() });
    // 红包灯笼。
    SPRING_RED_PACKET_LANTERNS.forEach((lantern) => {
      const built = this.lantern(0xd63a30, 0.95, 0.45);
      built.mesh.position.set(lantern.x, 0, lantern.z);
      this.city.add(built.mesh);
      this.redPacketMeshes.push(built.mesh);
      this.redPacketMaterials.push(built.material);
      this.pickables.push({
        id: PICK_BASE - this.pickables.length, kind: 'redPacket', index: lantern.index,
        point: new THREE.Vector3(lantern.x, 1.7, lantern.z), mesh: built.mesh,
      });
    });
    // 舞狮巡游：红色狮身、金色狮头与鬃毛。
    this.lion = new THREE.Group();
    const red = new THREE.MeshStandardMaterial({ color: 0xc7382c, roughness: 0.55 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xf0c05a, roughness: 0.32, metalness: 0.55 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x22130e, roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), red);
    body.scale.set(1.0, 0.9, 1.45); body.position.y = 1.15;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 10), gold);
    head.position.set(0, 1.62, 0.72);
    const mane = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.13, 8, 16), gold);
    mane.position.set(0, 1.6, 0.42); mane.rotation.x = 0.4;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), dark);
    eyeL.position.set(-0.2, 1.72, 1.14);
    const eyeR = eyeL.clone(); eyeR.position.x = 0.2;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6, 8), gold);
    tail.position.set(0, 1.45, -1.02); tail.rotation.x = -0.7;
    this.lion.add(body, head, mane, eyeL, eyeR, tail);
    this.lion.visible = false;
    this.city.add(this.lion);
    // 初火台驱年榜木牌，由 setLeaderboard 更新贴图。
    this.leaderboardCanvas = document.createElement('canvas');
    this.leaderboardCanvas.width = 512;
    this.leaderboardCanvas.height = 288;
    this.leaderboardTexture = new THREE.CanvasTexture(this.leaderboardCanvas);
    this.leaderboardTexture.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 1.45),
      new THREE.MeshBasicMaterial({ map: this.leaderboardTexture, transparent: false, side: THREE.DoubleSide }),
    );
    board.position.set(365.6, 2.35, 360.4);
    board.rotation.y = -Math.PI * 0.25;
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.4, 8), wood);
    postL.position.set(365.0, 1.2, 360.9);
    const postR = postL.clone();
    postR.position.set(366.2, 1.2, 359.8);
    this.city.add(postL, postR, board);
    this.drawLeaderboard();
  }

  private buildArena(): void {
    const stone = new THREE.MeshStandardMaterial({ color: 0x6e6558, roughness: 0.8 });
    SPRING_PILLARS.forEach((pillar) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 3.4, 10), stone);
      post.position.set(pillar.x, 1.7, pillar.z);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.09, 8, 18), new THREE.MeshStandardMaterial({ color: 0xd0a145, metalness: 0.7, roughness: 0.3 }));
      band.position.set(pillar.x, 2.6, pillar.z); band.rotation.x = Math.PI / 2;
      this.arena.add(post, band);
    });
    SPRING_LANTERNS.forEach((lantern) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 2.5, 8), stone);
      post.position.set(lantern.x, 1.25, lantern.z);
      this.arena.add(post);
      const built = this.lantern(0xff8a3c, 0.9, 0.7);
      built.mesh.position.set(lantern.x, 0.25, lantern.z);
      this.arena.add(built.mesh);
      this.arenaLanternMeshes.push(built.mesh);
      this.arenaLanternMaterials.push(built.material);
      this.pickables.push({
        id: PICK_BASE - this.pickables.length, kind: 'arenaLantern', index: lantern.index,
        point: new THREE.Vector3(lantern.x, 2.0, lantern.z), mesh: built.mesh,
      });
    });
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xffc55a, emissive: 0xffb03a, emissiveIntensity: 0.9, roughness: 0.4 }));
      mesh.visible = false;
      this.arena.add(mesh);
      this.wickMeshes.push({ mesh, used: false });
    }
    for (let i = 0; i < 8; i++) {
      const material = new THREE.MeshStandardMaterial({ color: 0xffd36a, emissive: 0xffb03a, emissiveIntensity: 0.8, roughness: 0.45 });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), material);
      mesh.visible = false;
      this.arena.add(mesh);
      this.bagMarkers.push({ mesh, material });
    }
    for (let i = 0; i < 16; i++) {
      const material = new THREE.MeshStandardMaterial({ color: 0xff7a5a, emissive: 0xff5a3a, emissiveIntensity: 0.7, roughness: 0.45 });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), material);
      mesh.visible = false;
      this.arena.add(mesh);
      this.suMarkers.push({ mesh, material });
    }
    // 停战边界：年兽在场时以年兽为圆心 30 米，淡金圆环提示。
    const truceMaterial = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });
    this.truceRing = new THREE.Mesh(new THREE.RingGeometry(SPRING_NIAN.truceRadius - 0.35, SPRING_NIAN.truceRadius, 72), truceMaterial);
    this.truceRing.rotation.x = -Math.PI / 2;
    this.truceRing.position.y = 0.05;
    this.truceRing.visible = false;
    this.arena.add(this.truceRing);
    const truceFillMaterial = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.045, depthWrite: false, side: THREE.DoubleSide });
    this.truceFill = new THREE.Mesh(new THREE.CircleGeometry(SPRING_NIAN.truceRadius, 64), truceFillMaterial);
    this.truceFill.rotation.x = -Math.PI / 2;
    this.truceFill.position.y = 0.04;
    this.truceFill.visible = false;
    this.arena.add(this.truceFill);
    // 本地玩家携带灯芯时的悬浮光点。
    const wickMaterial = new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffb03a, emissiveIntensity: 1.2, roughness: 0.3 });
    this.localWick = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), wickMaterial);
    this.localWick.visible = false;
    this.group.add(this.localWick);
    this.arena.visible = false;
  }

  private drawLeaderboard(): void {
    const ctx = this.leaderboardCanvas.getContext('2d');
    if (!ctx) return;
    const w = this.leaderboardCanvas.width, h = this.leaderboardCanvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#3a1712';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e7b24e';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#ffe6a6';
    ctx.font = 'bold 38px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('初火台 · 当期驱年榜', w / 2, 54);
    ctx.font = '24px sans-serif';
    if (!this.leaderboard.length) {
      ctx.fillStyle = '#d8b78a';
      ctx.fillText('暂无上榜记录', w / 2, 150);
    } else {
      this.leaderboard.slice(0, 4).forEach((entry, index) => {
        const y = 98 + index * 42;
        ctx.textAlign = 'left';
        ctx.fillStyle = index === 0 ? '#ffe08a' : '#f1d9ac';
        ctx.fillText(`${index + 1}. ${entry.name}`, 38, y);
        ctx.textAlign = 'right';
        ctx.fillText(`${Math.round(entry.score)}`, w - 38, y);
      });
    }
    if (this.leaderboardTexture) this.leaderboardTexture.needsUpdate = true;
  }

  setLeaderboard(entries: readonly SpringLeaderboardEntry[]): void {
    this.leaderboard = [...entries];
    this.drawLeaderboard();
  }

  private syncWindow(now: number): void {
    const info = springFestivalAt(now);
    this.active = info !== null;
    this.group.visible = this.active;
    if (!this.active) return;
    const day = springBeijingDate(now);
    if (day !== this.lastDay) {
      this.lastDay = day;
      const spot = springBlessSpotFor(now);
      this.blessMesh.position.set(spot.x, 0, spot.z);
      const blessPick = this.pickables.find((entry) => entry.kind === 'bless');
      if (blessPick) blessPick.point.set(spot.x, 1.8, spot.z);
    }
  }

  setEvent(event: SpringEventView | null): void {
    this.event = event;
    const active = !!event?.active;
    this.arena.visible = this.active && active;
    this.truceRing.visible = active;
    this.truceFill.visible = active;
    if (!active) this.localWick.visible = false;
    if (event && active) {
      this.truceRing.position.set(event.nianX || SPRING_ARENA.center.x, 0.05, event.nianZ || SPRING_ARENA.center.z);
      this.truceFill.position.set(event.nianX || SPRING_ARENA.center.x, 0.04, event.nianZ || SPRING_ARENA.center.z);
      event.lanterns.forEach((lit, index) => {
        const material = this.arenaLanternMaterials[index];
        if (!material) return;
        material.color.setHex(lit ? 0xff8a3c : 0x3d3029);
        material.emissive.setHex(lit ? 0xff7a2a : 0x1c1512);
        material.emissiveIntensity = lit ? 0.8 : 0.08;
      });
      let cursor = 0;
      for (const wick of this.wickMeshes) wick.used = false;
      for (const w of event.wicks) {
        const slot = this.wickMeshes[cursor++];
        if (!slot) break;
        slot.used = true;
        slot.mesh.visible = true;
        slot.mesh.position.set(w.x, 0.75, w.z);
      }
      for (const wick of this.wickMeshes) if (!wick.used) wick.mesh.visible = false;
      this.bagMarkers.forEach((marker, index) => {
        const bag = event.bags[index];
        marker.mesh.visible = !!bag;
        if (bag) marker.mesh.position.set(bag.x, 0.7, bag.z);
      });
      this.suMarkers.forEach((marker, index) => {
        const su = event.su[index];
        if (!su) { marker.mesh.visible = false; return; }
        marker.mesh.visible = su.carrying || su.thief;
        marker.mesh.position.set(su.x, su.carrying ? 1.45 : 1.25, su.z);
        const carrying = su.carrying;
        marker.material.color.setHex(carrying ? 0xffe08a : 0xff6a5a);
        marker.material.emissive.setHex(carrying ? 0xffb03a : 0xff3a2a);
        marker.material.emissiveIntensity = carrying ? 1.1 : 0.75;
      });
    } else {
      for (const wick of this.wickMeshes) wick.mesh.visible = false;
      for (const marker of this.bagMarkers) marker.mesh.visible = false;
      for (const marker of this.suMarkers) marker.mesh.visible = false;
    }
  }

  setSelf(self: SpringSelfView | null): void {
    this.localWick.visible = this.active && !!self?.carryingWick && self?.inArena === true;
  }

  setState(state: QuestSnapshot | null): void {
    const solved = new Set(state?.spring.riddleSolved ?? []);
    const failed = new Set(state?.spring.riddleFailed ?? []);
    SPRING_RIDDLE_STANDS.forEach((_, board) => {
      const boardMesh = this.riddleBoardMeshes[board];
      if (boardMesh) boardMesh.visible = this.active;
      for (let choice = 0; choice < 3; choice++) {
        const index = board * 3 + choice;
        const material = this.riddleAnswerMaterials[index];
        if (!material) continue;
        const dim = solved.has(board) || failed.has(board);
        material.emissiveIntensity = dim ? 0.2 : 0.55;
        material.opacity = dim ? 0.55 : 1;
        material.transparent = dim;
      }
    });
    const opened = new Set(state?.spring.redPacketOpened ?? []);
    this.redPacketMaterials.forEach((material, index) => {
      const isOpen = opened.has(index);
      material.color.setHex(isOpen ? 0x5a2b26 : 0xd63a30);
      material.emissive.setHex(isOpen ? 0x1a0c0a : 0xd63a30);
      material.emissiveIntensity = isOpen ? 0.15 : 0.55;
      material.opacity = isOpen ? 0.75 : 1;
      material.transparent = isOpen;
    });
    const blessed = state?.spring.blessed === true;
    this.blessMaterial.color.setHex(blessed ? 0x8c7a4e : 0xffd36a);
    this.blessMaterial.emissive.setHex(blessed ? 0x3a321d : 0xffc04a);
    this.blessMaterial.emissiveIntensity = blessed ? 0.25 : 0.9;
  }

  /** 服务端春节特效：地面预警、冲撞路径、吞福圈、烟花与命中爆点。 */
  showFx(fx: SpringFxMessage): void {
    if (!this.active || this.disposed) return;
    const now = performance.now();
    const duration = fx.durationMs ?? 0;
    if (fx.kind === 'ground') {
      const radius = fx.radius ?? SPRING_NIAN.groundRadius;
      const until = now + (duration || SPRING_NIAN.groundTelegraphMs);
      const group = new THREE.Group();
      const fillMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide });
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xff6a4a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
      const fill = new THREE.Mesh(new THREE.CircleGeometry(radius, 40), fillMat);
      fill.rotation.x = -Math.PI / 2;
      const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.9, radius, 48), ringMat);
      ring.rotation.x = -Math.PI / 2;
      group.add(fill, ring);
      group.position.set(fx.x, 0.07, fx.z);
      this.arena.add(group);
      this.fxVisuals.push({ group, until, fadeFrom: until, material: fillMat, material2: ringMat, opacity1: 0.24, opacity2: 0.9, pulse: true });
      return;
    }
    if (fx.kind === 'charge' && fx.x2 !== undefined && fx.z2 !== undefined) {
      const dx = fx.x2 - fx.x, dz = fx.z2 - fx.z;
      const length = Math.hypot(dx, dz) || 1;
      const width = (fx.radius ?? SPRING_NIAN.chargeHalfWidth) * 2;
      const until = now + (duration || SPRING_NIAN.chargeTelegraphMs);
      const group = new THREE.Group();
      const fillMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
      const edgeMat = new THREE.MeshBasicMaterial({ color: 0xffb24a, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(length, width), fillMat);
      strip.rotation.x = -Math.PI / 2;
      const edge = new THREE.Mesh(new THREE.PlaneGeometry(length, 0.18), edgeMat);
      edge.rotation.x = -Math.PI / 2;
      edge.position.y = 0.02;
      group.add(strip, edge);
      group.position.set((fx.x + fx.x2) / 2, 0.08, (fx.z + fx.z2) / 2);
      group.rotation.y = -Math.atan2(dz, dx);
      this.arena.add(group);
      this.fxVisuals.push({ group, until, fadeFrom: until, material: fillMat, material2: edgeMat, opacity1: 0.28, opacity2: 0.85, pulse: true });
      return;
    }
    if (fx.kind === 'swallow' && duration > 0) {
      const radius = fx.radius ?? 9;
      const until = now + duration;
      const group = new THREE.Group();
      const fillMat = new THREE.MeshBasicMaterial({ color: 0x9b4dff, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xd6a24c, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
      const fill = new THREE.Mesh(new THREE.CircleGeometry(radius, 48), fillMat);
      fill.rotation.x = -Math.PI / 2;
      const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.25, radius, 56), ringMat);
      ring.rotation.x = -Math.PI / 2;
      group.add(fill, ring);
      group.position.set(fx.x, 0.06, fx.z);
      this.arena.add(group);
      this.fxVisuals.push({ group, until, fadeFrom: until, material: fillMat, material2: ringMat, opacity1: 0.16, opacity2: 0.85, pulse: true, followNian: true });
      return;
    }
    if (fx.kind === 'finale') {
      const radius = fx.radius ?? SPRING_ARENA.radius;
      const until = now + (duration || SPRING_NIAN.lanternFinaleMs);
      const group = new THREE.Group();
      const fillMat = new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
      const fill = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), fillMat);
      fill.rotation.x = -Math.PI / 2;
      const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.5, radius, 72), ringMat);
      ring.rotation.x = -Math.PI / 2;
      group.add(fill, ring);
      group.position.set(SPRING_ARENA.center.x, 0.09, SPRING_ARENA.center.z);
      this.arena.add(group);
      this.fxVisuals.push({ group, until, fadeFrom: until, material: fillMat, material2: ringMat, opacity1: 0.12, opacity2: 0.9, pulse: true });
      this.addBurst(fx.x, 1.8, fx.z, 0xffe08a, 20, 7, 1.1);
      return;
    }
    if (fx.kind === 'firework') {
      this.spawnFirework(fx.x, fx.z);
      return;
    }
    if (fx.kind === 'pillar' || fx.kind === 'shieldBreak') {
      this.addBurst(fx.x, 1.4, fx.z, fx.kind === 'pillar' ? 0xffd36a : 0xff8a5a, 16, 6, 0.8);
      return;
    }
    if (fx.kind === 'relight' || fx.kind === 'bag') {
      this.addBurst(fx.x, 1.2, fx.z, 0xffd36a, 12, 4, 0.75);
      return;
    }
    if (fx.kind === 'nianDefeat' || fx.kind === 'newYear' || fx.kind === 'redPacketLucky' || fx.kind === 'bless') {
      this.addBurst(fx.x, 1.8, fx.z, 0xffc55a, 18, 6, 1.1);
      return;
    }
    if (fx.kind === 'cracker') {
      this.addBurst(fx.x, 1.0, fx.z, 0xff7a3a, 8, 4, 0.55);
    }
  }

  private addBurst(x: number, y: number, z: number, color: number, count: number, speed: number, duration: number, delay = 0): void {
    if (this.bursts.length > 24) return;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const up = (Math.random() * 0.9 + 0.25) * speed;
      const horizontal = (Math.random() * 0.6 + 0.4) * speed;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      velocities[i * 3] = Math.cos(angle) * horizontal;
      velocities[i * 3 + 1] = up;
      velocities[i * 3 + 2] = Math.sin(angle) * horizontal;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ color, size: 0.28, transparent: true, opacity: 1, depthWrite: false });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    this.group.add(points);
    this.bursts.push({ points, velocities, start: performance.now() + delay * 1000, duration, material, gravity: 5.5 });
  }

  private spawnFirework(x: number, z: number): void {
    const palette = [0xffd36a, 0xff5a3a, 0xff8ad6, 0x7ee4ee];
    palette.forEach((color, index) => {
      const offset = index * 0.18;
      this.addBurst(x + (index - 1.5) * 1.2, 2.2 + index * 0.4, z + (index % 2 ? 0.8 : -0.8), color, 24, 8, 1.25, offset);
    });
  }

  /** 每帧由 WorldScene 调用。 */
  update(_camera: THREE.Camera, seconds: number, local: Point, dt: number): void {
    if (this.disposed) return;
    this.checkAt -= dt;
    if (this.checkAt <= 0) {
      this.checkAt = 10;
      this.syncWindow(Date.now());
    }
    if (!this.active) return;
    if (this.localWick.visible) {
      this.localWick.position.set(local.x, 1.85 + Math.sin(seconds * 4) * 0.08, local.z);
      this.localWick.rotation.y = seconds * 1.8;
    }
    if (this.event?.active) {
      this.truceRing.position.set(this.event.nianX || SPRING_ARENA.center.x, 0.05, this.event.nianZ || SPRING_ARENA.center.z);
      this.truceFill.position.set(this.event.nianX || SPRING_ARENA.center.x, 0.04, this.event.nianZ || SPRING_ARENA.center.z);
    }
    // 预警圈/路径渐隐与脉冲。
    const now = performance.now();
    for (let i = this.fxVisuals.length - 1; i >= 0; i--) {
      const fx = this.fxVisuals[i]!;
      if (now >= fx.until + 180) {
        disposeTree(fx.group);
        this.fxVisuals.splice(i, 1);
        continue;
      }
      const left = Math.max(0, fx.until - now);
      const pulse = fx.pulse ? 0.75 + 0.25 * Math.sin(seconds * 10) : 1;
      const fade = left < 180 ? Math.max(0, left / 180) : 1;
      if (fx.material) fx.material.opacity = (fx.opacity1 ?? 0.2) * pulse * fade;
      if (fx.material2) fx.material2.opacity = (fx.opacity2 ?? 0.85) * pulse * fade;
      if (fx.followNian && this.event?.active) {
        fx.group.position.set(this.event.nianX || SPRING_ARENA.center.x, 0.06, this.event.nianZ || SPRING_ARENA.center.z);
      }
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i]!;
      if (now < burst.start) continue;
      const elapsed = (now - burst.start) / 1000;
      if (elapsed >= burst.duration) {
        disposeTree(burst.points);
        this.bursts.splice(i, 1);
        continue;
      }
      const pos = burst.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let p = 0; p < pos.count; p++) {
        const dtStep = Math.min(dt, 0.05);
        burst.velocities[p * 3 + 1]! -= burst.gravity * dtStep;
        pos.setXYZ(p,
          pos.getX(p) + burst.velocities[p * 3]! * dtStep,
          Math.max(0.05, pos.getY(p) + burst.velocities[p * 3 + 1]! * dtStep),
          pos.getZ(p) + burst.velocities[p * 3 + 2]! * dtStep);
      }
      pos.needsUpdate = true;
      burst.material.opacity = Math.max(0, 1 - elapsed / burst.duration);
    }
    const nearCity = Math.hypot(local.x - CAPITAL_CITY.center.x, local.z - CAPITAL_CITY.center.z) <= 190;
    this.city.visible = nearCity;
    if (this.city.visible) {
      this.lion.visible = false;
      const parade = springParadePosition(Date.now());
      if (parade) {
        this.lion.visible = true;
        this.lion.position.set(parade.x, Math.abs(Math.sin(seconds * 4.2)) * 0.12, parade.z);
        this.lion.rotation.y = parade.yaw;
      }
      this.blessMesh.position.y = Math.sin(seconds * 1.6) * 0.08;
      this.blessMesh.rotation.y = seconds * 0.35;
      this.blessMaterial.emissiveIntensity = 0.65 + Math.sin(seconds * 2.4) * 0.18;
      const nowDate = Date.now();
      SPRING_RIDDLE_STANDS.forEach((_stand, board) => {
        const riddle = springDailyRiddles(nowDate, springFestivalAt(nowDate))[board];
        if (!riddle) return;
        for (let choice = 0; choice < 3; choice++) {
          const mesh = this.riddleAnswerMeshes[board * 3 + choice];
          if (mesh) mesh.rotation.y = Math.sin(seconds * 1.1 + board + choice) * 0.12;
        }
      });
    }
    if (this.arena.visible) {
      for (const mesh of this.arenaLanternMeshes) mesh.rotation.y = Math.sin(seconds * 1.2) * 0.05;
      for (const wick of this.wickMeshes) if (wick.mesh.visible) {
        wick.mesh.position.y = 0.75 + Math.sin(seconds * 3 + wick.mesh.position.x) * 0.1;
      }
      for (const bag of this.bagMarkers) if (bag.mesh.visible) {
        bag.mesh.position.y = 0.7 + Math.sin(seconds * 3.4 + bag.mesh.position.x) * 0.12;
        bag.mesh.rotation.y = seconds * 1.5;
      }
      for (const su of this.suMarkers) if (su.mesh.visible) {
        su.mesh.position.y = (su.material.color.getHex() === 0xffe08a ? 1.45 : 1.25) + Math.sin(seconds * 4 + su.mesh.position.x) * 0.08;
      }
      const truceMat = this.truceRing.material as THREE.MeshBasicMaterial;
      truceMat.opacity = 0.34 + Math.sin(seconds * 2.2) * 0.08;
    }
  }

  pickAt(px: number, py: number, camera: THREE.Camera, width: number, height: number, touch = false): number {
    if (!this.active || this.disposed) return 0;
    let best = 0, bestDistance = touch ? 46 : 30;
    for (const target of this.pickables) {
      if (target.kind === 'arenaLantern' && !this.arena.visible) continue;
      if ((target.kind === 'riddleLantern' || target.kind === 'riddleBoard') && !this.city.visible) continue;
      if ((target.kind === 'bless' || target.kind === 'redPacket') && !this.city.visible) continue;
      if (target.mesh && !target.mesh.visible) continue;
      if (camera.position.distanceToSquared(target.point) > PICK_DISTANCE * PICK_DISTANCE) continue;
      this.projectPoint.copy(target.point).project(camera);
      if (this.projectPoint.z < -1 || this.projectPoint.z > 1) continue;
      const sx = (this.projectPoint.x * 0.5 + 0.5) * width;
      const sy = (-this.projectPoint.y * 0.5 + 0.5) * height;
      const distance = Math.hypot(sx - px, sy - py);
      if (distance <= bestDistance) { bestDistance = distance; best = target.id; }
    }
    return best;
  }

  interact(id: number): boolean {
    if (!this.active || this.disposed) return false;
    const target = this.pickables.find((entry) => entry.id === id);
    if (!target) return false;
    if (target.kind === 'riddleBoard') {
      const now = Date.now();
      const riddle = springDailyRiddles(now, springFestivalAt(now))[target.board ?? 0];
      if (riddle) this.onNotice(`灯谜 ${(target.board ?? 0) + 1}：${riddle.question} 走到对应答案灯柱（A 红 / B 金 / C 青）点击作答。`);
      return true;
    }
    if (target.kind === 'riddleLantern') {
      this.onAction('riddle', target.board, target.index);
      return true;
    }
    if (target.kind === 'bless') { this.onAction('bless'); return true; }
    if (target.kind === 'redPacket') { this.onAction('redPacket', target.index); return true; }
    if (target.kind === 'arenaLantern') { this.onAction('lantern', target.index); return true; }
    return false;
  }

  get questTotal(): number { return SPRING_SHOP.length; }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const fx of this.fxVisuals) disposeTree(fx.group);
    this.fxVisuals.length = 0;
    for (const burst of this.bursts) disposeTree(burst.points);
    this.bursts.length = 0;
    this.leaderboardTexture?.dispose();
    this.group.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.geometry.dispose();
        const list = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of list) material.dispose();
      }
      if (node instanceof THREE.Sprite) {
        node.material.map?.dispose();
        node.material.dispose();
      }
    });
    this.group.removeFromParent();
  }
}
