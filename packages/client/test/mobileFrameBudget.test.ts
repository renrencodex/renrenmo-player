import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { CharacterAssets, EntityView } from '../src/entities';
import { FloatingTexts } from '../src/effects';

class ElementStub {
  style: Record<string, string> = {};
  classList = { toggle() {}, add() {}, remove() {} };
  className = '';
  textContent = '';
  parentNode: ElementStub | null = null;
  readonly ownerDocument = { defaultView: { Element: ElementStub } };
  readonly removed = vi.fn();
  setAttribute(): void {}
  append(): void {}
  appendChild(): void {}
  remove(): void { this.removed(); this.parentNode = null; }
}

let created = 0;
beforeEach(() => {
  created = 0;
  vi.stubGlobal('document', {
    createElement: () => { created++; return new ElementStub(); },
    createTextNode: (data: string) => ({ data }),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('手机端刷怪与击杀帧预算', () => {
  it('怪物可单独切换低画质材质与投影，不影响玩家画质开关', () => {
    const source = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({ normalMap: new THREE.Texture(), roughnessMap: new THREE.Texture() });
    material.userData.creatureSkin = 1;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);
    mesh.name = 'body';
    source.add(mesh);
    const assets = new CharacterAssets();
    vi.spyOn(assets, 'cachedCreature').mockReturnValue({ scene: source, animations: [], height: 1.2 });
    const view = new EntityView({ id: 3, kind: 'monster', monsterKind: 'wolf', level: 1,
      name: '灰脊狼', hp: 10, maxHp: 10 }, false, assets, {});
    const copy = view.root.getObjectByName('body') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    expect(copy.castShadow).toBe(true);
    expect(copy.material.normalMap).toBe(material.normalMap);
    view.setCreatureDetail(true, false);
    expect(copy.castShadow).toBe(false);
    expect(copy.material.normalMap).toBeNull();
    view.setCreatureDetail(false, true);
    expect(copy.castShadow).toBe(true);
    expect(copy.material.normalMap).toBe(material.normalMap);
    view.dispose();
  });

  it('飘字回收后复用 DOM 元素，持续命中不反复创建节点', () => {
    const texts = new FloatingTexts(new THREE.Scene());
    texts.spawn(1, 2, 3, '-10', 'damage-text');
    expect(created).toBe(1);
    texts.update(1);
    texts.spawn(4, 5, 6, '-20', 'damage-text crit');
    expect(created).toBe(1);
    expect(texts['active'][0]!.object.element.textContent).toBe('-20');
    expect(texts['active'][0]!.object.element.className).toBe('damage-text crit');
    expect(texts['active'][0]!.object.element.style.opacity).toBe('1');
  });
});
