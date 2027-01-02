// 生成春节活动素材：年兽与祟的程序几何模型（含 Idle/Move/Walk/Attack/Hit/Cast/Death 动作），
// 以及头像框「瑞狮迎春」和称号「驱年人」界面图片。全部由脚本生成，不依赖外部模型。
// 用法：node tools/models/build-spring-festival.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import sharp from 'sharp';
import * as THREE from 'three';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const modelsDir = path.join(repo, 'packages/client/public/models');
const uiDir = path.join(repo, 'packages/client/public/ui');
const TAU = Math.PI * 2;

function emptyGeom() { return { pos: [], norm: [], uv: [], idx: [] }; }
function fromGeometry(geometry, matrix = new THREE.Matrix4()) {
  const g = geometry.index ? geometry : geometry;
  const pos = g.getAttribute('position'), norm = g.getAttribute('normal'), uv = g.getAttribute('uv');
  const p = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(matrix);
  const out = emptyGeom();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(matrix);
    n.fromBufferAttribute(norm, i).applyMatrix3(nm).normalize();
    out.pos.push(p.x, p.y, p.z); out.norm.push(n.x, n.y, n.z);
    out.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
  }
  const index = g.index;
  if (index) for (let i = 0; i < index.count; i++) out.idx.push(index.getX(i));
  else for (let i = 0; i < pos.count; i++) out.idx.push(i);
  geometry.dispose();
  return out;
}
function merge(...geoms) {
  const out = emptyGeom();
  for (const g of geoms) {
    const base = out.pos.length / 3;
    out.pos.push(...g.pos); out.norm.push(...g.norm); out.uv.push(...g.uv);
    for (const i of g.idx) out.idx.push(i + base);
  }
  return out;
}
function transformed(geometry, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));
  return fromGeometry(geometry, m);
}
const box = (w, h, d, pos, rot, scale) => transformed(new THREE.BoxGeometry(w, h, d), pos, rot, scale);
const sphere = (r, pos, scale = [1, 1, 1]) => transformed(new THREE.SphereGeometry(r, 16, 12), pos, [0, 0, 0], scale);
const cone = (r, h, seg, pos, rot = [0, 0, 0]) => transformed(new THREE.ConeGeometry(r, h, seg), pos, rot);
const cyl = (r1, r2, h, pos, rot = [0, 0, 0], seg = 10) => transformed(new THREE.CylinderGeometry(r1, r2, h, seg), pos, rot);
const torus = (R, r, pos, rot = [0, 0, 0]) => transformed(new THREE.TorusGeometry(R, r, 8, 18), pos, rot);

