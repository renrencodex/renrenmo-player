import {
  CLASS_SKILLS, SKILLS, SKILL_DESCRIPTIONS, CLASS_NAMES, SKILL_MAX_RANK, effectiveSkill,
  skillPointsForLevel, skillPointsSpent, skillPointsAvailable, skillRankOf, skillRankRuleText,
  skillPlanProblem, skillPlanChanged, skillPlanLowered, normalizeSkillRanks, skillResetCost, skillMastery,
  isClassSkill, ULTIMATES, ultimateForClass, ULTIMATE_CHARGE_MAX,
} from '@mmo/shared';
import type { ClientMsg, SkillId, SkillLevelStateMessage, SkillRanks, TalentStateMessage } from '@mmo/shared';
import { ACTION_DRAG_TYPE } from './actionBindings';
import { actionIcons } from './actionBar';
import { uiIcon, uiText } from './ui';

type SkillPlanMessage = Extract<ClientMsg, { t: 'applySkillPlan' }>;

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
function seconds(ms: number): string {
  return `${Math.round(ms / 100) / 10}`;
}

/** 技能点草稿、一次确认保存与重置费用提示。技能随角色等级自动解锁，1 级即可用。 */
export class SkillPanel {
  readonly element = block('skill-panel');
  private state?: SkillLevelStateMessage;
  private draft?: SkillRanks;
  private investment?: TalentStateMessage['investment'];
  private gold?: number;
  private pending?: number;
  private sequence = 0;
  private alive = true;
  private notice = '';
  private selected?: SkillId;
  private confirm?: HTMLDialogElement;
  onSubmit?: (msg: SkillPlanMessage) => boolean;
  onBindSkill?: (id: SkillId) => void;

  constructor() {
    this.element.addEventListener('keydown', event => event.stopPropagation());
    this.render();
  }

