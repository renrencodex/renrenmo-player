import { MANUAL_ATTACK_KEEPALIVE_MS, SKILLS } from '@mmo/shared';
import { actionIcons, unavailableSkill, type ActionAvailability } from './actionBar';
import { uiIcon, uiText, updateText } from './ui';

function control(name: string, label: string, icon?: Parameters<typeof uiIcon>[0]): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'touch-' + name;
  button.tabIndex = -1;
  button.setAttribute('aria-label', label);
  if (icon) button.append(uiIcon(icon));
  button.append(uiText('touch-label', label));
  return button;
}

/** 同一根手指从按下到释放只属于一个按钮，摇杆和画布各自捕获它们的触点。 */
export class TouchControls {
  // 手机和平板横屏共用双拇指布局；高度较大的平板把尺寸封顶，不再退回电脑式底栏。
  readonly media = matchMedia('(pointer: coarse) and (orientation: landscape)');
  readonly stick = document.createElement('div');
  readonly actions = document.createElement('div');
  readonly page = control('page', '1/2');
  readonly more = control('more', '更多');
  readonly extras = document.createElement('div');
  private readonly attack = control('attack', '普攻', actionIcons.attack);
  private readonly interact = control('interact', '交互', 'fist');
  private readonly skills = (['jump', 'dodge'] as const).map(id => {
    const button = control(id, id === 'dodge' ? '翻滚' : '跳跃', actionIcons[id]);
    const seconds = uiText('hud-skill-seconds', '');
    button.append(seconds);
    return { id, button, seconds, unavailable: undefined as boolean | undefined, cooling: undefined as boolean | undefined,
      combo: undefined as boolean | undefined, cooldown: '', text: undefined as string | undefined, title: undefined as string | undefined };
  });
  private readonly pressed = new Map<number, HTMLButtonElement>();
  private attackPointer: number | null = null;
  private lastAttackAt = 0;
  onAttack?: () => boolean;
  onHold?: () => void;
  onRelease?: () => void;
  onInteract?: () => void;
  onSkill?: (id: 'dodge' | 'jump') => void;
  get holdingAttack(): boolean { return this.attackPointer !== null; }

  constructor(private readonly slots: HTMLElement) {
    this.stick.className = 'touch-stick';
    this.actions.className = 'touch-actions';
    this.actions.setAttribute('role', 'group');
    this.actions.setAttribute('aria-label', '战斗操作');
    this.extras.className = 'touch-extras';
    this.more.setAttribute('aria-expanded', 'false');
    this.more.onclick = () => this.setMore(!this.extras.classList.contains('open'));
    this.extras.addEventListener('click', () => this.setMore(false));
    this.page.onclick = () => this.changePage(!slots.classList.contains('second-page'));
    this.changePage(false);
    this.interact.onclick = () => this.onInteract?.();
    this.attack.title = '普通攻击，按住连续攻击';
    for (const { id, button } of this.skills) button.onclick = () => this.onSkill?.(id);
    this.actions.append(this.interact, ...this.skills.map(skill => skill.button), this.attack);
    this.bindButtons(this.actions);
  }