function makeModel(file, nodes, palette, animBuilder) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene(file.replace(/[^a-zA-Z0-9]/g, '_'));
  const io = new NodeIO();
  const mats = {};
  for (const [name, hex] of Object.entries(palette)) {
    const c = new THREE.Color(hex);
    mats[name] = doc.createMaterial(name)
      .setBaseColorFactor([c.r, c.g, c.b, 1])
      .setMetallicFactor(name.toLowerCase().includes('gold') ? 0.55 : 0.08)
      .setRoughnessFactor(name.toLowerCase().includes('gold') ? 0.35 : 0.62)
      .setDoubleSided(true);
    if (name.toLowerCase().includes('glow') || name.toLowerCase().includes('eye')) mats[name].setEmissiveFactor([c.r * .5, c.g * .5, c.b * .5]);
  }
  const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const nodeMap = new Map();
  for (const spec of nodes) {
    const node = doc.createNode(spec.name);
    node.setTranslation(spec.pos ?? [0, 0, 0]);
    nodeMap.set(spec.name, node);
    if (spec.parent) nodeMap.get(spec.parent).addChild(node);
    else scene.addChild(node);
    if (spec.parts?.length) {
      const mesh = doc.createMesh(`${spec.name}_mesh`);
      const byMat = new Map();
      for (const part of spec.parts) {
        const list = byMat.get(part.mat) ?? [];
        list.push(part.geom); byMat.set(part.mat, list);
      }
      for (const [mat, geoms] of byMat) {
        const merged = merge(...geoms);
        const prim = doc.createPrimitive()
          .setAttribute('POSITION', accessor('VEC3', new Float32Array(merged.pos)))
          .setAttribute('NORMAL', accessor('VEC3', new Float32Array(merged.norm)))
          .setAttribute('TEXCOORD_0', accessor('VEC2', new Float32Array(merged.uv)))
          .setIndices(accessor('SCALAR', new Uint32Array(merged.idx)))
          .setMaterial(mats[mat]);
        mesh.addPrimitive(prim);
      }
      node.setMesh(mesh);
    }
  }
  const q = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'XYZ')).toArray();
  function addTrack(anim, nodeName, path, duration, frames, fn) {
    const count = frames + 1;
    const times = new Float32Array(count);
    const comps = path === 'rotation' ? 4 : 3;
    const values = new Float32Array(count * comps);
    for (let i = 0; i < count; i++) {
      const t = i / frames;
      times[i] = t * duration;
      const v = fn(t);
      if (path === 'rotation') values.set(q(v[0] || 0, v[1] || 0, v[2] || 0), i * 4);
      else values.set(v, i * comps);
    }
    const sampler = doc.createAnimationSampler()
      .setInput(accessor('SCALAR', times))
      .setOutput(accessor(path === 'rotation' ? 'VEC4' : 'VEC3', values))
      .setInterpolation('LINEAR');
    anim.addSampler(sampler).addChannel(doc.createAnimationChannel()
      .setTargetNode(nodeMap.get(nodeName)).setTargetPath(path).setSampler(sampler));
  }
  function anim(name, duration, frames, fn) {
    const a = doc.createAnimation(name);
    fn({
      rot: (node, rx, ry = 0, rz = 0) => {
        const f = (v) => typeof v === 'function' ? v : () => v;
        const fx = f(rx), fy = f(ry), fz = f(rz);
        addTrack(a, node, 'rotation', duration, frames, t => [fx(t), fy(t), fz(t)]);
      },
      move: (node, x, y, z) => addTrack(a, node, 'translation', duration, frames, t => [x(t), y(t), z(t)]),
    });
    return a;
  }
  animBuilder(anim, TAU);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  return io.write(file, doc).then(() => fs.statSync(file).size);
}

