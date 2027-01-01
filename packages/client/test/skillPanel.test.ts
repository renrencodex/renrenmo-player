import { afterEach, describe, expect, it, vi } from 'vitest';
import { SkillPanel } from '../src/skillPanel';
import type { SkillLevelStateMessage } from '@mmo/shared';

class Control {
  children: Control[] = [];
  parent?: Control;
  className = '';
  textContent = '';
  title = '';
  type = '';
  draggable = false;
  disabled = false;
  open = false;
  scrollTop = 0;
  ariaLabel = '';
  dataset: Record<string, string> = {};
  attributes: Record<string, string> = {};
  classList = {
    add: (...names: string[]) => {
      const set = new Set(this.className.split(/\s+/).filter(Boolean));
      names.forEach(name => set.add(name));
      this.className = [...set].join(' ');
    },
    toggle: (name: string, force?: boolean) => {
      const set = new Set(this.className.split(/\s+/).filter(Boolean));
      const on = force === undefined ? !set.has(name) : force;
      if (on) set.add(name); else set.delete(name);
      this.className = [...set].join(' ');
    },
  };
  onclick?: () => void;
  ondragstart?: (event: unknown) => void;
  oncancel?: (event: unknown) => void;
  addEventListener() {}
  setAttribute(key: string, value: string) { this.attributes[key] = value; }
  focus() {}
  remove() {
    if (!this.parent) return;
    this.parent.children = this.parent.children.filter(child => child !== this);
    this.parent = undefined;
  }
  showModal() { this.open = true; }
  close() { this.open = false; }
  append(...children: unknown[]) {
    for (const child of children) {
      if (child instanceof Control) child.parent = this;
      this.children.push(child as Control);
    }
  }
  replaceChildren(...children: unknown[]) {
    this.children = [];
    for (const child of children) {
      if (child instanceof Control) child.parent = this;
      this.children.push(child as Control);
    }
  }
  contains(node: Control): boolean {
    return node === this || this.children.some(child => child.contains(node));
  }
  querySelector(selector: string): Control | null {
    return this.allSelector(selector)[0] ?? null;
  }
  allSelector(selector: string): Control[] {
    const out: Control[] = [];
    const visit = (node: Control) => {
      for (const child of node.children) {
        const keyMatch = selector.match(/^\[data-focus-key="(.+)"\]$/);
        if (selector.startsWith('.') && child.className.split(/\s+/).includes(selector.slice(1))) out.push(child);
        else if (keyMatch && child.dataset.focusKey === keyMatch[1]) out.push(child);
        visit(child);
      }
    };
    visit(this);
    return out;
  }
  text(): string {
    return this.textContent + this.children.map(child => child instanceof Control ? child.text() : String(child)).join('');
  }
  all(className: string): Control[] {
    return this.children.flatMap(child => (child.className.split(/\s+/).includes(className) ? [child] : []).concat(child.all(className)));
  }
}

function mount() {
  vi.stubGlobal('document', {
    createElement: () => new Control(),
    createElementNS: () => new Control(),
    activeElement: undefined,
  });
  const sent: unknown[] = [];
  const panel = new SkillPanel();
  panel.onSubmit = msg => { sent.push(msg); return true; };
  const root = panel.element as unknown as Control;
  const buttons = () => {
    const list: Control[] = [];
    const visit = (node: Control) => {
      for (const child of node.children) {
        if (child.onclick) list.push(child);
        visit(child);
      }
    };
    visit(root);
    return list;
  };
  const buttonByLabel = (label: string) => buttons().find(node => node.ariaLabel === label);
  const buttonByText = (text: string) => buttons().find(node => node.textContent === text || node.text().includes(text));
  return { panel, sent, root, buttonByLabel, buttonByText, buttons };
}

const state = (over: Partial<SkillLevelStateMessage> = {}): SkillLevelStateMessage => ({
  t: 'skillLevelState', classId: 'adventurer', level: 10, ranks: {}, spent: 0, available: 9,
  revision: 0, resetCost: 400, ...over,
});

afterEach(() => vi.unstubAllGlobals());

