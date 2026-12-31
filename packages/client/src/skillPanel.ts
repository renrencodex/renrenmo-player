import {
  CLASS_SKILLS, SKILLS, SKILL_DESCRIPTIONS, CLASS_NAMES, SKILL_MAX_RANK, effectiveSkill,
  skillPointsForLevel, skillRankOf, skillRankRuleText, skillUpgradeProblem,
  isClassSkill, ULTIMATES, ultimateForClass, ULTIMATE_CHARGE_MAX,
} from '@mmo/shared';
import type { SkillId, SkillLevelStateMessage } from '@mmo/shared';
import { actionIcons } from './actionBar';
import { uiIcon, uiText } from './ui';

function block(className: string, ...children: (Node | string)[]): HTMLDivElement {
  const node = document.createElement('div');
  node.className = className;
  node.append(...children);
  return node;
}
function button(className: string, label: string, click: () => void): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = className;
  node.textContent = label;
  node.onclick = click;
  return node;
}
function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

/** 技能点升级（1–5 级）与付费重置。技能随角色等级自动解锁，1 级即可用。 */
export class SkillPanel {
  readonly element = block('skill-panel');
  private state?: SkillLevelStateMessage;
  private pending?: number;
  private sequence = 0;
  private alive = true;
  private notice = '';
  private selected?: SkillId;
  private confirm?: HTMLDialogElement;
  onSubmit?: (msg: { t: 'upgradeSkill'; requestId: number; revision: number; skill: SkillId } |
    { t: 'resetSkills'; requestId: number; revision: number }) => boolean;
  onBindSkill?: (id: SkillId) => void;

  constructor() {
    this.element.addEventListener('keydown', event => event.stopPropagation());
    this.render();
  }

  update(state: SkillLevelStateMessage): void {
    const accepted = this.pending !== undefined && this.pending === state.requestId;
    if (accepted) { this.pending = undefined; this.notice = ''; }
    this.state = state;
    if (!this.selected || !isClassSkill(state.classId, this.selected)) this.selected = CLASS_SKILLS[state.classId][0];
    this.render();
  }

  error(requestId: number, text: string): void {
    if (this.pending === requestId) this.pending = undefined;
    this.notice = text;
    this.render();
  }

  setAlive(alive: boolean): void {
    if (this.alive === alive) return;
    this.alive = alive;
    if (!alive) this.closeConfirm();
    this.render();
  }

  disconnect(): void {
    this.pending = this.state = undefined;
    this.notice = '';
    this.selected = undefined;
    this.closeConfirm();
    this.render();
  }

  closeDialogs(): void { this.closeConfirm(); }

  private closeConfirm(): void {
    if (!this.confirm) return;
    if (this.confirm.open) this.confirm.close();
    this.confirm.remove();
    this.confirm = undefined;
  }

  private send(build: (requestId: number, revision: number) => Parameters<NonNullable<SkillPanel['onSubmit']>>[0]): void {
    const state = this.state;
    if (!state || this.pending !== undefined || !this.alive) return;
    const requestId = ++this.sequence;
    this.pending = requestId;
    this.notice = '正在保存，请稍候…';
    this.render();
    if (!this.onSubmit?.(build(requestId, state.revision))) {
      this.pending = undefined;
      this.notice = '尚未发送，请检查连接后重试。';
      this.render();
    }
  }

  private openResetConfirm(): void {
    const state = this.state;
    if (!state || state.spent <= 0 || this.pending !== undefined || !this.alive) return;
    this.closeConfirm();
    const dialog = document.createElement('dialog');
    dialog.className = 'game-panel talent-confirm';
    dialog.setAttribute('aria-label', '重置技能');
    const cancel = button('armory-action', '返回', () => this.closeConfirm());
    const accept = button('armory-action', '确认重置', () => {
      if (!this.state || this.state.spent <= 0 || this.pending !== undefined) return;
      this.closeConfirm();
      this.send(requestId => ({ t: 'resetSkills', requestId, revision: this.state!.revision }));
    });
    dialog.append(
      uiText('talent-confirm-title', '重置技能等级'),
      uiText('talent-confirm-text', `将花费 ${state.resetCost} 金币，返还 ${state.spent} 点技能点并把所有技能恢复到 1 级。`),
      block('talent-confirm-actions', cancel, accept),
    );
    dialog.oncancel = event => { event.preventDefault(); this.closeConfirm(); };
    dialog.addEventListener('keydown', event => event.stopPropagation());
    dialog.addEventListener('click', event => { if (event.target === dialog) this.closeConfirm(); });
    this.confirm = dialog;
    this.element.append(dialog);
    dialog.showModal();
    cancel.focus({ preventScroll: true });
  }

