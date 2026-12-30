import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ITEMS } from '@mmo/shared';
import { equipmentIcon } from '../src/equipmentIcons';
import { itemNote } from '../src/ui';
import { RETURN_FX_DURATION, RETURN_FX_LOOK, ReturnScrollFx } from '../src/returnScrollFx';

const publicDir = fileURLToPath(new URL('../public', import.meta.url));

function pngInfo(file: string) {
  const data = fs.readFileSync(file);
  expect(data.subarray(1, 4).toString('ascii')).toBe('PNG');
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20), colorType: data[25] };
}

describe('归桥城回城卷图标与功能说明', () => {
  it('回城卷·归桥城使用 64×64 透明底 PNG 图标', () => {
    const icon = equipmentIcon('return_scroll_capital');
    expect(icon).toEqual({ file: 'return_scroll_capital.png' });
    const info = pngInfo(path.join(publicDir, 'ui', icon!.file));
    expect(info).toEqual({ width: 64, height: 64, colorType: 6 });
  });

  it('物品说明写明传送目的地、使用限制与冷却', () => {
    const note = itemNote('return_scroll_capital');
    expect(note).toContain('初火台传送阵');
    expect(note).toContain('安全区外');
    expect(note).toContain('15 秒');
    expect(note).toContain('冷却 60 秒');
    expect(ITEMS.return_scroll_capital.useEffect).toBe('returnScroll');
    expect(ITEMS.return_scroll_capital.buyPrice).toBe(30);
    expect(ITEMS.return_scroll_capital.sellPrice).toBe(8);
  });
});

describe('回城法阵特效', () => {
  it('归桥城使用紫金古朴符文阵，并区分离场与到达', () => {
    expect(RETURN_FX_LOOK.primary).not.toBe(RETURN_FX_LOOK.deep);
    expect(RETURN_FX_LOOK.gold).not.toBe(RETURN_FX_LOOK.primary);
    const scene = new THREE.Scene();
    const fx = new ReturnScrollFx(scene);
    fx.spawn({ x: 12, z: 34 }, 'arrive');
    fx.spawn({ x: 56, z: 78 }, 'depart');
    expect(fx.activeCount).toBe(2);
    const [arrive, depart] = fx['slots'];
    expect(arrive!.root.position.toArray()).toEqual([12, 0, 34]);
    expect(arrive!.materials[0]!.uniforms.uVariant.value).toBe(0);
    expect(arrive!.materials[0]!.uniforms.uPhase.value).toBe(0);
    expect(depart!.root.position.toArray()).toEqual([56, 0, 78]);
    expect(depart!.materials[0]!.uniforms.uVariant.value).toBe(0);
    expect(depart!.materials[0]!.uniforms.uPhase.value).toBe(1);
    expect(depart!.materials[0]!.uniforms.uA.value.getHexString()).toBe(new THREE.Color(RETURN_FX_LOOK.primary).getHexString());

    fx.update(RETURN_FX_DURATION.arrive + 0.01);
    expect(RETURN_FX_DURATION.depart).toBe(3);
    // 到达法阵已结束，3 秒的引导法阵还在持续。
    expect(fx.activeCount).toBe(1);
    fx.update(RETURN_FX_DURATION.depart - RETURN_FX_DURATION.arrive - 0.01 + 0.01);
    expect(fx.activeCount).toBe(0);
    fx.dispose();
  });

  it('引导被打断时只停掉对应玩家的离场法阵', () => {
    const scene = new THREE.Scene();
    const fx = new ReturnScrollFx(scene);
    fx.spawn({ x: 12, z: 34 }, 'depart', false, 7);
    fx.spawn({ x: 56, z: 78 }, 'depart', false, 9);
    expect(fx.cancel(7)).toBe(true);
    expect(fx.activeCount).toBe(1);
    expect(fx.cancel(7)).toBe(false);
    fx.update(3.01);
    expect(fx.activeCount).toBe(0);
    fx.dispose();
  });

  it('到达时先收掉本人的引导法阵，目标附近不会同时留下两个特效', () => {
    const scene = new THREE.Scene();
    const fx = new ReturnScrollFx(scene);
    fx.spawn({ x: 50.5, z: 52.5 }, 'depart', false, 7);
    // 模拟 game.ts 收到 arrive 的处理：先取消本人离场法阵，再在到达点播放绽放。
    expect(fx.cancel(7)).toBe(true);
    fx.spawn({ x: 52.1, z: 53.4 }, 'arrive', false, 7);
    expect(fx.activeCount).toBe(1);
    expect(fx['slots'].filter(slot => slot.active).map(slot => slot.phase)).toEqual(['arrive']);
    fx.dispose();
  });
});
