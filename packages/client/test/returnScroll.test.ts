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

describe('回城卷图标与功能说明', () => {
  it('两座村庄的回城卷各用一张 64×64 透明底 PNG 图标', () => {
    for (const id of ['return_scroll_shixi', 'return_scroll_chendu'] as const) {
      const icon = equipmentIcon(id);
      expect(icon).toEqual({ file: `${id}.png` });
      const info = pngInfo(path.join(publicDir, 'ui', icon!.file));
      expect(info).toEqual({ width: 64, height: 64, colorType: 6 });
    }
  });

  it('物品说明写明传送目的地、法阵颜色与使用限制', () => {
    const shixi = itemNote('return_scroll_shixi');
    expect(shixi).toContain('传送');
    expect(shixi).toContain('石溪村');
    expect(shixi).toContain('紫色');
    const chendu = itemNote('return_scroll_chendu');
    expect(chendu).toContain('传送');
    expect(chendu).toContain('晨渡村');
    expect(chendu).toContain('蓝色');
    expect(ITEMS.return_scroll_shixi.useEffect).toBe('returnScroll');
    expect(ITEMS.return_scroll_chendu.useEffect).toBe('returnScroll');
  });
});

describe('回城法阵特效', () => {
  it('石溪村用紫色星芒、晨渡村用蓝色水波，并区分离场与到达', () => {
    expect(RETURN_FX_LOOK.stonewatch.primary).not.toBe(RETURN_FX_LOOK.tidebound.primary);
    const scene = new THREE.Scene();
    const fx = new ReturnScrollFx(scene);
    fx.spawn({ x: 12, z: 34 }, 'stonewatch', 'arrive');
    fx.spawn({ x: 56, z: 78 }, 'tidebound', 'depart');
    expect(fx.activeCount).toBe(2);
    const [purple, blue] = fx['slots'];
    expect(purple!.root.position.toArray()).toEqual([12, 0, 34]);
    expect(purple!.materials[0]!.uniforms.uVariant.value).toBe(0);
    expect(purple!.materials[0]!.uniforms.uPhase.value).toBe(0);
    expect(blue!.root.position.toArray()).toEqual([56, 0, 78]);
    expect(blue!.materials[0]!.uniforms.uVariant.value).toBe(1);
    expect(blue!.materials[0]!.uniforms.uPhase.value).toBe(1);
    expect(blue!.materials[0]!.uniforms.uA.value.getHexString()).not.toBe(purple!.materials[0]!.uniforms.uA.value.getHexString());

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
    fx.spawn({ x: 12, z: 34 }, 'stonewatch', 'depart', false, 7);
    fx.spawn({ x: 56, z: 78 }, 'tidebound', 'depart', false, 9);
    expect(fx.cancel(7)).toBe(true);
    expect(fx.activeCount).toBe(1);
    expect(fx.cancel(7)).toBe(false);
    fx.update(3.01);
    expect(fx.activeCount).toBe(0);
    fx.dispose();
  });

  it('到达时先收掉本人的引导法阵，目标村内使用不会同时留下两个特效', () => {
    const scene = new THREE.Scene();
    const fx = new ReturnScrollFx(scene);
    fx.spawn({ x: 50.5, z: 52.5 }, 'stonewatch', 'depart', false, 7);
    // 模拟 game.ts 收到 arrive 的处理：先取消本人离场法阵，再在到达点播放绽放。
    expect(fx.cancel(7)).toBe(true);
    fx.spawn({ x: 52.1, z: 53.4 }, 'stonewatch', 'arrive', false, 7);
    expect(fx.activeCount).toBe(1);
    expect(fx['slots'].filter(slot => slot.active).map(slot => slot.phase)).toEqual(['arrive']);
    fx.dispose();
  });
});