  private render(): void {
    this.closeConfirm();
    const state = this.state;
    if (!state) {
      this.element.replaceChildren(uiText('talent-title', '正在读取技能…'));
      return;
    }
    const locked = this.pending !== undefined || !this.alive;
    const ultimate = ULTIMATES[ultimateForClass(state.classId)];
    const total = skillPointsForLevel(state.level);
    const heading = block('talent-heading',
      uiText('talent-title', `${CLASS_NAMES[state.classId]}技能 · 可用 ${state.available}/${total} 技能点`),
      uiText('talent-free', `技能点 ${state.available} · 已用 ${state.spent}/${total}`),
    );
    const help = uiText('talent-help',
      `主动技能随角色等级自动解锁（1 级可用），每升 1 级获得 1 点技能点，30 级共 ${total} 点。2–5 级每级消耗 1 点，提高伤害/效果与冷却，并在 3 级、5 级获得更强质变与更强光影。点击技能查看详情。`);
    const notice = uiText('talent-notice', this.pending !== undefined ? '正在保存，请稍候…' : this.notice);
    notice.setAttribute('role', 'status');
    const toolbar = block('talent-toolbar');
    const reset = button('armory-action skill-reset', `重置技能（${state.resetCost} 金币）`, () => this.openResetConfirm());
    reset.disabled = locked || state.spent <= 0;
    toolbar.append(uiText('talent-spec-summary',
      `终极技能「${ultimate.name}」在 ${ultimate.level} 级解锁，通过战斗积攒充能条（上限 ${ULTIMATE_CHARGE_MAX}），不消耗技能点。`), reset);
    const selectedSkill = this.selected ?? CLASS_SKILLS[state.classId][0];
    const detail = this.renderDetail(state, selectedSkill, locked);
    const list = block('skill-list');
    for (const skill of CLASS_SKILLS[state.classId]) {
      const def = SKILLS[skill];
      const rank = skillRankOf(state.ranks, skill);
      const unlocked = state.level >= def.level;
      const eff = effectiveSkill(skill, rank);
      const row = button('skill-row', '', () => {
        this.selected = skill;
        this.render();
      });
      row.dataset.skill = skill;
      row.classList.toggle('selected', skill === selectedSkill);
      row.classList.toggle('locked', !unlocked);
      row.classList.toggle('maxed', rank >= SKILL_MAX_RANK);
      row.append(
        uiIcon(actionIcons[skill], 'talent-node-icon'),
        block('skill-row-main',
          uiText('skill-row-name', def.name),
          uiText('skill-row-meta', `${unlocked ? `${rank}/${SKILL_MAX_RANK} 级` : `${def.level} 级解锁`} · ${eff.cooldownMs / 1000} 秒冷却${rank > 0 ? ` · 效果 ${pct(eff.power)}` : ''}`),
        ),
        block('skill-pips', ...Array.from({ length: SKILL_MAX_RANK }, (_, i) => {
          const pip = document.createElement('span');
          pip.className = 'skill-pip';
          pip.classList.toggle('filled', i < rank);
          if (i === 2 || i === 4) pip.classList.add('tier');
          return pip;
        })),
        uiText('skill-row-rank', `${rank} 级`),
      );
      list.append(row);
    }
    this.element.replaceChildren(heading, help, notice, toolbar, block('skill-layout', list, detail));
  }

  private renderDetail(state: SkillLevelStateMessage, skill: SkillId, locked: boolean): HTMLElement {
    const def = SKILLS[skill];
    const rank = skillRankOf(state.ranks, skill);
    const eff = effectiveSkill(skill, rank);
    const next = rank < SKILL_MAX_RANK ? effectiveSkill(skill, rank + 1) : undefined;
    const unlocked = state.level >= def.level;
    const problem = skillUpgradeProblem(state.classId, state.level, state.ranks, skill);
    const rules = skillRankRuleText(skill);
    const panel = block('skill-detail');
    panel.append(
      block('skill-detail-head',
        uiIcon(actionIcons[skill], 'talent-tooltip-icon'),
        block('talent-tooltip-title',
          uiText('talent-tooltip-name', def.name),
          uiText('talent-tooltip-meta', `${def.level} 级解锁 · 当前 ${rank}/${SKILL_MAX_RANK} 级`),
        ),
      ),
      uiText('talent-tooltip-desc', SKILL_DESCRIPTIONS[skill]),
      uiText('skill-detail-stats',
        `当前效果 ${pct(eff.power)} · 冷却 ${eff.cooldownMs / 1000} 秒` +
        (eff.durationMs ? ` · 持续 ${eff.durationMs / 1000} 秒` : '') +
        (eff.manaCost ? ` · 法力 ${eff.manaCost}` : '') + (eff.focusCost ? ` · 专注 ${eff.focusCost}` : '') +
        (eff.rageCost ? ` · 怒气 ${eff.rageCost}` : '') + (eff.holyCost ? ` · 圣能 ${eff.holyCost}` : '') +
        (eff.radiusBonus ? ` · 范围 +${eff.radiusBonus} 米` : '') + (eff.targetsBonus ? ` · 目标 +${eff.targetsBonus}` : '')),
      uiText('skill-detail-tier', `3 级质变：${rules.rank3}`),
      uiText('skill-detail-tier', `5 级质变：${rules.rank5}`),
    );
    if (next) panel.append(uiText('skill-detail-next', `升级后：效果 ${pct(next.power)}、冷却 ${next.cooldownMs / 1000} 秒${next.durationMs !== eff.durationMs ? `、持续 ${next.durationMs / 1000} 秒` : ''}。`));
    const actions = block('skill-detail-actions');
    const upgrade = button('armory-action primary', rank >= SKILL_MAX_RANK ? '已满级' : '升级 +1（1 技能点）', () => {
      if (locked || problem || rank >= SKILL_MAX_RANK) return;
      this.send((requestId, revision) => ({ t: 'upgradeSkill', requestId, revision, skill }));
    });
    upgrade.disabled = locked || !!problem || rank >= SKILL_MAX_RANK;
    upgrade.title = problem ?? (rank >= SKILL_MAX_RANK ? '已达到 5 级' : '消耗 1 点技能点');
    const bind = button('armory-action', '绑定快捷栏', () => this.onBindSkill?.(skill));
    bind.disabled = !unlocked;
    actions.append(upgrade, bind);
    panel.append(actions);
    if (!unlocked) panel.append(uiText('talent-tooltip-status', `需要 ${def.level} 级解锁。`));
    else if (problem && rank < SKILL_MAX_RANK) panel.append(uiText('talent-tooltip-status', problem));
    return panel;
  }
}