const nianNodes = [
  { name: 'Body', pos: [0, 1.38, 0], parts: [
    { mat: 'NianRed', geom: sphere(0.9, [0, 0, 0], [0.9, 0.78, 1.35]) },
    { mat: 'NianGold', geom: torus(0.86, 0.08, [0, 0.05, 0.55], [Math.PI / 2, 0, 0]) },
    { mat: 'NianDeep', geom: sphere(0.62, [0, -0.08, 0.86], [1, 0.8, 0.7]) },
  ] },
  { name: 'Head', parent: 'Body', pos: [0, 0.5, 1.2], parts: [
    { mat: 'NianGold', geom: sphere(0.62, [0, 0, 0], [1.05, 0.92, 0.95]) },
    { mat: 'NianRed', geom: sphere(0.5, [0, 0.05, 0.42], [0.85, 0.72, 0.8]) },
    { mat: 'NianGold', geom: torus(0.58, 0.14, [0, 0.08, -0.12], [0, 0, 0]) },
    { mat: 'NianDeep', geom: sphere(0.2, [0, 0.12, 0.86], [1.2, 0.7, 0.7]) },
    { mat: 'NianEye', geom: sphere(0.085, [-0.26, 0.2, 0.67]) },
    { mat: 'NianEye', geom: sphere(0.085, [0.26, 0.2, 0.67]) },
    { mat: 'NianGold', geom: cone(0.12, 0.55, 10, [-0.36, 0.6, -0.05], [0.25, 0, 0.45]) },
    { mat: 'NianGold', geom: cone(0.12, 0.55, 10, [0.36, 0.6, -0.05], [0.25, 0, -0.45]) },
    { mat: 'NianGlow', geom: sphere(0.07, [0, 0.42, 0.74]) },
  ] },
  { name: 'LegFL', parent: 'Body', pos: [-0.55, -0.52, 0.72], parts: [
    { mat: 'NianRed', geom: cyl(0.2, 0.16, 0.85, [0, -0.42, 0]) },
    { mat: 'NianGold', geom: box(0.36, 0.2, 0.46, [0, -0.88, 0.08]) },
  ] },
  { name: 'LegFR', parent: 'Body', pos: [0.55, -0.52, 0.72], parts: [
    { mat: 'NianRed', geom: cyl(0.2, 0.16, 0.85, [0, -0.42, 0]) },
    { mat: 'NianGold', geom: box(0.36, 0.2, 0.46, [0, -0.88, 0.08]) },
  ] },
  { name: 'LegBL', parent: 'Body', pos: [-0.58, -0.52, -0.72], parts: [
    { mat: 'NianRed', geom: cyl(0.21, 0.16, 0.85, [0, -0.42, 0]) },
    { mat: 'NianGold', geom: box(0.36, 0.2, 0.46, [0, -0.88, -0.04]) },
  ] },
  { name: 'LegBR', parent: 'Body', pos: [0.58, -0.52, -0.72], parts: [
    { mat: 'NianRed', geom: cyl(0.21, 0.16, 0.85, [0, -0.42, 0]) },
    { mat: 'NianGold', geom: box(0.36, 0.2, 0.46, [0, -0.88, -0.04]) },
  ] },
  { name: 'Tail', parent: 'Body', pos: [0, 0.15, -1.25], parts: [
    { mat: 'NianGold', geom: cone(0.24, 0.95, 10, [0, 0.1, -0.45], [-1.15, 0, 0]) },
    { mat: 'NianGlow', geom: sphere(0.16, [0, 0.32, -0.9]) },
  ] },
];
const suNodes = [
  { name: 'Body', pos: [0, 0.5, 0], parts: [
    { mat: 'SuDark', geom: sphere(0.36, [0, 0, 0], [1, 0.95, 0.85]) },
    { mat: 'SuRed', geom: sphere(0.22, [0, -0.12, 0.18], [1, 0.8, 0.6]) },
  ] },
  { name: 'Head', parent: 'Body', pos: [0, 0.38, 0.08], parts: [
    { mat: 'SuDark', geom: sphere(0.32, [0, 0, 0], [1, 0.95, 0.95]) },
    { mat: 'SuGold', geom: cone(0.08, 0.3, 8, [-0.18, 0.28, -0.02], [0, 0, 0.35]) },
    { mat: 'SuGold', geom: cone(0.08, 0.3, 8, [0.18, 0.28, -0.02], [0, 0, -0.35]) },
    { mat: 'SuEye', geom: sphere(0.055, [-0.12, 0.05, 0.28]) },
    { mat: 'SuEye', geom: sphere(0.055, [0.12, 0.05, 0.28]) },
    { mat: 'SuGlow', geom: sphere(0.06, [0, -0.08, 0.3]) },
  ] },
  { name: 'ArmL', parent: 'Body', pos: [-0.34, 0.05, 0.08], parts: [{ mat: 'SuRed', geom: sphere(0.12, [0, -0.1, 0], [0.8, 1.5, 0.8]) }] },
  { name: 'ArmR', parent: 'Body', pos: [0.34, 0.05, 0.08], parts: [{ mat: 'SuRed', geom: sphere(0.12, [0, -0.1, 0], [0.8, 1.5, 0.8]) }] },
  { name: 'Tail', parent: 'Body', pos: [0, 0.0, -0.3], parts: [{ mat: 'SuGold', geom: cone(0.1, 0.42, 8, [0, 0.08, -0.22], [-1.2, 0, 0]) }] },
];

