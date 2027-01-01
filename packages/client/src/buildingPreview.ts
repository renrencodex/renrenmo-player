import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import './buildingPreview.css';
import {
  BUILDING_FURNITURE_IDS, BUILDING_MATERIAL_IDS, BUILDING_MATERIALS, BUILDING_MAX_INTERIOR_FURNITURE, BUILDING_MAX_PIECES,
  BUILDING_MAX_WIDTH, BUILDING_MAX_DEPTH, BUILDING_MAX_LAYERS, BUILDING_PART_DEFS, BUILDING_PARTS, BUILDING_SCHEMA_VERSION,
  BUILDING_TONES, availableBuildingParts, blueprintBounds, blueprintCost, blueprintOccupancy, blueprintProblem,
  buildingFurnitureSize, buildingPartSize, pieceIndexAtCell, readBuildingUnlocks,
} from '@mmo/shared';
import type {
  BuildingBlueprint, BuildingBlueprintId, BuildingFurnitureId, BuildingInterior, BuildingMaterialId, BuildingPartId,
  BuildingPiece, BuildingRotation,
} from '@mmo/shared';
import { buildBuildingMesh } from './buildingMesh';
import type { BuildingMeshResult } from './buildingMesh';
import { buildInteriorFurniture, buildInteriorRoom, furnitureDisplayName } from './buildingInteriorMesh';
import type { InteriorMeshResult } from './buildingInteriorMesh';
import { BUILDING_SAMPLES } from './buildingSamples';

type EditorMode = 'place' | 'remove' | 'paint';

const root = document.getElementById('building-preview-root')!;
root.innerHTML = `
  <div class="building-preview">
    <div class="building-stage">
      <canvas id="building-canvas"></canvas>
      <div class="building-stage-hint">左键点地放置 / 移除 / 换色 · 拖动旋转镜头 · 滚轮或双指缩放</div>
    </div>
    <aside class="building-sidebar">
      <h1>营建离线原型 · 阶段 0</h1>
      <p>1 米网格 · 每套 ${BUILDING_MAX_WIDTH}×${BUILDING_MAX_DEPTH} 米 · 2 层 · 最多 ${BUILDING_MAX_PIECES} 体块。先验证规则、造型和操作体验，不接服务器。</p>
      <section class="building-section">
        <h2>预设蓝图</h2>
        <div id="building-presets" class="building-row"></div>
      </section>
      <section class="building-section">
        <h2>编辑模式</h2>
        <div id="building-modes" class="building-row">
          <button type="button" data-mode="place">放置</button>
          <button type="button" data-mode="remove">移除</button>
          <button type="button" data-mode="paint" class="exterior-only">改材质</button>
        </div>
        <div class="building-row" style="margin-top:6px">
          <button type="button" id="building-interior-toggle">屋内布置</button>
          <button type="button" id="building-save">保存图样</button>
          <button type="button" id="building-load">读取图样</button>
        </div>
        <div class="building-field exterior-only"><span>部件</span><select id="building-part"></select></div>
        <div class="building-field exterior-only"><span>材料</span><select id="building-material"></select></div>
        <div class="building-field interior-only" hidden><span>层号</span><select id="building-interior-floor"></select></div>
        <div class="building-field interior-only" hidden><span>家具</span><select id="building-interior-item"></select></div>
        <div class="building-field"><span>色调</span><select id="building-tone"></select></div>
        <div class="building-field"><span>朝向</span><select id="building-rotation"></select></div>
        <div class="building-field exterior-only"><span>层数</span><select id="building-layer"></select></div>
        <label class="building-check"><input type="checkbox" id="building-ember" /> 解锁余烬套（活动限定预览）</label>
        <div class="building-row" style="margin-top:8px">
          <button type="button" id="building-undo">撤销</button>
          <button type="button" id="building-clear">清空</button>
        </div>
      </section>
      <section class="building-section">
        <h2>规则与造价</h2>
        <div id="building-stats" class="building-stats"></div>
        <div id="building-status" class="building-status"></div>
      </section>
    </aside>
  </div>
`;

