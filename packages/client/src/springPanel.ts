import {
  SPRING_ARENA, SPRING_BUFF, SPRING_CURRENCY_NAME, SPRING_ERRORS, SPRING_EVENT_NAME, SPRING_NIAN_MODIFIERS,
  SPRING_NIAN_REWARDS, SPRING_PARADE, SPRING_PHASE_TITLES, SPRING_RED_PACKET, SPRING_RED_PACKET_LANTERNS,
  SPRING_RIDDLE_REWARDS, SPRING_RIDDLE_STANDS, SPRING_SHOP, activeSpringNianSession, nextSpringNianSession,
  nextSpringParadeShow, springBeijingDate, springBlessSpotFor, springDailyRiddles, springFestivalActive,
  springFestivalAt, springParadePosition, springRedPacketChances, springRedPacketDatesStarted,
} from '@mmo/shared';
import type {
  SpringErrorReason, SpringEventView, SpringLeaderboardEntry, SpringOp, SpringSelfView, QuestSnapshot,
} from '@mmo/shared';
import type { Hud } from './hud';
import { itemIcon, uiIcon, updateText } from './ui';

type PanelHud = Pick<Hud, 'onBeforePanelOpen' | 'hideItemTooltip' | 'closePanels' | 'setExternalPanel'>;
export type SpringRequest = { t: 'spring'; op: SpringOp; a?: number; b?: number };

function node<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
}

function button(text: string, action: () => void, cls = 'festival-btn'): HTMLButtonElement {
  const el = node('button', cls, text);
  el.type = 'button';
  el.onclick = action;
  return el;
}