const nianAnims = (anim, TAU) => {
  const S = (f, p = 0) => t => Math.sin(TAU * f * t + p);
  anim('Idle', 2.4, 24, ({ rot, move }) => {
    rot('Body', t => 0.02 * Math.sin(TAU * t), 0, t => 0.025 * Math.sin(TAU * t * .5));
    move('Body', () => 0, t => 1.38 + 0.05 * Math.sin(TAU * t), () => 0);
    rot('Head', t => 0.06 * Math.sin(TAU * t + .4), t => 0.12 * Math.sin(TAU * t * .5), t => 0.04 * Math.sin(TAU * t));
    rot('Tail', 0, t => 0.28 * Math.sin(TAU * t * .5), t => 0.18 * Math.sin(TAU * t));
  });
  const gait = (name, duration, frames, amp, freq) => anim(name, duration, frames, ({ rot, move }) => {
    const w = TAU * freq;
    const swing = (phase) => t => amp * Math.sin(w * t + phase);
    rot('LegFL', swing(0), 0, 0); rot('LegFR', swing(Math.PI), 0, 0);
    rot('LegBL', swing(Math.PI), 0, 0); rot('LegBR', swing(0), 0, 0);
    move('Body', () => 0, t => 1.38 + 0.07 * Math.abs(Math.sin(w * t)), () => 0);
    rot('Head', t => 0.05 * Math.sin(w * t + .8), 0, 0);
    rot('Tail', t => 0.05 * Math.sin(w * 2 * t), t => 0.22 * Math.sin(w * t), 0);
  });
  gait('Move', 0.85, 16, 0.55, 1);
  gait('Walk', 1.15, 18, 0.35, 1);
  anim('Attack', 0.65, 12, ({ rot, move }) => {
    rot('Body', t => -0.18 * Math.sin(Math.PI * t), 0, 0);
    move('Body', () => 0, t => 1.38 + 0.16 * Math.sin(Math.PI * t), t => 0.45 * Math.sin(Math.PI * t));
    rot('Head', t => -0.35 * Math.sin(Math.PI * t), 0, 0);
  });
  anim('Hit', 0.4, 8, ({ rot, move }) => {
    rot('Body', t => 0.12 * Math.sin(TAU * 2 * t), t => 0.12 * Math.sin(TAU * 2 * t), 0);
    move('Body', t => 0.1 * Math.sin(TAU * 2 * t), () => 1.38, () => 0);
  });
  anim('Cast', 1.2, 16, ({ rot, move }) => {
    rot('Head', t => -0.45 * Math.sin(Math.PI * t), 0, 0);
    move('Body', () => 0, t => 1.38 + 0.12 * Math.sin(Math.PI * t), () => 0);
    rot('Tail', t => 0.2 * Math.sin(Math.PI * t), 0, 0);
  });
  anim('Death', 1.0, 12, ({ rot, move }) => {
    rot('Body', t => 0.95 * t, 0, t => 0.35 * t);
    move('Body', t => 0.2 * t, t => 1.38 - 0.85 * t, t => -0.2 * t);
  });
};
const suAnims = (anim, TAU) => {
  anim('Idle', 1.6, 16, ({ rot, move }) => {
    move('Body', () => 0, t => 0.5 + 0.04 * Math.sin(TAU * t), () => 0);
    rot('Head', t => 0.08 * Math.sin(TAU * t), t => 0.15 * Math.sin(TAU * t * .5), 0);
    rot('ArmL', t => 0.3 * Math.sin(TAU * t), 0, 0);
    rot('ArmR', t => -0.3 * Math.sin(TAU * t), 0, 0);
    rot('Tail', 0, t => 0.35 * Math.sin(TAU * t), 0);
  });
  const gait = (name, duration, frames, amp, freq) => anim(name, duration, frames, ({ rot, move }) => {
    const w = TAU * freq;
    move('Body', () => 0, t => 0.5 + 0.06 * Math.abs(Math.sin(w * t)), () => 0);
    rot('ArmL', t => amp * Math.sin(w * t), 0, 0);
    rot('ArmR', t => -amp * Math.sin(w * t), 0, 0);
    rot('Head', t => 0.05 * Math.sin(w * t), 0, 0);
    rot('Tail', 0, t => 0.25 * Math.sin(w * t), 0);
  });
  gait('Move', 0.5, 12, 0.7, 1);
  gait('Walk', 0.7, 14, 0.45, 1);
  anim('Attack', 0.45, 10, ({ rot, move }) => {
    move('Body', () => 0, t => 0.5 + 0.1 * Math.sin(Math.PI * t), t => 0.2 * Math.sin(Math.PI * t));
    rot('Head', t => 0.3 * Math.sin(Math.PI * t), 0, 0);
  });
  anim('Hit', 0.35, 8, ({ rot, move }) => {
    rot('Body', t => 0.15 * Math.sin(TAU * 2 * t), t => 0.15 * Math.sin(TAU * 2 * t), 0);
    move('Body', t => 0.06 * Math.sin(TAU * 2 * t), () => 0.5, () => 0);
  });
  anim('Cast', 0.9, 12, ({ rot, move }) => {
    rot('Head', t => -0.4 * Math.sin(Math.PI * t), 0, 0);
    move('Body', () => 0, t => 0.5 + 0.08 * Math.sin(Math.PI * t), () => 0);
  });
  anim('Death', 0.6, 10, ({ rot, move }) => {
    rot('Body', t => 1.1 * t, 0, 0);
    move('Body', t => 0, t => 0.5 - 0.32 * t, () => 0);
  });
};