const canvas = document.getElementById('building-canvas') as HTMLCanvasElement;
const stage = canvas.parentElement as HTMLElement;
const partSelect = document.getElementById('building-part') as HTMLSelectElement;
const materialSelect = document.getElementById('building-material') as HTMLSelectElement;
const toneSelect = document.getElementById('building-tone') as HTMLSelectElement;
const rotationSelect = document.getElementById('building-rotation') as HTMLSelectElement;
const layerSelect = document.getElementById('building-layer') as HTMLSelectElement;
const emberCheck = document.getElementById('building-ember') as HTMLInputElement;
const statsEl = document.getElementById('building-stats') as HTMLElement;
const statusEl = document.getElementById('building-status') as HTMLElement;
const undoButton = document.getElementById('building-undo') as HTMLButtonElement;
const clearButton = document.getElementById('building-clear') as HTMLButtonElement;
const presetsEl = document.getElementById('building-presets') as HTMLElement;
const modesEl = document.getElementById('building-modes') as HTMLElement;
const interiorToggle = document.getElementById('building-interior-toggle') as HTMLButtonElement;
const saveButton = document.getElementById('building-save') as HTMLButtonElement;
const loadButton = document.getElementById('building-load') as HTMLButtonElement;
const interiorFloorSelect = document.getElementById('building-interior-floor') as HTMLSelectElement;
const interiorItemSelect = document.getElementById('building-interior-item') as HTMLSelectElement;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b2418);
scene.fog = new THREE.Fog(0x1b2418, 30, 55);

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
camera.position.set(17, 14, 20);
const controls = new OrbitControls(camera, canvas);
controls.target.set(6, 2.2, 6);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 4;
controls.maxDistance = 42;
controls.maxPolarAngle = Math.PI * 0.49;

const hemi = new THREE.HemisphereLight(0xdce6cb, 0x3b4230, 1.5);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1cf, 2.7);
sun.position.set(15, 24, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -16;
sun.shadow.camera.right = 16;
sun.shadow.camera.top = 16;
sun.shadow.camera.bottom = -16;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 60;
sun.shadow.bias = -0.0004;
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(12, 12),
  new THREE.MeshStandardMaterial({ color: 0x566143, roughness: 0.98 }),
);
ground.rotation.x = -Math.PI / 2;
ground.position.set(6, -0.01, 6);
ground.receiveShadow = true;
scene.add(ground);

const grid = new THREE.GridHelper(12, 12, 0x9e9a73, 0x4e5b40);
grid.position.set(6, 0.005, 6);
scene.add(grid);

const ghost = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshBasicMaterial({ color: 0xa4d68e, transparent: true, opacity: 0.28, depthWrite: false, wireframe: false }),
);
ghost.visible = false;
scene.add(ghost);
const ghostEdges = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
  new THREE.LineBasicMaterial({ color: 0xdff4cf, transparent: true, opacity: 0.85 }),
);
ghost.add(ghostEdges);

const interiorScene = new THREE.Scene();
interiorScene.background = new THREE.Color(0x1b1d17);
interiorScene.fog = new THREE.Fog(0x1b1d17, 26, 48);
const interiorHemi = new THREE.HemisphereLight(0xdce6cb, 0x3b4230, 1.35);
interiorScene.add(interiorHemi);
const interiorSun = new THREE.DirectionalLight(0xfff1cf, 2.5);
interiorSun.position.set(11, 15, 10);
interiorSun.target.position.set(6, 0, 6);
interiorSun.castShadow = true;
interiorSun.shadow.mapSize.set(1024, 1024);
interiorSun.shadow.camera.left = -9;
interiorSun.shadow.camera.right = 9;
interiorSun.shadow.camera.top = 9;
interiorSun.shadow.camera.bottom = -9;
interiorSun.shadow.camera.near = 1;
interiorSun.shadow.camera.far = 45;
interiorSun.shadow.bias = -0.0004;
interiorScene.add(interiorSun, interiorSun.target);
const interiorRoom = buildInteriorRoom();
interiorScene.add(interiorRoom.group);
const interiorGrid = new THREE.GridHelper(12, 12, 0x9e9a73, 0x4e5b40);
interiorGrid.position.set(6, 0.02, 6);
interiorScene.add(interiorGrid);

