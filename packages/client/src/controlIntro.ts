import { CONTROL_PRESETS, controlPreset, matchingControlPreset } from './controlPresets';
import type { ControlPreset } from './controlPresets';
import type { GameSettings } from './settings';

function pendingKey(name: string): string {
  return 'renrenmmo:control-intro:' + name.normalize('NFKC').toLowerCase();
}

/** 只记录新建角色尚未确认的提示；实际操作方案沿用浏览器的系统设置。 */
export class ControlIntro {
  private readonly memoryPending = new Set<string>();
  private activeKey: string | null = null;
  private readonly choices: HTMLInputElement[];
  private readonly accept: HTMLButtonElement;

  constructor(
    private readonly dialog: HTMLDialogElement,
    private readonly setPanel: (open: boolean) => void,
    confirm: (preset: ControlPreset) => void,
    private readonly currentSettings: () => GameSettings = () => ({
      controlMode: 'wasd', movementKeys: 'wasd', spaceAction: 'dodge', mouseMoveButton: 'right',
      autoAttack: true, autoPickup: true,
    }) as GameSettings,
  ) {
    this.choices = [...dialog.querySelectorAll<HTMLInputElement>('input[name="firstControl"]')];
    this.accept = dialog.querySelector<HTMLButtonElement>('#control-accept')!;
    dialog.oncancel = event => event.preventDefault();
    dialog.onkeydown = event => {
      event.stopPropagation();
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    };
    dialog.onchange = () => this.updateLabel();
    this.accept.onclick = () => {
      if (!this.activeKey || !dialog.open) return;
      const preset = controlPreset(this.selectedId());
      if (!preset) return;
      confirm(preset);
      this.memoryPending.delete(this.activeKey);
      try { localStorage.removeItem(this.activeKey); } catch { /* 本页已确认 */ }
      this.close();
    };
  }

  private selectedId(): string {
    return this.choices.find(choice => choice.checked)?.value ?? CONTROL_PRESETS[0]!.id;
  }

  private updateLabel(): void {
    const preset = controlPreset(this.selectedId());
    this.accept.textContent = `确认使用 ${preset?.name ?? '魔兽世界'} 操作`;
    for (const choice of this.choices) if (typeof choice.closest === 'function') choice.closest('label')?.classList.toggle('checked', choice.checked);
  }

  markNew(name: string): void {
    const key = pendingKey(name);
    try { localStorage.setItem(key, '1'); } catch { this.memoryPending.add(key); }
  }

  showIfPending(name: string): void {
    const key = pendingKey(name);
    if (!this.memoryPending.has(key)) {
      try { if (localStorage.getItem(key) !== '1') return; } catch { return; }
    }
    this.activeKey = key;
    const matched = matchingControlPreset(this.currentSettings());
    const id = matched?.id ?? CONTROL_PRESETS[0]!.id;
    for (const choice of this.choices) choice.checked = choice.value === id;
    this.updateLabel();
    this.dialog.showModal();
    this.setPanel(true);
    this.choices.find(choice => choice.checked)?.focus?.();
  }

  close(): void {
    if (!this.activeKey) return;
    this.activeKey = null;
    this.dialog.close();
    this.setPanel(false);
  }
}
