import type { GameSettings } from './settings';

export type ControlPresetSettings = Pick<GameSettings, 'controlMode' | 'movementKeys' | 'spaceAction' | 'mouseMoveButton'>;

export interface ControlPreset {
  id: string;
  name: string;
  short: string;
  detail: string;
  settings: ControlPresetSettings;
}

/** 常见电脑游戏的操作习惯，覆盖引擎支持的走位、鼠标键位和空格动作组合。 */
export const CONTROL_PRESETS: readonly ControlPreset[] = [
  {
    id: 'wow', name: '魔兽世界',
    short: 'WASD 走位 · 鼠标键技能 · 空格闪避',
    detail: 'WASD 移动，鼠标左右键攻击或放技能，F 交互，空格闪避。',
    settings: { controlMode: 'wasd', movementKeys: 'wasd', spaceAction: 'dodge', mouseMoveButton: 'right' },
  },
  {
    id: 'jw3', name: '剑网3',
    short: 'WASD 走位 · 鼠标键技能 · 空格跳跃',
    detail: 'WASD 移动，鼠标左右键攻击或放技能，F 交互，空格跳跃。',
    settings: { controlMode: 'wasd', movementKeys: 'wasd', spaceAction: 'jump', mouseMoveButton: 'right' },
  },
  {
    id: 'dnf', name: 'DNF',
    short: '方向键走位 · 鼠标键技能 · 空格闪避',
    detail: '方向键移动，Q / E 斜向，鼠标左右键攻击或放技能，空格闪避。',
    settings: { controlMode: 'wasd', movementKeys: 'arrows', spaceAction: 'dodge', mouseMoveButton: 'right' },
  },
  {
    id: 'pixel', name: '像素冒险',
    short: '方向键走位 · 鼠标键技能 · 空格跳跃',
    detail: '方向键移动，Q / E 斜向，鼠标左右键攻击或放技能，空格跳跃。',
    settings: { controlMode: 'wasd', movementKeys: 'arrows', spaceAction: 'jump', mouseMoveButton: 'right' },
  },
  {
    id: 'mir', name: '传奇',
    short: '左键走位 · 右键攻击 · 空格闪避',
    detail: '左键点地或按住移动，点击敌人追击，右键攻击，数字键放技能，空格闪避。',
    settings: { controlMode: 'mouse', movementKeys: 'wasd', spaceAction: 'dodge', mouseMoveButton: 'left' },
  },
  {
    id: 'xiyou', name: '大话西游',
    short: '左键走位 · 右键攻击 · 空格跳跃',
    detail: '左键点地或按住移动，点击敌人追击，右键攻击，数字键放技能，空格跳跃。',
    settings: { controlMode: 'mouse', movementKeys: 'wasd', spaceAction: 'jump', mouseMoveButton: 'left' },
  },
  {
    id: 'diablo', name: '暗黑破坏神',
    short: '右键走位 · 左键攻击 · 空格闪避',
    detail: '右键点地或按住移动，右键点敌人追击，左键攻击，数字键放技能，空格闪避。',
    settings: { controlMode: 'mouse', movementKeys: 'wasd', spaceAction: 'dodge', mouseMoveButton: 'right' },
  },
  {
    id: 'poe', name: '流放之路',
    short: '右键走位 · 左键攻击 · 空格跳跃',
    detail: '右键点地或按住移动，右键点敌人追击，左键攻击，数字键放技能，空格跳跃。',
    settings: { controlMode: 'mouse', movementKeys: 'wasd', spaceAction: 'jump', mouseMoveButton: 'right' },
  },
];

export function controlPreset(id: string): ControlPreset | undefined {
  return CONTROL_PRESETS.find(preset => preset.id === id);
}

export function matchingControlPreset(settings: GameSettings): ControlPreset | undefined {
  return CONTROL_PRESETS.find(preset =>
    preset.settings.controlMode === settings.controlMode &&
    preset.settings.movementKeys === settings.movementKeys &&
    preset.settings.spaceAction === settings.spaceAction &&
    preset.settings.mouseMoveButton === settings.mouseMoveButton);
}