const state = {
  blueprint: cloneBlueprint(BUILDING_SAMPLES[0]!.blueprint),
  unlocked: readBuildingUnlocks(BUILDING_SAMPLES[0]!.unlocked),
  mode: 'place' as EditorMode,
  part: 'wall_panel' as BuildingPartId,
  material: 'wood' as BuildingMaterialId,
  tone: 0,
  rotation: 0 as BuildingRotation,
  layer: 0,
  view: 'exterior' as 'exterior' | 'interior',
  interiorFloor: 0 as 0 | 1,
  interiorItem: 'bed' as BuildingFurnitureId,
  undo: [] as BuildingBlueprint[],
};
let meshResult: BuildingMeshResult | null = null;
let interiorFurnitureResult: InteriorMeshResult | null = null;
let hoverCell: { x: number; z: number } | null = null;
let savedExteriorCamera: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;
const SAVE_KEY = 'renrenmmo:building-preview:v1';

function cloneBlueprint(blueprint: BuildingBlueprint): BuildingBlueprint {
  return JSON.parse(JSON.stringify(blueprint)) as BuildingBlueprint;
}

function setStatus(text: string): void {
  statusEl.textContent = text;
}

function pushUndo(): void {
  state.undo.push(cloneBlueprint(state.blueprint));
  if (state.undo.length > 30) state.undo.shift();
  undoButton.disabled = state.undo.length === 0;
}

function rebuildMesh(): void {
  if (meshResult) {
    scene.remove(meshResult.group);
    meshResult.dispose();
  }
  meshResult = buildBuildingMesh(state.blueprint);
  scene.add(meshResult.group);
  updatePanel();
}

function rebuildInterior(): void {
  if (interiorFurnitureResult) {
    interiorScene.remove(interiorFurnitureResult.group);
    interiorFurnitureResult.dispose();
  }
  interiorFurnitureResult = buildInteriorFurniture(state.blueprint.interior, state.interiorFloor);
  interiorScene.add(interiorFurnitureResult.group);
}

function cloneInterior(interior: BuildingInterior | undefined): BuildingInterior {
  return interior
    ? { floors: interior.floors.map(floor => ({ floor: floor.floor, furniture: floor.furniture.map(item => ({ ...item })) })) }
    : { floors: [] };
}

function totalFurniture(): number {
  return state.blueprint.interior?.floors.reduce((count, floor) => count + floor.furniture.length, 0) ?? 0;
}

function refreshInteriorFloorOptions(): void {
  fillSelect(interiorFloorSelect, [
    { value: '0', label: '第 1 层' }, { value: '1', label: '第 2 层' },
  ], String(state.interiorFloor));
  state.interiorFloor = Number(interiorFloorSelect.value) as 0 | 1;
}

function refreshInteriorItemOptions(): void {
  fillSelect(interiorItemSelect, BUILDING_FURNITURE_IDS.map(item => ({
    value: item, label: furnitureDisplayName(item),
  })), state.interiorItem);
  state.interiorItem = interiorItemSelect.value as BuildingFurnitureId;
}

function applyViewVisibility(): void {
  const interior = state.view === 'interior';
  for (const element of root.querySelectorAll<HTMLElement>('.exterior-only')) element.hidden = interior;
  for (const element of root.querySelectorAll<HTMLElement>('.interior-only')) element.hidden = !interior;
  interiorToggle.textContent = interior ? '回到外面' : '屋内布置';
  interiorToggle.classList.toggle('active', interior);
  if (interior && state.mode === 'paint') {
    state.mode = 'place';
    refreshModeButtons();
  }
}

function setView(view: 'exterior' | 'interior'): void {
  if (state.view === view) return;
  if (view === 'interior') {
    savedExteriorCamera = { position: camera.position.clone(), target: controls.target.clone() };
    state.view = 'interior';
    controls.target.set(6, 0.9, 6);
    camera.position.set(6, 9.5, 17);
    controls.minDistance = 4;
    controls.maxDistance = 32;
  } else {
    state.view = 'exterior';
    if (savedExteriorCamera) {
      camera.position.copy(savedExteriorCamera.position);
      controls.target.copy(savedExteriorCamera.target);
    }
    controls.minDistance = 4;
    controls.maxDistance = 42;
  }
  controls.update();
  ghost.visible = false;
  applyViewVisibility();
  rebuildInterior();
  updatePanel();
}

