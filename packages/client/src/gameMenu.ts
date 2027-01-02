import { ANCIENT_DRAGON, AVATAR_HAIRSTYLES, BACK_NAMES, BODY_TYPE_NAMES, FACTION_NAMES, FRAME_NAMES, MODEL_NAMES, MOUNT_NAMES, MONSTERS, MONSTER_AFFIXES, PVP_DISCONNECT_MS, REGULAR_MONSTER_KINDS, SKIN_TONES, TITLE_NAMES, monsterLevelTitle, monsterResistances, skinToneFor, VILLAGE_NAMES } from '@mmo/shared';
import type { DamageTag, MonsterAffixId } from '@mmo/shared';
import type { BackId, CharacterProfile, FrameId, MountId, TitleId } from '@mmo/shared';
import type { CameraRig } from './camera';
import { DEFAULT_SETTINGS, VOLUME_KEYS, VOLUME_LABELS } from './settings';
import { controlPreset, matchingControlPreset } from './controlPresets';
import type { FrameRate, GameSettings, HudScale, QualityMode, SpaceAction } from './settings';
import { factionCrest, uiIcon } from './ui';
import { setPortraitImage } from './portraits';
import { PasswordForm } from './passwordForm';

const CAMERA_STEP = 5;
const ZOOM_STEP_METRES = 2;
type MenuPage = 'account' | 'system' | 'guide' | 'bestiary' | 'about' | 'confirm' | 'password';

export interface MenuStyleSummary {
  frame: FrameId | null;
  title: TitleId | null;
  frames: readonly FrameId[];
  titles: readonly TitleId[];
  mount: MountId | null;
  mounts: readonly MountId[];
  back: BackId | null;
  backs: readonly BackId[];
}

export class GameMenu {
  private camera: CameraRig | null = null;
  private readonly zoom: HTMLInputElement;
  private readonly near: HTMLButtonElement;
  private readonly far: HTMLButtonElement;
  private readonly distance: HTMLOutputElement;
  private readonly pitch: HTMLElement;
  onClose?: () => void;
  onLogout?: () => void;
  onEditAppearance?: () => void;
  onEditActions?: () => void;
  onSelectFrame?: (frame: FrameId | null) => void;
  onSelectTitle?: (title: TitleId | null) => void;
  onSelectBack?: (back: BackId | null) => void;
  onMount?: (mount: MountId | null) => void;
  onChange?: (change: Partial<GameSettings>) => void;
  readonly password: PasswordForm;
  private readonly styleRoot: HTMLElement;
  private readonly frameOverlay: HTMLElement;
  private readonly titlePreview: HTMLElement;
  private styleState: MenuStyleSummary = { frame: null, title: null, frames: [], titles: [], mount: null, mounts: [], back: null, backs: [] };
  private styleNote: HTMLElement | null = null;
  private readonly sfxEnabled: HTMLInputElement;
  private readonly soundToggle: HTMLButtonElement;
  private readonly musicEnabled: HTMLInputElement;
  private readonly volumes: ((settings: GameSettings) => void)[];
  private readonly showStats: HTMLInputElement;
  private readonly combatFeedback: HTMLInputElement;
  private readonly autoAttack: HTMLInputElement;
  private readonly autoPickup: HTMLInputElement;
  private readonly quality: NodeListOf<HTMLInputElement>;
  private readonly frameRates: NodeListOf<HTMLInputElement>;
  private readonly scales: NodeListOf<HTMLInputElement>;
  private readonly spaceActions: NodeListOf<HTMLInputElement>;
  private readonly controlPresets: NodeListOf<HTMLInputElement>;
  private readonly controlHint: HTMLElement;
  private readonly guideControl: HTMLElement;

