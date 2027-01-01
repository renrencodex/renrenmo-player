import * as THREE from 'three';
import {
  BUILDING_MATERIAL_ITEMS, BUILDING_MATERIALS, BUILDING_PART_DEFS, BUILDING_TONES, availableBuildingParts,
  buildingPartSize, pieceMaterialCost,
} from '@mmo/shared';
import type {
  BuildingBlueprintId, BuildingMaterialId, BuildingPartId, BuildingRotation, ClientMsg, ServerMsg,
} from '@mmo/shared';
import type { BuildingView } from './buildingView';

type BuildMode = 'place' | 'remove' | 'clear';

export interface BuildingPanelOptions {
  map: { size: number };
  view: BuildingView;
  camera: THREE.Camera;
  canvas: HTMLCanvasElement;
  send: (message: ClientMsg) => boolean;
  getCharacterId: () => number | undefined;
  getItems: () => Readonly<Record<string, number>> | null;
  getUnlocked: () => readonly BuildingBlueprintId[];
  openInterior: (buildingId: string) => void;
}

const REASON_TEXT: Record<string, string> = {
  dead: '角色已倒地，暂时不能营建',
  busy: '当前动作中，暂时不能营建',
  combat: '战斗保护中，暂时不能营建',
  missing: '营建目标不存在',
  notOwner: '只有屋主可以操作',
  bounds: '这里超出营建范围',
  material: '营建材料不足',
  bagFull: '行囊空间不足',
  range: '离营建位置太远',
  conflict: '与已有占位冲突',
};

export class BuildingPanel {
  private readonly root = document.createElement('div');
  private readonly toggleButton = document.createElement('button');
  private readonly panel = document.createElement('section');
  private readonly statusEl = document.createElement('div');
  private readonly costEl = document.createElement('div');
  private readonly targetSelect = document.createElement('select');
  private readonly partSelect = document.createElement('select');
  private readonly materialSelect = document.createElement('select');
  private readonly toneSelect = document.createElement('select');
  private readonly rotationSelect = document.createElement('select');
  private readonly layerSelect = document.createElement('select');
  private readonly raycaster = new THREE.Raycaster();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly point = new THREE.Vector3();
  private active = false;
  private mode: BuildMode = 'place';
  private requestId = 1;
  private part: BuildingPartId = 'wall_panel';
  private material: BuildingMaterialId = 'wood';

  constructor(private readonly options: BuildingPanelOptions) {
    this.root.className = 'building-ui';
    this.toggleButton.type = 'button';
    this.toggleButton.className = 'building-toggle';
    this.toggleButton.textContent = '营建';
    this.toggleButton.onclick = () => this.setActive(!this.active);
    this.panel.className = 'building-panel';
    this.panel.hidden = true;
    this.panel.innerHTML = `
      <header class="building-panel-head">
        <strong>营建模式</strong>
        <button type="button" class="building-close">关闭</button>
      </header>
      <div class="building-panel-modes">
        <button type="button" data-build-mode="place">放置</button>
        <button type="button" data-build-mode="remove">移除</button>
        <button type="button" data-build-mode="clear">清理</button>
      </div>
      <div class="building-panel-controls">
        <label class="building-panel-field"><span>目标</span><select data-building-target></select></label>
        <button type="button" class="building-interior-open">屋内布置</button>
        <label class="building-panel-field"><span>部件</span><select data-building-part></select></label>
        <label class="building-panel-field"><span>材料</span><select data-building-material></select></label>
        <label class="building-panel-field"><span>色调</span><select data-building-tone></select></label>
        <label class="building-panel-field"><span>朝向</span><select data-building-rotation></select></label>
        <label class="building-panel-field"><span>层号</span><select data-building-layer></select></label>
      </div>
      <div class="building-panel-cost" role="status"></div>
      <p class="building-panel-hint">点地面执行当前操作；调整视角请先关闭营建。</p>
      <div class="building-panel-status" role="status"></div>
    `;
    this.root.append(this.toggleButton, this.panel);
    document.body.append(this.root);
    this.targetSelect = this.panel.querySelector<HTMLSelectElement>('[data-building-target]')!;
    this.partSelect = this.panel.querySelector<HTMLSelectElement>('[data-building-part]')!;
    this.targetSelect.onchange = () => this.updateInteriorButton();
    this.materialSelect = this.panel.querySelector<HTMLSelectElement>('[data-building-material]')!;
    const toneSelect = this.toneSelect = this.panel.querySelector<HTMLSelectElement>('[data-building-tone]')!;
    const rotationSelect = this.rotationSelect = this.panel.querySelector<HTMLSelectElement>('[data-building-rotation]')!;
    const layerSelect = this.layerSelect = this.panel.querySelector<HTMLSelectElement>('[data-building-layer]')!;
    this.statusEl = this.panel.querySelector<HTMLDivElement>('.building-panel-status')!;
    this.costEl = this.panel.querySelector<HTMLDivElement>('.building-panel-cost')!;
    this.panel.querySelector<HTMLButtonElement>('.building-close')!.onclick = () => this.setActive(false);
    this.panel.querySelector<HTMLButtonElement>('.building-interior-open')!.onclick = () => {
      if (!this.targetSelect.value) {
        this.setStatus('请先选择目标');
        return;
      }
      this.options.openInterior(this.targetSelect.value);
    };
    this.panel.querySelectorAll<HTMLButtonElement>('[data-build-mode]').forEach(button => {
      button.onclick = () => {
        this.mode = button.dataset.buildMode as BuildMode;
        this.refreshModeButtons();
        this.setStatus(this.mode === 'place' ? '点地面放置体块' : this.mode === 'remove' ? '点体块所在格移除' : '点地面树木或石块清理');
      };
    });

    this.partSelect.onchange = () => { this.part = this.partSelect.value as BuildingPartId; this.refreshMaterials(); };
    this.refreshParts();
    fillSelect(toneSelect, BUILDING_TONES.map(tone => ({ value: String(tone.id), label: tone.name })), '0');
    fillSelect(rotationSelect, [
      { value: '0', label: '朝南（+Z）' }, { value: '1', label: '朝东（+X）' },
      { value: '2', label: '朝北（-Z）' }, { value: '3', label: '朝西（-X）' },
    ], '0');
    fillSelect(layerSelect, Array.from({ length: 8 }, (_, index) => ({
      value: String(index), label: `${index + 1} 层`,
    })), '0');
    this.refreshModeButtons();
    this.refreshTargets();
    window.addEventListener('pointerdown', this.onPointerDown, true);
  }