const nianBytes = await makeModel(path.join(modelsDir, 'monster_nian.glb'), nianNodes,
  { NianRed: 0xb52c20, NianDeep: 0x5c1512, NianGold: 0xe6b04e, NianEye: 0xffe9a8, NianGlow: 0xff7a2a }, nianAnims);
const suBytes = await makeModel(path.join(modelsDir, 'monster_su.glb'), suNodes,
  { SuDark: 0x3a1f1c, SuRed: 0x8f2c22, SuGold: 0xd6a24c, SuEye: 0xffd978, SuGlow: 0xff6b3a }, suAnims);
console.log(`年兽 ${(nianBytes / 1024).toFixed(1)} KiB，祟 ${(suBytes / 1024).toFixed(1)} KiB`);

// 头像框「瑞狮迎春」：红金圆环与狮头云纹。
const frameSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <defs>
    <radialGradient id="ring" cx="50%" cy="35%" r="70%">
      <stop offset="0%" stop-color="#ffe9a6"/><stop offset="45%" stop-color="#e7b24e"/><stop offset="100%" stop-color="#9a5a18"/>
    </radialGradient>
    <linearGradient id="red" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#d94a35"/><stop offset="100%" stop-color="#7c1c18"/>
    </linearGradient>
  </defs>
  <circle cx="128" cy="128" r="120" fill="none" stroke="url(#red)" stroke-width="12" opacity=".92"/>
  <circle cx="128" cy="128" r="113" fill="none" stroke="url(#ring)" stroke-width="10"/>
  <circle cx="128" cy="128" r="102" fill="none" stroke="#f4cf78" stroke-width="2.5" stroke-dasharray="7 7" opacity=".85"/>
  <g fill="url(#red)" stroke="url(#ring)" stroke-width="4">
    <path d="M128 8 C142 8 150 18 148 28 C140 22 130 22 122 26 C114 18 118 8 128 8Z"/>
    <path d="M128 248 C142 248 150 238 148 228 C140 234 130 234 122 230 C114 238 118 248 128 248Z"/>
    <path d="M8 128 C8 114 18 106 28 108 C22 116 22 126 26 134 C18 142 8 138 8 128Z"/>
    <path d="M248 128 C248 114 238 106 228 108 C234 116 234 126 230 134 C238 142 248 138 248 128Z"/>
  </g>
  <g fill="none" stroke="url(#ring)" stroke-width="5" stroke-linecap="round">
    <path d="M128 38 C150 52 156 70 142 84 M128 38 C106 52 100 70 114 84"/>
    <path d="M50 78 C72 74 88 84 98 100 M50 78 C68 96 72 114 62 130"/>
    <path d="M206 78 C184 74 168 84 158 100 M206 78 C188 96 184 114 194 130"/>
  </g>
  <circle cx="128" cy="128" r="58" fill="url(#red)" stroke="url(#ring)" stroke-width="7"/>
  <g fill="url(#ring)">
    <circle cx="106" cy="118" r="8"/><circle cx="150" cy="118" r="8"/>
    <path d="M106 146 Q128 162 150 146 Q128 174 106 146Z"/>
  </g>
  <g fill="none" stroke="#ffe9a6" stroke-width="4" stroke-linecap="round">
    <path d="M100 100 Q112 92 122 98 M134 98 Q144 92 156 100"/>
  </g>
