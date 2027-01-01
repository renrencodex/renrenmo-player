import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  BUILDING_FURNITURE_IDS, BUILDING_MAX_DEPTH, BUILDING_MAX_WIDTH, BUILDING_TONES,
  buildingFurnitureSize,
} from '@mmo/shared';
import type {
  BuildingFurnitureId, BuildingInterior, BuildingRotation, ClientMsg, ServerMsg,
} from '@mmo/shared';
import { buildInteriorFurniture, buildInteriorRoom, furnitureDisplayName } from './buildingInteriorMesh';
import type { InteriorMeshResult } from './buildingInteriorMesh';
import type { BuildingView } from './buildingView';

type InteriorMode = 'place' | 'remove';

export interface BuildingInteriorPanelOptions {
  view: BuildingView;
  send: (message: ClientMsg) => boolean;
  getCharacterId: () => number | undefined;
}

const REASON_TEXT: Record<string, string> = {
  dead: '角色已倒地，暂时不能布置',
  busy: '当前动作中，暂时不能布置',
  combat: '战斗保护中，暂时不能布置',
  missing: '营建目标不存在',
  notOwner: '只有屋主可以操作',
  bounds: '家具超出屋内网格',
  invalid: '屋内布置未通过',
  conflict: '这里已有家具',
  range: '离营建位置太远',
};

/** 门后的独立 3D 屋内布置界面；只向服务器发送单件家具体块操作，结果以服务端广播为准。 */
export class BuildingInteriorPanel {
  private readonly dialog = document.createElement('dialog');
  private readonly title = document.createElement('strong');
  private readonly canvas = document.createElement('canvas');
  private readonly stage = document.createElement('div');
  private readonly floorSelect = document.createElement('select');
  private readonly itemSelect = document.createElement('select');
  private readonly toneSelect = document.createElement('select');
  private readonly rotationSelect = document.createElement('select');
  private readonly statusEl = document.createElement('div');
  private readonly placeButton = document.createElement('button');
  private readonly removeButton = document.createElement('button');
  private readonly closeButton = document.createElement('button');
  private buildingId?: string;
  private buildingRevision = -1;
  private editable = false;
  private mode: InteriorMode = 'place';
  private floor: 0 | 1 = 0;
  private item: BuildingFurnitureId = 'bed';
  private tone = 0;
  private rotation: BuildingRotation = 0;
  private requestId = 1_000_000_000;
  private pending = 0;
  private renderer?: THREE.WebGLRenderer;
  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;
  private controls?: OrbitControls;
  private room?: InteriorMeshResult;
  private furniture?: InteriorMeshResult;
  private ghost?: THREE.Mesh;
  private readonly raycaster = new THREE.Raycaster();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly point = new THREE.Vector3();
  private pointerStart?: { id: number; x: number; y: number };
  private readonly frame = (): void => {
    if (!this.dialog.open || !this.renderer || !this.scene || !this.camera) return;
    this.controls?.update();
    this.renderer.render(this.scene, this.camera);
  };