  /** 非主触点可能没有浏览器 click。统一在抬指时命中原按钮才激活，阻止兼容点击。 */
  bindButtons(container: HTMLElement): void {
    container.addEventListener('pointerdown', event => {
      if (!this.media.matches || event.button !== 0 || !(event.target instanceof Element)) return;
      const button = event.target.closest('button');
      if (!button || button.disabled || (button !== this.attack && event.pointerType !== 'touch')) return;
      if ([...this.pressed.values()].includes(button)) return;
      button.setPointerCapture(event.pointerId);
      this.pressed.set(event.pointerId, button);
      button.classList.add('held');
      if (button === this.attack && this.onAttack?.()) {
        this.attackPointer = event.pointerId;
        this.lastAttackAt = performance.now();
      }
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      container.addEventListener(type, event => {
        const button = this.pressed.get(event.pointerId);
        if (!button || (type === 'lostpointercapture' && event.target !== button)) return;
        this.release(event.pointerId);
        if (type === 'pointerup' && button !== this.attack &&
            button.contains(document.elementFromPoint(event.clientX, event.clientY))) button.click();
      });
    }
    container.addEventListener('touchend', event => {
      if (this.media.matches && event.cancelable) event.preventDefault();
    }, { passive: false });
    container.addEventListener('click', event => {
      if (this.media.matches && event.pointerType === 'touch') event.stopImmediatePropagation();
    }, true);
  }

  private release(id: number): void {
    const button = this.pressed.get(id);
    this.pressed.delete(id);
    button?.classList.remove('held');
    if (button?.hasPointerCapture(id)) button.releasePointerCapture(id);
    if (this.attackPointer === id) {
      this.attackPointer = null;
      this.onRelease?.();
    }
  }

  cancelAttack(): void {
    if (this.attackPointer !== null) this.release(this.attackPointer);
  }

  cancel(): void {
    for (const id of this.pressed.keys()) this.release(id);
    this.setMore(false);
  }

  private setMore(open: boolean): void {
    this.extras.classList.toggle('open', open);
    this.more.setAttribute('aria-expanded', String(open));
    this.syncMoreLayout();
    if (open) document.addEventListener('pointerdown', this.outside, true);
    else document.removeEventListener('pointerdown', this.outside, true);
  }

  /** 旧版 WebView 没有 :has() 和容器查询，用类名切换快捷入口的展开位置。 */
  syncMoreLayout(): void {
    const dock = this.extras.closest<HTMLElement>('.hud-dock');
    if (!dock) return;
    const open = this.extras.classList.contains('open');
    const bottom = this.extras.closest<HTMLElement>('.hud-bottom');
    const raised = open && !!bottom && bottom.clientWidth >= 620
      && !dock.querySelector('.hud-firearm:not([hidden]), .mage-cast:not([hidden])');
    dock.classList.toggle('extras-open', open);
    dock.classList.toggle('extras-raised', raised);
  }

  private readonly outside = (event: PointerEvent): void => {
    if (event.target instanceof Node && !this.extras.contains(event.target) && !this.more.contains(event.target)) this.setMore(false);
  };

  changePage(second: boolean): void {
    this.slots.classList.toggle('second-page', second);
    this.page.textContent = second ? '2/2' : '1/2';
    this.page.setAttribute('aria-label', second ? '切换到第一页快捷栏' : '切换到第二页快捷栏');
  }

  update(state: ActionAvailability, now: number): void {
    if (!this.media.matches) return;
    for (const cell of this.skills) {
      const { button, id, seconds } = cell;
      const reason = unavailableSkill(id, state.classId ?? 'adventurer', state, now);
      const left = Math.max(0, (state.cooldowns[id] ?? 0) - now);
      const text = left ? String(Math.ceil(left / 1000)) : '';
      if (cell.text !== text) { cell.text = text; updateText(seconds, text); }
      const unavailable = !!reason;
      if (cell.unavailable !== unavailable) { cell.unavailable = unavailable; button.disabled = unavailable; }
      if (cell.title !== reason) { cell.title = reason; if (button.title !== reason) button.title = reason; }
      const cooling = left > 0;
      if (cell.cooling !== cooling) { cell.cooling = cooling; button.classList.toggle('cooling', cooling); }
      const combo = state.comboNext === id;
      if (cell.combo !== combo) { cell.combo = combo; button.classList.toggle('combo-next', combo); }
      if (left) {
        const cooldown = Math.min(100, left / SKILLS[id].cooldownMs * 100) + '%';
        if (cell.cooldown !== cooldown) { cell.cooldown = cooldown; button.style.setProperty('--cooldown', cooldown); }
      }
    }
  }

  tickAttack(now: number): void {
    if (this.attackPointer === null || now - this.lastAttackAt < MANUAL_ATTACK_KEEPALIVE_MS) return;
    this.lastAttackAt = now;
    this.onHold?.();
  }
}