</svg>`;
const titleSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="96" viewBox="0 0 256 96">
  <defs>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fff4c4"/><stop offset="48%" stop-color="#f0c35c"/><stop offset="100%" stop-color="#b06b1e"/>
    </linearGradient>
  </defs>
  <text x="128" y="68" text-anchor="middle" font-family="WenQuanYi Micro Hei, sans-serif" font-weight="700" font-size="66"
    fill="url(#gold)" stroke="#5a1512" stroke-width="5" paint-order="stroke" letter-spacing="6">驱年人</text>
  <path d="M22 82 H234" stroke="url(#gold)" stroke-width="3" opacity=".85"/>
  <circle cx="22" cy="82" r="5" fill="#e7b24e"/><circle cx="234" cy="82" r="5" fill="#e7b24e"/>
</svg>`;
fs.mkdirSync(uiDir, { recursive: true });
await sharp(Buffer.from(frameSvg)).png().toFile(path.join(uiDir, 'spring-frame.png'));
await sharp(Buffer.from(titleSvg)).png().toFile(path.join(uiDir, 'spring-title.png'));
console.log('已生成春节头像框与称号图片');

// 春节坐骑「瑞狮踏春」：红金醒狮造型，自带 Idle / Walk / Gallop 动作。
const mountNodes = [
  { name: 'Body', pos: [0, 1.15, 0], parts: [
    { mat: 'MountRed', geom: sphere(0.52, [0, 0, 0], [1.0, 0.82, 1.35]) },
    { mat: 'MountGold', geom: torus(0.46, 0.07, [0, 0.12, 0.36], [Math.PI / 2, 0, 0]) },
    { mat: 'MountCream', geom: sphere(0.38, [0, 0.18, 0.08], [0.95, 0.45, 1.25]) },
    { mat: 'MountGold', geom: box(0.66, 0.08, 0.52, [0, 0.38, -0.12]) },
    { mat: 'MountRed', geom: box(0.72, 0.1, 0.58, [0, 0.31, -0.12]) },
  ] },
  { name: 'Head', parent: 'Body', pos: [0, 0.42, 0.72], parts: [
    { mat: 'MountGold', geom: sphere(0.4, [0, 0, 0], [1.0, 0.95, 0.9]) },
    { mat: 'MountRed', geom: sphere(0.32, [0, 0.02, 0.28], [0.92, 0.8, 0.8]) },
    { mat: 'MountGold', geom: torus(0.37, 0.12, [0, 0.12, -0.1], [0, 0, 0]) },
    { mat: 'MountGold', geom: torus(0.26, 0.06, [0, 0.18, -0.2], [0.5, 0, 0]) },
    { mat: 'MountCream', geom: sphere(0.18, [0, -0.12, 0.42], [1.2, 0.7, 0.6]) },
    { mat: 'MountDeep', geom: sphere(0.09, [0, -0.04, 0.58]) },
    { mat: 'MountEye', geom: sphere(0.065, [-0.18, 0.1, 0.35]) },
    { mat: 'MountEye', geom: sphere(0.065, [0.18, 0.1, 0.35]) },
    { mat: 'MountGold', geom: sphere(0.13, [-0.26, 0.34, -0.02]) },
    { mat: 'MountGold', geom: sphere(0.13, [0.26, 0.34, -0.02]) },
    { mat: 'MountCream', geom: sphere(0.07, [-0.26, 0.34, 0.07]) },
    { mat: 'MountCream', geom: sphere(0.07, [0.26, 0.34, 0.07]) },
  ] },
  { name: 'LegFL', parent: 'Body', pos: [-0.32, -0.32, 0.4], parts: [
    { mat: 'MountRed', geom: cyl(0.14, 0.11, 0.62, [0, -0.31, 0]) },
    { mat: 'MountGold', geom: box(0.28, 0.16, 0.34, [0, -0.64, 0.05]) },
  ] },
  { name: 'LegFR', parent: 'Body', pos: [0.32, -0.32, 0.4], parts: [
    { mat: 'MountRed', geom: cyl(0.14, 0.11, 0.62, [0, -0.31, 0]) },
    { mat: 'MountGold', geom: box(0.28, 0.16, 0.34, [0, -0.64, 0.05]) },
  ] },
  { name: 'LegBL', parent: 'Body', pos: [-0.34, -0.32, -0.42], parts: [
    { mat: 'MountRed', geom: cyl(0.15, 0.11, 0.62, [0, -0.31, 0]) },
    { mat: 'MountGold', geom: box(0.28, 0.16, 0.34, [0, -0.64, -0.03]) },
  ] },
  { name: 'LegBR', parent: 'Body', pos: [0.34, -0.32, -0.42], parts: [
    { mat: 'MountRed', geom: cyl(0.15, 0.11, 0.62, [0, -0.31, 0]) },
    { mat: 'MountGold', geom: box(0.28, 0.16, 0.34, [0, -0.64, -0.03]) },
  ] },
  { name: 'Tail', parent: 'Body', pos: [0, 0.18, -0.62], parts: [
    { mat: 'MountRed', geom: cyl(0.09, 0.05, 0.55, [0, 0.15, -0.22], [-1.0, 0, 0]) },
    { mat: 'MountGold', geom: sphere(0.16, [0, 0.34, -0.46]) },
    { mat: 'MountGlow', geom: sphere(0.09, [0, 0.42, -0.52]) },
  ] },
];
const mountAnims = (anim, TAU) => {
  anim('Idle', 2.2, 20, ({ rot, move }) => {
    move('Body', () => 0, t => 1.15 + 0.035 * Math.sin(TAU * t), () => 0);
    rot('Head', t => 0.05 * Math.sin(TAU * t + .3), t => 0.1 * Math.sin(TAU * t * .5), 0);
    rot('Tail', 0, t => 0.3 * Math.sin(TAU * t * .5), 0);
  });
  const gait = (name, duration, frames, amp, freq) => anim(name, duration, frames, ({ rot, move }) => {
    const w = TAU * freq;
    const swing = (p) => t => amp * Math.sin(w * t + p);
    rot('LegFL', swing(0), 0, 0); rot('LegFR', swing(Math.PI), 0, 0);
    rot('LegBL', swing(Math.PI), 0, 0); rot('LegBR', swing(0), 0, 0);
    move('Body', () => 0, t => 1.15 + 0.06 * Math.abs(Math.sin(w * t)), () => 0);
    rot('Tail', t => 0.06 * Math.sin(w * 2 * t), t => 0.22 * Math.sin(w * t), 0);
  });
  gait('Walk', 1.0, 16, 0.4, 1);
  gait('Gallop', 0.65, 12, 0.65, 1);
  gait('Move', 0.65, 12, 0.65, 1);
};
const mountBytes = await makeModel(path.join(modelsDir, 'mount_spring.glb'), mountNodes,
  { MountRed: 0xc73328, MountGold: 0xefbf58, MountCream: 0xfff0cc, MountDeep: 0x2a1512, MountEye: 0x2a1512, MountGlow: 0xffd36a }, mountAnims);