  private get view(): BuildingView { return this.options.view; }

  /** 图纸解锁变化后刷新可选部件；保留当前仍可用的部件。 */
  setUnlocked(): void {
    this.refreshParts();
  }

  private refreshParts(): void {
    const parts = availableBuildingParts(this.options.getUnlocked());
    if (!parts.includes(this.part)) this.part = parts[0]!;
    fillSelect(this.partSelect, parts.map(id => ({ value: id, label: BUILDING_PART_DEFS[id].name })), this.part);
    this.part = this.partSelect.value as BuildingPartId;
    this.refreshMaterials();
  }

  private updateInteriorButton(): void {
    const building = this.targetSelect.value ? this.view.overlay.building(this.targetSelect.value) : undefined;
    const own = !!building && building.ownerCharacterId === this.options.getCharacterId();
    const button = this.panel.querySelector<HTMLButtonElement>('.building-interior-open')!;
    button.textContent = building && !own ? '参观屋内' : '屋内布置';
    button.classList.toggle('visit', !!building && !own);
  }

  private refreshMaterials(): void {
    const part = BUILDING_PART_DEFS[this.part];
    if (!part.materials.includes(this.material)) this.material = part.materials[0]!;
    fillSelect(this.materialSelect, part.materials.map(id => ({ value: id, label: BUILDING_MATERIALS[id].name })), this.material);
    this.material = this.materialSelect.value as BuildingMaterialId;
    this.materialSelect.onchange = () => {
      this.material = this.materialSelect.value as BuildingMaterialId;
      this.refreshCost();
    };
    this.refreshCost();
  }

  /** 展示当前所选体块的逐项材料需求与行囊余量，材料不足时直接标红。 */
  refreshCost(): void {
    if (!this.costEl) return;
    const cost = pieceMaterialCost({ part: this.part, material: this.material, tone: 0, x: 0, y: 0, z: 0, rotation: 0 });
    const items = this.options.getItems();
    const entries = (Object.keys(cost) as (keyof typeof cost)[]).map(material => {
      const quantity = cost[material] ?? 0;
      const item = BUILDING_MATERIAL_ITEMS[material];
      const owned = items?.[item] ?? 0;
      const missing = owned < quantity;
      return `<span class="${missing ? 'missing' : ''}">${BUILDING_MATERIALS[material].name} ${owned}/${quantity}</span>`;
    });
    this.costEl.innerHTML = entries.join('');
  }

