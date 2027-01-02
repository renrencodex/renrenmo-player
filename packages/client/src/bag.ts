import { type OwnRank, rankEmblem, rankRequirement, setOwnRank } from './militaryBadge';
import { canEquip, canEquipClass, meetsRank, setProgress, activeSetBonuses, CLASS_NAMES } from '@mmo/shared';
import type { AttributeState, CharacterClass, SkillId, SkillLevelStateMessage, TalentStateMessage } from '@mmo/shared';
import { ACTION_DRAG_TYPE } from './actionBindings';
import {
  BAG_SIZE,
  bagRoom,
  combatStats,
  levelDamage,
  enhanceName,
  matchesEquipped,
  prepareEquipFromBag,
  EQUIPMENT_SETS,
  EQUIP_SLOTS,
  FACTION_NAMES,
  ITEMS,
  QUALITY_NAMES,
  RUNE_ERRORS,
  RUNE_KIND_NAMES,
  RUNE_IDS,
  parseRuneId,
  runeCount,
  runeEffect,
  runeName,
  runeSockets,
  runeOpenCost,
  runeOpenProblem,
  nextMilitarySocketRank,
  MILITARY_RANKS,
  setInfoFor,
  setCounts,
  setForItem,
  SET_IDS,
  SLOT_NAMES,
  socketProblem,
  gemSocketCount,
  stackGemList, isAwakenable, awakeningDescription, AWAKENING_MAX_LEVEL, AWAKENING_COSTS,
  BONUS_AFFIX_DEFS, bonusValue, bonusReforgeCost, bonusCountRange, SKILLS,
  sameAffixes, sameBonusList, sameGemList, isItemId, isGem,
  VILLAGE_NAMES,
} from '@mmo/shared';
import type { Affix, AffixMap, Appearance, AwakenMap, Bag, BagStack, BlessingMap, BonusAffix, CharacterProfile, EnhanceMap, Equipment, EquipSlot, GemId, GemMap, ItemId, DiscardRequest, DiscardReceipt, DiscardErrorReason, EquipErrorReason, RuneErrorReason, RunePouch, RuneTarget, SocketMap } from '@mmo/shared';
import { CharacterPreview } from './characterPreview';
import { DiscardDialog } from './discardDialog';
import { EquipCompareDialog } from './equipCompareDialog';
import { TalentPanel } from './talentPanel';
import { SkillPanel } from './skillPanel';
import type { CharacterAssets } from './entities';
import type { ItemAssets } from './drops';
import { equipmentContextActions, itemContextActions } from './bagActions';
import type { BagAction } from './bagActions';
import { equipmentPreview, equipmentSlotTooltipRequest, renderItemComparison } from './itemTooltip';
import type { ItemTooltip, ItemTooltipModel } from './itemTooltip';
import { factionCrest, itemIcon, itemNote, uiIcon, uiText } from './ui';

const FILTERS = { all: '全部', weapon: '武器', armor: '护甲', loose: '非套装', set: '套装', supply: '补给', loot: '战利品' } as const;
type Filter = keyof typeof FILTERS;
type Choice = { item: ItemId; index: number };
type Portrait = { name: string; appearance: Appearance; assets: CharacterAssets; items: ItemAssets };

interface LoadoutGear {
  item: ItemId; enhance: number; affixes?: Affix[]; bonus?: BonusAffix[]; gems: GemId[];
  openedSockets: number; awaken: number;
}
type LoadoutPreset = Partial<Record<EquipSlot, LoadoutGear>>;

const RM_TIER = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ'] as const;
const ATTR_NAMES: Record<string, string> = { strength: '力量', dexterity: '敏捷', intelligence: '智慧' };
function bonusAffixText(affix: BonusAffix): string {
  const def = BONUS_AFFIX_DEFS[affix.family];
  const value = bonusValue(affix);
  const detail = def.unit === 'percent' ? `+${Number((value * 100).toFixed(1))}%`
    : def.unit === 'meters' ? `+${Number(value.toFixed(2))} 米` : `+${value}`;
  const extra = affix.attribute ? `（${ATTR_NAMES[affix.attribute] ?? affix.attribute}）` : affix.skill ? `（${SKILLS[affix.skill]?.name ?? affix.skill}）` : '';
  return `${def.name}${extra} ${detail} · ${RM_TIER[affix.tier] ?? affix.tier}档`;
}