  constructor(readonly element: HTMLDialogElement) {
    this.password = new PasswordForm(element.querySelector<HTMLFormElement>('#password-form')!);
    this.styleRoot = element.querySelector('#menu-style')!;
    this.frameOverlay = element.querySelector('#menu-portrait-frame')!;
    this.titlePreview = element.querySelector('#menu-title-preview')!;
    this.renderStyle();
    this.renderBestiary();
    element.addEventListener('close', () => { if (!element.open) this.password.reset(); });
    element.querySelector('#menu-title')!.prepend(uiIcon('settings'));
    const close = element.querySelector<HTMLButtonElement>('.panel-close')!;
    close.append(uiIcon('close'));
    close.onclick = () => this.onClose?.();
    this.soundToggle = element.querySelector<HTMLButtonElement>('#menu-sound-toggle')!;
    this.soundToggle.append(
      uiIcon('sound', 'menu-sound-on'),
      uiIcon('mute', 'menu-sound-off'),
      document.createTextNode('音效'),
    );
    this.soundToggle.onclick = () => this.onChange?.({ sfxEnabled: !this.sfxEnabled.checked });
    element.addEventListener('cancel', (ev) => {
      ev.preventDefault();
      this.onClose?.();
    });
    const tabs = [...element.querySelectorAll<HTMLButtonElement>('.menu-tabs button')];
    for (const tab of tabs) {
      const page = tab.getAttribute('aria-controls')!.slice('menu-'.length) as MenuPage;
      tab.onclick = () => this.page(page);
    }
    element.querySelector<HTMLElement>('.menu-tabs')!.onkeydown = (ev) => {
      const current = tabs.indexOf(ev.target as HTMLButtonElement);
      if (current < 0) return;
      let next: number;
      if (ev.key === 'Home') next = 0;
      else if (ev.key === 'End') next = tabs.length - 1;
      else if (ev.key === 'ArrowLeft') next = (current - 1 + tabs.length) % tabs.length;
      else if (ev.key === 'ArrowRight') next = (current + 1) % tabs.length;
      else if (ev.key === 'ArrowUp') next = (current - 1 + tabs.length) % tabs.length;
      else if (ev.key === 'ArrowDown') next = (current + 1) % tabs.length;
      else return;
      ev.preventDefault();
      tabs[next].click();
      tabs[next].focus();
    };
    this.button('#menu-switch').onclick = () => {
      this.page('confirm');
      this.button('#menu-cancel').focus();
    };
    this.button('#menu-cancel').onclick = () => {
      this.page('account');
      this.button('#menu-switch').focus();
    };
    this.button('#menu-logout').onclick = () => this.onLogout?.();
    this.button('#menu-appearance').onclick = () => this.onEditAppearance?.();
    this.button('#menu-action-bar').onclick = () => this.onEditActions?.();
    this.button('#menu-change-password').onclick = () => {
      this.page('password');
      this.password.focus();
    };
    this.button('#password-back').onclick = () => {
      this.page('account');
      this.button('#menu-change-password').focus();
    };
    element.querySelector('#menu-pvp-note')!.textContent =
      `PvP 交战后退出，角色最多仍会在场上停留 ${PVP_DISCONNECT_MS / 1000} 秒。`;

    element.addEventListener('change', () => this.syncRadioLabels());
    this.sfxEnabled = element.querySelector('input[name="sfxEnabled"]')!;
    this.musicEnabled = element.querySelector('input[name="musicEnabled"]')!;
    this.sfxEnabled.onchange = () => this.onChange?.({ sfxEnabled: this.sfxEnabled.checked });
    this.musicEnabled.onchange = () => this.onChange?.({ musicEnabled: this.musicEnabled.checked });
    const levels = element.querySelector('#audio-levels')!;
    this.volumes = VOLUME_KEYS.map(key => {
      const row = document.createElement('div');
      row.className = 'menu-volume';
      const label = document.createElement('label');
      label.textContent = VOLUME_LABELS[key];
      const input = document.createElement('input');
      input.type = 'range';
      input.min = '0';
      input.max = '100';
      input.step = '1';
      input.name = key;
      input.id = label.htmlFor = 'menu-' + key;
      const percent = document.createElement('output');
      percent.htmlFor.add(input.id);
      row.append(label, input, percent);
      levels.append(row);
      input.oninput = () => this.onChange?.({ [key]: input.valueAsNumber });
      return (settings: GameSettings) => {
        input.disabled = key === 'musicVolume' ? !settings.musicEnabled : key !== 'volume' && !settings.sfxEnabled;
        input.valueAsNumber = settings[key];
        percent.value = settings[key] + '%';
        input.setAttribute('aria-valuetext', percent.value);
        input.style.setProperty('--range-fill', percent.value);
      };
    });
    this.showStats = element.querySelector('input[name="showStats"]')!;
    this.combatFeedback = element.querySelector('input[name="combatFeedback"]')!;
    this.combatFeedback.onchange = () => this.onChange?.({ combatFeedback: this.combatFeedback.checked });
    this.autoAttack = element.querySelector('input[name="autoAttack"]')!;
    this.autoPickup = element.querySelector('input[name="autoPickup"]')!;
    this.quality = element.querySelectorAll('input[name="quality"]');
    this.frameRates = element.querySelectorAll('input[name="frameRate"]');
    this.scales = element.querySelectorAll('input[name="hudScale"]');
    this.spaceActions = element.querySelectorAll('input[name="spaceAction"]');
    this.controlPresets = element.querySelectorAll('input[name="controlPreset"]');
    this.controlHint = element.querySelector('#control-mode-hint')!;
    this.guideControl = element.querySelector('#guide-control-preset')!;
    this.showStats.onchange = () => this.onChange?.({ showStats: this.showStats.checked });
    this.autoAttack.onchange = () => this.onChange?.({ autoAttack: this.autoAttack.checked });
    this.autoPickup.onchange = () => this.onChange?.({ autoPickup: this.autoPickup.checked });
    for (const radio of this.quality) radio.onchange = () => this.onChange?.({ quality: radio.value as QualityMode });
    for (const radio of this.frameRates) radio.onchange = () => this.onChange?.({ frameRate: radio.value as FrameRate });
    for (const radio of this.scales) radio.onchange = () => this.onChange?.({ hudScale: Number(radio.value) as HudScale });
    for (const radio of this.spaceActions) radio.onchange = () => this.onChange?.({ spaceAction: radio.value as SpaceAction });
    for (const radio of this.controlPresets) radio.onchange = () => {
      const preset = controlPreset(radio.value);
      if (preset) this.onChange?.({ ...preset.settings });
    };
    this.button('#camera-left').onclick = () => this.camera?.rotateBy(-CAMERA_STEP, 0);
    this.button('#camera-right').onclick = () => this.camera?.rotateBy(CAMERA_STEP, 0);
    this.button('#camera-up').onclick = () => this.camera?.rotateBy(0, CAMERA_STEP);
    this.button('#camera-down').onclick = () => this.camera?.rotateBy(0, -CAMERA_STEP);
    this.button('#camera-reset').onclick = () => this.camera?.resetAngles();
    this.zoom = element.querySelector('#camera-zoom')!;
    this.distance = element.querySelector('#camera-distance')!;
    this.pitch = element.querySelector('#camera-pitch')!;
    this.near = this.button('#camera-near');
    this.far = this.button('#camera-far');
    this.near.onclick = () => this.camera?.zoomTo(this.camera.zoomRange.value - ZOOM_STEP_METRES);
    this.far.onclick = () => this.camera?.zoomTo(this.camera.zoomRange.value + ZOOM_STEP_METRES);
    this.zoom.oninput = () => this.camera?.zoomTo(this.zoom.valueAsNumber);
    this.button('#menu-defaults').onclick = () => this.onChange?.(DEFAULT_SETTINGS);
  }

