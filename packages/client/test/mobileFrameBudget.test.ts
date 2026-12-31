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
  it('多网格怪物共用一份材质副本，低画质切换同时作用于整只怪物且不改原素材', () => {
    const source = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({ normalMap: new THREE.Texture(), roughnessMap: new THREE.Texture() });
    material.userData.creatureSkin = 1;
    for (const name of ['body', 'extra']) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);
      mesh.name = name;
      source.add(mesh);
    }
    const assets = new CharacterAssets();
    vi.spyOn(assets, 'cachedCreature').mockReturnValue({ scene: source, animations: [], height: 1.2 });
    const view = new EntityView({ id: 3, kind: 'monster', monsterKind: 'wolf', level: 1,
      name: '灰脊狼', hp: 10, maxHp: 10 }, false, assets, {});
    const body = view.root.getObjectByName('body') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    const extra = view.root.getObjectByName('extra') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    expect(body.material).toBe(extra.material);
    expect(body.material).not.toBe(material);
    expect(body.castShadow && extra.receiveShadow).toBe(true);
    expect(body.material.normalMap).toBe(material.normalMap);
    view.setReducedDetail(true);
    expect(body.material.normalMap).toBeNull();
    expect(extra.material.normalMap).toBeNull();
    expect(material.normalMap).not.toBeNull();
    view.dispose();
  });

  it('开场预备并回收复用飘字节点，持续命中不反复创建 DOM', () => {
    const texts = new FloatingTexts(new THREE.Scene());
    expect(created).toBe(8);
    texts.spawn(1, 2, 3, '-10', 'damage-text');
    expect(created).toBe(8);
    texts.update(1);
    texts.spawn(4, 5, 6, '-20', 'damage-text crit');
    expect(created).toBe(8);
    expect(texts['active'][0]!.object.element.textContent).toBe('-20');
    expect(texts['active'][0]!.object.element.className).toBe('damage-text crit');
    expect(texts['active'][0]!.object.element.style.opacity).toBe('1');
  });
});