  private refreshModeButtons(): void {
    this.panel.querySelectorAll<HTMLButtonElement>('[data-build-mode]').forEach(button => {
      button.classList.toggle('active', button.dataset.buildMode === this.mode);
    });
  }

  refreshTargets(preferred?: string): void {
    const owner = this.options.getCharacterId();
    const buildings = this.view.overlay.list()
      .sort((a, b) => {
        const ownA = owner !== undefined && a.ownerCharacterId === owner ? 0 : 1;
        const ownB = owner !== undefined && b.ownerCharacterId === owner ? 0 : 1;
        return ownA - ownB || a.originX - b.originX || a.originZ - b.originZ || a.id.localeCompare(b.id);
      });
    const current = preferred ?? this.targetSelect.value;
    fillSelect(this.targetSelect, [
      { value: '', label: '新建营建' },
      ...buildings.map(building => ({
        value: building.id,
        label: `X${building.originX} Z${building.originZ} #${building.id.slice(0, 4)}${owner === undefined ? '' : building.ownerCharacterId === owner ? '（我的）' : '（他人）'}`,
      })),
    ], current);
    this.updateInteriorButton();
  }

  private setStatus(text: string): void {
    this.statusEl.textContent = text;
  }

  private setActive(active: boolean): void {
    this.active = active;
    this.panel.hidden = !active;
    this.toggleButton.classList.toggle('active', active);
    this.toggleButton.textContent = active ? '营建中' : '营建';
    if (active) {
      this.refreshTargets();
      this.refreshCost();
      this.setStatus(this.mode === 'place' ? '点地面放置体块' : this.mode === 'remove' ? '点体块所在格移除' : '点地面树木或石块清理');
    } else {
      this.setStatus('');
    }
  }

  get open(): boolean { return this.active; }

  private cellAt(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.options.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const ndc = new THREE.Vector2(
      (clientX - rect.left) / rect.width * 2 - 1,
      -(clientY - rect.top) / rect.height * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.options.camera);
    if (!this.raycaster.ray.intersectPlane(this.ground, this.point)) return null;
    const x = Math.floor(this.point.x), z = Math.floor(this.point.z);
    if (x < 0 || z < 0 || x >= this.options.map.size || z >= this.options.map.size) return null;
    return { x, z };
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (!this.active || event.target !== this.options.canvas) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    const cell = this.cellAt(event.clientX, event.clientY);
    if (!cell) {
      this.setStatus('这里在地图外');
      return;
    }
    this.actAt(cell.x, cell.z);
  };

  private actAt(x: number, z: number): void {
    if (this.mode === 'clear') {
      this.send({ t: 'buildingClear', requestId: this.requestId++, x, z });
      return;
    }
    const target = this.targetSelect.value;
    const y = Number(this.layerSelect.value);
    if (this.mode === 'remove') {
      if (!target) {
        this.setStatus('请先选择目标');
        return;
      }
      this.send({ t: 'buildingRemove', requestId: this.requestId++, buildingId: target, x, y, z });
      return;
    }
    const part = this.part;
    const material = this.material;
    const [width, , depth] = buildingPartSize(part, Number(this.rotationSelect.value) as BuildingRotation);
    if (x + width > this.options.map.size || z + depth > this.options.map.size) {
      this.setStatus('这里超出营建范围');
      return;
    }
    const rotation = Number(this.rotationSelect.value) as BuildingRotation;
    this.send({
      t: 'buildingPlace', requestId: this.requestId++, ...(target ? { buildingId: target } : {}),
      x, y, z, part, material, tone: Number(this.toneSelect.value), rotation,
    });
  }

  private send(message: ClientMsg): void {
    if (!this.options.send(message)) this.setStatus('连接已断开');
  }

  result(message: Extract<ServerMsg, { t: 'buildingResult' }>): void {
    if (message.ok) {
      if (message.buildingId) this.refreshTargets(message.buildingId);
      this.setStatus('营建操作已确认');
    } else {
      this.setStatus(message.text ?? REASON_TEXT[message.reason ?? ''] ?? '营建请求未通过');
    }
  }

  dispose(): void {
    window.removeEventListener('pointerdown', this.onPointerDown, true);
    this.root.remove();
  }
}

function fillSelect(select: HTMLSelectElement, options: readonly { value: string; label: string }[], value: string): void {
  select.innerHTML = options.map(option => `<option value="${option.value}">${option.label}</option>`).join('');
  if (options.some(option => option.value === value)) select.value = value;
}