  setCamera(camera: CameraRig | null): void {
    if (this.camera) this.camera.onViewChange = undefined;
    this.camera = camera;
    if (camera) camera.onViewChange = () => {
      if (this.element.open && !this.element.querySelector<HTMLElement>('#menu-system')!.hidden) this.updateCamera();
    };
  }

  private updateCamera(): void {
    if (!this.camera) return;
    const { min, max, value } = this.camera.zoomRange;
    const metres = Number(value.toFixed(1)) + ' 米';
    this.pitch.textContent = `俯角 ${Math.round(this.camera.pitchDegrees)}°`;
    this.distance.value = '距离 ' + metres;
    this.zoom.min = String(min);
    this.zoom.max = String(max);
    this.zoom.valueAsNumber = value;
    this.zoom.setAttribute('aria-valuetext', metres);
    this.zoom.style.setProperty('--range-fill', (max > min ? (value - min) / (max - min) * 100 : 0) + '%');
    this.zoom.disabled = max <= min;
    this.near.disabled = value <= min + 1e-6;
    this.far.disabled = value >= max - 1e-6;
  }

  setCharacter(name: string, { faction, appearance }: CharacterProfile): void {
    const { model, body, hair } = appearance;
    this.element.querySelector('#menu-name')!.textContent = name;
    this.password.setUsername(name);
    this.element.querySelector<HTMLElement>('.unit-portrait')!.dataset.portrait = model;
    this.element.querySelector('#menu-faction')!.replaceChildren(factionCrest(faction), FACTION_NAMES[faction]);
    this.element.querySelector('#menu-village')!.textContent = VILLAGE_NAMES[faction];
    this.element.querySelector('#menu-body')!.textContent = `${MODEL_NAMES[model]} · ${BODY_TYPE_NAMES[body]}`;
    const styles: Readonly<Record<string, string>> = AVATAR_HAIRSTYLES;
    this.element.querySelector('#menu-hair')!.textContent = Object.hasOwn(styles, hair) ? styles[hair] : '旧版发型';
    this.element.querySelector('#menu-skin')!.textContent = SKIN_TONES[skinToneFor(name, appearance)].name;
  }

