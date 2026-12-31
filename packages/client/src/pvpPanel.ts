import { FRONTLINE, ITEMS, PVP_SHOP_OFFERS, type ArenaView, type ClientMsg, type PvpStateView, type PvpWeeklyView } from '@mmo/shared';
import type { Hud } from './hud';
import { itemIcon, uiIcon } from './ui';

type PanelHud = Pick<Hud, 'onBeforePanelOpen' | 'hideItemTooltip' | 'closePanels' | 'setExternalPanel'>;

function node<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
}

function button(text: string, action: () => void, cls = 'story-secondary') {
  const el = node('button', cls, text);
  el.type = 'button';
  el.onclick = action;
  return el;
}

function clock(seconds: number): string {
  const left = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

/** 对战面板：裂隙前线概况、1v1 决斗场排队与本周战功商店。 */
export class PvpPanel {
  private readonly dialog = node('dialog', 'game-panel story-dialog pvp-panel');
  private readonly frontTitle = node('strong', 'pvp-front-title', '裂隙前线');
  private readonly frontDetail = node('p', 'pvp-line', '正在同步对战状态…');
  private readonly frontDesc = node('p', 'pvp-note', '');
  private readonly arenaRecord = node('p', 'pvp-line', '胜场 0 · 负场 0 · 平局 0');
  private readonly arenaStatus = node('p', 'pvp-line', '未进入决斗场排队。');
  private readonly queueButton = button('开始排队', () => this.actQueue(), 'story-primary');
  private readonly surrenderButton = button('认输', () => this.surrender());
  private readonly weekLine = node('p', 'pvp-line', '本周战功 0 · 可用 0');
  private readonly feedback = node('p', 'pvp-feedback', '');
  private readonly shopButtons = new Map<string, { button: HTMLButtonElement; cost: number }>();
  private state: PvpStateView | null = null;
  private now = 0;

  constructor(private readonly hud: PanelHud, private readonly send: (msg: ClientMsg) => boolean,
    private readonly openMap: () => void) {
    this.dialog.setAttribute('aria-labelledby', 'pvp-panel-title');
    const header = node('header', 'panel-header');
    const title = node('h2', 'panel-title', '对战');
    title.id = 'pvp-panel-title';
    const close = button('', () => this.close(), 'panel-close');
    close.setAttribute('aria-label', '关闭对战面板');
    close.append(uiIcon('close'));
    header.append(title, close);
    const body = node('div', 'pvp-body');
    this.feedback.hidden = true;
    body.append(this.feedback);

    const front = node('section', 'pvp-card');
    front.append(node('h3', '', '裂隙前线'), this.frontTitle, this.frontDetail, this.frontDesc);
    const mapButton = button('打开世界地图', () => { this.close(); this.openMap(); });
    front.append(mapButton);
    body.append(front);

    const arena = node('section', 'pvp-card');
    arena.append(node('h3', '', '1v1 决斗场'), this.arenaRecord, this.arenaStatus);
    const actions = node('div', 'pvp-actions');
    actions.append(this.queueButton, this.surrenderButton);
    this.surrenderButton.hidden = true;
    arena.append(actions, node('p', 'pvp-note', '对战时无法影响，胜负计入记录并奖励战功。'));
    body.append(arena);

    const shop = node('section', 'pvp-card');
    shop.append(node('h3', '', '本周战功'), this.weekLine);
    const list = node('div', 'pvp-shop-list');
    for (const offer of PVP_SHOP_OFFERS) {
      const row = node('div', 'pvp-shop-row');
      row.append(itemIcon(offer.item));
      const name = node('span', 'pvp-shop-name', `${ITEMS[offer.item].name} × ${offer.count}`);
      const cost = node('span', 'pvp-shop-cost', `${offer.cost} 战功`);
      const buy = button('兑换', () => { this.send({ t: 'pvpShop', offer: offer.id }); });
      this.shopButtons.set(offer.id, { button: buy, cost: offer.cost });
      row.append(name, cost, buy);
      list.append(row);
    }
    shop.append(list);
    body.append(shop);
    this.dialog.append(header, body);
    this.dialog.addEventListener('cancel', event => { event.preventDefault(); this.close(); });
    this.dialog.addEventListener('keydown', event => event.stopPropagation());
    document.body.append(this.dialog);
  }

  get open(): boolean { return this.dialog.open; }

  show(): void {
    if (this.open) return;
    this.hud.onBeforePanelOpen?.();
    this.hud.hideItemTooltip();
    this.hud.closePanels();
    this.feedback.hidden = true;
    this.feedback.textContent = '';
    this.dialog.showModal();
    this.hud.setExternalPanel(true);
    this.render();
  }

  /** 服务器即时反馈显示在面板内，避免弹窗遮住 HUD 提示。 */
  notice(text: string): void {
    this.feedback.textContent = text;
    this.feedback.hidden = !text;
  }

  close(): void {
    if (!this.open) return;
    this.dialog.close();
    this.hud.setExternalPanel(false);
  }

  dispose(): void { this.close(); this.dialog.remove(); }

  setState(state: PvpStateView | null, serverNow: number): void {
    const wasActive = this.state?.arena?.phase === 'active';
    const nextActive = state?.arena?.phase === 'active';
    this.state = state;
    this.now = serverNow;
    if (!wasActive && nextActive && this.open) {
      // 匹配成功会传送进场，先关闭面板让玩家直接进入对决。
      this.notice('匹配成功，已进入决斗场！');
      this.close();
      return;
    }
    if (this.open) this.render();
  }

  private actQueue(): void {
    const arena = this.state?.arena;
    this.send({ t: 'arena', op: arena?.phase === 'queued' ? 'leave' : 'queue' });
  }

  private surrender(): void {
    const arena = this.state?.arena;
    if (arena?.phase !== 'active' || !arena.duelId) return;
    this.send({ t: 'duelSurrender', duelId: arena.duelId });
  }

  private render(): void {
    const state = this.state;
    if (!state) {
      this.frontDetail.textContent = '正在同步对战状态…';
      return;
    }
    const front = state.frontline;
    if (front) {
      this.frontTitle.textContent = `${front.site.name} · ${front.modifier.name}${front.phase === 'frenzy' ? ' · 余烬狂潮' : ''}`;
      const core = front.core.state === 'ground' ? '核心掉落中'
        : front.core.state === 'carried' ? `核心：${front.core.carrierName}`
        : `核心重生 ${Math.max(0, Math.ceil((front.core.until - this.now) / 1000))} 秒`;
      this.frontDetail.textContent = `石溪 ${front.score.stonewatch} : ${front.score.tidebound} 晨潮 · 剩余 ${clock((front.endsAt - this.now) / 1000)} · ${core}${front.supplies.length ? ` · 补给 ${front.supplies.length}` : ''}`;
      this.frontDesc.textContent = `${front.modifier.name}：${front.modifier.desc}`;
    } else {
      this.frontTitle.textContent = `下一场：${state.nextSite.name} · ${state.nextModifier.name}`;
      const left = state.nextFrontlineAt > 0 ? (state.nextFrontlineAt - this.now) / 1000 : 0;
      this.frontDetail.textContent = left > 0 ? `距离 ${FRONTLINE.name} 开启 ${clock(left)}` : `${FRONTLINE.name} 即将开启`;
      this.frontDesc.textContent = `${state.nextModifier.name}：${state.nextModifier.desc}`;
    }
    const record = state.arenaRecord ?? state.arena?.record;
    if (record) this.arenaRecord.textContent = `胜场 ${record.wins} · 负场 ${record.losses} · 平局 ${record.draws}`;
    this.renderArena(state.arena);
    this.renderWeekly(state.weekly);
  }

  private renderArena(arena: ArenaView | null): void {
    this.surrenderButton.hidden = true;
    if (!arena) {
      this.arenaStatus.textContent = '未进入决斗场排队。';
      this.queueButton.textContent = '开始排队';
      this.queueButton.disabled = false;
      return;
    }
    if (arena.phase === 'queued') {
      const waited = Math.max(0, Math.floor((this.now - (arena.queuedSince ?? this.now)) / 1000));
      this.arenaStatus.textContent = `排队中 · 已等待 ${waited} 秒 · 当前 ${arena.queueSize ?? 1} 人排队`;
      this.queueButton.textContent = '取消排队';
      this.queueButton.disabled = false;
    } else if (arena.phase === 'active') {
      this.arenaStatus.textContent = `对战中：${arena.opponentName ?? '对手'}（${arena.opponentLevel ?? 1} 级） · 剩余 ${clock(((arena.until ?? this.now) - this.now) / 1000)}`;
      this.queueButton.textContent = '对战中';
      this.queueButton.disabled = true;
      this.surrenderButton.hidden = !arena.duelId;
    } else {
      const result = arena.result === 'win' ? '胜利' : arena.result === 'loss' ? '失败'
        : arena.result === 'draw' ? '平局' : '已取消';
      const points = arena.rewardPoints ? ` · 对战积分 +${arena.rewardPoints}` : '';
      this.arenaStatus.textContent = `${result}：${arena.opponentName ?? '对手'}${points}`;
      this.queueButton.textContent = '开始排队';
      this.queueButton.disabled = false;
    }
  }

  private renderWeekly(weekly: PvpWeeklyView): void {
    const next = weekly.next === null ? '已达成全部门槛'
      : `下一门槛 ${weekly.next}${weekly.nextGold ? `（${weekly.nextGold} 金币）` : ''}`;
    this.weekLine.textContent = `累计 ${weekly.points} · 可用 ${weekly.balance} · ${next}`;
    for (const { button: buy, cost } of this.shopButtons.values()) buy.disabled = weekly.balance < cost;
  }
}