// 背饰「福灯锦囊」：小锦囊与发光福灯，挂在角色背后。
const backNodes = [
  { name: 'Back', pos: [0, 0, 0], parts: [
    { mat: 'BackRed', geom: sphere(0.16, [0, 0, 0], [1.0, 1.2, 0.7]) },
    { mat: 'BackGold', geom: torus(0.12, 0.025, [0, 0.08, 0.02], [Math.PI / 2, 0, 0]) },
    { mat: 'BackGold', geom: cyl(0.02, 0.02, 0.18, [0, 0.22, 0.02]) },
    { mat: 'BackGold', geom: sphere(0.1, [0.17, 0.22, 0.02]) },
    { mat: 'BackGlow', geom: sphere(0.085, [0.17, 0.22, 0.02]) },
    { mat: 'BackGold', geom: cyl(0.025, 0.025, 0.22, [0.17, 0.08, 0.02]) },
    { mat: 'BackRed', geom: cyl(0.03, 0.015, 0.14, [0.17, -0.04, 0.02]) },
  ] },
];
const backBytes = await makeModel(path.join(modelsDir, 'back_spring_lantern.glb'), backNodes,
  { BackRed: 0xb62a22, BackGold: 0xefbf58, BackGlow: 0xffd36a }, () => {});
console.log(`春节坐骑 ${(mountBytes / 1024).toFixed(1)} KiB，背饰 ${(backBytes / 1024).toFixed(1)} KiB`);