  setPortrait(image: string | null): void {
    setPortraitImage(this.element.querySelector<HTMLElement>('.unit-portrait')!, image);
  }

  setStyle(style: MenuStyleSummary | null): void {
    this.styleState = style
      ? { frame: style.frame, title: style.title, frames: [...style.frames], titles: [...style.titles], mount: style.mount, mounts: [...style.mounts], back: style.back, backs: [...style.backs] }
      : { frame: null, title: null, frames: [], titles: [], mount: null, mounts: [], back: null, backs: [] };
    this.renderStyle();
  }

  /** 菜单里尝试骑乘失败（如战斗中）时在列表下方给出原因，成功切换外观后自动清除。 */
  setStyleNote(text: string | null): void {
    if (!this.styleNote) return;
    this.styleNote.textContent = text ?? '';
    this.styleNote.hidden = !text;
  }

  private renderStyle(): void {
    const { frame, title, frames, titles, mount, mounts, back, backs } = this.styleState;
    const frameShown = frame === 'newyear' || frame === 'spring';
    this.frameOverlay.hidden = !frameShown;
    this.frameOverlay.classList.toggle('newyear', frame === 'newyear');
    this.frameOverlay.classList.toggle('spring', frame === 'spring');
    this.titlePreview.className = 'menu-title-preview';
    this.titlePreview.replaceChildren();
    if (title === 'newyear' || title === 'spring' || title === 'springMaster') {
      const img = document.createElement('img');
      img.src = `${import.meta.env.BASE_URL}ui/${title}-title.png`;
      img.alt = TITLE_NAMES[title];
      img.draggable = false;
      this.titlePreview.append(img);
      this.titlePreview.classList.add(title);
      this.titlePreview.hidden = false;
    } else if (title === 'river') {
      this.titlePreview.textContent = TITLE_NAMES.river;
      this.titlePreview.classList.add('river');
      this.titlePreview.hidden = false;
    } else this.titlePreview.hidden = true;

    const fragment = document.createDocumentFragment();
    const head = document.createElement('div');
    head.className = 'menu-style-head';
    const heading = document.createElement('strong');
    heading.textContent = '头像框、称号、背饰与坐骑';
    const hint = document.createElement('span');
    hint.textContent = '在「岁启新元」或「年兽闹春」活动兑换，活动结束后仍可在这里佩戴或骑乘';
    head.append(heading, hint);
    fragment.append(head);
    const list = document.createElement('div');
    list.className = 'menu-style-list';
    for (const id of Object.keys(FRAME_NAMES) as FrameId[]) {
      const owned = frames.includes(id), equipped = frame === id;
      list.append(this.styleRow('头像框', FRAME_NAMES[id], equipped, owned, equipped ? '卸下' : '佩戴',
        equipped ? `卸下头像框 ${FRAME_NAMES[id]}` : `佩戴头像框 ${FRAME_NAMES[id]}`,
        () => this.onSelectFrame?.(equipped ? null : id)));
    }
    for (const id of Object.keys(TITLE_NAMES) as TitleId[]) {
      const owned = titles.includes(id), equipped = title === id;
      list.append(this.styleRow('称号', TITLE_NAMES[id], equipped, owned, equipped ? '卸下' : '佩戴',
        equipped ? `卸下称号 ${TITLE_NAMES[id]}` : `佩戴称号 ${TITLE_NAMES[id]}`,
        () => this.onSelectTitle?.(equipped ? null : id)));
    }
    for (const id of Object.keys(BACK_NAMES) as BackId[]) {
      const owned = backs.includes(id), equipped = back === id;
      list.append(this.styleRow('背饰', BACK_NAMES[id], equipped, owned, equipped ? '卸下' : '佩戴',
        equipped ? `卸下背饰 ${BACK_NAMES[id]}` : `佩戴背饰 ${BACK_NAMES[id]}`,
        () => this.onSelectBack?.(equipped ? null : id)));
    }
    for (const id of Object.keys(MOUNT_NAMES) as MountId[]) {
      const owned = mounts.includes(id), riding = mount === id;
      list.append(this.styleRow('坐骑', MOUNT_NAMES[id], riding, owned, riding ? '下马' : '骑乘',
        riding ? `解除骑乘 ${MOUNT_NAMES[id]}` : `骑乘 ${MOUNT_NAMES[id]}`,
        () => this.onMount?.(riding ? null : id), '骑乘中'));
    }
    fragment.append(list);
    const note = document.createElement('p');
    note.className = 'menu-style-note';
    note.setAttribute('role', 'status');
    note.hidden = true;
    this.styleNote = note;
    fragment.append(note);
    this.styleRoot.replaceChildren(fragment);
  }