describe('技能页草稿与确认', () => {
  it('加减等级先改草稿，确认时一次提交整份方案；收到回执后清空草稿', () => {
    const { panel, sent, root, buttonByLabel, buttonByText } = mount();
    panel.update(state());
    const plus = buttonByLabel('升级战吼')!;
    expect(plus.disabled).toBe(false);
    plus.onclick?.();
    buttonByLabel('升级战吼')!.onclick?.();
    expect(root.all('skill-dirty-badge')).toHaveLength(1);
    expect(root.text()).toContain('升级 战吼 1→3');
    expect(sent).toHaveLength(0);
    const confirm = buttonByText('确认保存')!;
    expect(confirm.disabled).toBe(false);
    confirm.onclick?.();
    expect(sent).toEqual([{ t: 'applySkillPlan', requestId: 1, revision: 0, ranks: { battleShout: 3 } }]);
    expect(buttonByText('确认保存')!.disabled).toBe(true);
    panel.update(state({ ranks: { battleShout: 3 }, spent: 2, available: 7, revision: 1, requestId: 1 }));
    expect(root.all('skill-dirty-badge')).toHaveLength(0);
    expect(root.text()).not.toContain('升级 战吼');
  });

  it('降低已保存技能需要一次重置金币，金币不足禁用确认，足够时弹窗确认并在确认后发送', () => {
    const { panel, sent, root, buttonByLabel, buttonByText } = mount();
    panel.setGold(100);
    panel.update(state({ ranks: { battleShout: 3 }, spent: 2, available: 7, revision: 4 }));
    buttonByLabel('降低战吼等级')!.onclick?.();
    buttonByLabel('降低战吼等级')!.onclick?.();
    const confirm = buttonByText('确认保存（400 金币）')!;
    expect(confirm.disabled).toBe(true);
    expect(root.text()).toContain('金币不足');
    confirm.onclick?.();
    expect(sent).toHaveLength(0);
    panel.setGold(500);
    const ready = buttonByText('确认保存（400 金币）')!;
    expect(ready.disabled).toBe(false);
    ready.onclick?.();
    expect(sent).toHaveLength(0);
    const dialog = root.all('talent-confirm')[0];
    expect(dialog.text()).toContain('400 金币');
    expect(dialog.text()).toContain('现有 500 金币');
    const accept = (() => { let found: Control | undefined; const visit = (node: Control) => { for (const child of node.children) { if (child.textContent === '确认并支付' && child.onclick) found = child; visit(child); } }; visit(dialog); return found; })()!;
    accept.onclick?.();
    expect(sent).toEqual([{ t: 'applySkillPlan', requestId: 1, revision: 4, ranks: {} }]);
  });

  it('放弃改动、全部重置和断线清理草稿与状态；失败提示保留草稿', () => {
    const { panel, sent, root, buttonByLabel, buttonByText, buttons } = mount();
    panel.update(state({ ranks: { battleShout: 2 }, spent: 1, available: 8, revision: 2 }));
    buttonByLabel('升级战吼')!.onclick?.();
    expect(root.all('skill-dirty-badge')).toHaveLength(1);
    buttonByText('放弃改动')!.onclick?.();
    expect(root.all('skill-dirty-badge')).toHaveLength(0);
    expect(buttonByText('放弃改动')!.disabled).toBe(true);
    buttonByText('全部重置')!.onclick?.();
    expect(root.text()).toContain('降低 战吼 2→1');
    expect(buttonByText('确认保存（400 金币）')!.disabled).toBe(false);
    buttonByText('确认保存（400 金币）')!.onclick?.();
    buttons().find(node => node.textContent === '返回')!.onclick?.();
    expect(root.all('talent-confirm')).toHaveLength(0);
    buttonByLabel('升级战吼')!.onclick?.();
    buttonByText('放弃改动')!.onclick?.();
    panel.update(state({ ranks: { battleShout: 2 }, spent: 1, available: 8, revision: 2 }));
    buttonByLabel('升级战吼')!.onclick?.();
    buttonByText('确认保存')!.onclick?.();
    expect(sent).toHaveLength(1);
    panel.error(1, '技能状态已变化，请重新确认加点。');
    expect(root.text()).toContain('重新确认加点');
    expect(root.all('skill-dirty-badge')).toHaveLength(1);
    panel.disconnect();
    expect(root.text()).toContain('正在读取技能');
  });
});