function updatePanel(): void {
  const blueprint = state.blueprint;
  const bounds = blueprintBounds(blueprint);
  const occupancy = blueprintOccupancy(blueprint);
  const cost = blueprintCost(blueprint);
  const problem = blueprintProblem(blueprint, { unlocked: state.unlocked, requireDoor: true, allowEmpty: true });
  const materials = BUILDING_MATERIAL_IDS
    .filter(id => (cost.materials[id] ?? 0) > 0)
    .map(id => `${BUILDING_MATERIALS[id].name}×${cost.materials[id]}`).join('、') || '无';
  const lines = [
    `体块：${blueprint.pieces.length} / ${BUILDING_MAX_PIECES}`,
    `外框：${bounds ? `${bounds.width}×${bounds.depth}×${bounds.height} 米` : '空'}`,
    `阻挡：移动 ${occupancy.movement.length} 格 · 视线 ${occupancy.sight.length} 格 · 门 ${occupancy.doors.length}`,
    `造价：${cost.gold} 金币（${materials}）`,
    `屋内：${totalFurniture()} / ${BUILDING_MAX_INTERIOR_FURNITURE} 件家具`,
    problem ? `<span class="bad">校验：${problem.message}</span>` : '<span class="good">校验：通过</span>',
    `<span class="muted">每套上限 ${BUILDING_MAX_WIDTH}×${BUILDING_MAX_DEPTH} 米 · ${BUILDING_MAX_LAYERS} 米高 · 最高 2 层</span>`,
  ];
  statsEl.innerHTML = lines.join('\n');
  undoButton.disabled = state.undo.length === 0;
}

function unlockedParts(): BuildingPartId[] {
  return availableBuildingParts(state.unlocked);
}

function fillSelect(select: HTMLSelectElement, options: readonly { value: string; label: string }[], value: string): void {
  select.innerHTML = options.map(option => `<option value="${option.value}">${option.label}</option>`).join('');
  if (options.some(option => option.value === value)) select.value = value;
}

function refreshPartOptions(keepSelection = true): void {
  const parts = unlockedParts();
  if (!parts.includes(state.part)) state.part = parts[0]!;
  fillSelect(partSelect, parts.map(part => ({ value: part, label: BUILDING_PARTS[part].name })), keepSelection ? state.part : parts[0]!);
  state.part = partSelect.value as BuildingPartId;
  refreshMaterialOptions();
}

function refreshMaterialOptions(): void {
  const part = BUILDING_PART_DEFS[state.part];
  if (!part.materials.includes(state.material)) state.material = part.materials[0]!;
  fillSelect(materialSelect, part.materials.map(material => ({ value: material, label: BUILDING_MATERIALS[material].name })), state.material);
  state.material = materialSelect.value as BuildingMaterialId;
}

function refreshToneOptions(): void {
  fillSelect(toneSelect, BUILDING_TONES.map(tone => ({ value: String(tone.id), label: tone.name })), String(state.tone));
  state.tone = Number(toneSelect.value);
}

function refreshRotationOptions(): void {
  fillSelect(rotationSelect, [
    { value: '0', label: '朝南（+Z）' }, { value: '1', label: '朝东（+X）' },
    { value: '2', label: '朝北（-Z）' }, { value: '3', label: '朝西（-X）' },
  ], String(state.rotation));
  state.rotation = Number(rotationSelect.value) as BuildingRotation;
}

function refreshLayerOptions(): void {
  fillSelect(layerSelect, Array.from({ length: BUILDING_MAX_LAYERS }, (_, index) => ({
    value: String(index), label: `${index + 1} 层（${index}–${index + 1} 米）`,
  })), String(state.layer));
  state.layer = Number(layerSelect.value);
}

function refreshModeButtons(): void {
  for (const button of modesEl.querySelectorAll<HTMLButtonElement>('button')) {
    button.classList.toggle('active', button.dataset.mode === state.mode);
  }
}

function setBlueprint(blueprint: BuildingBlueprint, unlocked?: readonly BuildingBlueprintId[]): void {
  state.blueprint = blueprint;
  if (unlocked) {
    state.unlocked = readBuildingUnlocks(unlocked);
    emberCheck.checked = state.unlocked.includes('ember');
  }
  refreshPartOptions();
  rebuildInterior();
  rebuildMesh();
}