  update(state: SkillLevelStateMessage): void {
    const previous = this.state;
    const accepted = this.pending !== undefined && this.pending === state.requestId;
    if (accepted) {
      this.pending = undefined;
      this.notice = '';
      this.draft = undefined;
    } else if (previous && (previous.classId !== state.classId || previous.revision !== state.revision)) {
      // 换了职业，或其他来源确认了新的技能分配，旧草稿不再可信。
      this.draft = undefined;
    }
    this.state = state;
    if (!this.selected || !isClassSkill(state.classId, this.selected)) this.selected = CLASS_SKILLS[state.classId][0];
    if (this.draft && !skillPlanChanged(state.classId, state.ranks, this.draft)) this.draft = undefined;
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

  setGold(gold: number): void {
    if (this.gold === gold) return;
    this.gold = gold;
    const state = this.state;
    if (state && this.draft && skillPlanLowered(state.classId, state.ranks, this.draft)) this.render();
  }

  setTalentInvestment(investment: TalentStateMessage['investment']): void {
    this.investment = investment;
    if (this.state) this.render();
  }

  disconnect(): void {
    this.pending = this.state = this.draft = this.investment = undefined;
    this.gold = undefined;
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

  private currentRanks(): SkillRanks {
    return this.draft ?? this.state!.ranks;
  }

  private draftChanged(): boolean {
    const state = this.state;
    return !!state && !!this.draft && skillPlanChanged(state.classId, state.ranks, this.draft);
  }

  private resetFee(): number {
    const state = this.state;
    if (!state || !this.draft || !skillPlanLowered(state.classId, state.ranks, this.draft)) return 0;
    return skillResetCost(state.level);
  }

  private setDraftSkill(skill: SkillId, rank: number): void {
    const state = this.state;
    if (!state) return;
    const next: Partial<Record<SkillId, number>> = { ...this.currentRanks() };
    if (rank <= 1) delete next[skill];
    else next[skill] = rank;
    this.draft = skillPlanChanged(state.classId, state.ranks, next) ? next : undefined;
  }

  private stepProblem(state: SkillLevelStateMessage, skill: SkillId, direction: 1 | -1, ranks: SkillRanks): string | undefined {
    const rank = skillRankOf(ranks, skill);
    if (direction < 0) return rank <= 1 ? '已经是 1 级。' : undefined;
    if (state.level < SKILLS[skill].level) return `${SKILLS[skill].name}需要 ${SKILLS[skill].level} 级解锁。`;
    if (rank >= SKILL_MAX_RANK) return `${SKILLS[skill].name}已满级。`;
    if (skillPointsAvailable(state.classId, state.level, ranks) <= 0) return '技能点不足，可先降低其他技能。';
    return undefined;
  }

  private adjustSkill(skill: SkillId, direction: 1 | -1): void {
    const state = this.state;
    if (!state || this.pending !== undefined || !this.alive) return;
    const ranks = this.currentRanks();
    if (this.stepProblem(state, skill, direction, ranks)) return;
    this.setDraftSkill(skill, skillRankOf(ranks, skill) + direction);
    this.selected = skill;
    this.notice = '';
    this.render();
  }

  private discardDraft(): void {
    if (!this.draft || this.pending !== undefined) return;
    this.draft = undefined;
    this.notice = '';
    this.render();
  }

  private resetAllDraft(): void {
    const state = this.state;
    if (!state || this.pending !== undefined || !this.alive || state.spent <= 0) return;
    this.draft = skillPlanChanged(state.classId, state.ranks, {}) ? {} : undefined;
    this.notice = '';
    this.render();
  }

  private send(build: (requestId: number, revision: number) => SkillPlanMessage): void {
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

  private submitPlan(): void {
    const state = this.state;
    const draft = this.draft;
    if (!state || !draft || this.pending !== undefined || !this.alive) return;
    const problem = skillPlanProblem(state.classId, state.level, state.ranks, draft);
    if (problem) {
      this.notice = problem;
      this.render();
      return;
    }
    const ranks = normalizeSkillRanks(state.classId, draft) as Record<string, number>;
    this.send((requestId, revision) => ({ t: 'applySkillPlan', requestId, revision, ranks }));
  }

  private confirmPlan(): void {
    const state = this.state;
    if (!state || !this.draft || this.pending !== undefined || !this.alive) return;
    const problem = skillPlanProblem(state.classId, state.level, state.ranks, this.draft);
    if (problem) {
      this.notice = problem;
      this.render();
      return;
    }
    const fee = this.resetFee();
    if (fee <= 0) {
      this.submitPlan();
      return;
    }
    if (this.gold !== undefined && this.gold < fee) {
      this.notice = `金币不足，调整已降低的技能需要 ${fee} 金币。`;
      this.render();
      return;
    }
    this.openFeeConfirm(fee);
  }

  private openFeeConfirm(fee: number): void {
    const state = this.state;
    if (!state || !this.draft) return;
    this.closeConfirm();
    const dialog = document.createElement('dialog');
    dialog.className = 'game-panel talent-confirm';
    dialog.setAttribute('aria-label', '确认技能调整');
    const cancel = button('armory-action', '返回', () => this.closeConfirm());
    const accept = button('armory-action', '确认并支付', () => {
      if (!this.state || !this.draft || this.pending !== undefined || this.resetFee() !== fee) return;
      this.closeConfirm();
      this.submitPlan();
    });
    const goldText = this.gold === undefined ? '' : `（现有 ${this.gold} 金币）`;
    dialog.append(
      uiText('talent-confirm-title', '确认调整技能'),
      uiText('talent-confirm-text', `本次调整降低了已保存的技能等级，确认保存时将一次性扣除 ${fee} 金币${goldText}，技能点按新等级重新分配。`),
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

  private changeSummary(state: SkillLevelStateMessage, ranks: SkillRanks, fee: number): string {
    const parts: string[] = [];
    const ups: string[] = [];
    const downs: string[] = [];
    const ordered = [...CLASS_SKILLS[state.classId]].sort((a, b) => SKILLS[a].level - SKILLS[b].level);
    for (const skill of ordered) {
      const from = skillRankOf(state.ranks, skill);
      const to = skillRankOf(ranks, skill);
      if (to > from) ups.push(`${SKILLS[skill].name} ${from}→${to}`);
      else if (to < from) downs.push(`${SKILLS[skill].name} ${from}→${to}`);
    }
    if (ups.length) parts.push(`升级 ${ups.join('、')}`);
    if (downs.length) parts.push(`降低 ${downs.join('、')}`);
    if (!parts.length) return '调整下方技能等级后，一次确认保存。';
    let text = `未确认改动：${parts.join('；')}。`;
    if (fee > 0) {
      text += `降低已保存技能将一次性收取 ${fee} 金币`;
      if (this.gold !== undefined) text += this.gold < fee ? `（现有 ${this.gold}，金币不足）` : `（现有 ${this.gold}）`;
      text += '。';
    } else {
      text += '本次只升级技能，不收取金币。';
    }
    return text;
  }

  private statsText(eff: ReturnType<typeof effectiveSkill>): string {
    const parts = [
      `效果 ${pct(eff.power)}`,
      `冷却 ${seconds(eff.cooldownMs)} 秒`,
      ...(eff.durationMs ? [`持续 ${seconds(eff.durationMs)} 秒`] : []),
      ...(eff.manaCost ? [`法力 ${eff.manaCost}`] : []),
      ...(eff.focusCost ? [`专注 ${eff.focusCost}`] : []),
      ...(eff.rageCost ? [`怒气 ${eff.rageCost}`] : []),
      ...(eff.holyCost ? [`圣能 ${eff.holyCost}`] : []),
      ...(eff.radiusBonus ? [`范围 +${eff.radiusBonus} 米`] : []),
      ...(eff.targetsBonus ? [`目标 +${eff.targetsBonus}`] : []),
    ];
    return parts.join(' · ');
  }

  private render(): void {
    this.closeConfirm();
    const active = typeof document !== 'undefined' ? document.activeElement as HTMLElement | null : null;
    const focusKey = active && typeof this.element.contains === 'function' && this.element.contains(active)
      ? active.dataset.focusKey : undefined;
    const listScroll = this.element.querySelector<HTMLElement>('.skill-list')?.scrollTop ?? 0;
    const panelScroll = this.element.scrollTop;
    this.renderContent();
    const list = this.element.querySelector<HTMLElement>('.skill-list');
    if (list) list.scrollTop = listScroll;
    this.element.scrollTop = panelScroll;
    if (focusKey) {
      const target = this.element.querySelector<HTMLElement>(`[data-focus-key="${focusKey}"]`);
      if (target && !(target instanceof HTMLButtonElement && target.disabled)) target.focus({ preventScroll: true });
    }
  }

  private renderContent(): void {
    const state = this.state;
    if (!state) {
      this.element.replaceChildren(uiText('talent-title', '正在读取技能…'));
      return;
    }
    const locked = this.pending !== undefined || !this.alive;
    const ultimate = ULTIMATES[ultimateForClass(state.classId)];
    const ranks = this.currentRanks();
    const total = skillPointsForLevel(state.level);
    const spent = skillPointsSpent(state.classId, ranks);
    const available = skillPointsAvailable(state.classId, state.level, ranks);
    const dirty = this.draftChanged();
    const fee = this.resetFee();
    const problem = dirty ? skillPlanProblem(state.classId, state.level, state.ranks, this.draft!) : undefined;
    const noGold = fee > 0 && this.gold !== undefined && this.gold < fee;
    const heading = block('talent-heading skill-heading',
      block('skill-title-wrap',
        uiText('talent-title', `${CLASS_NAMES[state.classId]}技能`),
        ...(dirty ? [uiText('skill-dirty-badge', '草稿未保存')] : []),
      ),
      uiText('talent-free', `可用 ${available} 点 · 已分配 ${spent}/${total}`),
    );
    const help = uiText('talent-help skill-help',
      `主动技能随等级自动解锁（1 级可用）。每升 1 级获得 1 点技能点，2–5 级每级消耗 1 点，3/5 级获得质变。先调整下方等级，再点「确认保存」；只升级免费，降低已保存技能时一次收取重置金币。终极技能「${ultimate.name}」在 ${ultimate.level} 级解锁，通过战斗积攒充能（上限 ${ULTIMATE_CHARGE_MAX}），不消耗技能点。`);
    const notice = uiText('talent-notice skill-notice', this.pending !== undefined ? '正在保存，请稍候…' : this.notice);
    notice.setAttribute('role', 'status');

    const toolbar = block('talent-toolbar skill-toolbar');
    const summary = uiText('talent-spec-summary skill-draft-summary', this.changeSummary(state, ranks, fee));
    summary.classList.toggle('warning', !!noGold || !!problem);
    if (!this.alive) summary.textContent = '需要存活时调整技能。';
    const actions = block('skill-toolbar-actions');
    const reset = button('armory-action skill-reset', '全部重置', () => this.resetAllDraft());
    reset.disabled = locked || state.spent <= 0 || spent === 0;
    reset.title = '在草稿中把所有技能降到 1 级，确认时按规则结算金币';
    const discard = button('armory-action skill-discard', '放弃改动', () => this.discardDraft());
    discard.disabled = locked || !dirty;
    discard.title = '把草稿恢复为当前已保存的技能等级';
    const reason = !this.alive ? '需要存活时调整技能。' : this.pending !== undefined ? '正在保存，请稍候。'
      : !dirty ? '当前没有未确认的技能改动。' : problem ?? (noGold ? `金币不足，需要 ${fee} 金币。` : undefined);
    const confirm = button('armory-action primary skill-confirm', fee > 0 ? `确认保存（${fee} 金币）` : '确认保存', () => this.confirmPlan());
    confirm.disabled = locked || !dirty || !!problem || noGold;
    confirm.title = reason ?? (fee > 0 ? `一次性支付 ${fee} 金币并保存加点` : '保存当前技能分配');
    confirm.dataset.focusKey = 'confirm';
    actions.append(reset, discard, confirm);
    toolbar.append(summary, actions);

    const selectedSkill = this.selected ?? CLASS_SKILLS[state.classId][0];
    const detail = this.renderDetail(state, ranks, selectedSkill, locked, dirty);
    const list = block('skill-list');
    list.setAttribute('role', 'list');
    const ordered = [...CLASS_SKILLS[state.classId]].sort((a, b) => SKILLS[a].level - SKILLS[b].level);
    for (const skill of ordered) {
      const def = SKILLS[skill];
      const rank = skillRankOf(ranks, skill);
      const savedRank = skillRankOf(state.ranks, skill);
      const unlocked = state.level >= def.level;
      const mastery = skillMastery(state.classId, this.investment ?? {}, skill);
      const eff = effectiveSkill(skill, rank, mastery.power, mastery.cooldown);
      const row = block('skill-row');
      row.setAttribute('role', 'listitem');
      row.dataset.skill = skill;
      row.classList.toggle('selected', skill === selectedSkill);
      row.classList.toggle('locked', !unlocked);
      row.classList.toggle('maxed', rank >= SKILL_MAX_RANK);
      row.classList.toggle('changed', rank !== savedRank);
      const select = button('skill-row-select', '', () => {
        this.selected = skill;
        this.render();
      });
      select.dataset.focusKey = `select:${skill}`;
      select.draggable = unlocked;
      select.title = unlocked ? '点击查看详情；电脑可拖到快捷栏绑定' : `${def.level} 级解锁`;
      if (unlocked) {
        select.ondragstart = event => {
          if (!event.dataTransfer) { event.preventDefault(); return; }
          event.dataTransfer.effectAllowed = 'copy';
          event.dataTransfer.setData(ACTION_DRAG_TYPE, JSON.stringify({ kind: 'skill', id: skill }));
        };
      }
      select.append(
        uiIcon(actionIcons[skill], 'talent-node-icon'),
        block('skill-row-main',
          block('skill-row-title',
            uiText('skill-row-name', def.name),
            ...(rank !== savedRank ? [uiText('skill-row-change', `${savedRank}→${rank}`)] : []),
          ),
          uiText('skill-row-meta', `${unlocked ? `${rank}/${SKILL_MAX_RANK} 级` : `${def.level} 级解锁`} · 冷却 ${seconds(eff.cooldownMs)} 秒 · 效果 ${pct(eff.power)}` +
            (mastery.power > 0 ? ` · 专精 +${pct(mastery.power)}` : '')),
        ),
        block('skill-pips', ...Array.from({ length: SKILL_MAX_RANK }, (_, i) => {
          const pip = document.createElement('span');
          pip.className = 'skill-pip';
          pip.classList.toggle('filled', i < rank);
          if (i === 2 || i === 4) pip.classList.add('tier');
          return pip;
        })),
      );
      const stepper = block('skill-stepper');
      const minusProblem = this.stepProblem(state, skill, -1, ranks);
      const plusProblem = this.stepProblem(state, skill, 1, ranks);
      const minus = button('skill-step skill-step-minus', '−', () => this.adjustSkill(skill, -1));
      minus.dataset.focusKey = `step:${skill}:-`;
      minus.ariaLabel = `降低${def.name}等级`;
      minus.disabled = locked || !!minusProblem;
      minus.title = minusProblem ?? '降低 1 级，返还 1 点技能点';
      const plus = button('skill-step skill-step-plus', '+', () => this.adjustSkill(skill, 1));
      plus.dataset.focusKey = `step:${skill}:+`;
      plus.ariaLabel = `升级${def.name}`;
      plus.disabled = locked || !!plusProblem;
      plus.title = plusProblem ?? '消耗 1 点技能点升 1 级';
      stepper.append(minus, plus);
      row.append(select, stepper);
      list.append(row);
    }
    this.element.replaceChildren(heading, help, notice, toolbar,
      block('skill-layout', list, detail));
  }

  private renderDetail(state: SkillLevelStateMessage, ranks: SkillRanks, skill: SkillId, locked: boolean, dirty: boolean): HTMLElement {
    const def = SKILLS[skill];
    const rank = skillRankOf(ranks, skill);
    const savedRank = skillRankOf(state.ranks, skill);
    const mastery = skillMastery(state.classId, this.investment ?? {}, skill);
    const eff = effectiveSkill(skill, rank, mastery.power, mastery.cooldown);
    const unlocked = state.level >= def.level;
    const rules = skillRankRuleText(skill);
    const panel = block('skill-detail');
    panel.append(
      block('skill-detail-head',
        uiIcon(actionIcons[skill], 'talent-tooltip-icon'),
        block('talent-tooltip-title',
          uiText('talent-tooltip-name', def.name),
          uiText('talent-tooltip-meta', `${def.level} 级解锁 · 当前 ${rank}/${SKILL_MAX_RANK} 级` +
            (rank !== savedRank ? `（已保存 ${savedRank}/${SKILL_MAX_RANK}）` : '')),
        ),
      ),
      uiText('talent-tooltip-desc', SKILL_DESCRIPTIONS[skill]),
      uiText('skill-detail-stats', this.statsText(eff)),
      uiText('skill-detail-mastery', mastery.power > 0 || mastery.cooldown > 0
        ? `路线专精：效果 +${pct(mastery.power)}、冷却 -${pct(mastery.cooldown)}（来自天赋）。`
        : '路线专精：尚未投入。天赋页同名节点每个提供效果 +12%、冷却 -8%，最多叠两处。'),
      block('skill-tiers',
        uiText(`skill-detail-tier${rank >= 3 ? ' reached' : ''}`, `3 级质变（${rank >= 3 ? '已达成' : '未达成'}）：${rules.rank3}`),
        uiText(`skill-detail-tier${rank >= 5 ? ' reached' : ''}`, `5 级质变（${rank >= 5 ? '已达成' : '未达成'}）：${rules.rank5}`),
      ),
    );
    if (rank < SKILL_MAX_RANK) {
      if (!unlocked) panel.append(uiText('talent-tooltip-status', `需要 ${def.level} 级解锁。`));
      else {
        const next = effectiveSkill(skill, rank + 1, mastery.power, mastery.cooldown);
        const tierNote = rank + 1 === 3 || rank + 1 === 5 ? `，并解锁 ${rank + 1} 级质变` : '';
        panel.append(uiText('skill-detail-next', `升到 ${rank + 1} 级：效果 ${pct(next.power)}、冷却 ${seconds(next.cooldownMs)} 秒${tierNote}（消耗 1 点技能点）。`));
      }
    } else {
      panel.append(uiText('skill-detail-next', '已达到 5 级上限。'));
    }
    if (!unlocked) panel.append(uiText('talent-tooltip-status', `需要 ${def.level} 级解锁，暂时无法升级或绑定。`));
    else if (!dirty && rank < SKILL_MAX_RANK && skillPointsAvailable(state.classId, state.level, ranks) <= 0) {
      panel.append(uiText('talent-tooltip-status', '技能点已用完；可降低其他技能重新分配。'));
    }
    const actions = block('skill-detail-actions');
    const bind = button('armory-action', '绑定快捷栏', () => this.onBindSkill?.(skill));
    bind.dataset.focusKey = 'bind';
    bind.disabled = !unlocked || locked;
    bind.title = unlocked ? '选择快捷格绑定该技能；电脑也可直接把技能拖到快捷栏' : `需要 ${def.level} 级解锁`;
    actions.append(bind);
    panel.append(actions);
    if (rank !== savedRank) {
      panel.append(uiText('talent-tooltip-status', savedRank < rank
        ? `草稿：比已保存等级提高 ${rank - savedRank} 级。`
        : `草稿：比已保存等级降低 ${savedRank - rank} 级，确认保存时计入一次重置金币。`));
    }
    return panel;
  }
}