// 称号升级「驱年宗师」：鎏金描边与双狮纹。
const masterTitleSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="96" viewBox="0 0 256 96">
  <defs>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fffbe0"/><stop offset="42%" stop-color="#ffd873"/><stop offset="100%" stop-color="#b76a14"/>
    </linearGradient>
  </defs>
  <rect x="8" y="12" width="240" height="70" rx="8" fill="rgba(70,10,10,.72)" stroke="url(#gold)" stroke-width="2.5"/>
  <path d="M28 34 C40 24 52 28 56 38 M228 34 C216 24 204 28 200 38" fill="none" stroke="url(#gold)" stroke-width="4" stroke-linecap="round"/>
  <text x="128" y="65" text-anchor="middle" font-family="WenQuanYi Micro Hei, sans-serif" font-weight="700" font-size="48"
    fill="url(#gold)" stroke="#4a0e0d" stroke-width="4" paint-order="stroke" letter-spacing="3">驱年宗师</text>
  <path d="M22 82 H234" stroke="url(#gold)" stroke-width="3" opacity=".9"/>
  <circle cx="22" cy="82" r="5" fill="#ffe08a"/><circle cx="234" cy="82" r="5" fill="#ffe08a"/>
</svg>`;
await sharp(Buffer.from(masterTitleSvg)).png().toFile(path.join(uiDir, 'springMaster-title.png'));

// 年兽与祟的目标头像（目标框与活动面板使用）。
const nianPortraitSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 192 192">
  <defs>
    <radialGradient id="bg" cx="50%" cy="42%" r="62%"><stop offset="0%" stop-color="#7d241a"/><stop offset="100%" stop-color="#240b09"/></radialGradient>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffe9a6"/><stop offset="100%" stop-color="#b76a14"/></linearGradient>
  </defs>
  <rect width="192" height="192" rx="22" fill="url(#bg)"/>
  <g fill="none" stroke="url(#g)" stroke-width="6" stroke-linecap="round">
    <path d="M62 72 C48 48 56 34 72 30 M130 72 C144 48 136 34 120 30"/>
    <path d="M40 102 C54 92 66 96 74 108 M152 102 C138 92 126 96 118 108"/>
  </g>
  <circle cx="96" cy="104" r="46" fill="#b52c20" stroke="url(#g)" stroke-width="6"/>
  <circle cx="78" cy="94" r="8" fill="#fff1b8"/><circle cx="114" cy="94" r="8" fill="#fff1b8"/>
  <path d="M72 122 Q96 140 120 122 Q96 152 72 122Z" fill="url(#g)"/>
  <circle cx="96" cy="54" r="9" fill="url(#g)"/>
</svg>`;
const suPortraitSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 192 192">
  <defs>
    <radialGradient id="bg" cx="50%" cy="42%" r="62%"><stop offset="0%" stop-color="#3d2c2a"/><stop offset="100%" stop-color="#140b0b"/></radialGradient>
  </defs>
  <rect width="192" height="192" rx="22" fill="url(#bg)"/>
  <path d="M60 66 L72 38 L86 64 M132 66 L120 38 L106 64" fill="#d6a24c" stroke="#3a1f1c" stroke-width="4"/>
  <circle cx="96" cy="108" r="44" fill="#3a1f1c" stroke="#d6a24c" stroke-width="5"/>
  <circle cx="80" cy="100" r="7" fill="#ffd978"/><circle cx="112" cy="100" r="7" fill="#ffd978"/>
  <path d="M82 128 Q96 138 110 128" fill="none" stroke="#ff6b3a" stroke-width="5" stroke-linecap="round"/>
  <circle cx="96" cy="146" r="7" fill="#ff6b3a"/>
</svg>`;
await sharp(Buffer.from(nianPortraitSvg)).png().toFile(path.join(uiDir, 'spring-nian.png'));
await sharp(Buffer.from(suPortraitSvg)).png().toFile(path.join(uiDir, 'spring-su.png'));
console.log('已生成春节坐骑、背饰、宗师称号与年兽/祟头像');