function pieceAtCell(x: number, z: number): number {
  const direct = pieceIndexAtCell(state.blueprint, x, state.layer, z);
  if (direct >= 0) return direct;
  for (let y = BUILDING_MAX_LAYERS - 1; y >= 0; y--) {
    const index = pieceIndexAtCell(state.blueprint, x, y, z);
    if (index >= 0) return index;
  }
  return -1;
}

function candidatePiece(x: number, z: number): BuildingPiece {
  return { part: state.part, material: state.material, tone: state.tone, x, y: state.layer, z, rotation: state.rotation };
}

function placeAt(x: number, z: number): void {
  const piece = candidatePiece(x, z);
  const next: BuildingBlueprint = { ...state.blueprint, pieces: [...state.blueprint.pieces, piece] };
  const problem = blueprintProblem(next, { unlocked: state.unlocked, requireDoor: false, allowEmpty: false });
  if (problem) {
    setStatus(`无法放置：${problem.message}`);
    return;
  }
  pushUndo();
  state.blueprint = next;
  setStatus(`已放置 ${BUILDING_PARTS[piece.part].name}`);
  rebuildMesh();
}

function removeAt(x: number, z: number): void {
  const index = pieceAtCell(x, z);
  if (index < 0) {
    setStatus('该位置没有体块');
    return;
  }
  const piece = state.blueprint.pieces[index]!;
  pushUndo();
  state.blueprint = { ...state.blueprint, pieces: state.blueprint.pieces.filter((_, i) => i !== index) };
  setStatus(`已移除 ${BUILDING_PARTS[piece.part].name}`);
  rebuildMesh();
}

function paintAt(x: number, z: number): void {
  const index = pieceAtCell(x, z);
  if (index < 0) {
    setStatus('该位置没有可改材质的体块');
    return;
  }
  const piece = state.blueprint.pieces[index]!;
  const part = BUILDING_PART_DEFS[piece.part];
  if (!part.materials.includes(state.material)) {
    setStatus(`${part.name} 不能使用 ${BUILDING_MATERIALS[state.material].name}`);
    return;
  }
  const updated: BuildingPiece = { ...piece, material: state.material, tone: state.tone };
  const pieces = state.blueprint.pieces.slice();
  pieces[index] = updated;
  const next: BuildingBlueprint = { ...state.blueprint, pieces };
  const problem = blueprintProblem(next, { unlocked: state.unlocked, requireDoor: false, allowEmpty: true });
  if (problem) {
    setStatus(`无法改材质：${problem.message}`);
    return;
  }
  pushUndo();
  state.blueprint = next;
  setStatus(`已改材质：${part.name} → ${BUILDING_MATERIALS[state.material].name}`);
  rebuildMesh();
}

function placeFurnitureAt(x: number, z: number): void {
  if (totalFurniture() >= BUILDING_MAX_INTERIOR_FURNITURE) {
    setStatus('家具数量已达上限');
    return;
  }
  const interior = cloneInterior(state.blueprint.interior);
  let floor = interior.floors.find(entry => entry.floor === state.interiorFloor);
  if (!floor) {
    floor = { floor: state.interiorFloor, furniture: [] };
    interior.floors.push(floor);
  }
  floor.furniture.push({ item: state.interiorItem, x, z, rotation: state.rotation, tone: state.tone });
  const next: BuildingBlueprint = { ...state.blueprint, interior };
  const problem = blueprintProblem(next, { unlocked: state.unlocked, requireDoor: false, allowEmpty: true });
  if (problem) {
    setStatus(`无法放置家具：${problem.message}`);
    return;
  }
  pushUndo();
  state.blueprint = next;
  setStatus(`已放置 ${furnitureDisplayName(state.interiorItem)}`);
  rebuildInterior();
  updatePanel();
}

