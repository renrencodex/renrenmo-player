import * as THREE from 'three';
import {
  CAPITAL_CITY, SPRING_LANTERNS, SPRING_PILLARS, SPRING_RED_PACKET_LANTERNS,
  SPRING_RIDDLE_STANDS, SPRING_SHOP, springBeijingDate, springBlessSpotFor,
  springDailyRiddles, springFestivalAt, springParadePosition,
  type GameMap, type Point, type QuestSnapshot, type SpringEventView, type SpringOp,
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

/** 判断标准主城地图是否启用春节活动场景物件。 */
export function springFestivalSceneEnabled(map: GameMap): boolean {
  return map.obstacles.some((obstacle) => obstacle.kind === 'wall' && obstacle.cityWall);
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
  private readonly pickables: Pickable[] = [];
  private blessMesh!: THREE.Mesh;
  private blessMaterial!: THREE.MeshStandardMaterial;
  private lion!: THREE.Group;
  private readonly projectPoint = new THREE.Vector3();
  private active = false;
  private checkAt = 0;
  private lastDay = '';
  private disposed = false;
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
    this.arena.visible = false;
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
    const active = !!event?.active;
    this.arena.visible = this.active && active;
    if (event && active) {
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
    } else {
      for (const wick of this.wickMeshes) wick.mesh.visible = false;
    }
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

  /** 每帧由 WorldScene 调用。 */
  update(_camera: THREE.Camera, seconds: number, local: Point, dt: number): void {
    if (this.disposed) return;
    this.checkAt -= dt;
    if (this.checkAt <= 0) {
      this.checkAt = 10;
      this.syncWindow(Date.now());
    }
    if (!this.active) return;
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
      const now = Date.now();
      SPRING_RIDDLE_STANDS.forEach((_stand, board) => {
        const riddle = springDailyRiddles(now, springFestivalAt(now))[board];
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