  /** 怪物图鉴：直接从共享数据生成，显示各等级技能、优缺点与抗性。 */
  private renderBestiary(): void {
    const root = this.element.querySelector<HTMLElement>('#menu-bestiary-content');
    if (!root) return;
    const tagName: Record<DamageTag, string> = { melee: '近战', ranged: '远程', fire: '火焰', frost: '寒霜', arcane: '奥术', dot: '持续伤害' };
    const fragment = document.createDocumentFragment();
    const makeCard = (title: string, subtitle: string, body: string, extra: HTMLElement[] = []) => {
      const card = document.createElement('article');
      card.className = 'bestiary-card';
      const h = document.createElement('h3'); h.textContent = title;
      const p = document.createElement('div'); p.className = 'bestiary-role'; p.textContent = subtitle;
      const text = document.createElement('p'); text.textContent = body;
      card.append(h, p, text, ...extra);
      fragment.append(card);
    };
    for (const kind of REGULAR_MONSTER_KINDS) {
      const def = MONSTERS[kind];
      const res = monsterResistances(kind, 30);
      const resistText = Object.entries(res).map(([tag, value]) => `${tagName[tag as DamageTag] ?? tag}${(value ?? 0) > 0 ? '易伤' : '抗性'}`).join('、');
      const skills = document.createElement('div');
      skills.className = 'bestiary-skills';
      for (const skill of def.skills) {
        const row = document.createElement('div');
        row.textContent = `Lv.${skill.unlockLevel} ${skill.name}：${skill.description}`;
        skills.append(row);
      }
      makeCard(def.name, `Lv.1–30 可出现 · ${def.role} · 等级称号：${monsterLevelTitle(1)} / ${monsterLevelTitle(10)} / ${monsterLevelTitle(20)} / ${monsterLevelTitle(30)}`,
        `优点：${def.strengths.join('、')}。缺点：${def.weaknesses.join('、')}。${def.description}${resistText ? ` 抗性：${resistText}。` : ''}`,
        [skills]);
    }
    const affixExtra = document.createElement('div');
    affixExtra.className = 'bestiary-skills';
    for (const id of Object.keys(MONSTER_AFFIXES) as MonsterAffixId[]) {
      const row = document.createElement('div');
      row.textContent = `${MONSTER_AFFIXES[id].name}：优点 ${MONSTER_AFFIXES[id].strengths.join('、')}；缺点 ${MONSTER_AFFIXES[id].weaknesses.join('、')}`;
      affixExtra.append(row);
    }
    makeCard('精锐词缀', '10 级起 1 条，25 级起 2 条', '精锐怪物会叠加词缀，每个词缀同时带来优点和可针对的缺点。', [affixExtra]);
    makeCard(ANCIENT_DRAGON.name, `Lv.${ANCIENT_DRAGON.level}–${ANCIENT_DRAGON.lastLevel} 世界首领`,
      '固定钟点刷新并全图公告；按生命分三阶段，等级越高解锁越多技能。火焰抗性、寒霜易伤；阶段转换和龙吼可打断并出现破绽。');
    root.replaceChildren(fragment);
  }