function removeFurnitureAt(x: number, z: number): void {
  const floor = state.blueprint.interior?.floors.find(entry => entry.floor === state.interiorFloor);
  if (!floor?.furniture.length) {
    setStatus('该位置没有家具');
    return;
  }
  let index = -1;
  for (let i = floor.furniture.length - 1; i >= 0; i--) {
    const item = floor.furniture[i]!;
    const [width, depth] = buildingFurnitureSize(item.item, item.rotation);
    if (x >= item.x && x < item.x + width && z >= item.z && z < item.z + depth) { index = i; break; }
  }
  if (index < 0) {
    setStatus('该位置没有家具');
    return;
  }
  const interior = cloneInterior(state.blueprint.interior);
  const target = interior.floors.find(entry => entry.floor === state.interiorFloor)!;
  const removed = target.furniture.splice(index, 1)[0]!;
  pushUndo();
  state.blueprint = { ...state.blueprint, interior };
  setStatus(`已移除 ${furnitureDisplayName(removed.item)}`);
  rebuildInterior();
  updatePanel();
}

function clickAt(x: number, z: number): void {
  if (state.view === 'interior') {
    if (state.mode === 'remove') removeFurnitureAt(x, z);
    else placeFurnitureAt(x, z);
    return;
  }
  if (state.mode === 'place') placeAt(x, z);
  else if (state.mode === 'remove') removeAt(x, z);
  else paintAt(x, z);
}

const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function cellFromPointer(event: PointerEvent): { x: number; z: number } | null {
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1,
  );
  raycaster.setFromCamera(ndc, camera);
  const hit = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(groundPlane, hit)) return null;
  const x = Math.floor(hit.x), z = Math.floor(hit.z);
  if (x < 0 || x >= BUILDING_MAX_WIDTH || z < 0 || z >= BUILDING_MAX_DEPTH) return null;
  return { x, z };
}

function updateGhost(): void {
  if (!hoverCell || state.mode !== 'place' || state.view !== 'exterior') {
    ghost.visible = false;
    return;
  }
  const [sx, sy, sz] = buildingPartSize(state.part, state.rotation);
  ghost.visible = true;
  ghost.position.set(hoverCell.x + sx / 2, state.layer + sy / 2, hoverCell.z + sz / 2);
  ghost.scale.set(sx * 0.96, sy * 0.94, sz * 0.96);
  const piece = candidatePiece(hoverCell.x, hoverCell.z);
  const problem = blueprintProblem({ ...state.blueprint, pieces: [...state.blueprint.pieces, piece] },
    { unlocked: state.unlocked, requireDoor: false, allowEmpty: false });
  (ghost.material as THREE.MeshBasicMaterial).color.setHex(problem ? 0xc85c48 : 0xa4d68e);
  (ghostEdges.material as THREE.LineBasicMaterial).color.setHex(problem ? 0xffb2a2 : 0xdff4cf);
}

let pointerDown: { x: number; y: number; id: number } | null = null;
let multiTouch = false;

canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 && event.pointerType === 'mouse') return;
  pointerDown = { x: event.clientX, y: event.clientY, id: event.pointerId };
  multiTouch = false;
});
canvas.addEventListener('pointermove', event => {
  if (pointerDown && pointerDown.id === event.pointerId && Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 6) {
    // 拖动镜头时隐藏落点提示，避免干扰判断。
    multiTouch = true;
  }
  if (event.pointerType === 'mouse' || !multiTouch) {
    hoverCell = cellFromPointer(event);
    updateGhost();
  }
}, { passive: true });
canvas.addEventListener('pointerup', event => {
  if (!pointerDown || pointerDown.id !== event.pointerId) return;
  const moved = Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y);
  pointerDown = null;
  if (event.button !== 0 && event.pointerType === 'mouse') return;
  if (moved > 6 || multiTouch) return;
  const cell = cellFromPointer(event);
  if (cell) clickAt(cell.x, cell.z);
});
canvas.addEventListener('pointerleave', () => {
  hoverCell = null;
  ghost.visible = false;
});

presetsEl.innerHTML = BUILDING_SAMPLES.map(sample =>
  `<button type="button" data-sample="${sample.id}">${sample.name}</button>`).join('');
presetsEl.addEventListener('click', event => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-sample]');
  if (!button) return;
  const sample = BUILDING_SAMPLES.find(item => item.id === button.dataset.sample);
  if (!sample) return;
  state.undo = [];
  setBlueprint(cloneBlueprint(sample.blueprint), sample.unlocked);
  setStatus(`已载入预设：${sample.name}`);
});

modesEl.addEventListener('click', event => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-mode]');
  if (!button) return;
  state.mode = button.dataset.mode as EditorMode;
  refreshModeButtons();
  updateGhost();
});