function timeText(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const d = Math.floor(total / 86_400);
  const h = Math.floor(total % 86_400 / 3_600);
  const m = Math.floor(total % 3_600 / 60);
  const s = total % 60;
  const pad = (v: number) => String(v).padStart(2, '0');
  return d > 0 ? `${d} 天 ${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;
}

function clockText(wall: number): string {
  const date = new Date(wall + 8 * 3_600_000);
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

const RIDDLE_COLORS = ['红', '金', '青'] as const;

export class SpringPanel {
  private readonly dialog = node('dialog', 'game-panel story-dialog festival-panel spring-panel');
  private readonly content = node('div', 'festival-content');
  private readonly message = node('div', 'festival-message');
  private state: QuestSnapshot | null = null;
  private event: SpringEventView | null = null;
  private self: SpringSelfView | null = null;
  private leaderboard: SpringLeaderboardEntry[] = [];
  private active: boolean | null = null;
  private messageTimer?: number;
  private readonly clockTimer: number;
  private renderKey = '';
  private liveStatus: HTMLElement | null = null;
  private liveSelf: HTMLElement | null = null;
  private liveBuff: HTMLElement | null = null;
  onBadge?: (ready: boolean) => void;
  onPhase?: (active: boolean) => void;
  onNavigate?: (x: number, z: number, name: string) => void;

  constructor(
    private readonly hud: PanelHud,
    private readonly send: (msg: SpringRequest) => boolean,
    private readonly getState: () => QuestSnapshot | null,
    private readonly getEvent: () => SpringEventView | null,
    private readonly getSelf: () => SpringSelfView | null,
    private readonly getNow: () => number = () => Date.now(),
  ) {
    const header = node('header', 'panel-header');
    const title = node('h2', 'panel-title', SPRING_EVENT_NAME);
    title.id = 'spring-title';
    this.dialog.setAttribute('aria-labelledby', title.id);
    const close = button('', () => this.close(), 'panel-close');
    close.ariaLabel = `关闭${SPRING_EVENT_NAME}`;
    close.append(uiIcon('close'));
    header.append(title, close);
    this.message.setAttribute('role', 'status');
    this.dialog.append(header, this.content, this.message);
    this.dialog.addEventListener('cancel', event => { event.preventDefault(); this.close(); });
    this.dialog.addEventListener('keydown', event => event.stopPropagation());
    document.body.append(this.dialog);
    this.clockTimer = window.setInterval(() => this.tick(), 250);
  }

  get open(): boolean { return this.dialog.open; }

  syncNow(): void { this.tick(true); }

  show(): void {
    const now = this.getNow();
    if (!springFestivalActive(now)) return;
    this.hud.onBeforePanelOpen?.();
    this.hud.hideItemTooltip();
    this.hud.closePanels();
    this.state = this.getState();
    this.event = this.getEvent();
    this.self = this.getSelf();
    this.message.textContent = '';
    this.content.scrollTop = 0;
    this.dialog.showModal();
    this.hud.setExternalPanel(true);
    this.renderKey = this.currentRenderKey(now);
    this.render();
  }

  close(): void {
    if (!this.open) return;
    this.dialog.close();
    this.hud.setExternalPanel(false);
    this.onBadge?.(false);
  }

  dispose(): void {
    window.clearInterval(this.clockTimer);
    if (this.messageTimer !== undefined) window.clearTimeout(this.messageTimer);
    this.close();
    this.dialog.remove();
  }

  setState(state: QuestSnapshot): void {
    this.state = state;
    if (this.open) this.render();
  }

  setEvent(event: SpringEventView): void {
    this.event = event;
    if (this.open) this.updateLive();
  }

  setSelf(self: SpringSelfView): void {
    this.self = self;
    if (this.open) this.updateLive();
  }

  setLeaderboard(entries: readonly SpringLeaderboardEntry[]): void {
    this.leaderboard = [...entries];
    if (this.open) this.render();
  }

  error(reason: SpringErrorReason): void {
    this.showMessage(SPRING_ERRORS[reason] ?? '操作没有成功，请稍后再试。');
  }

  notice(text: string): void {
    this.showMessage(text);
  }

  private showMessage(text: string): void {
    this.message.textContent = text;
    if (this.messageTimer !== undefined) window.clearTimeout(this.messageTimer);
    this.messageTimer = window.setTimeout(() => { this.message.textContent = ''; this.messageTimer = undefined; }, 4200);
  }

  /** 阶段、日期或场次状态变化时才整页重绘，避免 500ms 一次的首领推送打断点击。 */
  private currentRenderKey(now: number): string {
    const info = springFestivalAt(now);
    const active = activeSpringNianSession(now);
    const next = nextSpringNianSession(now);
    const session = active ? `${active.date}:${active.kind}:${active.modifier ?? ''}` : next ? `next:${next.date}:${next.kind}` : 'none';
    return `${info?.year ?? 0}:${info?.phase ?? ''}|${springBeijingDate(now)}|${session}`;
  }

  private tick(force = false): void {
    const now = this.getNow();
    const active = springFestivalActive(now);
    if (active !== this.active || force) {
      this.active = active;
      this.onPhase?.(active);
      if (!active) {
        this.onBadge?.(false);
        if (this.open) this.close();
        return;
      }
    }
    if (!this.open) {
      if (active) this.renderKey = this.currentRenderKey(now);
      return;
    }
    const key = this.currentRenderKey(now);
    if (force || key !== this.renderKey) {
      this.renderKey = key;
      this.render();
    }
    for (const el of this.content.querySelectorAll<HTMLElement>('[data-spring-until]')) {
      const until = Number(el.dataset.springUntil);
      const label = el.dataset.springPrefix ?? '';
      if (Number.isFinite(until)) el.textContent = label + timeText(until - now);
    }
  }

  private render(): void {
    const now = this.getNow();
    const state = this.state ?? this.getState();
    this.event = this.getEvent();
    this.self = this.getSelf();
    const scroll = this.content.scrollTop;
    this.liveStatus = null;
    this.liveSelf = null;
    this.liveBuff = null;
    if (!state) {
      this.content.replaceChildren(node('p', 'festival-empty', '正在读取春节活动进度…'));
      return;
    }
    const info = springFestivalAt(now);
    if (!info) {
      this.content.replaceChildren(node('p', 'festival-empty', '当前不在春节活动期间。'));
      return;
    }
    const page = node('div', 'festival-page spring-page');
    page.append(this.renderBanner(info, now, state));
    page.append(this.renderToday(info, now, state));
    page.append(this.renderLeaderboard());
    page.append(this.renderShop(state));
    this.content.replaceChildren(page);
    this.content.scrollTop = scroll;
    this.updateLive();
  }

  private renderBanner(info: NonNullable<ReturnType<typeof springFestivalAt>>, now: number, state: QuestSnapshot): HTMLElement {
    const banner = node('section', 'festival-banner spring-banner');
    banner.append(node('div', 'festival-banner-title', SPRING_PHASE_TITLES[info.phase]));
    const left = node('div', 'festival-banner-sub');
    left.textContent = `${SPRING_EVENT_NAME} · ${info.warmup} 至 ${springBeijingDate(info.end - 1)} · 年货 ${state.spring.currency}`;
    const end = node('span', 'spring-countdown');
    end.dataset.springUntil = String(info.end);
    end.dataset.springPrefix = '距离活动结束 ';
    end.textContent = `距离活动结束 ${timeText(info.end - now)}`;
    banner.append(left, end);
    return banner;
  }

  private navButton(label: string, x: number, z: number, name: string): HTMLButtonElement {
    const btn = button(label, () => this.onNavigate?.(x, z, name), 'festival-btn spring-nav-btn');
    btn.disabled = !this.onNavigate;
    return btn;
  }

  private renderNavigation(now: number, state: QuestSnapshot): HTMLElement {
    const card = node('article', 'festival-card spring-card');
    const main = node('div', 'festival-card-main');
    main.append(node('div', 'festival-card-title', '动态标记与一键前往'));
    main.append(node('div', 'festival-card-desc', '小地图和世界地图会标出年兽场地、今日福灯、灯谜阵、红包灯笼与舞狮位置；点下方按钮可直接寻路。'));
    const row = node('div', 'spring-nav-row');
    row.append(this.navButton('年兽场地', SPRING_ARENA.center.x, SPRING_ARENA.center.z, '迎炬门外年兽场地'));
    const stand = SPRING_RIDDLE_STANDS[1]!;
    row.append(this.navButton('灯谜阵', stand.x, stand.z, '东北广场灯谜阵'));
    const spot = springBlessSpotFor(now);
    if (!state.spring.blessed) row.append(this.navButton(`今日福灯·${spot.name}`, spot.x, spot.z, spot.name));
    const opened = new Set(state.spring.redPacketOpened);
    const lantern = SPRING_RED_PACKET_LANTERNS.find((entry) => !opened.has(entry.index));
    if (lantern && springRedPacketChances(state.spring) > opened.size) {
      row.append(this.navButton(`红包灯笼·${lantern.name}`, lantern.x, lantern.z, lantern.name));
    }
    const parade = springParadePosition(now);
    if (parade) row.append(this.navButton('跟随舞狮', parade.x, parade.z, '舞狮巡游'));
    row.append(this.navButton('初火台·驱年榜', 362, 362, '初火台'));
    main.append(row);
    card.append(main);
    return card;
  }

  private renderToday(info: NonNullable<ReturnType<typeof springFestivalAt>>, now: number, state: QuestSnapshot): HTMLElement {
    const section = node('section', 'spring-section');
    const heading = node('h3', 'festival-heading', '今日庙会与年兽');
    section.append(heading);

    // 年兽场次
    const nianCard = node('article', 'festival-card spring-card spring-nian-card');
    const active = activeSpringNianSession(now);
    const next = nextSpringNianSession(now);
    const event = this.event;
    if (active) {
      const kind = active.kind === 'eve' ? '守岁驱年场' : active.kind === 'lantern' ? '元宵收官场' : '年兽闹春';
      const modifier = active.modifier ? SPRING_NIAN_MODIFIERS[active.modifier] : null;
      const lines = node('div', 'festival-card-main');
      lines.append(node('div', 'festival-card-title', `${kind}进行中 · 迎炬门外`));
      lines.append(node('div', 'festival-card-desc',
        `${modifier ? `今夜特性「${modifier.name}」：${modifier.desc} ` : ''}携带爆竹破盾、守长明灯、追祟抢灯芯；护盾未破时生命不会跌破阶段门槛，残血时别让年兽逃出年关。`));
      const status = node('div', 'spring-live-status');
      this.liveStatus = status;
      lines.append(status);
      const self = node('div', 'spring-self-line');
      this.liveSelf = self;
      lines.append(self);
      if (event?.active && event.scalePct !== 100) {
        lines.append(node('div', 'festival-card-desc', `当前场地附近 ${event.participants} 人，年兽生命与护盾缩放 ${event.scalePct}%。`));
      }
      const remain = node('span', 'spring-countdown');
      remain.dataset.springUntil = String(active.end);
      remain.dataset.springPrefix = '本场剩余 ';
      remain.textContent = `本场剩余 ${timeText(active.end - now)}`;
      lines.append(remain);
      nianCard.append(lines);
    } else {
      const lines = node('div', 'festival-card-main');
      const warmup = info.phase === 'warmup';
      lines.append(node('div', 'festival-card-title', next
        ? `${warmup ? '年兽预告' : '下一场年兽'}：${clockText(next.start)}`
        : '今晚年兽已收场'));
      if (next) {
        const kind = next.kind === 'eve' ? '除夕守岁场 23:30' : next.kind === 'lantern' ? '元宵收官场 21:15' : '每晚 21:15';
        const mod = next.modifier ? SPRING_NIAN_MODIFIERS[next.modifier] : null;
        lines.append(node('div', 'festival-card-desc', `${kind} · ${mod ? `今夜特性「${mod.name}」：${mod.desc}` : '特殊场次不套用夜间特性'}${warmup ? '。预热期先逛庙会攒年货，除夕 23:30 年兽才正式现身。' : ''}`));
        const count = node('span', 'spring-countdown');
        count.dataset.springUntil = String(next.start);
        count.dataset.springPrefix = '距离开场 ';
        count.textContent = `距离开场 ${timeText(next.start - now)}`;
        lines.append(count);
      } else {
        lines.append(node('div', 'festival-card-desc', '活动期间除夕至元宵每晚 21:15 年兽现身迎炬门外，除夕改为 23:30 守岁场。'));
      }
      nianCard.append(lines);
    }
    section.append(nianCard);
    section.append(this.renderNavigation(now, state));

    // 灯谜
    const riddles = springDailyRiddles(now, info);
    const riddleCard = node('article', 'festival-card spring-card');
    const riddleMain = node('div', 'festival-card-main');
    const solved = new Set(state.spring.riddleSolved);
    const failed = new Set(state.spring.riddleFailed);
    riddleMain.append(node('div', 'festival-card-title', `灯谜走灯阵 · ${solved.size}/3${state.spring.riddleBonus ? ' · 连中三元' : ''}`));
    riddleMain.append(node('div', 'festival-card-desc', '东北广场三块谜牌，每题走到 A 红 / B 金 / C 青 答案灯柱旁点击作答；答错该题今日熄灭。'));
    riddles.forEach((riddle, board) => {
      const row = node('div', `spring-riddle${solved.has(board) ? ' solved' : failed.has(board) ? ' failed' : ''}`);
      const head = node('div', 'spring-riddle-q');
      head.textContent = `${board + 1}. ${riddle.question}${solved.has(board) ? '（已答对）' : failed.has(board) ? '（已熄灭）' : ''}`;
      const opts = node('div', 'spring-riddle-opts');
      riddle.options.forEach((option, choice) => {
        opts.append(node('span', `spring-riddle-opt c${choice}`, `${['A', 'B', 'C'][choice]} ${RIDDLE_COLORS[choice]} · ${option}`));
      });
      row.append(head, opts);
      riddleMain.append(row);
    });
    riddleMain.append(node('div', 'festival-card-desc', `每题 +${SPRING_RIDDLE_REWARDS.perRiddle} 年货，三题全对额外 +${SPRING_RIDDLE_REWARDS.allThreeBonus} 年货并刷新「${SPRING_BUFF.name}」30 分钟。`));
    riddleCard.append(riddleMain);
    section.append(riddleCard);

    // 庙会准备：福灯、舞狮、红包
    const row = node('div', 'festival-row');
    const blessSpot = springBlessSpotFor(now);
    const blessCard = node('article', 'festival-card festival-mini');
    blessCard.append(node('div', 'festival-card-title', `寻福灯 · ${state.spring.blessed ? '今日已点亮' : '待寻找'}`));
    blessCard.append(node('div', 'festival-card-desc', `今日福灯在「${blessSpot.name}」附近；走到 5 米内点击福灯，得 10 年货并刷新 30 分钟「${SPRING_BUFF.name}」。`));
    row.append(blessCard);

    const parade = springParadePosition(now);
    const nextParade = nextSpringParadeShow(now);
    const paradeCard = node('article', 'festival-card festival-mini');
    paradeCard.append(node('div', 'festival-card-title', `舞狮采青 · 今日彩头 ${state.spring.paradeClaimed}/${SPRING_PARADE.dailyCap}`));
    const paradeDesc = parade
      ? '舞狮正在主街巡游，跟着它跑并靠近即可拾到彩头（每 6 秒 +2 年货，每日上限 20）。'
      : nextParade ? `下一场 ${clockText(nextParade.start)}，${nextParade.kind === 'noon' ? '午间加场' : '每晚 19:50'}。` : '活动期间每晚 19:50 舞狮沿主街巡游。';
    paradeCard.append(node('div', 'festival-card-desc', paradeDesc));
    row.append(paradeCard);

    const chances = springRedPacketChances(state.spring);
    const opened = state.spring.redPacketOpened.length;
    const redCard = node('article', 'festival-card festival-mini');
    redCard.append(node('div', 'festival-card-title', `红包灯笼 · 已拆 ${opened}/${chances}`));
    const dates = springRedPacketDatesStarted(info, now).length;
    redCard.append(node('div', 'festival-card-desc', `主城 12 盏红包灯笼，每盏可拆一次；除夕、初一、元宵各 +3 次机会（已获得 ${dates * SPRING_RED_PACKET.perFestival} 次，上限 ${SPRING_RED_PACKET.maxChances} 次），随机 ${SPRING_RED_PACKET.min}–${SPRING_RED_PACKET.max} 年货。`));
    row.append(redCard);
    section.append(row);

    // 增益
    const buffCard = node('article', 'festival-card spring-buff-card');
    buffCard.append(node('div', 'festival-card-title', `${SPRING_BUFF.name} · ${SPRING_BUFF.desc}`));
    const buffDesc = node('div', 'festival-card-desc');
    this.liveBuff = buffDesc;
    buffCard.append(buffDesc);
    section.append(buffCard);
    return section;
  }

  private renderLeaderboard(): HTMLElement {
    const section = node('section', 'spring-section');
    section.append(node('h3', 'festival-heading', '初火台 · 当期驱年榜'));
    const card = node('article', 'festival-card spring-card');
    const main = node('div', 'festival-card-main');
    if (!this.leaderboard.length) {
      main.append(node('div', 'festival-card-desc', '本期尚无人上榜；年兽场次贡献达标后，最高贡献会记入初火台榜牌。'));
    } else {
      const list = node('ol', 'spring-leaderboard');
      this.leaderboard.slice(0, 10).forEach((entry) => {
        const item = node('li', 'spring-leaderboard-row');
        item.append(node('span', 'spring-leaderboard-name', entry.name), node('span', 'spring-leaderboard-score', `${Math.round(entry.score)} 贡献`));
        list.append(item);
      });
      main.append(list);
    }
    card.append(main);
    section.append(card);
    return section;
  }

  private renderShop(state: QuestSnapshot): HTMLElement {
    const section = node('section', 'spring-section');
    section.append(node('h3', 'festival-heading', `年货商店 · 持有 ${state.spring.currency} ${SPRING_CURRENCY_NAME}`));
    const grid = node('div', 'spring-shop-grid');
    SPRING_SHOP.forEach((item, index) => {
      const owned = item.unique && state.spring.owned.includes(item.id);
      const missing = item.requires !== undefined && !state.spring.owned.includes(item.requires);
      const card = node('article', 'festival-card festival-shop-card');
      const icon = node('span', 'spring-shop-icon', item.icon);
      const main = node('div', 'festival-card-main');
      main.append(node('div', 'festival-card-title', item.name));
      const desc = node('div', 'festival-card-desc');
      if (item.item) desc.append(itemIcon(item.item), document.createTextNode(` ${item.desc}`));
      else desc.textContent = item.desc;
      main.append(desc);
      const label = owned ? '已拥有' : missing ? `需先拥有「${SPRING_SHOP.find((entry) => entry.id === item.requires)?.name ?? '前置奖励'}」` : `${item.cost} 年货兑换`;
      const action = button(label, () => this.act('shop', index), 'festival-btn');
      action.disabled = owned || missing || state.spring.currency < item.cost;
      card.append(icon, main, action);
      grid.append(card);
    });
    section.append(grid);
    const note = node('p', 'festival-note', `年兽达标奖励：击退 ${SPRING_NIAN_REWARDS.success.currency} 年货（大捷再 +${SPRING_NIAN_REWARDS.greatVictoryBonus}、元宵场再 +${SPRING_NIAN_REWARDS.lanternBonus}、无伤再 +${SPRING_NIAN_REWARDS.noDamageBonus}、组队达标再 +${SPRING_NIAN_REWARDS.partyBonus}）、${SPRING_NIAN_REWARDS.success.gold} 金币、${SPRING_NIAN_REWARDS.success.xp} 经验与 30 分钟「${SPRING_BUFF.name}」；年兽遁走达标 ${SPRING_NIAN_REWARDS.escape.currency} 年货。`);
    section.append(note);
    return section;
  }

  private updateLive(): void {
    const event = this.event ?? this.getEvent();
    const self = this.self ?? this.getSelf();
    if (this.liveStatus) {
      if (event?.active) {
        const finale = event.finaleInMs > 0 ? ` · 元宵灯阵 ${Math.ceil(event.finaleInMs / 1000)} 秒！点亮四灯` : '';
        updateText(this.liveStatus, `年兽 ${Math.ceil(event.hp)} / ${event.maxHp} · 年气 ${event.shield}/${event.maxShield} · 第 ${event.phase} 阶段 · 长明灯 ${event.lanterns.filter(Boolean).length}/4${finale}${event.escaping ? ' · 正在逃跑！' : ''} · 场地 ${event.participants} 人（${event.scalePct}%）`);
      } else {
        updateText(this.liveStatus, '年兽尚未现身，等待场次开始。');
      }
    }
    if (this.liveSelf) {
      updateText(this.liveSelf, self
        ? `爆竹 ${self.charges}/${self.maxCharges}${self.carryingWick ? ' · 携带灯芯' : ''}${self.buffRemainingMs > 0 ? ' · 新春纳福生效中' : ''}`
        : '正在读取自身活动状态…');
    }
    if (this.liveBuff) {
      const remaining = self?.buffRemainingMs ?? 0;
      updateText(this.liveBuff, remaining > 0
        ? `当前剩余 ${timeText(remaining)}；重复获得取较晚到期时间，死亡不掉，下线照常计时。`
        : '可通过每日福灯、连中三元、年夜饭或击退年兽获得；持续 30 分钟，不与其他属性增益叠加。');
    }
  }

  private act(op: SpringOp, a?: number, b?: number): void {
    const sent = this.send({ t: 'spring', op, ...(a === undefined ? {} : { a }), ...(b === undefined ? {} : { b }) });
    if (!sent) this.showMessage('当前无法发送请求，请稍后再试。');
  }
}
