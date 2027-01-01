import { describe, expect, it, vi } from 'vitest';
import { emptyMap } from '@mmo/shared';
import { Minimap, minimapMarker } from '../src/minimap';

describe('小地图标记', () => {
  it('相同桥名共用位图，跨桥走动不再排字，换图后只用新地图的字体回调', async () => {
    const drawImage = vi.fn(), fillText = vi.fn(), strokeText = vi.fn();
    const ctx = {
      drawImage, fillText, strokeText, fillRect() {}, save() {}, restore() {}, translate() {}, rotate() {},
      beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, stroke() {}, fill() {},
    };
    vi.stubGlobal('document', {
      createElement: () => ({ setAttribute() {}, append() {}, getContext: () => ctx }),
      fonts: { load: async () => [] },
    });
    try {
      const minimap = new Minimap(), atlas = { width: 724 } as HTMLCanvasElement;
      const bridge = { x: 100, z: 100, w: 4, d: 4, name: '北三桥' as const };
      minimap.setMap({ ...emptyMap(), bridges: [{ ...bridge, name: '中桥' }] }, atlas);
      minimap.setMap({ ...emptyMap(), bridges: [bridge, { ...bridge, z: 110 }] }, atlas);
      await vi.waitFor(() => expect(fillText).toHaveBeenCalledTimes(3));
      expect(fillText.mock.calls.map(([text]) => text)).toEqual(['中桥', '北三桥', '北三桥']);
      minimap.update(100, 102, 102, 0);
      minimap.update(200, 103, 102, 0);
      const labels = drawImage.mock.calls.filter(([image]) => image !== atlas);
      expect(labels).toHaveLength(4);
      expect(new Set(labels.map(([image]) => image)).size).toBe(1);
      expect(labels[0][1]).not.toBe(labels[2][1]);
      expect(strokeText).toHaveBeenCalledTimes(3);
      expect(fillText).toHaveBeenCalledTimes(3);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('附近怪物变化时站定也刷新，稀有和普通怪分别画标记', () => {
    const drawImage = vi.fn(), arc = vi.fn(), moveTo = vi.fn();
    const ctx = {
      drawImage, arc, moveTo, fillText: vi.fn(), strokeText: vi.fn(), fillRect() {}, save() {}, restore() {},
      translate() {}, rotate() {}, beginPath() {}, lineTo() {}, closePath() {}, stroke() {}, fill() {},
    };
    vi.stubGlobal('document', {
      createElement: () => ({ setAttribute() {}, append() {}, getContext: () => ctx }),
      fonts: { load: async () => [] },
    });
    try {
      const minimap = new Minimap(), atlas = { width: 724 } as HTMLCanvasElement;
      minimap.setMap(emptyMap(), atlas);
      minimap.setMonsters([{ x: 101, z: 101, level: 5 }, { x: 103, z: 102, level: 25, rare: true }]);
      minimap.update(100, 100, 100, 0);
      expect(drawImage).toHaveBeenCalledTimes(1);
      expect(arc).toHaveBeenCalledTimes(2);
      expect(moveTo).toHaveBeenCalledTimes(2);
      minimap.update(200, 100, 100, 0);
      expect(drawImage).toHaveBeenCalledTimes(1);
      minimap.update(400, 100, 100, 0);
      expect(drawImage).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('以玩家为中心，东边在右、北边在上', () => {
    expect(minimapMarker(128, 128, { x: 128, z: 128 })).toEqual({ x: 0, z: 0 });
    expect(minimapMarker(128, 128, { x: 144, z: 120 })).toEqual({ x: 0.5, z: -0.25 });
  });

  it('隐藏圆形视野以外或会被边框裁掉的标记', () => {
    expect(minimapMarker(0, 0, { x: 20, z: 20 })).not.toBeNull();
    expect(minimapMarker(0, 0, { x: 21, z: 21 })).toBeNull();
    expect(minimapMarker(0, 0, { x: 30, z: 0 })).toBeNull();
  });
});