partSelect.addEventListener('change', () => {
  state.part = partSelect.value as BuildingPartId;
  refreshMaterialOptions();
  updateGhost();
});
materialSelect.addEventListener('change', () => {
  state.material = materialSelect.value as BuildingMaterialId;
  updateGhost();
});
toneSelect.addEventListener('change', () => {
  state.tone = Number(toneSelect.value);
  updateGhost();
});
rotationSelect.addEventListener('change', () => {
  state.rotation = Number(rotationSelect.value) as BuildingRotation;
  updateGhost();
});
layerSelect.addEventListener('change', () => {
  state.layer = Number(layerSelect.value);
  updateGhost();
});
emberCheck.addEventListener('change', () => {
  state.unlocked = emberCheck.checked ? readBuildingUnlocks(['base', 'ember']) : readBuildingUnlocks(['base']);
  refreshPartOptions();
  rebuildMesh();
  const problem = blueprintProblem(state.blueprint, { unlocked: state.unlocked, requireDoor: true, allowEmpty: true });
  if (problem?.code === 'lockedPart') setStatus('当前蓝图含未解锁的余烬部件，请重新选上或移除对应体块');
});
undoButton.addEventListener('click', () => {
  const previous = state.undo.pop();
  if (!previous) return;
  state.blueprint = previous;
  setStatus('已撤销');
  rebuildInterior();
  rebuildMesh();
});
clearButton.addEventListener('click', () => {
  if (!state.blueprint.pieces.length && !state.blueprint.interior) return;
  pushUndo();
  state.blueprint = { version: BUILDING_SCHEMA_VERSION, pieces: [] };
  setStatus('已清空，可从空蓝图开始搭建');
  rebuildInterior();
  rebuildMesh();
});
interiorFloorSelect.addEventListener('change', () => {
  state.interiorFloor = Number(interiorFloorSelect.value) as 0 | 1;
  rebuildInterior();
  updatePanel();
});
interiorItemSelect.addEventListener('change', () => {
  state.interiorItem = interiorItemSelect.value as BuildingFurnitureId;
});
interiorToggle.addEventListener('click', () => setView(state.view === 'interior' ? 'exterior' : 'interior'));
saveButton.addEventListener('click', () => {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ blueprint: state.blueprint, unlocked: state.unlocked }));
    setStatus('图样已保存到本机');
  } catch {
    setStatus('保存失败');
  }
});
loadButton.addEventListener('click', () => {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) {
      setStatus('没有已保存的图样');
      return;
    }
    const parsed = JSON.parse(raw) as { blueprint?: unknown; unlocked?: unknown };
    const unlocked = readBuildingUnlocks(parsed.unlocked);
    const blueprint = parsed.blueprint as BuildingBlueprint;
    const problem = blueprintProblem(blueprint, { unlocked, requireDoor: false, allowEmpty: true });
    if (problem) {
      setStatus(`读取失败：${problem.message}`);
      return;
    }
    state.undo = [];
    state.blueprint = cloneBlueprint(blueprint);
    state.unlocked = unlocked;
    emberCheck.checked = unlocked.includes('ember');
    refreshPartOptions();
    rebuildInterior();
    rebuildMesh();
    setStatus('已读取本机图样');
  } catch {
    setStatus('读取失败');
  }
});

function resizeRenderer(): void {
  const width = Math.max(1, stage.clientWidth);
  const height = Math.max(1, stage.clientHeight);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resizeRenderer).observe(stage);
window.addEventListener('resize', resizeRenderer);
resizeRenderer();

refreshModeButtons();
refreshToneOptions();
refreshRotationOptions();
refreshLayerOptions();
refreshInteriorFloorOptions();
refreshInteriorItemOptions();
applyViewVisibility();
emberCheck.checked = state.unlocked.includes('ember');
setBlueprint(state.blueprint, state.unlocked);
setStatus('已载入示例，可点地放置或拖动镜头');
updatePanel();

function animate(): void {
  requestAnimationFrame(animate);
  controls.update();
  ghost.visible = ghost.visible && state.mode === 'place' && state.view === 'exterior';
  renderer.render(state.view === 'interior' ? interiorScene : scene, camera);
}
animate();
