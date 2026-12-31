import { describe, expect, it } from 'vitest';
import { CONTROL_PRESETS, controlPreset, matchingControlPreset } from '../src/controlPresets';
import { DEFAULT_SETTINGS } from '../src/settings';

describe('默认操作方式预设', () => {
  it('预设编号唯一，且覆盖走位、键盘布局、鼠标键位和空格动作的全部组合', () => {
    expect(new Set(CONTROL_PRESETS.map(preset => preset.id)).size).toBe(CONTROL_PRESETS.length);
    expect(CONTROL_PRESETS.length).toBe(8);
    const combos = new Set(CONTROL_PRESETS.map(preset => Object.values(preset.settings).join(':')));
    expect(combos.size).toBe(CONTROL_PRESETS.length);
    expect(CONTROL_PRESETS.map(preset => preset.name)).toEqual(expect.arrayContaining(['魔兽世界', '传奇']));
  });

  it('默认设置对应魔兽世界，切换设置后匹配对应方案，自定义组合不再勾选预设', () => {
    expect(matchingControlPreset(DEFAULT_SETTINGS)?.id).toBe('wow');
    expect(controlPreset('mir')?.settings).toEqual({
      controlMode: 'mouse', movementKeys: 'wasd', spaceAction: 'dodge', mouseMoveButton: 'left',
      autoAttack: false, autoPickup: false,
    });
    expect(controlPreset('wow')?.settings).toMatchObject({ autoAttack: true, autoPickup: true });
    expect(matchingControlPreset({
      ...DEFAULT_SETTINGS, controlMode: 'mouse', movementKeys: 'wasd', spaceAction: 'jump', mouseMoveButton: 'left',
    })?.id).toBe('xiyou');
    // 单独切换自动辅助不会丢失当前操作风格，提示会显示实际开关状态。
    expect(matchingControlPreset({ ...DEFAULT_SETTINGS, spaceAction: 'dodge', autoAttack: false })?.id).toBe('wow');
  });
});