  private styleRow(kind: string, name: string, equipped: boolean, owned: boolean, action: string, label: string, onClick: () => void, equippedLabel = '佩戴中'): HTMLElement {
    const row = document.createElement('div');
    row.className = 'menu-style-row';
    const kindEl = document.createElement('span');
    kindEl.className = 'menu-style-kind';
    kindEl.textContent = kind;
    const nameEl = document.createElement('strong');
    nameEl.className = 'menu-style-name';
    nameEl.textContent = name;
    const state = document.createElement('span');
    state.className = `menu-style-state${equipped ? ' equipped' : owned ? '' : ' locked'}`;
    state.textContent = equipped ? equippedLabel : owned ? '已解锁' : '未解锁';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'menu-action menu-style-toggle';
    button.textContent = owned ? action : '未解锁';
    button.disabled = !owned;
    if (owned) {
      button.setAttribute('aria-label', label);
      button.onclick = onClick;
    }
    row.append(kindEl, nameEl, state, button);
    return row;
  }

  private appearanceButton?: HTMLButtonElement;
  private appearanceNote?: HTMLElement;
  private appearanceAvailable?: boolean;
  private appearanceNoteText?: string;

  setAppearanceAvailability(available: boolean, note: string): void {
    // 每帧都会调用；缓存节点和上次值，避免在主循环里反复查询菜单 DOM。
    if (!this.appearanceButton) {
      this.appearanceButton = this.button('#menu-appearance');
      this.appearanceNote = this.element.querySelector('#menu-appearance-note')!;
    }
    if (this.appearanceAvailable !== available) {
      this.appearanceAvailable = available;
      this.appearanceButton.disabled = !available;
    }
    if (this.appearanceNoteText !== note) {
      this.appearanceNoteText = note;
      if (this.appearanceNote!.textContent !== note) this.appearanceNote!.textContent = note;
    }
  }