function block(className: string): HTMLDivElement {
  const node = document.createElement('div');
  node.className = className;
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

export class BagPanel {
  readonly element = block('bag game-panel armory');
  readonly talents = new TalentPanel();
  readonly skills = new SkillPanel();
  private readonly attributeButton = button('armory-action attribute-open', '天赋', () =>
    this.tab(this.element.dataset.tab === 'talents' ? 'character' : 'talents'));
  private readonly skillButton = button('armory-action skill-open', '技能', () =>
    this.tab(this.element.dataset.tab === 'skills' ? 'character' : 'skills'));
  private talentAvailable = 0;
  private skillAvailable = 0;
  onBindSkill?: (id: SkillId) => void;
  onMilitary?: () => void;
  onShortcut?: (item: ItemId) => void;
  onUse?: (item: ItemId, index: number) => void;
  onEquip?: (item: ItemId, index: number, requestId: number) => boolean;
  onUnequip?: (slot: EquipSlot, item: ItemId) => void;
  onSell?: (item: ItemId, index: number) => void;
  onSwap?: (from: number, to: number) => void;
  onDiscard?: (request: DiscardRequest) => boolean;
  onBonusReforge?: (index: number, item: ItemId) => void;
  onBonusInject?: (index: number, item: ItemId) => void;
  onDismantle?: (index: number, item: ItemId) => void;
  onSort?: () => void;
  onClose?: () => void;
  /** 镶嵌与拆卸都免费、随时可换；结果随已确认的背包一起到来。 */
  onSocket?: (target: RuneTarget, rune: Affix) => void;
  onUnsocket?: (target: RuneTarget, rune: Affix) => void;
  onRuneOpen?: (target: RuneTarget) => void;
  onAwaken?: (target: RuneTarget) => void;
  onBonusReforgePreview?: (index: number, item: ItemId, locked: number[]) => void;
  onBonusResolve?: (apply: boolean) => void;
  onUnbind?: (index: number) => void;
  private readonly preview = new CharacterPreview({ inspectHead: true, bagPreview: true });
  private readonly name = uiText('armory-name', '');
  private readonly rankLabel = uiText('own-rank', '');
  private readonly home = uiText('armory-home', '');
  private readonly strength = uiText('armory-value', '—');
  private readonly dexterity = uiText('armory-value', '—');
  private readonly intelligence = uiText('armory-value', '—');
  private readonly wallet = uiText('armory-gold', '0');
  private readonly capacity = uiText('armory-capacity', '');
  private readonly grid = block('pack-grid');
  private readonly stats = block('gear-stats');
  private readonly setSummary = block('gear-sets');
  private readonly detail = block('armory-detail');
  private readonly dialogDetail = block('armory-detail');
  private readonly notice = block('bag-notice');
  private readonly discardDialog = new DiscardDialog(request => this.onDiscard?.(request) ?? false, message => {
    this.notice.textContent = message;
    if (this.open) this.render();
  });
  private readonly actionDialog = new EquipCompareDialog(() => this.dismissDetailDialog());
  private readonly filters = block('pack-filters');
  private readonly searchInput = document.createElement('input');
  private readonly loadoutSelect = document.createElement('select');
  private readonly loadoutBar = block('pack-loadouts');
  private readonly mobileTabs = block('armory-tabs');
  private readonly sortButton: HTMLButtonElement;
  private readonly moveButton: HTMLButtonElement;
  private readonly sockets = new Map<EquipSlot, HTMLButtonElement>();
  private readonly forgeReturn = button('armory-action forge-return', '‹ 返回铁匠', () => this.returnToForge?.());
  private returnToForge: (() => void) | null = null;
  private portrait?: Portrait;
  private level = 1;
  private rank?: number;
  private classId: CharacterClass = 'adventurer';
  private canRestoreMana = false;
  private bag: Bag = { gold: 0, slots: [] };
  private gear: Equipment = {};
  private affixes: AffixMap = {};
  private gem?: import('@mmo/shared').GemId;
  private bonus: import('@mmo/shared').BonusMap = {};
  private blessings: BlessingMap = {};
  private equipmentSockets: SocketMap = {};
  private equipmentGems: GemMap = {};
  private equipmentAwaken: AwakenMap = {};
  private enhances: EnhanceMap = {};
  private runes: RunePouch = {};
  private runePending = false;
  private bonusLocks = new Set<number>();
  private bonusLockKey = '';
  private bonusPreview: { index: number; item: ItemId; candidates: readonly BonusAffix[] } | null = null;
  private loadouts: Record<number, LoadoutPreset> = {};
  private loadoutIndex = 0;
  private loadoutApplying = false;
  private loadoutDone = new Set<EquipSlot>();
  private filter: Filter = 'all';
  private query = '';
  private slot?: EquipSlot;
  private choice?: Choice;
  private alive = true;
  private canHeal = false;
  private canUseOther = false;
  private canHealReason = '当前无法使用';
  private trading = false;
  private moveMode = false;
  private moveFrom?: number;
  private pendingSwap = false;
  private nextEquipId = 1;
  private pendingEquip?: number;
  private draggingFrom?: number;
  private contextMenu?: { element: HTMLElement; source: HTMLElement };

  constructor(private readonly tooltip: ItemTooltip) {
    this.element.id = 'bag-panel';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-labelledby', 'bag-title');
    const header = block('panel-header');
    const title = document.createElement('h2');
    title.className = 'panel-title';
    title.id = 'bag-title';
    title.append(uiIcon('crest'), uiText('panel-title-text', '角色装备'));
    const coins = block('armory-wallet');
    coins.setAttribute('aria-label', '随身金币');
    coins.append(itemIcon('gold'), this.wallet);
    this.tooltip.bind(coins, () => ({ item: 'gold', count: this.bag.gold }));
    const close = button('panel-close', '', () => this.onClose?.());
    close.ariaLabel = '关上背包';
    close.append(uiIcon('close'));
    const military = button('armory-action military-open', '军衔', () => this.onMilitary?.());
    header.append(title, this.attributeButton, this.skillButton, military, coins, close);
    for (const [id, text] of [
      ['character', '人物'],
      ['talents', '天赋'],
      ['skills', '技能'],
      ['pack', '背包'],
    ]) {
      const tab = button('armory-tab', text, () => this.tab(id));
      tab.dataset.tab = id;
      this.mobileTabs.append(tab);
    }

    const body = block('armory-body');
    const character = block('armory-character');
    const identity = block('armory-identity');
    const affiliation = block('armory-affiliation');
    affiliation.append(this.home, this.honor);
    const summary = block('armory-summary');
    summary.append(uiText('armory-label', '力量'), this.strength, uiText('armory-label', '敏捷'), this.dexterity,
      uiText('armory-label', '智慧'), this.intelligence);
    identity.append(this.name, this.rankLabel, affiliation, summary);
    const stage = block('paperdoll');
    const compass = block('doll-compass');
    compass.ariaHidden = 'true';
    stage.append(compass, this.preview.surface);
    for (const slot of EQUIP_SLOTS) {
      const socket = button('gear-socket', '', () => this.selectSlot(slot));
      socket.dataset.slot = slot;
      socket.addEventListener('contextmenu', ev => this.openEquipmentMenu(ev, slot, socket));
      this.tooltip.bind(socket, () => {
        const candidate = this.previewCandidate;
        return equipmentSlotTooltipRequest(slot, this.gear, candidate?.item, this.affixes, candidate?.affixes, this.enhances, candidate?.enhance ?? 0, this.gem, candidate?.gem, this.bonus, candidate?.bonus, candidate ? stackGemList(candidate) : undefined, this.equipmentGems, this.equipmentAwaken, candidate?.awaken, { equippedBlessing: this.blessings[slot], candidateBlessing: candidate?.blessing, equippedSockets: this.equipmentSockets[slot], candidateSockets: candidate?.openedSockets });
      });
      this.sockets.set(slot, socket);
      stage.append(socket);
    }
    character.append(identity, stage, this.stats, this.setSummary);

    const pack = block('armory-pack');
    const packHeader = block('pack-header');
    const title2 = document.createElement('h3');
    title2.textContent = '行囊';
    this.sortButton = button('armory-action sort-bag', '整理', () => {
      this.choice = undefined;
      this.render();
      this.onSort?.();
    });
    this.moveButton = button('armory-action move-bag', '调整位置', () => this.toggleMoveMode());
    const tools = block('pack-tools');
    this.searchInput.type = 'search';
    this.searchInput.className = 'forge-search pack-search';
    this.searchInput.placeholder = '筛选名称/部位/词条/符文';
    this.searchInput.setAttribute('aria-label', '筛选行囊物品');
    this.searchInput.autocomplete = 'off';
    this.searchInput.oninput = () => { this.query = this.searchInput.value.trim().toLowerCase(); this.choice = undefined; this.render(); };
    tools.append(this.searchInput, this.moveButton, this.sortButton);
    packHeader.append(title2, this.capacity, tools);
    for (const [id, label] of Object.entries(FILTERS)) {
      const filter = button('pack-filter', label, () => {
        this.filter = id as Filter;
        this.slot = undefined;
        this.choice = undefined;
        this.render();
      });
      filter.dataset.filter = id;
      this.filters.append(filter);
    }
    this.loadoutSelect.className = 'forge-rune-kind';
    this.loadoutSelect.setAttribute('aria-label', '选择配装预设');
    for (const index of [0, 1, 2]) this.loadoutSelect.append(new Option(`预设 ${index + 1}`, String(index)));
    this.loadoutSelect.onchange = () => { this.loadoutIndex = Number(this.loadoutSelect.value); };
    this.loadoutBar.append(this.loadoutSelect,
      button('armory-action', '保存配装', () => this.saveLoadout()),
      button('armory-action', '应用配装', () => this.applyLoadout()));
    this.grid.ariaLabel = '背包格子';
    pack.append(packHeader, this.filters, this.loadoutBar, this.grid);
    body.append(character, pack, this.talents.element, this.skills.element);
    this.talents.element.hidden = true;
    this.skills.element.hidden = true;
    this.skills.onBindSkill = id => this.onBindSkill?.(id);
    this.detail.setAttribute('aria-live', 'polite');
    this.forgeReturn.hidden = true;
    this.notice.setAttribute('role', 'status');
    this.element.append(header, this.forgeReturn, this.mobileTabs, body, this.detail, this.notice);
    this.element.addEventListener('keydown', ev => {
      if (ev.key !== 'Escape' || !this.moveMode || this.busy) return;
      ev.preventDefault();
      ev.stopPropagation();
      this.moveMode = false;
      this.moveFrom = undefined;
      this.render();
    });
    this.tab('character');
  }

  get open(): boolean {
    return !this.element.hidden;
  }

  private get busy(): boolean {
    return this.pendingEquip !== undefined || this.pendingSwap || this.discardDialog.pending;
  }

  private requestEquip(item: ItemId, index: number): void {
    if (this.busy || !this.alive || this.bag.slots[index]?.item !== item) return;
    if (!canEquip(this.classId, this.level, item, this.rank)) {
      this.notice.textContent = !canEquipClass(this.classId, item) ? '当前职业不可穿戴' :
        !meetsRank(item, this.rank) ? rankRequirement(item, this.rank) : '等级不足';
      return;
    }
    const requestId = this.nextEquipId++;
    this.pendingEquip = requestId;
    this.notice.textContent = '';
    this.closeContextMenu();
    if (!this.onEquip?.(item, index, requestId)) {
      this.pendingEquip = undefined;
      this.notice.textContent = '连接已断开，未发送穿戴请求。';
    }
    if (this.open) this.render();
  }

  /** 成功时紧随其后的 setInventory 会重绘。拾取、旧回执和关闭面板均不能结束等待。 */
  finishEquip(requestId: number, reason?: EquipErrorReason): void {
    if (requestId !== this.pendingEquip) return;
    this.pendingEquip = undefined;
    if (!reason) return;
    if (this.loadoutApplying) { this.loadoutApplying = false; this.notice.textContent = '配装预设中止：部分装备无法穿戴。'; }
    this.notice.textContent = reason === 'busy' ? '背包正在保存，请稍后再试。'
      : reason === 'dead' ? '倒地时无法穿戴装备。' : '无法穿戴，请检查装备和背包。';
    if (this.open) this.render();
  }

  discardError(requestId: string, reason: DiscardErrorReason): void { this.discardDialog.error(requestId, reason); }

  /** 镶嵌或拆卸被服务器拒绝；按钮恢复可用，并说明原因。 */
  runeError(reason: RuneErrorReason): void {
    this.runePending = false;
    this.notice.textContent = RUNE_ERRORS[reason];
    if (this.open) this.render();
  }

  resetBagRequests(): void {
    this.talents.disconnect();
    this.skills?.disconnect();
    this.skillAvailable = 0;
    this.updateSkillButton();
    this.tooltip.setAllocation(undefined);
    this.strength.textContent = this.dexterity.textContent = this.intelligence.textContent = '—';
    this.pendingEquip = undefined;
    this.loadoutApplying = false;
    this.pendingSwap = false;
    this.runePending = false;
    this.discardDialog.reset();
    this.actionDialog?.close();
    this.notice.textContent = '';
  }

  private readonly honor = uiText('armory-honor', '');
  setHonor(text: string): void { this.honor.textContent = text; this.honor.hidden = !text; }
  setTalents(state: TalentStateMessage): void {
    this.classId = state.classId;
    this.talentAvailable = state.available;
    this.talents.update(state);
    this.skills?.setTalentInvestment(state.investment);
    this.updateTalentButton();
  }
  private updateTalentButton(): void {
    this.attributeButton.textContent = this.element.dataset.tab === 'talents' ? '返回行囊'
      : this.talentAvailable > 0 ? `天赋 · ${this.talentAvailable} 点` : '天赋';
    this.attributeButton.classList.toggle('has-points', this.talentAvailable > 0);
  }
  setSkillLevels(state: SkillLevelStateMessage): void {
    this.classId = state.classId;
    this.skillAvailable = state.available;
    this.skills.update(state);
    this.updateSkillButton();
  }
  skillError(requestId: number, text: string): void { this.skills.error(requestId, text); }
  private updateSkillButton(): void {
    if (!this.skillButton) return;
    this.skillButton.textContent = this.element.dataset.tab === 'skills' ? '返回行囊'
      : this.skillAvailable > 0 ? `技能 · ${this.skillAvailable} 点` : '技能';
    this.skillButton.classList.toggle('has-points', this.skillAvailable > 0);
  }
  setAttributes(state: AttributeState): void {
    this.classId = state.classId;
    this.tooltip.setAllocation(state.allocation);
    // 人物页只显示服务器已确认的总值，不带加点草稿或试穿中的装备、宝石。
    this.strength.textContent = String(state.total.strength);
    this.dexterity.textContent = String(state.total.dexterity);
    this.intelligence.textContent = String(state.total.intelligence);
    if (!this.open) return;
    if (this.grid) this.renderGrid();
    if (this.previewCandidate) {
      this.renderDetail(equipmentPreview(this.gear, this.affixes, this.enhances, this.previewCandidate, this.gem, this.bonus, this.equipmentGems, this.equipmentAwaken, this.blessings, this.equipmentSockets));
    }
  }

  setCharacter(name: string, { faction, appearance, classId = 'adventurer' }: CharacterProfile, assets: CharacterAssets, items: ItemAssets): void {
    this.classId = classId;
    this.portrait = { name, appearance, assets, items };
    this.name.textContent = name;
    this.home.replaceChildren(factionCrest(faction), `${CLASS_NAMES[classId]} · ${FACTION_NAMES[faction]} · ${VILLAGE_NAMES[faction]}`);
    this.loadLoadouts();
    if (this.open) this.showPreview();
  }
  show(): void {
    this.element.hidden = false;
    this.tab('character');
    this.showPreview();
    this.render();
  }
  revealCharacter(): void {
    // 面板层显示后才能复位滚动。小屏上次可能停在套装区，行囊格仍保留原位置。
    this.element.scrollTop = 0;
    for (const pane of this.element.querySelectorAll<HTMLElement>('.armory-body, .armory-character')) pane.scrollTop = 0;
    this.element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  showTalents(): void { this.tab('talents'); }
  showAttributes(): void { this.tab('talents'); }
  showForgeEquipment(item: ItemId): void {
    this.show();
    this.slot = ITEMS[item].slot;
    this.choice = undefined;
    this.tab('character');
    this.render();
    this.forgeReturn.focus({ preventScroll: true });
  }
  setForgeReturn(callback: (() => void) | null): void {
    this.returnToForge = callback;
    this.forgeReturn.hidden = !callback;
  }
  hide(): void {
    this.talents.closeDialogs();
    this.skills?.closeDialogs();
    this.tooltip.hide();
    this.discardDialog.close();
    this.actionDialog?.close();
    this.closeContextMenu();
    this.element.hidden = true;
    this.choice = this.slot = undefined;
    this.filter = 'all';
    this.moveMode = false;
    this.moveFrom = undefined;
    this.preview.hide();
  }
  private showPreview(): void {
    if (this.portrait) {
      const { name, appearance, assets, items } = this.portrait;
      this.preview.show(name, appearance, assets, items, this.classId);
    }
  }
  setRank(rank: OwnRank): void {
    setOwnRank(this.rankLabel, rank);
    const current = rank ?? undefined;
    if (this.rank === current) return;
    this.rank = current;
    if (this.open) { this.closeContextMenu(); this.render(); }
  }

  setLevel(level: number): void {
    this.level = level;
    if (!this.open) return;
    this.closeContextMenu();
    this.render();
  }

  setInventory(bag: Bag, gear: Equipment, discarded?: DiscardReceipt, affixes: AffixMap = {}, runes: RunePouch = {}, enhances: EnhanceMap = {}, gem?: import('@mmo/shared').GemId,
    bonus: import('@mmo/shared').BonusMap = {}, blessing: BlessingMap = {}, sockets: SocketMap = {}, gemMap: GemMap = {}, awakenMap: AwakenMap = {}): void {
    this.closeContextMenu();
    // 同款互换时原格仍是相同编号，不能继续试穿刚换下的那件。
    const nextGems: GemMap = {};
    for (const [slot, list] of Object.entries(gemMap) as [EquipSlot, readonly GemId[]][])
      if (list?.length) nextGems[slot] = [...list];
    if (!Object.keys(nextGems).length && gem && gear.mainHand) nextGems.mainHand = [gem];
    const selected = this.previewCandidate;
    if (selected && !matchesEquipped(this.gear, this.affixes, this.enhances, selected, { gem: this.gem }, this.bonus, this.blessings, this.equipmentSockets, this.equipmentGems, this.equipmentAwaken) &&
      matchesEquipped(gear, affixes, enhances, selected, { gem }, bonus, blessing, sockets, nextGems, awakenMap)) this.choice = undefined;
    this.bag = bag;
    this.skills?.setGold(bag.gold);
    this.gear = gear;
    this.affixes = affixes; this.gem = nextGems.mainHand?.[0] ?? gem;
    this.runes = runes;
    this.enhances = enhances;
    this.bonus = { ...bonus };
    this.blessings = { ...blessing };
    this.equipmentSockets = { ...sockets };
    this.equipmentGems = nextGems;
    this.equipmentAwaken = { ...awakenMap };
    this.tooltip.setEquipment(gear, affixes, enhances, this.gem, bonus, nextGems, awakenMap, blessing, sockets);
    // 已确认的背包到了，镶嵌或拆卸的等待结束。
    this.runePending = false;
    this.discardDialog.inventory(bag, discarded);
    this.pendingSwap = false;
    this.moveFrom = undefined;
    if (this.choice && this.bag.slots[this.choice.index]?.item !== this.choice.item) this.choice = undefined;
    if (this.open) this.render();
    if (this.loadoutApplying) this.continueLoadout();
  }
  setUsability(alive: boolean, canHeal: boolean, reason = '当前无法使用', canUseOther = canHeal, canRestoreMana = false): void {
    if (alive === this.alive && canHeal === this.canHeal && reason === this.canHealReason &&
      canUseOther === this.canUseOther && canRestoreMana === this.canRestoreMana) return;
    this.alive = alive;
    this.talents.setAlive(alive);
    this.skills?.setAlive(alive);
    this.canHeal = canHeal;
    this.canUseOther = canUseOther;
    this.canRestoreMana = canRestoreMana;
    this.canHealReason = reason;
    // 右键菜单捕获了打开时的可用状态，状态变化后也必须清掉旧操作。
    this.closeContextMenu();
    if (!alive) {
      this.discardDialog.close();
      this.actionDialog?.close();
      this.moveMode = false;
      this.moveFrom = undefined;
    }
    if (this.open) this.render();
  }
  setTrading(trading: boolean): void {
    if (trading === this.trading) return;
    this.trading = trading;
    this.closeContextMenu();
  }

  private tab(id: string): void {
    if (id === 'talents' || id === 'skills') {
      this.closeContextMenu();
      this.tooltip.hide();
      this.discardDialog.close();
    }
    if (id !== 'talents') this.talents.closeDialogs();
    if (id !== 'skills') this.skills?.closeDialogs();
    this.element.dataset.tab = id;
    this.talents.element.hidden = id !== 'talents';
    if (this.skills) this.skills.element.hidden = id !== 'skills';
    this.updateTalentButton();
    this.updateSkillButton();
    this.attributeButton.ariaPressed = String(id === 'talents');
    if (this.skillButton) this.skillButton.ariaPressed = String(id === 'skills');
    for (const el of this.mobileTabs.querySelectorAll('button')) el.ariaPressed = String(el.dataset.tab === id);
  }
  private selectSlot(slot: EquipSlot): void {
    this.bonusLocks.clear(); this.bonusLockKey = ''; this.bonusPreview = null;
    this.moveMode = false;
    this.moveFrom = undefined;
    this.slot = this.slot === slot ? undefined : slot;
    this.filter = 'all';
    this.choice = undefined;
    this.tab('pack');
    this.render();
  }
  private selectItem(item: ItemId, index: number): void {
    if (this.moveMode) {
      this.selectMoveTarget(index, true);
      return;
    }
    this.notice.textContent = '';
    this.bonusLocks.clear(); this.bonusLockKey = ''; this.bonusPreview = null;
    this.choice = { item, index };
    if (ITEMS[item].slot) this.tab('character');
    this.render();
  }

  private dismissDetailDialog(): boolean {
    if (this.busy) return false;
    this.choice = undefined;
    this.tooltip.hide();
    this.closeContextMenu();
    this.actionDialog?.close();
    if (this.open) this.render();
    return true;
  }

  // 强化或换符文后格子编号不变，每次从最新确认的背包中取数。
  private get previewCandidate() {
    if (!this.choice || !canEquipClass(this.classId, this.choice.item)) return undefined;
    return this.bag.slots[this.choice.index] ?? undefined;
  }

  private compareModel(): ItemTooltipModel | null {
    const choice = this.choice;
    if (!choice || this.moveMode || this.busy) return null;
    const def = ITEMS[choice.item];
    if (!def.slot) return null;
    const stack = this.bag.slots[choice.index];
    if (stack?.item !== choice.item) return null;
    const request = equipmentSlotTooltipRequest(def.slot, this.gear, choice.item, this.affixes, stack.affixes,
      this.enhances, stack.enhance ?? 0, this.gem, stack.gem, this.bonus, stack.bonus, stackGemList(stack), this.equipmentGems, this.equipmentAwaken, stack.awaken,
      { candidateBlessing: stack.blessing, candidateSockets: stack.openedSockets });
    return request && typeof this.tooltip.comparisonModel === 'function'
      ? this.tooltip.comparisonModel(request) : null;
  }

  private render(): void {
    const view = equipmentPreview(this.gear, this.affixes, this.enhances, this.previewCandidate, this.gem, this.bonus, this.equipmentGems, this.equipmentAwaken, this.blessings, this.equipmentSockets);
    const preview = view.equipment;
    this.preview.setEquipment(preview);
    this.wallet.textContent = this.bag.gold.toLocaleString('zh-CN');
    this.capacity.textContent = `${this.bag.slots.filter(Boolean).length} / ${BAG_SIZE} 格`;
    this.element.classList.toggle('reorder-mode', this.moveMode);
    this.element.classList.toggle('swap-pending', this.busy);
    this.moveButton.textContent = this.moveMode ? '完成调整' : '调整位置';
    this.moveButton.ariaPressed = String(this.moveMode);
    this.moveButton.disabled = !this.alive || this.busy;
    this.sortButton.disabled = !this.alive || this.moveMode || this.busy;
    for (const [slot, socket] of this.sockets) {
      const id = preview[slot];
      socket.disabled = this.pendingEquip !== undefined;
      socket.dataset.quality = id ? ITEMS[id].quality : 'empty';
      socket.ariaPressed = String(slot === this.slot || slot === view.slot);
      socket.classList.toggle('trying', slot === view.slot);
      socket.ariaLabel = `${SLOT_NAMES[slot]}，${slot === view.slot ? '试穿 · ' : ''}${id ? ITEMS[id].name : '未装备'}`;
      socket.title = id ? '' : socket.ariaLabel;
      socket.replaceChildren(id ? itemIcon(id) : uiIcon(slot), uiText('socket-label', SLOT_NAMES[slot]));
      const level = view.enhances[slot] ?? 0;
      if (id && level) socket.append(uiText('enhance-badge', `+${level}`));
    }
    for (const el of this.filters.querySelectorAll('button')) {
      el.ariaPressed = String(!this.slot && el.dataset.filter === this.filter);
      el.disabled = this.moveMode || this.busy;
    }
    this.renderGrid();
    this.renderStats(view);
    this.renderDetail(view);
  }

  private matches(id: ItemId, stack?: BagStack): boolean {
    const def = ITEMS[id];
    if (this.query) {
      const haystack = [def.name, def.slot ? SLOT_NAMES[def.slot] : '', QUALITY_NAMES[def.quality],
        ...(stack?.bonus ?? []).map(entry => BONUS_AFFIX_DEFS[entry.family].name),
        ...(stack?.affixes ?? []).map(affix => `${RUNE_KIND_NAMES[affix.kind]}${runeEffect(affix)}`),
        ...stackGemList(stack).map(gem => ITEMS[gem].name)].join(' ').toLowerCase();
      if (!haystack.includes(this.query)) return false;
    }
    if (this.slot) return def.slot === this.slot;
    return (
      this.filter === 'all' ||
      (this.filter === 'weapon' && !!def.weapon) ||
      (this.filter === 'armor' && !!def.slot && !def.weapon) ||
      (this.filter === 'loose' && !!def.material && !def.set) ||
      (this.filter === 'set' && !!def.set) ||
      (this.filter === 'supply' && def.usable) ||
      (this.filter === 'loot' && !def.slot && !def.usable && id !== 'gold')
    );
  }

  private itemScore(id: ItemId, enhance: number, affixes: readonly Affix[] = [],
    bonus: readonly BonusAffix[] = [], gems: readonly GemId[] = [], awaken = 0): number {
    const def = ITEMS[id];
    if (!def.slot) return 0;
    const quality = { common: 10, fine: 20, rare: 35, legendary: 60 }[def.quality] ?? 10;
    let score = quality + def.tier * 4 + enhance * 6 + awaken * 12;
    for (const affix of affixes) score += 6 + affix.tier * 4;
    for (const entry of bonus) score += 5 + entry.tier * 3;
    for (const gem of gems) score += 4 + ITEMS[gem].tier * 2;
    return score;
  }

  private toggleMoveMode(): void {
    if (!this.alive || this.busy) return;
    this.closeContextMenu();
    this.moveMode = !this.moveMode;
    this.moveFrom = undefined;
    this.choice = undefined;
    this.slot = undefined;
    this.filter = 'all';
    if (this.moveMode) this.tab('pack');
    this.render();
  }

  private beginMove(index: number): void {
    if (!this.alive || this.busy || !this.bag.slots[index]) return;
    this.moveMode = true;
    this.moveFrom = index;
    this.choice = undefined;
    this.slot = undefined;
    this.filter = 'all';
    this.tab('pack');
    this.render();
  }

  private selectMoveTarget(index: number, occupied: boolean): void {
    if (!this.moveMode || this.busy) return;
    if (this.moveFrom === undefined) {
      if (occupied) {
        this.moveFrom = index;
        this.render();
      }
      return;
    }
    if (this.moveFrom === index) {
      this.moveFrom = undefined;
      this.render();
      return;
    }
    this.requestSwap(this.moveFrom, index);
  }

  private requestSwap(from: number, to: number): void {
    if (this.busy || from === to || !this.bag.slots[from] || !this.onSwap) return;
    this.closeContextMenu();
    this.pendingSwap = true;
    this.moveFrom = undefined;
    this.draggingFrom = undefined;
    this.render();
    this.onSwap(from, to);
  }

  private clearDragMarks(): void {
    for (const cell of this.grid.querySelectorAll('.drag-source,.drag-target'))
      cell.classList.remove('drag-source', 'drag-target');
  }

  private addDropTarget(cell: HTMLElement, index: number): void {
    cell.addEventListener('dragover', ev => {
      if (this.draggingFrom === undefined || this.draggingFrom === index || this.busy) return;
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
      cell.classList.add('drag-target');
    });
    cell.addEventListener('dragleave', () => cell.classList.remove('drag-target'));
    cell.addEventListener('drop', ev => {
      ev.preventDefault();
      const from = this.draggingFrom;
      this.clearDragMarks();
      if (from !== undefined) this.requestSwap(from, index);
    });
  }

  private addDragSource(cell: HTMLButtonElement, index: number, enabled: boolean): void {
    cell.draggable = enabled;
    if (!enabled) return;
    cell.addEventListener('dragstart', ev => {
      if (this.busy || !this.bag.slots[index]) {
        ev.preventDefault();
        return;
      }
      this.closeContextMenu();
      this.draggingFrom = index;
      cell.classList.add('drag-source');
      if (ev.dataTransfer) {
        ev.dataTransfer.effectAllowed = 'copyMove';
        const item = this.bag.slots[index]!.item;
        if (ITEMS[item].usable) ev.dataTransfer.setData(ACTION_DRAG_TYPE, JSON.stringify({ kind: 'item', id: item }));
        ev.dataTransfer.setData('text/plain', String(index));
      }
    });
    cell.addEventListener('dragend', () => {
      this.draggingFrom = undefined;
      this.clearDragMarks();
    });
  }

  private renderGrid(): void {
    this.tooltip.hide();
    const filtered = !!this.slot || this.filter !== 'all';
    const cells: HTMLElement[] = [];
    for (let index = 0; index < BAG_SIZE; index++) {
      const stack = this.bag.slots[index];
      if (filtered && (!stack || !this.matches(stack.item, stack))) continue;
      if (!stack) {
        const empty = button('pack-cell empty', '', () => this.selectMoveTarget(index, false));
        empty.dataset.index = String(index);
        empty.ariaLabel = `第 ${index + 1} 格，空`;
        empty.tabIndex = this.moveMode ? 0 : -1;
        this.addDropTarget(empty, index);
        cells.push(empty);
        continue;
      }
      const { item, count, enhance = 0 } = stack;
      const def = ITEMS[item];
      const cell = button('pack-cell', '', () => this.selectItem(item, index));
      cell.disabled = this.pendingEquip !== undefined;
      cell.dataset.index = String(index);
      cell.dataset.quality = def.quality;
      const setId = setForItem(item);
      if (setId) {
        cell.dataset.set = setId;
        if (setId !== 'scavenger') cell.dataset.setTier = String(EQUIPMENT_SETS[setId].tier);
      }
      cell.ariaPressed = String(index === this.choice?.index);
      const upgrade = this.isUpgrade(stack);
      const setLabel = setId ? `，${EQUIPMENT_SETS[setId].name} ${setProgress(this.gear, setId).progress}` : '';
      cell.ariaLabel = `${enhanceName(def.name, enhance)}，${QUALITY_NAMES[def.quality]}${setLabel}，${count} 件`;
      cell.classList.toggle('move-source', index === this.moveFrom);
      if (upgrade) {
        cell.classList.add('upgrade');
        cell.dataset.upgrade = 'true';
      }
      cell.addEventListener('contextmenu', ev => this.openItemMenu(ev, item, index, cell));
      this.tooltip.bind(cell, () => ({ item, count, gem: stack.gem, ...(stackGemList(stack).length ? { gems: stackGemList(stack) } : {}), ...(stack.affixes?.length ? { affixes: stack.affixes } : {}), ...(stack.bonus?.length ? { bonus: stack.bonus } : {}), ...(enhance ? { enhance } : {}), ...(stack.blessing ? { blessing: stack.blessing } : {}), ...(stack.openedSockets ? { openedSockets: stack.openedSockets } : {}), ...(stack.awaken ? { awaken: stack.awaken } : {}) }));
      this.addDragSource(cell, index, !filtered && this.alive && !this.busy);
      if (!filtered) this.addDropTarget(cell, index);
      cell.append(itemIcon(item));
      if (def.requiredLevel && this.level < def.requiredLevel) {
        cell.append(uiText('level-lock', `${def.requiredLevel}级`));
        cell.ariaLabel += `，需要 ${def.requiredLevel} 级`;
      }
      if (enhance) cell.append(uiText('enhance-badge', `+${enhance}`));
      if (setId) {
        const badge = rankEmblem(EQUIPMENT_SETS[setId].requiredRank);
        badge.classList.add('pack-rank');
        cell.append(badge, uiText('set-badge', setId === 'scavenger' ? '拾荒' : '套装'));
        cell.dataset.rankLocked = String(!meetsRank(item, this.rank));
        cell.ariaLabel += '，' + rankRequirement(item, this.rank);
      }
      if (upgrade) {
        cell.append(uiText('upgrade-badge', '可提升'));
        cell.ariaLabel += '，可穿戴并提升属性';
      }
      if (def.stackSize > 1) cell.append(uiText('stack-count', String(count)));
      cells.push(cell);
    }
    if (!cells.length)
      cells.push(uiText('pack-empty', this.slot ? '行囊中没有可穿戴在此处的装备' : '行囊中没有这类物品'));
    const focus = (document.activeElement as HTMLElement)?.dataset.index;
    this.grid.replaceChildren(...cells);
    if (focus !== undefined)
      this.grid.querySelector<HTMLElement>(`[data-index="${focus}"]`)?.focus({ preventScroll: true });
  }

  /** 满足当前职业、等级和军衔门槛，且试穿对比为纯属性提升的行囊装备。 */
  private isUpgrade(stack: BagStack): boolean {
    const def = ITEMS[stack.item];
    if (!def.slot || !canEquip(this.classId, this.level, stack.item, this.rank)) return false;
    if (typeof this.tooltip.comparisonModel !== 'function') return false;
    const request = equipmentSlotTooltipRequest(def.slot, this.gear, stack.item, this.affixes, stack.affixes,
      this.enhances, stack.enhance ?? 0, this.gem, stack.gem, this.bonus, stack.bonus, stackGemList(stack), this.equipmentGems, this.equipmentAwaken, stack.awaken,
      { candidateBlessing: stack.blessing, candidateSockets: stack.openedSockets });
    const model = request && this.tooltip.comparisonModel(request);
    return model?.comparison?.summary === '属性提升';
  }

  private openItemMenu(ev: MouseEvent, item: ItemId, index: number, source: HTMLElement): void {
    if (this.busy) { ev.preventDefault(); return; }
    const actions = itemContextActions({
      classId: this.classId, level: this.level, rank: this.rank,
      bag: this.bag,
      gear: this.gear,
      item, index, enhances: this.enhances, gem: this.gem,
      bonus: this.bonus, blessing: this.blessings, sockets: this.equipmentSockets,
      gems: this.equipmentGems, awaken: this.equipmentAwaken,
      alive: this.alive,
      canUse: ITEMS[item].manaRestore ? this.canRestoreMana && this.canUseOther : ITEMS[item].heal || ITEMS[item].useEffect === 'rations' ? this.canHeal : this.canUseOther,
      canUseReason: ITEMS[item].manaRestore ? this.canRestoreMana ? '补给仍在冷却' : '仅法师在法力未满时使用' : ITEMS[item].heal || ITEMS[item].useEffect === 'rations' ? this.canHealReason : '补给仍在冷却',
      trading: this.trading,
      moveMode: this.moveMode,
      affixes: this.affixes,
    });
    this.openContextMenu(ev, source, actions, id => {
      switch (id) {
        case 'detail': this.selectItem(item, index); break;
        case 'equip': this.requestEquip(item, index); break;
        case 'use': this.onUse?.(item, index); break;
        case 'shortcut': this.onShortcut?.(item); break;
        case 'sell': this.onSell?.(item, index); break;
        case 'move': this.beginMove(index); break;
        case 'discard': this.openDiscard(index); break;
      }
    });
  }

  private openEquipmentMenu(ev: MouseEvent, slot: EquipSlot, source: HTMLElement): void {
    if (this.busy) { ev.preventDefault(); return; }
    const item = this.gear[slot];
    if (!item) {
      ev.preventDefault();
      return;
    }
    const actions = equipmentContextActions({ bag: this.bag, gear: this.gear, slot, alive: this.alive });
    this.openContextMenu(ev, source, actions, id => {
      if (id === 'unequip') this.onUnequip?.(slot, item);
      else if (id === 'detail') {
        this.choice = undefined;
        this.slot = slot;
        this.filter = 'all';
        this.tab('character');
        this.render();
      }
    });
  }

  private openContextMenu(
    ev: MouseEvent,
    source: HTMLElement,
    actions: readonly BagAction[],
    run: (id: BagAction['id']) => void,
  ): void {
    ev.preventDefault();
    ev.stopPropagation();
    this.tooltip.hide();
    this.closeContextMenu();
    if (!actions.length) return;
    const menu = block('bag-context-menu');
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', '物品操作');
    for (const entry of actions) {
      const item = button('bag-context-action', '', () => {
        if (!entry.enabled) return;
        this.closeContextMenu();
        run(entry.id);
      });
      item.disabled = !entry.enabled;
      item.setAttribute('role', 'menuitem');
      item.append(uiText('bag-context-label', entry.label));
      if (entry.reason) item.append(uiText('bag-context-reason', entry.reason));
      menu.append(item);
    }
    menu.addEventListener('keydown', event => {
      const enabled = [...menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
      if (!enabled.length) return;
      const current = Math.max(0, enabled.indexOf(document.activeElement as HTMLButtonElement));
      let next: number | undefined;
      if (event.key === 'ArrowDown') next = (current + 1) % enabled.length;
      else if (event.key === 'ArrowUp') next = (current + enabled.length - 1) % enabled.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = enabled.length - 1;
      else if (event.key === 'Escape') {
        event.preventDefault();
        this.closeContextMenu(true);
        return;
      }
      if (next !== undefined) {
        event.preventDefault();
        enabled[next]?.focus({ preventScroll: true });
      }
    });
    menu.style.visibility = 'hidden';
    document.body.append(menu);
    const sourceBounds = source.getBoundingClientRect();
    const requestedX = ev.clientX || ev.clientY ? ev.clientX : sourceBounds.right;
    const requestedY = ev.clientX || ev.clientY ? ev.clientY : sourceBounds.top;
    const bounds = menu.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - bounds.width - 8);
    const maxTop = Math.max(8, window.innerHeight - bounds.height - 8);
    menu.style.left = `${Math.max(8, Math.min(requestedX, maxLeft))}px`;
    menu.style.top = `${Math.max(8, Math.min(requestedY, maxTop))}px`;
    menu.style.visibility = '';
    this.contextMenu = { element: menu, source };
    document.addEventListener('pointerdown', this.dismissContextPointer, true);
    document.addEventListener('keydown', this.dismissContextKey, true);
    window.addEventListener('resize', this.dismissContextMenu);
    window.addEventListener('scroll', this.dismissContextMenu, true);
    menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
  }

  private readonly dismissContextPointer = (ev: PointerEvent): void => {
    const menu = this.contextMenu?.element;
    if (menu && !menu.contains(ev.target as Node)) this.closeContextMenu();
  };
  private readonly dismissContextKey = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape' && this.contextMenu) {
      ev.preventDefault();
      ev.stopPropagation();
      this.closeContextMenu(true);
    }
  };
  private readonly dismissContextMenu = (): void => this.closeContextMenu();

  private closeContextMenu(refocus = false): void {
    const current = this.contextMenu;
    if (!current) return;
    this.contextMenu = undefined;
    current.element.remove();
    document.removeEventListener('pointerdown', this.dismissContextPointer, true);
    document.removeEventListener('keydown', this.dismissContextKey, true);
    window.removeEventListener('resize', this.dismissContextMenu);
    window.removeEventListener('scroll', this.dismissContextMenu, true);
    if (refocus && current.source.isConnected) current.source.focus({ preventScroll: true });
  }

  private renderStats(view: ReturnType<typeof equipmentPreview>): void {
    const preview = view.equipment;
    const before = combatStats(this.gear, this.affixes, this.enhances, this.classId, this.level, 0, this.bonus,
        this.equipmentGems ?? {}, this.equipmentAwaken ?? {}),
      after = combatStats(preview, view.affixes, view.enhances, this.classId, this.level, 0, view.bonus ?? {},
        view.gems ?? this.equipmentGems ?? {}, view.awaken ?? this.equipmentAwaken ?? {});
    const cells = [
      ['攻击', levelDamage(after.damage, this.level), levelDamage(before.damage, this.level), '', 1],
      ['间隔', after.interval / 1000, before.interval / 1000, '秒', -1],
      ['减伤', (100 * after.armor) / (100 + after.armor), (100 * before.armor) / (100 + before.armor), '%', 1],
      ['休息加成', after.campHealBonus, before.campHealBonus, '/秒', 1],
    ] as const;
    this.stats.replaceChildren(
      ...cells.map(([label, value, old, unit, direction]) => {
        const cell = block('gear-stat');
        const digits = unit === '秒' || unit === '/秒' ? 2 : 1;
        cell.append(uiText('stat-caption', label), uiText('stat-number', `${+value.toFixed(digits)}${unit}`));
        const delta = +(value - old).toFixed(digits);
        if (delta)
          cell.append(
            uiText(delta * direction > 0 ? 'stat-up' : 'stat-down', `${delta > 0 ? '+' : ''}${delta}${unit}`),
          );
        return cell;
      }),
    );
    const counts = setCounts(preview), bonuses = activeSetBonuses(preview);
    const active = SET_IDS.filter((id) => counts[id] > 0);
    this.setSummary.replaceChildren(...(active.length
      ? active.map((id) => {
          const row = block('gear-set-row');
          row.dataset.set = id;
          const { progress } = setProgress(preview, id);
          const effects = bonuses.filter(b => b.set === id).map(b => b.pieces);
          row.dataset.active = String(effects.length > 0);
          row.append(uiText('gear-set-name', `${EQUIPMENT_SETS[id].name} ${progress}`));
          if (effects.length) row.append(uiText('gear-set-tier', (view.slot ? '试穿预览 ' : '已生效 ') + effects.join('/') + ' 件'));
          return row;
        })
      : [uiText('gear-set-empty', '未激活套装')]));
  }

  private renderDetail(view: ReturnType<typeof equipmentPreview>): void {
    // 等待回执时保留详情区高度，避免确认按钮下的背包格或快捷栏接到第二次点击。
    this.detail.style.minHeight = this.pendingEquip !== undefined && !this.choice ? `${this.detail.offsetHeight}px` : '';
    const choice = this.choice;
    if (this.moveMode || (this.busy && !choice)) {
      this.actionDialog?.close();
      this.detail.hidden = false;
      const title = block('item-detail-name');
      const source = this.moveFrom === undefined ? null : this.bag.slots[this.moveFrom];
      const waiting = this.pendingEquip !== undefined ? '正在确认穿戴…'
        : this.discardDialog.pending ? '正在确认丢弃…' : this.pendingSwap ? '正在确认位置…' : undefined;
      title.append(
        uiText('detail-title', waiting ?? (source ? `移动 · ${ITEMS[source.item].name}` : '调整物品位置')),
        uiText('detail-note', this.busy
          ? '服务器确认后会更新背包，请勿重复操作。'
          : source ? '再选择一个格子进行交换；选择原格可取消。' : '先选择一个有物品的格子，再选择目标格。'),
      );
      this.detail.replaceChildren(title);
      return;
    }
    if (choice) {
      // 点选行囊物品时，原本贴在装备栏下方的详情与操作直接改为弹出。
      this.detail.hidden = true;
      this.detail.replaceChildren();
      this.renderChoiceDialog(view);
      return;
    }
    this.actionDialog?.close();
    this.detail.hidden = false;
    this.renderDetailInto(this.detail, view, false);
  }

  private renderChoiceDialog(view: ReturnType<typeof equipmentPreview>): void {
    const waiting = this.pendingEquip !== undefined ? '正在确认穿戴…'
      : this.discardDialog.pending ? '正在确认丢弃…' : undefined;
    if (waiting) {
      const title = block('item-detail-name');
      title.append(
        uiText('detail-title', waiting),
        uiText('detail-note', '服务器确认后会更新背包，请勿重复操作。'),
      );
      this.dialogDetail.replaceChildren(title);
    } else {
      this.renderDetailInto(this.dialogDetail, view, true);
    }
    this.actionDialog?.show(this.dialogDetail);
  }

  private renderDetailInto(
    target: HTMLElement,
    view: ReturnType<typeof equipmentPreview>,
    inDialog: boolean,
  ): void {
    const choice = this.choice,
      slot = this.slot;
    const id = choice?.item ?? (slot && this.gear[slot]);
    const title = block(id || slot ? 'item-detail-name' : 'item-detail-name armory-placeholder');
    const actions = block('armory-actions');
    if (!id) {
      title.append(
        uiText('detail-title', slot ? SLOT_NAMES[slot] + ' · 未装备' : '选择一件物品'),
        uiText(
          'detail-note',
          slot ? '可在行囊中查看此部位的装备' : '点选物品可查看属性，右键可打开快捷操作；拖动或点「调整位置」可换位。',
        ),
      );
      target.replaceChildren(title);
      return;
    }
    const def = ITEMS[id];
    const locked = def.requiredLevel && this.level < def.requiredLevel;
    const enhance = (choice ? this.bag.slots[choice.index]?.enhance : slot && this.enhances[slot]) ?? 0;
    const trying = !!view.slot;
    title.dataset.quality = def.quality;
    const detailStack = choice ? this.bag.slots[choice.index] : undefined;
    const detailAffixes = choice ? detailStack?.affixes ?? [] : slot ? this.affixes[slot] ?? [] : [];
    const detailBonus = choice ? detailStack?.bonus ?? [] : slot ? this.bonus[slot] ?? [] : [];
    const detailGems = choice ? stackGemList(detailStack) : slot ? this.equipmentGems[slot] ?? [] : [];
    const detailAwaken = choice ? detailStack?.awaken ?? 0 : slot ? this.equipmentAwaken[slot] ?? 0 : 0;
    const qualityText = [QUALITY_NAMES[def.quality], def.slot ? SLOT_NAMES[def.slot] : def.useEffect === 'buildingBlueprint' ? '图纸' : def.usable ? '补给' : '战利品',
      itemNote(id, enhance, this.level, this.classId)];
    if (def.slot) qualityText.push(`评分 ${this.itemScore(id, enhance, detailAffixes, detailBonus, detailGems, detailAwaken)}`);
    title.append(
      uiText('detail-title', (trying ? '试穿 · ' : '') + enhanceName(def.name, enhance)),
      uiText('detail-note', qualityText.join(' · ')),
    );
    const gemSlots = gemSocketCount(id);
    if (gemSlots > 0) {
      const gems = choice ? stackGemList(this.bag.slots[choice.index]) : slot ? this.equipmentGems[slot] ?? [] : [];
      title.append(uiText('detail-note', gems.length
        ? `宝石 ${gems.map(gem => ITEMS[gem].name).join('、')} · ${gems.length}/${gemSlots}`
        : `宝石孔 0/${gemSlots} · 空 · 可在铁匠处镶嵌`));
    }
    if (def.requiredLevel && choice) title.firstElementChild?.append(
      uiText(locked ? 'level-warning' : 'detail-note', ` · ${def.requiredLevel} 级`));
    if (locked && !choice) title.append(uiText('level-warning', `卸下后需 ${def.requiredLevel} 级才能重新穿戴`));
    if (isAwakenable(id)) {
      const level = choice ? this.bag.slots[choice.index]?.awaken ?? 0 : slot ? this.equipmentAwaken[slot] ?? 0 : 0;
      title.append(uiText('detail-note', `传奇觉醒 ${level} 阶 · ${awakeningDescription(id, level)}`));
    }
    if (def.set) {
      const need = uiText(meetsRank(id, this.rank) ? 'detail-note' : 'level-warning', rankRequirement(id, this.rank));
      need.prepend(rankEmblem(EQUIPMENT_SETS[def.set].requiredRank));
      title.append(need);
      const setInfo = setInfoFor(id, view.equipment);
      if (setInfo) {
        if (def.slot === 'shoulders' || def.slot === 'belt') title.append(uiText('detail-note', '计入七件军装套装'));
        const active = setInfo.bonuses.filter(bonus => bonus.active)
          .map(bonus => `${bonus.pieces} 件 ${bonus.name}`).join('、');
        title.append(uiText('detail-set',
          `${setInfo.name}套装 ${setInfo.progress}${active ? ` · ${trying ? '试穿预览' : '已生效'} ${active}` : ''}`));
      }
    }
    const dismiss = (label: string): HTMLButtonElement => button(
      inDialog ? 'armory-action equip-compare-close' : 'armory-action',
      label,
      () => {
        if (inDialog) this.dismissDetailDialog();
        else {
          this.choice = undefined;
          this.render();
        }
      },
    );
    if (choice && (def.slot || def.usable)) {
      const action = button(
        'armory-action primary',
        def.slot ? (trying ? '确认装备' : '已装备同款') : '使用',
        () => {
          if (def.slot) this.requestEquip(id, choice.index);
          else this.onUse?.(id, choice.index);
        },
      );
      const canEquip = !!prepareEquipFromBag(this.bag, this.gear, this.affixes, id, choice.index, this.enhances, { gem: this.gem }, this.bonus, this.blessings, this.equipmentSockets, this.equipmentGems, this.equipmentAwaken);
      action.disabled = !this.alive || (def.slot ? !trying || !canEquip : def.heal || def.useEffect === 'rations' ? !this.canHeal : !this.canUseOther);
      if (def.slot && !canEquipClass(this.classId, id)) { action.disabled = true; action.textContent = '当前职业不可穿戴'; }
      else if (def.slot && !meetsRank(id, this.rank)) { action.disabled = true; action.textContent = '军衔不足'; }
      else if (locked) { action.disabled = true; action.textContent = '等级不足'; }
      else if (def.slot && trying && !canEquip) action.textContent = '背包空间不足';
      if (def.manaRestore && !this.canRestoreMana) { action.disabled = true; action.textContent = this.classId === 'mage' ? '法力已满' : '仅法师使用'; }
      actions.append(action, dismiss('取消'));
    } else if (choice) {
      actions.append(dismiss('收起详情'));
    } else if (slot) {
      const room = bagRoom(this.bag, id);
      const remove = button('armory-action', room ? '卸下' : '背包已满', () => this.onUnequip?.(slot, id));
      remove.disabled = !this.alive || !room;
      actions.append(remove);
    }
    if (choice && def.slot) {
      const stack = this.bag.slots[choice.index];
      if (stack?.item === id) {
        if (!stack.bonus?.length) {
          const inject = button('armory-action', '注入特殊属性', () => this.onBonusInject?.(choice.index, id));
          inject.disabled = !this.alive || this.busy;
          actions.append(inject);
        }
        if (!(def.set && def.set !== 'scavenger')) {
          const dismantle = button('armory-action', '分解', () => this.onDismantle?.(choice.index, id));
          dismantle.disabled = !this.alive || this.busy;
          actions.append(dismantle);
        }
      }
    }
    if (choice) {
      const stack = this.bag.slots[choice.index];
      if (stack?.item === 'quench_sand') {
        if (stack.bound === false) actions.append(uiText('detail-note', '已解绑，可交易；使用后整叠重新绑定。'));
        else {
          const unbind = button('armory-action', '解绑整叠（解绑凭证×1 + 200 金）', () => this.onUnbind?.(choice.index));
          unbind.disabled = !this.alive || this.busy;
          actions.append(unbind);
        }
      }
    }
    if (choice && def.usable) actions.append(button('armory-action', '放入快捷栏', () => this.onShortcut?.(id)));
    if (choice && def.discardable !== false) {
      const discard = button('armory-action discard-item-action', '丢弃…', () => this.openDiscard(choice.index));
      discard.disabled = !this.alive || this.busy;
      actions.append(discard);
    }
    const bonusSection = choice && def.slot ? this.renderBonus(this.bag.slots[choice.index], choice.index, id)
      : slot && def.slot ? this.renderEquippedBonus(slot, id) : null;
    // 装备才显示符文槽：背包里选中的那一件，或者已穿戴的部位。
    const runeTarget: RuneTarget | null = def.slot
      ? choice ? { item: id, index: choice.index } : slot ? { item: id, slot } : null
      : null;
    const runes = runeTarget ? this.renderRunes(id, runeTarget) : null;
    if (runeTarget && isAwakenable(id) && (choice || slot)) {
      const level = 'index' in runeTarget
        ? this.bag.slots[runeTarget.index]?.awaken ?? 0
        : this.equipmentAwaken[runeTarget.slot] ?? 0;
      const awake = button('armory-action', level >= AWAKENING_MAX_LEVEL ? '已满觉醒' : `觉醒至 ${level + 1} 阶`,
        () => this.onAwaken?.(runeTarget));
      awake.disabled = !this.alive || this.busy || level >= AWAKENING_MAX_LEVEL;
      const cost = AWAKENING_COSTS[Math.min(AWAKENING_MAX_LEVEL - 1, level)]!;
      const row = block('rune-row');
      row.append(uiText('detail-note', `觉醒消耗：龙心余烬 ×${cost.ember}、龙魂结晶 ×${cost.crystal}、${cost.gold} 金币`), awake);
      actions.append(row);
    }
    if (inDialog) {
      const model = this.compareModel();
      const comparison = model ? renderItemComparison(model) : null;
      target.replaceChildren(itemIcon(id), title, ...(comparison ? [comparison] : []), ...(bonusSection ? [bonusSection] : []), ...(runes ? [runes] : []), actions);
      if (this.notice.textContent) target.append(uiText('detail-note equip-dialog-notice', this.notice.textContent));
    } else {
      target.replaceChildren(itemIcon(id), title, ...(bonusSection ? [bonusSection] : []), actions, ...(runes ? [runes] : []));
    }
  }

  private loadoutKey(): string { return `mmo:loadouts:v1:${this.name.textContent ?? ''}`; }

  private loadLoadouts(): void {
    this.loadouts = {};
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = JSON.parse(localStorage.getItem(this.loadoutKey()) ?? '{}') as Record<string, LoadoutPreset>;
      for (const index of [0, 1, 2]) {
        const preset = raw[String(index)];
        if (!preset || typeof preset !== 'object') continue;
        const clean: LoadoutPreset = {};
        for (const slot of EQUIP_SLOTS) {
          const entry = preset[slot];
          if (!entry || !isItemId(entry.item) || ITEMS[entry.item].slot !== slot) continue;
          clean[slot] = { item: entry.item, enhance: Number.isSafeInteger(entry.enhance) ? entry.enhance : 0,
            affixes: Array.isArray(entry.affixes) ? entry.affixes : undefined,
            bonus: Array.isArray(entry.bonus) ? entry.bonus : undefined,
            gems: Array.isArray(entry.gems) ? entry.gems.filter(isGem) : [],
            openedSockets: Number.isSafeInteger(entry.openedSockets) ? entry.openedSockets : 0,
            awaken: Number.isSafeInteger(entry.awaken) ? entry.awaken : 0 };
        }
        if (Object.keys(clean).length) this.loadouts[index] = clean;
      }
    } catch { this.loadouts = {}; }
  }

  private saveLoadout(): void {
    const preset: LoadoutPreset = {};
    for (const slot of EQUIP_SLOTS) {
      const item = this.gear[slot];
      if (!item) continue;
      preset[slot] = {
        item, enhance: this.enhances[slot] ?? 0,
        ...(this.affixes[slot]?.length ? { affixes: this.affixes[slot]!.map(a => ({ ...a })) } : {}),
        ...(this.bonus[slot]?.length ? { bonus: this.bonus[slot]!.map(b => ({ ...b })) } : {}),
        gems: [...(this.equipmentGems[slot] ?? [])], openedSockets: this.equipmentSockets[slot] ?? 0,
        awaken: this.equipmentAwaken[slot] ?? 0,
      };
    }
    if (!Object.keys(preset).length) { this.notice.textContent = '当前没有已穿戴装备可保存。'; return; }
    this.loadouts[this.loadoutIndex] = preset;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(this.loadoutKey(), JSON.stringify(this.loadouts));
    } catch { /* 本地存储不可用时仍可在本次会话内使用 */ }
    this.notice.textContent = `已保存配装预设 ${this.loadoutIndex + 1}。`;
    if (this.open) this.render();
  }

  private applyLoadout(): void {
    const preset = this.loadouts[this.loadoutIndex];
    if (!preset || !Object.keys(preset).length) { this.notice.textContent = '这个预设还没有保存。'; return; }
    if (!this.alive || this.busy) return;
    this.loadoutApplying = true;
    this.loadoutDone.clear();
    this.notice.textContent = '正在应用配装预设…';
    if (this.open) this.render();
    this.continueLoadout();
  }

  private equippedMatches(slot: EquipSlot, target: LoadoutGear): boolean {
    return this.gear[slot] === target.item &&
      (this.enhances[slot] ?? 0) === target.enhance &&
      sameAffixes(this.affixes[slot], target.affixes) &&
      sameBonusList(this.bonus[slot], target.bonus) &&
      sameGemList(this.equipmentGems[slot] ?? [], target.gems) &&
      (this.equipmentSockets[slot] ?? 0) === target.openedSockets &&
      (this.equipmentAwaken[slot] ?? 0) === target.awaken;
  }

  private bagMatchesLoadout(stack: BagStack, target: LoadoutGear): boolean {
    return stack.item === target.item && (stack.enhance ?? 0) === target.enhance &&
      sameAffixes(stack.affixes, target.affixes) && sameBonusList(stack.bonus, target.bonus) &&
      sameGemList(stackGemList(stack), target.gems) &&
      (stack.openedSockets ?? 0) === target.openedSockets && (stack.awaken ?? 0) === target.awaken;
  }

  private continueLoadout(): void {
    if (!this.loadoutApplying || this.busy || this.pendingEquip !== undefined || !this.alive) return;
    const preset = this.loadouts[this.loadoutIndex];
    if (!preset) { this.loadoutApplying = false; return; }
    for (const slot of EQUIP_SLOTS) {
      if (this.loadoutDone.has(slot)) continue;
      const target = preset[slot];
      if (!target) { this.loadoutDone.add(slot); continue; }
      if (this.equippedMatches(slot, target)) { this.loadoutDone.add(slot); continue; }
      const index = this.bag.slots.findIndex(stack => stack && this.bagMatchesLoadout(stack, target));
      if (index < 0 || !canEquip(this.classId, this.level, target.item, this.rank)) {
        this.loadoutDone.add(slot);
        continue;
      }
      this.notice.textContent = `正在换装预设 ${this.loadoutIndex + 1}…`;
      this.requestEquip(target.item, index);
      return;
    }
    this.loadoutApplying = false;
    this.notice.textContent = `配装预设 ${this.loadoutIndex + 1} 已应用到当前可换部位。`;
    if (this.open) this.render();
  }

  showBonusPreview(preview: { index: number; item: ItemId; candidates: readonly BonusAffix[] | null; text?: string }): void {
    if (preview.candidates === null) {
      this.bonusPreview = null;
      if (preview.text) this.notice.textContent = preview.text;
    } else {
      this.bonusPreview = { index: preview.index, item: preview.item, candidates: preview.candidates };
    }
    if (this.open) this.render();
  }

  private renderEquippedBonus(slot: EquipSlot, id: ItemId): HTMLElement | null {
    const list = this.bonus[slot] ?? [];
    if (!list.length) return null;
    const section = block('rune-sockets bonus-panel');
    section.append(uiText('rune-sockets-title', `随机特殊属性 · ${ITEMS[id].name}`));
    for (const affix of list) section.append(uiText('rune-name', bonusAffixText(affix)));
    return section;
  }

  private renderBonus(stack: BagStack | null | undefined, index: number, id: ItemId): HTMLElement | null {
    if (!stack || stack.item !== id || !stack.bonus?.length) return null;
    const key = `${index}:${id}`;
    if (this.bonusLockKey !== key) { this.bonusLockKey = key; this.bonusLocks.clear(); }
    const section = block('rune-sockets bonus-panel');
    section.append(uiText('rune-sockets-title', '随机特殊属性'));
    const maxLocks = Math.max(0, Math.min(stack.bonus.length, bonusCountRange(id)[1] - 1));
    stack.bonus.forEach((affix, i) => {
      const row = block('rune-row');
      row.append(uiText('rune-name', bonusAffixText(affix)));
      const locked = this.bonusLocks.has(i);
      const lock = button('armory-action', locked ? '已锁定' : '锁定', () => {
        if (this.bonusLocks.has(i)) this.bonusLocks.delete(i); else this.bonusLocks.add(i);
        this.render();
      });
      lock.disabled = !this.alive || this.busy || (!locked && this.bonusLocks.size >= maxLocks);
      lock.setAttribute('aria-pressed', String(locked));
      row.append(lock);
      section.append(row);
    });
    const cost = bonusReforgeCost(id, this.bonusLocks.size);
    if (cost) {
      const preview = button('armory-action', `预览洗练（淬灵砂 ${cost.sand} · ${cost.gold} 金）`,
        () => this.onBonusReforgePreview?.(index, id, [...this.bonusLocks].sort((a, b) => a - b)));
      preview.disabled = !this.alive || this.busy;
      section.append(preview);
    }
    if (this.bonusPreview && this.bonusPreview.index === index && this.bonusPreview.item === id) {
      section.append(uiText('rune-sockets-title', '洗练预览'));
      if (!this.bonusPreview.candidates.length) section.append(uiText('detail-note', '本次预览没有随机特殊属性。'));
      for (const affix of this.bonusPreview.candidates) section.append(uiText('rune-name', bonusAffixText(affix)));
      const row = block('rune-row');
      const replace = button('armory-action', '替换', () => this.onBonusResolve?.(true));
      const keep = button('armory-action', '保留原词条', () => this.onBonusResolve?.(false));
      replace.disabled = keep.disabled = !this.alive || this.busy;
      row.append(replace, keep);
      section.append(row);
    }
    return section;
  }

  private renderRunes(id: ItemId, target: RuneTarget): HTMLElement {
    const section = block('rune-sockets');
    const current = 'index' in target
      ? this.bag.slots[target.index]?.affixes ?? []
      : this.affixes[target.slot] ?? [];
    const opened = 'index' in target
      ? this.bag.slots[target.index]?.openedSockets ?? 0
      : this.equipmentSockets[target.slot] ?? 0;
    const capacity = runeSockets(id, opened, this.rank);
    section.append(uiText('rune-sockets-title', `符文槽 ${current.length} / ${capacity}`));
    const openProblem = runeOpenProblem(this.bag, id, opened, this.rank);
    if (!openProblem) {
      const cost = runeOpenCost(id, capacity)!;
      const open = button('armory-action', `开孔（${cost.gold} 金 + ${ITEMS[cost.material.item].name} ×${cost.material.count}）`,
        () => this.onRuneOpen?.(target));
      open.disabled = !this.alive || this.runePending || this.busy;
      section.append(open);
    } else if (openProblem !== 'max') {
      section.append(uiText('detail-note', openProblem === 'gold' ? '金币不足，无法开启下一符文孔。'
        : openProblem === 'materials' ? '开孔材料不足，无法开启下一符文孔。'
        : openProblem === 'rank' ? '授衔后可按军衔开启更多符文孔（下士 2 孔、少尉 3 孔）。' : RUNE_ERRORS[openProblem]));
    } else {
      const next = nextMilitarySocketRank(this.rank);
      if (ITEMS[id].set && ITEMS[id].set !== 'scavenger' && next !== undefined)
        section.append(uiText('detail-note', `当前军衔符文孔上限 ${capacity} 孔；${MILITARY_RANKS[next].name}起可开至 ${Math.min(3, capacity + 1)} 孔。`));
    }
    for (const affix of current) {
      const take = button('armory-action', '拆下', () => this.requestRune('unsocket', target, affix));
      take.disabled = !this.alive || this.runePending || this.busy;
      const row = block('rune-row');
      row.append(uiText('rune-name', `${runeName(affix)} · ${runeEffect(affix)}`), take);
      section.append(row);
    }
    const owned = RUNE_IDS.map((rune) => parseRuneId(rune)!).filter((affix) => runeCount(this.runes, affix) > 0);
    if (!owned.length) {
      section.append(uiText('detail-note', current.length ? '符文袋是空的。' : '符文袋是空的：去铁匠那里刻符文。'));
      return section;
    }
    for (const affix of owned) {
      const problem = socketProblem(id, current, affix, this.runes, capacity);
      const put = button('armory-action', problem ? RUNE_ERRORS[problem] : '镶嵌', () => this.requestRune('socket', target, affix));
      put.disabled = !this.alive || this.runePending || this.busy || !!problem;
      const row = block('rune-row');
      row.append(uiText('rune-name', `${runeName(affix)} · ${runeEffect(affix)} ×${runeCount(this.runes, affix)}`), put);
      section.append(row);
    }
    return section;
  }

  private requestRune(kind: 'socket' | 'unsocket', target: RuneTarget, rune: Affix): void {
    if (!this.alive || this.runePending || this.busy) return;
    this.closeContextMenu();
    this.runePending = true;
    this.render();
    if (kind === 'socket') this.onSocket?.(target, rune);
    else this.onUnsocket?.(target, rune);
  }

  private openDiscard(index: number): void {
    if (!this.alive || this.busy || this.moveMode) return;
    this.tooltip.hide();
    this.closeContextMenu();
    this.discardDialog.show(index);
  }
}