  constructor(private readonly options: BuildingInteriorPanelOptions) {
    this.dialog.className = 'building-interior-dialog';
    this.dialog.innerHTML = `
      <header class="building-interior-head">
        <strong data-interior-title>屋内布置</strong>
        <button type="button" class="building-interior-close">关闭</button>
      </header>
      <div class="building-interior-body">
        <div class="building-interior-stage"></div>
        <div class="building-interior-controls">
          <div class="building-interior-modes">
            <button type="button" data-interior-mode="place">放置</button>
            <button type="button" data-interior-mode="remove">移除</button>
          </div>
          <label class="building-panel-field building-interior-floor-field"><span>层号</span><select data-interior-floor></select></label>
          <label class="building-panel-field"><span>家具</span><select data-interior-item></select></label>
          <label class="building-panel-field"><span>色调</span><select data-interior-tone></select></label>
          <label class="building-panel-field"><span>朝向</span><select data-interior-rotation></select></label>
          <p class="building-panel-hint">点地面放置所选家具，点已有家具可移除；拖动旋转镜头，滚轮或双指缩放。</p>
          <div class="building-interior-status" role="status"></div>
        </div>
      </div>
    `;
    this.title = this.dialog.querySelector<HTMLElement>('[data-interior-title]')!;
    this.stage = this.dialog.querySelector<HTMLDivElement>('.building-interior-stage')!;
    this.stage.append(this.canvas);
    this.floorSelect = this.dialog.querySelector<HTMLSelectElement>('[data-interior-floor]')!;
    this.itemSelect = this.dialog.querySelector<HTMLSelectElement>('[data-interior-item]')!;
    this.toneSelect = this.dialog.querySelector<HTMLSelectElement>('[data-interior-tone]')!;
    this.rotationSelect = this.dialog.querySelector<HTMLSelectElement>('[data-interior-rotation]')!;
    this.statusEl = this.dialog.querySelector<HTMLDivElement>('.building-interior-status')!;
    this.placeButton = this.dialog.querySelector<HTMLButtonElement>('[data-interior-mode="place"]')!;
    this.removeButton = this.dialog.querySelector<HTMLButtonElement>('[data-interior-mode="remove"]')!;
    this.closeButton = this.dialog.querySelector<HTMLButtonElement>('.building-interior-close')!;
    document.body.append(this.dialog);

    fillSelect(this.floorSelect, [
      { value: '0', label: '1 层' }, { value: '1', label: '2 层' },
    ], '0');
    fillSelect(this.itemSelect, BUILDING_FURNITURE_IDS.map(id => ({
      value: id, label: furnitureDisplayName(id),
    })), this.item);
    fillSelect(this.toneSelect, BUILDING_TONES.map(tone => ({ value: String(tone.id), label: tone.name })), '0');
    fillSelect(this.rotationSelect, [
      { value: '0', label: '朝南（+Z）' }, { value: '1', label: '朝东（+X）' },
      { value: '2', label: '朝北（-Z）' }, { value: '3', label: '朝西（-X）' },
    ], '0');

    this.closeButton.onclick = () => this.dialog.close();
    this.placeButton.onclick = () => this.setMode('place');
    this.removeButton.onclick = () => this.setMode('remove');
    this.floorSelect.onchange = () => {
      this.floor = Number(this.floorSelect.value) as 0 | 1;
      this.rebuildFurniture();
    };
    this.itemSelect.onchange = () => {
      this.item = this.itemSelect.value as BuildingFurnitureId;
      this.updateGhost();
    };
    this.toneSelect.onchange = () => { this.tone = Number(this.toneSelect.value); };
    this.rotationSelect.onchange = () => {
      this.rotation = Number(this.rotationSelect.value) as BuildingRotation;
      this.updateGhost();
    };
    this.dialog.addEventListener('close', () => {
      this.buildingId = undefined;
      this.pending = 0;
      this.renderer?.setAnimationLoop(null);
      this.hideGhost();
    });
    this.canvas.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      this.pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    this.canvas.addEventListener('pointerup', event => {
      const start = this.pointerStart;
      this.pointerStart = undefined;
      if (!start || start.id !== event.pointerId) return;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const cell = this.cellAt(event.clientX, event.clientY);
      if (!cell) return;
      this.actAt(cell.x, cell.z);
    });
    this.canvas.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse' || !this.editable) return;
      const cell = this.cellAt(event.clientX, event.clientY);
      if (!cell || this.mode !== 'place') this.hideGhost();
      else this.moveGhost(cell.x, cell.z);
    });
    this.canvas.addEventListener('pointerleave', () => this.hideGhost());
    window.addEventListener('resize', () => {
      if (this.dialog.open) this.resize();
    });
    this.setMode('place');
  }

  private get view(): BuildingView { return this.options.view; }
  private current(): ReturnType<BuildingView['overlay']['building']> {
    return this.buildingId ? this.view.overlay.building(this.buildingId) : undefined;
  }

  private setMode(mode: InteriorMode): void {
    this.mode = mode;
    this.placeButton.classList.toggle('active', mode === 'place');
    this.removeButton.classList.toggle('active', mode === 'remove');
    if (mode !== 'place') this.hideGhost();
    if (this.editable) this.setStatus(mode === 'place' ? '点地面放置所选家具' : '点已有家具将其移除');
  }

  private setEditable(editable: boolean): void {
    this.editable = editable;
    this.dialog.classList.toggle('readonly', !editable);
    this.updateGhost();
  }

  private setStatus(text: string): void {
    this.statusEl.textContent = text;
  }

  private ensureRenderer(): void {
    if (this.renderer) return;
    const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer = renderer;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1b1d17);
    scene.fog = new THREE.Fog(0x1b1d17, 26, 48);
    scene.add(new THREE.HemisphereLight(0xdce6cb, 0x3b4230, 1.35));
    const sun = new THREE.DirectionalLight(0xfff1cf, 2.5);
    sun.position.set(11, 15, 10);
    sun.target.position.set(6, 0, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -9;
    sun.shadow.camera.right = 9;
    sun.shadow.camera.top = 9;
    sun.shadow.camera.bottom = -9;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 45;
    sun.shadow.bias = -0.0004;
    scene.add(sun, sun.target);
    this.room = buildInteriorRoom();
    scene.add(this.room.group);
    const grid = new THREE.GridHelper(12, 12, 0x9e9a73, 0x4e5b40);
    grid.position.set(6, 0.02, 6);
    scene.add(grid);
    const ghost = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: 0xa4d68e, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    ghost.visible = false;
    ghost.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({ color: 0xdff4cf, transparent: true, opacity: 0.85 }),
    ));
    this.ghost = ghost;
    scene.add(ghost);
    this.scene = scene;
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    camera.position.set(13, 12, 16);
    this.camera = camera;
    const controls = new OrbitControls(camera, this.canvas);
    controls.target.set(6, 0.8, 6);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 4;
    controls.maxDistance = 36;
    controls.maxPolarAngle = Math.PI * 0.49;
    this.controls = controls;
  }

  private resize(): void {
    if (!this.renderer || !this.camera) return;
    const width = Math.max(1, this.stage.clientWidth);
    const height = Math.max(1, this.stage.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  open(buildingId: string): void {
    const building = this.view.overlay.building(buildingId);
    if (!building) return;
    this.buildingId = buildingId;
    this.buildingRevision = -1;
    this.ensureRenderer();
    this.pending = 0;
    this.floor = 0;
    this.floorSelect.value = '0';
    this.setEditable(building.ownerCharacterId === this.options.getCharacterId());
    this.setMode('place');
    if (!this.dialog.open) this.dialog.showModal();
    this.closeButton.focus();
    this.sync();
    this.resize();
    this.renderer?.setAnimationLoop(this.frame);
  }

  /** 建筑广播到达后刷新标题与家具网格；只重建家具组，不打断玩家当前镜头。 */
  sync(): void {
    if (!this.dialog.open || !this.buildingId) return;
    const building = this.view.overlay.building(this.buildingId);
    if (!building) {
      this.dialog.close();
      return;
    }
    if (building.revision === this.buildingRevision) return;
    this.buildingRevision = building.revision;
    const own = building.ownerCharacterId === this.options.getCharacterId();
    if (own !== this.editable) this.setEditable(own);
    const hasDoor = building.blueprint.pieces.some(piece => piece.part === 'door');
    if (!this.editable) {
      this.title.textContent = `屋内参观 · X${building.originX} Z${building.originZ}`;
      if (!this.pending) this.setStatus(hasDoor ? '公开参观 · 仅屋主可以布置家具' : '这栋屋子还没有安装门');
    } else {
      this.title.textContent = `屋内布置 · X${building.originX} Z${building.originZ}`;
      if (!hasDoor) this.setStatus('先安装一扇门，再布置屋内');
      else if (!this.pending) this.setStatus(this.mode === 'place' ? '点地面放置所选家具' : '点已有家具将其移除');
    }
    this.rebuildFurniture();
  }

  private rebuildFurniture(): void {
    if (!this.scene) return;
    if (this.furniture) {
      this.scene.remove(this.furniture.group);
      this.furniture.dispose();
    }
    this.furniture = buildInteriorFurniture(this.current()?.blueprint.interior, this.floor);
    this.scene.add(this.furniture.group);
    this.updateGhost();
  }

  private cellAt(clientX: number, clientY: number): { x: number; z: number } | null {
    if (!this.camera) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const ndc = new THREE.Vector2(
      (clientX - rect.left) / rect.width * 2 - 1,
      -(clientY - rect.top) / rect.height * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    if (!this.raycaster.ray.intersectPlane(this.ground, this.point)) return null;
    const x = Math.floor(this.point.x), z = Math.floor(this.point.z);
    if (x < 0 || z < 0 || x >= BUILDING_MAX_WIDTH || z >= BUILDING_MAX_DEPTH) return null;
    return { x, z };
  }

  private floorFurniture(interior: BuildingInterior | undefined): NonNullable<BuildingInterior['floors'][number]>['furniture'] {
    return interior?.floors.find(entry => entry.floor === this.floor)?.furniture ?? [];
  }

  private overlap(interior: BuildingInterior | undefined, x: number, z: number): boolean {
    const [width, depth] = buildingFurnitureSize(this.item, this.rotation);
    return this.floorFurniture(interior).some(other => {
      const [ow, od] = buildingFurnitureSize(other.item, other.rotation);
      return x < other.x + ow && x + width > other.x && z < other.z + od && z + depth > other.z;
    });
  }

  private moveGhost(x: number, z: number): void {
    if (!this.ghost) return;
    const [width, depth] = buildingFurnitureSize(this.item, this.rotation);
    if (x + width > BUILDING_MAX_WIDTH || z + depth > BUILDING_MAX_DEPTH) {
      this.hideGhost();
      return;
    }
    this.ghost.visible = true;
    this.ghost.position.set(x + width / 2, 0.28, z + depth / 2);
    this.ghost.scale.set(width * 0.92, 0.5, depth * 0.92);
  }

  private updateGhost(): void {
    const ghost = this.ghost;
    if (!ghost) return;
    const material = ghost.material as THREE.MeshBasicMaterial;
    if (!this.editable || this.mode !== 'place') { ghost.visible = false; return; }
    material.color.setHex(this.overlap(this.current()?.blueprint.interior, Math.floor(ghost.position.x), Math.floor(ghost.position.z)) ? 0xd97862 : 0xa4d68e);
  }

  private hideGhost(): void {
    if (this.ghost) this.ghost.visible = false;
  }

  private actAt(x: number, z: number): void {
    if (!this.editable) return;
    const building = this.current();
    if (!building || !this.buildingId) return;
    if (this.pending) {
      this.setStatus('正在保存屋内布置…');
      return;
    }
    if (!building.blueprint.pieces.some(piece => piece.part === 'door')) {
      this.setStatus('先安装一扇门，再布置屋内');
      return;
    }
    if (this.mode === 'place') {
      const [width, depth] = buildingFurnitureSize(this.item, this.rotation);
      if (x + width > BUILDING_MAX_WIDTH || z + depth > BUILDING_MAX_DEPTH) {
        this.setStatus('家具超出屋内网格');
        return;
      }
      if (this.overlap(building.blueprint.interior, x, z)) {
        this.setStatus('这里已有家具');
        return;
      }
      this.send({
        t: 'buildingInterior', requestId: this.requestId++, buildingId: this.buildingId,
        action: 'place', floor: this.floor, x, z, item: this.item, rotation: this.rotation, tone: this.tone,
      });
    } else {
      const hit = this.floorFurniture(building.blueprint.interior).some(other => {
        const [width, depth] = buildingFurnitureSize(other.item, other.rotation);
        return x >= other.x && x < other.x + width && z >= other.z && z < other.z + depth;
      });
      if (!hit) {
        this.setStatus('这里没有可移除的家具');
        return;
      }
      this.send({
        t: 'buildingInterior', requestId: this.requestId++, buildingId: this.buildingId,
        action: 'remove', floor: this.floor, x, z,
      });
    }
  }

  private send(message: ClientMsg): void {
    if (!this.options.send(message)) {
      this.setStatus('连接已断开');
      return;
    }
    this.pending = message.t === 'buildingInterior' ? message.requestId : 0;
    this.setStatus('正在保存屋内布置…');
  }

  handleResult(message: Extract<ServerMsg, { t: 'buildingResult' }>): boolean {
    if (!this.pending || message.requestId !== this.pending) return false;
    this.pending = 0;
    if (message.ok) {
      this.setStatus('屋内布置已保存');
      this.sync();
    } else {
      this.setStatus(message.text ?? REASON_TEXT[message.reason ?? ''] ?? '屋内布置未通过');
    }
    return true;
  }

  dispose(): void {
    this.dialog.close();
    this.renderer?.setAnimationLoop(null);
    this.renderer?.dispose();
    this.room?.dispose();
    this.furniture?.dispose();
    this.dialog.remove();
  }
}

function fillSelect(select: HTMLSelectElement, options: readonly { value: string; label: string }[], value: string): void {
  select.innerHTML = options.map(option => `<option value="${option.value}">${option.label}</option>`).join('');
  if (options.some(option => option.value === value)) select.value = value;
}