  /** 旧版 WebView 不支持 :has()，用类名同步分段选项的选中样式。 */
  private syncRadioLabels(): void {
    for (const radio of this.element.querySelectorAll<HTMLInputElement>('.menu-segments input[type="radio"]')) {
      radio.closest('label')?.classList.toggle('checked', radio.checked);
    }
  }

  setSettings(settings: GameSettings): void {
    this.sfxEnabled.checked = settings.sfxEnabled;
    this.soundToggle.classList.toggle('off', !settings.sfxEnabled);
    this.soundToggle.setAttribute('aria-pressed', String(settings.sfxEnabled));
    this.soundToggle.title = settings.sfxEnabled ? '关闭音效' : '开启音效';
    this.soundToggle.setAttribute('aria-label', settings.sfxEnabled ? '关闭音效' : '开启音效');
    this.musicEnabled.checked = settings.musicEnabled;
    for (const update of this.volumes) update(settings);
    this.showStats.checked = settings.showStats;
    this.combatFeedback.checked = settings.combatFeedback;
    this.autoAttack.checked = settings.autoAttack;
    this.autoPickup.checked = settings.autoPickup;
    for (const radio of this.quality) radio.checked = radio.value === settings.quality;
    for (const radio of this.frameRates) radio.checked = radio.value === settings.frameRate;
    for (const radio of this.scales) radio.checked = Number(radio.value) === settings.hudScale;
    for (const radio of this.spaceActions) radio.checked = radio.value === settings.spaceAction;
    const matched = matchingControlPreset(settings);
    for (const radio of this.controlPresets) {
      const preset = controlPreset(radio.value);
      radio.checked = !!preset && preset.id === matched?.id;
    }
    const spaceAction = settings.spaceAction === 'jump' ? '跳跃' : '闪避';
    const auto = `自动攻击${settings.autoAttack ? '开启' : '关闭'} · 自动拾取${settings.autoPickup ? '开启' : '关闭'}`;
    const summary = matched
      ? `${matched.name} · ${matched.detail} ${auto}`
      : settings.controlMode === 'wasd'
        ? `${settings.movementKeys === 'arrows' ? '方向键' : 'WASD'} 走位 · 鼠标左右键释放动作栏「鼠标键」中的技能 · F 交互 · 空格${spaceAction} · ${auto}`
        : `${settings.mouseMoveButton === 'left' ? '左键走位 · 右键攻击' : '右键走位 · 左键攻击'} · 数字键 1–9 放技能和喝药 · F 交互 · 空格${spaceAction} · ${auto}`;
    this.controlHint.textContent = summary;
    this.guideControl.textContent = `当前操作方式：${summary}`;
    this.syncRadioLabels();
  }

  show(): void {
    this.page('account');
    this.element.showModal();
    this.button('#menu-account-tab').focus({ preventScroll: true });
  }

  hide(): void {
    // close 事件异步派发；离开面板的当下就移除密码，避免残留到下一帧。
    this.password.reset();
    this.setStyleNote(null);
    this.element.close();
  }

  private page(page: MenuPage): void {
    this.password.reset();
    if (page === 'system') this.updateCamera();
    const id = 'menu-' + page;
    for (const section of this.element.querySelectorAll('section')) section.hidden = section.id !== id;
    this.element.querySelector<HTMLElement>('.menu-tabs')!.hidden = page === 'confirm' || page === 'password';
    for (const tab of this.element.querySelectorAll<HTMLButtonElement>('.menu-tabs button')) {
      const selected = tab.getAttribute('aria-controls') === id;
      tab.ariaSelected = String(selected);
      tab.tabIndex = selected ? 0 : -1;
    }
    this.element.querySelector('.menu-pages')!.scrollTop = 0;
  }

  private button(selector: string): HTMLButtonElement {
    return this.element.querySelector<HTMLButtonElement>(selector)!;
  }
}
