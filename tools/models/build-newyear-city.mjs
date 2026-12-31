// 生成新年主城限定装饰包：归桥城门楼对联、牌楼、花灯长街、年货摊、许愿树、醒狮戏台、
// 雪人、屋顶积雪与石灯积雪。全部由程序几何与 SVG 贴图生成，不依赖外部模型。
// 运行时由客户端 newyearCity.ts 加载，雪与烟花是在世界坐标中更新的三维场景特效。
// 用法：node build-newyear-city.mjs [输出路径]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP, KHRMaterialsEmissiveStrength } from '@gltf-transform/extensions';
import { dedup, prune, quantize } from '@gltf-transform/functions';
import sharp from 'sharp';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const output = path.resolve(process.argv[2] ?? path.join(repo, 'packages/client/public/models/newyear-city/festival.glb'));
const TAU = Math.PI * 2;
const rad = d => d * Math.PI / 180;
const col = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- 1. 几何工具 ----------
function emptyGeom() { return { pos: [], norm: [], uv: [], idx: [] }; }

function indexed(positions, uvs, indices) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return {
    pos: Array.from(geometry.getAttribute('position').array),
    norm: Array.from(geometry.getAttribute('normal').array),
    uv: Array.from(geometry.getAttribute('uv').array),
    idx: Array.from(indices),
  };
}

function fromThree(geometry, transform) {
  if (transform) geometry.applyMatrix4(transform);
  if (!geometry.getAttribute('uv')) {
    const count = geometry.getAttribute('position').count;
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal'), uv = geometry.getAttribute('uv');
  const index = geometry.index;
  const result = {
    pos: Array.from(position.array),
    norm: Array.from(normal.array),
    uv: Array.from(uv.array).slice(0, position.count * 2),
    idx: index ? Array.from(index.array) : Array.from({ length: position.count }, (_, i) => i),
  };
  geometry.dispose();
  return result;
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

/** 变换几何。rot 使用 Euler XYZ；uv 可附加 [su, sv, ou, ov] 缩放平移。 */
function xform(geom, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], uv } = {}) {
  const s = typeof scale === 'number' ? [scale, scale, scale] : scale;
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'XYZ')),
    new THREE.Vector3(...s),
  );
  const nm = new THREE.Matrix3().getNormalMatrix(m);
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  const out = emptyGeom();
  for (let i = 0; i < geom.pos.length; i += 3) {
    p.set(geom.pos[i], geom.pos[i + 1], geom.pos[i + 2]).applyMatrix4(m);
    n.set(geom.norm[i], geom.norm[i + 1], geom.norm[i + 2]).applyMatrix3(nm).normalize();
    out.pos.push(p.x, p.y, p.z);
    out.norm.push(n.x, n.y, n.z);
  }
  if (uv) {
    for (let i = 0; i < geom.uv.length; i += 2) out.uv.push(geom.uv[i] * uv[0] + (uv[2] ?? 0), geom.uv[i + 1] * uv[1] + (uv[3] ?? 0));
  } else out.uv = geom.uv.slice();
  const flip = s[0] * s[1] * s[2] < 0;
  if (flip) for (let i = 0; i < geom.idx.length; i += 3) out.idx.push(geom.idx[i], geom.idx[i + 2], geom.idx[i + 1]);
  else out.idx = geom.idx.slice();
  return out;
}
const at = (geom, pos, yaw = 0, scale = 1, pitch = 0, roll = 0) => xform(geom, { pos, rot: [pitch, yaw, roll], scale });

function box(w, h, d) { return fromThree(new THREE.BoxGeometry(w, h, d)); }
function rbox(w, h, d, r = .05) { return fromThree(new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.2, h / 2.2, d / 2.2))); }
function cyl(top, bottom, height, seg = 10, open = false) { return fromThree(new THREE.CylinderGeometry(top, bottom, height, seg, 1, open)); }
function cone(radius, height, seg = 8) { return fromThree(new THREE.ConeGeometry(radius, height, seg)); }
function planeXY(w, h, uv = [0, 0, 1, 1]) {
  return indexed(
    [-w / 2, h / 2, 0, w / 2, h / 2, 0, -w / 2, -h / 2, 0, w / 2, -h / 2, 0],
    [uv[0], uv[1], uv[2], uv[1], uv[0], uv[3], uv[2], uv[3]],
    [0, 2, 1, 1, 2, 3],
  );
}

function ellipsoid(rx, ry, rz, seg = 10, rings = 6) {
  const pos = [], norm = [], uv = [], idx = [];
  for (let j = 0; j <= rings; j++) {
    const phi = Math.PI * j / rings, sp = Math.sin(phi), cp = Math.cos(phi);
    for (let i = 0; i <= seg; i++) {
      const theta = TAU * i / seg;
      const x = rx * sp * Math.cos(theta), y = ry * cp, z = rz * sp * Math.sin(theta);
      pos.push(x, y, z);
      const nx = x / (rx * rx || 1), ny = y / (ry * ry || 1), nz = z / (rz * rz || 1), len = Math.hypot(nx, ny, nz) || 1;
      norm.push(nx / len, ny / len, nz / len);
      uv.push(i / seg, j / rings);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  return { pos, norm, uv, idx };
}
const sphere = (r, seg = 10, rings = 6) => ellipsoid(r, r, r, seg, rings);

function torus(R, r, tubular = 12, radial = 5) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= tubular; i++) {
    const u = TAU * i / tubular, cu = Math.cos(u), su = Math.sin(u);
    for (let j = 0; j <= radial; j++) {
      const v = TAU * j / radial, rr = R + r * Math.cos(v);
      pos.push(rr * cu, r * Math.sin(v), rr * su);
      uv.push(i / tubular, j / radial);
    }
  }
  for (let i = 0; i < tubular; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = (i + 1) * (radial + 1) + j, c = a + 1, d = b + 1;
    idx.push(a, b, c, b, d, c);
  }
  return indexed(pos, uv, idx);
}

/** 旋转体：profile 为自下而上的 [[半径, y], ...]。 */
function lathe(profile, seg = 18) {
  const pos = [], uv = [], idx = [];
  const n = profile.length;
  for (let i = 0; i < n; i++) {
    const [r, y] = profile[i];
    for (let j = 0; j <= seg; j++) {
      const a = TAU * j / seg;
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
      uv.push(j / seg, 1 - i / (n - 1));
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1, c = a + 1, d = b + 1;
    idx.push(a, b, c, b, d, c);
  }
  return indexed(pos, uv, idx);
}

/** 沿点列扫出的圆管。 */
function tube(points, radii, { sides = 8, segments = 18, caps = true, ellipse = 1 } = {}) {
  const pts = points.map(p => new THREE.Vector3(...p));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .45);
  const segs = Math.max(6, segments);
  const frames = curve.computeFrenetFrames(segs, false);
  const radiusAt = t => {
    if (typeof radii === 'number') return radii;
    const f = t * (radii.length - 1), i = Math.min(radii.length - 2, Math.floor(f)), k = f - i;
    return radii[i] * (1 - k) + radii[i + 1] * k;
  };
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, p = curve.getPointAt(t), N = frames.normals[i], B = frames.binormals[i], r = Math.max(.001, radiusAt(t));
    for (let j = 0; j <= sides; j++) {
      const a = TAU * j / sides, cx = Math.cos(a) * r, sy = Math.sin(a) * r * ellipse;
      pos.push(p.x + N.x * cx + B.x * sy, p.y + N.y * cx + B.y * sy, p.z + N.z * cx + B.z * sy);
      uv.push(j / sides, t);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, b = a + sides + 1, c = a + 1, d = b + 1;
    idx.push(a, b, c, b, d, c);
  }
  if (caps) {
    for (const end of [0, 1]) {
      const t = end, p = curve.getPointAt(t), r = Math.max(.001, radiusAt(t));
      const center = pos.length / 3;
      pos.push(p.x, p.y, p.z); uv.push(.5, .5);
      for (let j = 0; j <= sides; j++) {
        const a = TAU * j / sides, N = frames.normals[end ? segs : 0], B = frames.binormals[end ? segs : 0];
        const cx = Math.cos(a) * r, sy = Math.sin(a) * r * ellipse;
        pos.push(p.x + N.x * cx + B.x * sy, p.y + N.y * cx + B.y * sy, p.z + N.z * cx + B.z * sy);
        uv.push(.5, .5);
      }
      for (let j = 0; j < sides; j++) {
        if (end) idx.push(center, center + 1 + j, center + 2 + j);
        else idx.push(center, center + 2 + j, center + 1 + j);
      }
    }
  }
  return indexed(pos, uv, idx);
}

/** 飘带：沿中心线生成双面窄带。 */
function ribbon(centers, width, side = [1, 0, 0]) {
  const sideV = new THREE.Vector3(...side).normalize();
  const pts = centers.map(p => new THREE.Vector3(...p));
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const w = width * .5 * (1 - .22 * i / Math.max(1, pts.length - 1));
    const l = pts[i].clone().addScaledVector(sideV, -w), r = pts[i].clone().addScaledVector(sideV, w);
    pos.push(l.x, l.y, l.z, r.x, r.y, r.z);
    uv.push(0, i / (pts.length - 1), 1, i / (pts.length - 1));
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, c, b, b, c, d);
  }
  return indexed(pos, uv, idx);
}

/** 中式歇山/庑殿顶：矩形底、屋脊沿 X、檐角起翘。 */
function hipRoof(W, D, H, { ridgeRatio = .46, curl = .26, nx = 22, nz = 10, lift = 0 } = {}) {
  const R = Math.max(.05, W * ridgeRatio), eave = Math.max(.05, (W - R) / 2);
  const pos = [], uv = [], idx = [];
  const heightAt = (x, z) => {
    const ax = Math.abs(x), az = Math.abs(z);
    const hn = Math.min(Math.max(0, (D / 2 - az) / (D / 2)), Math.max(0, (W / 2 - ax) / eave), 1);
    const corner = Math.pow(Math.min(1, ax / (W / 2)), 5) * Math.pow(Math.min(1, az / (D / 2)), 3);
    const ridgeFade = Math.max(0, 1 - Math.max(0, ax - R / 2) / eave);
    return lift + H * Math.pow(hn, 1.38) + curl * corner * (.55 + .45 * ridgeFade) + H * .055 * Math.pow(Math.min(1, az / (D / 2)), 6);
  };
  for (let iz = 0; iz <= nz; iz++) for (let ix = 0; ix <= nx; ix++) {
    const u = ix / nx, v = iz / nz, x = (u - .5) * W, z = (v - .5) * D;
    pos.push(x, heightAt(x, z), z);
    uv.push(x / 1.8, z / 1.8);
  }
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
    const a = iz * (nx + 1) + ix, b = a + 1, c = a + nx + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  return indexed(pos, uv, idx);
}

/** 屋顶/地面用不规则雪盖。 */
function snowRoof(W, D, H, opts = {}) {
  const seed = opts.seed ?? 7, random = rng(seed);
  const nx = 16, nz = 7, pos = [], uv = [], idx = [];
  const R = Math.max(.05, W * (opts.ridgeRatio ?? .46)), eave = Math.max(.05, (W - R) / 2);
  const heightAt = (x, z) => {
    const ax = Math.abs(x), az = Math.abs(z);
    const hn = Math.min(Math.max(0, (D / 2 - az) / (D / 2)), Math.max(0, (W / 2 - ax) / eave), 1);
    const corner = Math.pow(Math.min(1, ax / (W / 2)), 5) * Math.pow(Math.min(1, az / (D / 2)), 3);
    return H * Math.pow(hn, opts.curve ?? 1.38) + (opts.curl ?? .26) * corner;
  };
  for (let iz = 0; iz <= nz; iz++) for (let ix = 0; ix <= nx; ix++) {
    const u = ix / nx, v = iz / nz;
    const edge = Math.abs(u - .5) * 2;
    const dx = (u - .5) * W * (.92 - .05 * Math.abs(v - .5) * 2);
    const dz = (v - .5) * D * (.89 + .03 * Math.sin(u * 17 + seed));
    const y = heightAt(dx, dz) + .075 + (random() - .35) * .045 + .055 * Math.sin(u * 13 + seed) * Math.sin(v * 9);
    pos.push(dx, y + edge * edge * .05, dz);
    uv.push(dx / 2.6, dz / 2.6);
  }
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
    const a = iz * (nx + 1) + ix, b = a + 1, c = a + nx + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  return indexed(pos, uv, idx);
}

/** 坡屋顶积雪：两片顺着屋脊到檐口的厚雪板。 */
function roofSnowSlab(W, D, topY, bottomY, seed = 1) {
  const random = rng(seed), parts = [];
  for (const side of [-1, 1]) {
    const nx = 10, nz = 4, pos = [], uv = [], idx = [];
    for (let iz = 0; iz <= nz; iz++) for (let ix = 0; ix <= nx; ix++) {
      const u = ix / nx, v = iz / nz;
      const x = (u - .5) * W;
      const z = side * (.04 + v * (D / 2 - .04));
      const y = topY + .09 - Math.pow(v, .92) * (topY - bottomY) + .045 + (random() - .2) * .035 + Math.sin(u * 15 + seed) * .025;
      pos.push(x, y, z);
      uv.push(x / 2.6, v * 1.2);
    }
    for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
      const a = iz * (nx + 1) + ix, b = a + 1, c = a + nx + 1, d = c + 1;
      if (side > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
    parts.push(indexed(pos, uv, idx));
  }
  return merge(...parts);
}

/** 地面雪堆：扁平的不规则半球。 */
function snowMound(rx, ry, rz, seed = 3, seg = 16, rings = 6) {
  const random = rng(seed), pos = [], uv = [], idx = [];
  for (let j = 0; j <= rings; j++) {
    const phi = Math.PI / 2 * j / rings, sp = Math.sin(phi), cp = Math.cos(phi);
    for (let i = 0; i <= seg; i++) {
      const theta = TAU * i / seg, wob = .86 + .14 * Math.sin(theta * 3 + seed) + .07 * Math.sin(theta * 5 + seed * 2.3);
      const x = rx * cp * Math.cos(theta) * wob, z = rz * cp * Math.sin(theta) * wob;
      const y = ry * sp * (1 + (random() - .5) * .08);
      pos.push(x, y, z);
      uv.push(x / 2.2, z / 2.2);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  return indexed(pos, uv, idx);
}

// ---------- 2. 材质贴图（SVG → 位图，全部原创程序绘制） ----------
const FONT = 'WenQuanYi Micro Hei, Noto Sans CJK SC, sans-serif';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function vertical(text, cx, startY, step, size, fill = '#ffe5a0', stroke = '#42090a') {
  return [...text].map((ch, i) =>
    `<text x="${cx}" y="${startY + i * step}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-size="${size}" font-weight="700" fill="${fill}" stroke="${stroke}" stroke-width="${Math.max(1.5, size * .035)}" paint-order="stroke">${esc(ch)}</text>`).join('');
}
function horizontal(text, cx, cy, size, fill = '#ffe5a0', stroke = '#26343a', spacing = 0) {
  return `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-size="${size}" font-weight="700" letter-spacing="${spacing}" fill="${fill}" stroke="${stroke}" stroke-width="${Math.max(1.5, size * .04)}" paint-order="stroke">${esc(text)}</text>`;
}
const panelDefs = `
  <pattern id="silk" width="16" height="16" patternUnits="userSpaceOnUse">
    <path d="M0 8H16M8 0V16" stroke="#fff" stroke-opacity=".035" stroke-width="2"/>
    <circle cx="8" cy="8" r="1.4" fill="#ffd889" fill-opacity=".07"/>
  </pattern>
  <linearGradient id="redGrad" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#a11d1b"/><stop offset="55%" stop-color="#861315"/><stop offset="100%" stop-color="#6e0e11"/>
  </linearGradient>
  <linearGradient id="jadeGrad" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#1e4d51"/><stop offset="100%" stop-color="#102f36"/>
  </linearGradient>
  <linearGradient id="goldGrad" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#fff1b8"/><stop offset="48%" stop-color="#efc363"/><stop offset="100%" stop-color="#b47a24"/>
  </linearGradient>`;
const cornerMark = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="#f0ca70" stroke-width="3" stroke-linecap="round">
  <path d="M0 18V0H18M8 8H14V14"/><circle cx="4" cy="4" r="2.2" fill="#f0ca70" stroke="none"/></g>`;

const GATE_PAIRS = [
  ['望河纳福千家乐', '迎岁呈祥万象新'],
  ['迎炬照春千里锦', '归桥纳福万家欢'],
  ['晨渡春风开锦绣', '东来紫气满乾坤'],
  ['石溪流韵迎新岁', '桥影生辉贺丰年'],
];
const GATE_PLAQUES = ['春满归桥', '万象更新', '紫气东来', '福满人间'];
const PAIFANG_PLAQUES = ['岁启新元', '瑞雪迎春', '福满归桥', '春回河谷'];
const HOUSE_PAIRS = [
  ['炉火映春春满店', '财源入户户生金'],
  ['货通四海迎新岁', '客聚八方纳福财'],
  ['妙手回春添康健', '仁心济世贺丰年'],
  ['酒香十里迎新客', '灯火千盏庆团圆'],
];
const STALL_SIGNS = ['冰糖葫芦', '团圆水饺', '年货花灯', '热茶暖酒'];

function coupletAtlas() {
  const strips = GATE_PAIRS.flat();
  let body = '';
  strips.forEach((text, i) => {
    const x = i * 128;
    body += `<g transform="translate(${x} 0)">
      <rect width="128" height="1024" fill="url(#redGrad)"/><rect width="128" height="1024" fill="url(#silk)"/>
      <rect x="5" y="5" width="118" height="1014" fill="none" stroke="url(#goldGrad)" stroke-width="5"/>
      <rect x="14" y="14" width="100" height="996" fill="none" stroke="#f0ca70" stroke-width="1.4" stroke-opacity=".65"/>
      ${cornerMark(17, 18, .75)}${cornerMark(111, 18, .75)}${cornerMark(17, 1006, .75)}${cornerMark(111, 1006, .75)}
      <g fill="#f0ca70" opacity=".8"><circle cx="64" cy="48" r="10"/><circle cx="64" cy="48" r="17" fill="none" stroke="#f0ca70" stroke-width="1.5"/><path d="M40 48H22M88 48H106" stroke="#f0ca70" stroke-width="2"/></g>
      ${vertical(text, 64, 126, 122, 76)}
      <g transform="translate(46 936)"><rect width="36" height="52" rx="3" fill="#b92822" stroke="#f6d77f" stroke-width="2"/><path d="M18 10V42M8 22H28M8 32H28" stroke="#ffe6a2" stroke-width="3"/></g>
    </g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><defs>${panelDefs}</defs>${body}</svg>`;
}

function plaqueAtlas() {
  let body = '';
  const plaque = (text, x, y, w, h, bg) => `<g transform="translate(${x} ${y})">
    <rect width="${w}" height="${h}" fill="${bg}"/><rect width="${w}" height="${h}" fill="url(#silk)"/>
    <rect x="5" y="5" width="${w - 10}" height="${h - 10}" fill="none" stroke="url(#goldGrad)" stroke-width="5"/>
    <rect x="13" y="13" width="${w - 26}" height="${h - 26}" fill="none" stroke="#f2d17f" stroke-width="1.4" stroke-opacity=".7"/>
    ${cornerMark(17, 17, .72)}${cornerMark(w - 17, 17, .72)}${cornerMark(17, h - 17, .72)}${cornerMark(w - 17, h - 17, .72)}
    ${horizontal(text, w / 2, h / 2 + 4, 78, '#ffe6a0', '#1f2a2a', 12)}
  </g>`;
  GATE_PLAQUES.forEach((text, i) => { body += plaque(text, (i % 2) * 512, Math.floor(i / 2) * 128, 512, 128, 'url(#jadeGrad)'); });
  PAIFANG_PLAQUES.forEach((text, i) => { body += plaque(text, (i % 2) * 512, 256 + Math.floor(i / 2) * 128, 512, 128, 'url(#redGrad)'); });
  const strips = HOUSE_PAIRS.flat();
  strips.forEach((text, i) => {
    const x = i * 128, y = 512, h = 512;
    body += `<g transform="translate(${x} ${y})">
      <rect width="128" height="${h}" fill="#ad1b18"/><rect width="128" height="${h}" fill="url(#silk)"/>
      <rect x="4" y="4" width="120" height="${h - 8}" fill="none" stroke="#f8d884" stroke-width="4"/>
      <rect x="12" y="12" width="104" height="${h - 24}" fill="none" stroke="#ffe6a2" stroke-width="1.2" stroke-opacity=".7"/>
      <g fill="#f6cf77"><circle cx="64" cy="27" r="5"/><path d="M30 27H46M82 27H98" stroke="#f6cf77" stroke-width="2"/></g>
      ${vertical(text, 64, 66, 63, 50, '#ffe8a8', '#5a0c0c')}
    </g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><defs>${panelDefs}</defs>${body}</svg>`;
}

function signAtlas() {
  let body = '';
  STALL_SIGNS.forEach((text, i) => {
    const y = i * 128, bg = i % 2 ? 'url(#jadeGrad)' : 'url(#redGrad)';
    body += `<g transform="translate(0 ${y})">
      <rect width="512" height="128" fill="${bg}"/><rect width="512" height="128" fill="url(#silk)"/>
      <rect x="5" y="5" width="502" height="118" fill="none" stroke="url(#goldGrad)" stroke-width="6"/>
      <rect x="15" y="15" width="482" height="98" fill="none" stroke="#f7d986" stroke-width="1.4" stroke-opacity=".7"/>
      ${cornerMark(19, 19, .72)}${cornerMark(493, 19, .72)}${cornerMark(19, 109, .72)}${cornerMark(493, 109, .72)}
      ${horizontal(text, 256, 68, 76, '#ffe6a0', '#2c1710', 18)}
    </g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><defs>${panelDefs}</defs>${body}</svg>`;
}

function fuSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><defs>${panelDefs}</defs>
    <rect width="256" height="256" fill="#a51b18"/><rect width="256" height="256" fill="url(#silk)"/>
    <rect x="10" y="10" width="236" height="236" fill="none" stroke="url(#goldGrad)" stroke-width="10"/>
    <rect x="26" y="26" width="204" height="204" fill="none" stroke="#f7d885" stroke-width="2.5" stroke-dasharray="7 5"/>
    <g transform="rotate(45 128 128)"><rect x="62" y="62" width="132" height="132" fill="none" stroke="#f4ce73" stroke-width="3" opacity=".7"/></g>
    ${horizontal('福', 128, 136, 156, '#ffe6a0', '#4b0c0c')}
  </svg>`;
}

function woodSvg() {
  let lines = '';
  for (let i = 0; i < 26; i++) {
    const y = i * 10 + (i % 3) * 2;
    lines += `<path d="M0 ${y} C60 ${y - 5 + (i % 4) * 3} 120 ${y + 6 - (i % 3) * 2} 256 ${y + (i % 5) - 2}" fill="none" stroke="#3b2416" stroke-opacity="${.18 + (i % 3) * .08}" stroke-width="${1 + (i % 2)}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">
    <rect width="256" height="256" fill="#68432c"/>${lines}
    <ellipse cx="188" cy="168" rx="18" ry="26" fill="none" stroke="#3b2416" stroke-width="3" opacity=".35"/>
    <ellipse cx="188" cy="168" rx="8" ry="12" fill="#3b2416" opacity=".25"/>
    <ellipse cx="64" cy="62" rx="10" ry="20" fill="none" stroke="#3b2416" stroke-width="2" opacity=".25"/>
  </svg>`;
}

function roofSvg() {
  let tiles = '';
  for (let row = 0; row < 8; row++) for (let c = 0; c < 8; c++) {
    const x = c * 32 + (row % 2 ? 16 : 0) - 8, y = row * 32;
    tiles += `<path d="M${x} ${y + 30} Q${x + 16} ${y - 8} ${x + 32} ${y + 30}" fill="#24575a" stroke="#112e34" stroke-width="3"/>
      <path d="M${x + 6} ${y + 21} Q${x + 16} ${y + 1} ${x + 26} ${y + 21}" fill="none" stroke="#5c9b91" stroke-opacity=".65" stroke-width="2"/>
      <circle cx="${x + 16}" cy="${y + 27}" r="3" fill="#d7b45c" opacity=".75"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#173c42"/>${tiles}</svg>`;
}

function snowSvg() {
  const random = rng(20261231); let dots = '';
  for (let i = 0; i < 90; i++) {
    const x = random() * 128, y = random() * 128, r = .5 + random() * 1.5;
    dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${random() > .5 ? '#d8e5f2' : '#ffffff'}" opacity="${(.16 + random() * .25).toFixed(2)}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128">
    <defs><linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f8fcff"/><stop offset="55%" stop-color="#edf4fa"/><stop offset="100%" stop-color="#dce8f3"/></linearGradient></defs>
    <rect width="128" height="128" fill="url(#s)"/>${dots}</svg>`;
}

function stoneSvg() {
  const random = rng(77); let spots = '';
  for (let i = 0; i < 40; i++) spots += `<ellipse cx="${(random() * 256).toFixed(0)}" cy="${(random() * 256).toFixed(0)}" rx="${(8 + random() * 26).toFixed(0)}" ry="${(4 + random() * 12).toFixed(0)}" fill="${random() > .5 ? '#b8b3a5' : '#6c6a63'}" opacity="${(.08 + random() * .1).toFixed(2)}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#8c897e"/>${spots}
    <path d="M0 128H256M128 0V128M64 128V256M192 128V256" stroke="#5d5b55" stroke-width="3" opacity=".25"/></svg>`;
}

function brocadeSvg() {
  const motif = (cx, cy, s = 1) => `<g transform="translate(${cx} ${cy}) scale(${s})" fill="none" stroke="#efc76b" stroke-linecap="round">
    <circle r="42" stroke-width="4"/><circle r="31" stroke-width="2.5" stroke-dasharray="5 6"/>
    <path d="M-14 -14H14V14H-14Z" stroke-width="4"/>
    <path d="M-64 -12C-76 -32 -56 -50 -38 -42M64 -12C76 -32 56 -50 38 -42M-64 12C-76 32 -56 50 -38 42M64 12C76 32 56 50 38 42" stroke-width="4"/>
    <path d="M-88 0C-74 -16 -58 -16 -50 0C-40 -16 -22 -16 -10 0M88 0C74 16 58 16 50 0C40 16 22 16 10 0" stroke-width="4"/></g>`;
  let motifs = '';
  for (const y of [76, 220, 364]) for (const x of [76, 220, 364]) motifs += motif(x, y, .92);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    <defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#8f1917"/><stop offset="50%" stop-color="#6d0e10"/><stop offset="100%" stop-color="#49080b"/></linearGradient>
      <pattern id="w" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0H12M0 6H12" stroke="rgba(255,205,130,.08)" stroke-width="1.5"/><path d="M0 0V12M6 0V12" stroke="rgba(30,0,0,.14)" stroke-width="1.5"/></pattern>
      <pattern id="k" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M4 4H24V24H9V10H19V18H14" fill="none" stroke="#e8bd61" stroke-width="3"/></pattern></defs>
    <rect width="512" height="512" fill="url(#b)"/><rect width="512" height="512" fill="url(#w)"/>
    <rect x="10" y="10" width="492" height="492" fill="none" stroke="#efc76b" stroke-width="7" opacity=".85"/>
    <rect x="22" y="22" width="468" height="468" fill="url(#k)" opacity=".65"/>
    <rect x="46" y="46" width="420" height="420" fill="rgba(72,8,9,.5)" stroke="#efc76b" stroke-width="3"/>
    ${motifs}
  </svg>`;
}

function lanternPaperSvg(gold = false) {
  const a = gold ? '#ffd06b' : '#d3351f', b = gold ? '#f39a30' : '#8a1014';
  const line = gold ? '#a52b1c' : '#ffd681';
  let pattern = `<pattern id="p" width="64" height="64" patternUnits="userSpaceOnUse">
    <path d="M32 4L60 32L32 60L4 32Z" fill="none" stroke="${line}" stroke-width="3" opacity=".85"/>
    <circle cx="32" cy="32" r="11" fill="none" stroke="${line}" stroke-width="2.4"/>
    <path d="M32 0V12M32 52V64M0 32H12M52 32H64" stroke="${line}" stroke-width="2.4"/>
    <circle cx="32" cy="32" r="3.5" fill="${line}"/>
    <path d="M0 0H10V10H0ZM54 54H64V64H54Z" fill="none" stroke="${line}" stroke-width="2" opacity=".7"/>
  </pattern>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    <defs><radialGradient id="g" cx="50%" cy="46%" r="68%"><stop offset="0%" stop-color="${gold ? '#fff0b2' : '#ffb45a'}"/><stop offset="55%" stop-color="${a}"/><stop offset="100%" stop-color="${b}"/></radialGradient>${pattern}</defs>
    <rect width="512" height="512" fill="url(#g)"/><rect width="512" height="512" fill="url(#p)"/>
    <rect x="0" y="0" width="512" height="34" fill="#d7a545" opacity=".85"/><rect x="0" y="478" width="512" height="34" fill="#b8862e" opacity=".85"/>
    <rect x="0" y="0" width="512" height="512" fill="none" stroke="#ffe3a0" stroke-opacity=".25" stroke-width="16"/>
  </svg>`;
}

function uvRectSize(x, y, w, h, atlasW, atlasH = atlasW) {
  return [x / atlasW, y / atlasH, (x + w) / atlasW, (y + h) / atlasH];
}

const RIDDLES = [
  { q: ['身穿红衣裳', '肚里亮堂堂', '夜里挂门前', '照得满院香'], a: '灯笼' },
  { q: ['白白胖胖', '爱洗热水澡', '过年端上桌', '人人都说好'], a: '饺子' },
  { q: ['红红脸蛋圆又圆', '冰糖裹身甜又酸', '一串串在竹签上', '孩子见了笑开颜'], a: '糖葫芦' },
  { q: ['白白一片片', '落在屋顶上', '太阳一出来', '它就变水珠'], a: '雪' },
  { q: ['一盏小灯天上飘', '带着心愿慢慢高'], a: '孔明灯' },
  { q: ['两扇大红门', '左右贴成双', '字字写吉祥', '年年迎春光'], a: '春联' },
];

function windowCutSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">
    <defs><radialGradient id="w" cx="50%" cy="45%" r="65%"><stop offset="0%" stop-color="#ff6b4a"/><stop offset="70%" stop-color="#d32420"/><stop offset="100%" stop-color="#9e1215"/></radialGradient></defs>
    <g transform="translate(128 128)" fill="none" stroke="url(#w)" stroke-linecap="round" stroke-linejoin="round">
      <circle r="116" stroke-width="10"/>
      <circle r="100" stroke-width="3" stroke-dasharray="4 8"/>
      <g stroke-width="9">
        ${Array.from({length: 8}, (_, i) => `<g transform="rotate(${i * 45})"><path d="M0 -92 C18 -76 18 -58 0 -40 C-18 -58 -18 -76 0 -92Z" fill="#d32420" stroke="none"/><path d="M0 -92 C22 -74 20 -55 0 -38" /><path d="M0 -35 C12 -24 10 -12 0 -4 C-10 -12 -12 -24 0 -35Z" fill="#f04a32" stroke="none"/></g>`).join('\n')}
      </g>
      <circle r="30" stroke-width="9"/>
      <circle r="15" fill="#ff7c52" stroke="none"/>
      <path d="M-30 0H30M0 -30V30M-21 -21L21 21M21 -21L-21 21" stroke-width="4"/>
      <rect x="-17" y="-17" width="34" height="34" rx="4" transform="rotate(45)" stroke-width="5"/>
      <g stroke-width="6" fill="#d32420">
        ${[[-62,-62],[62,-62],[-62,62],[62,62]].map(([x,y]) => `<path d="M${x-13} ${y}H${x+13}M${x} ${y-13}V${y+13}" /><circle cx="${x}" cy="${y}" r="5"/>`).join('')}
      </g>
    </g>
  </svg>`;
}

function paintingsSvg() {
  const frame = `<rect width="256" height="512" fill="#7d1817"/>
    <rect x="9" y="9" width="238" height="494" fill="none" stroke="url(#goldGrad)" stroke-width="7"/>
    <rect x="19" y="19" width="218" height="474" fill="none" stroke="#f5d17d" stroke-width="2" opacity=".8"/>`;
  const doorGod = `<g>
    <rect x="19" y="19" width="218" height="474" fill="#8f211b"/>
    <circle cx="128" cy="176" r="98" fill="#b02c21" opacity=".65"/>
    <path d="M64 300C72 236 92 214 128 214C164 214 184 236 192 300Z" fill="#b72a21" stroke="#f1c86b" stroke-width="5"/>
    <path d="M78 294H178M92 252H164" stroke="#f4d07c" stroke-width="4"/>
    <circle cx="128" cy="132" r="44" fill="#f0c9a2" stroke="#4a1a12" stroke-width="4"/>
    <path d="M84 120C88 72 112 54 128 54C144 54 168 72 172 120" fill="#263f3d" stroke="#efc463" stroke-width="6"/>
    <path d="M90 110H166" stroke="#efc463" stroke-width="8"/>
    <circle cx="128" cy="62" r="13" fill="#e2b154"/>
    <path d="M75 86L104 100M181 86L152 100" stroke="#e2b154" stroke-width="7" stroke-linecap="round"/>
    <path d="M104 135L116 128L124 136L116 143Z M152 135L140 128L132 136L140 143Z" fill="#1c1512"/>
    <path d="M102 112L120 119M154 112L136 119" stroke="#2a1812" stroke-width="6" stroke-linecap="round"/>
    <path d="M118 164C124 170 132 170 138 164" stroke="#7a2118" stroke-width="4" fill="none"/>
    <path d="M102 160C96 184 108 206 128 210C148 206 160 184 154 160C146 178 110 178 102 160Z" fill="#2a1a16"/>
    <path d="M64 310L48 438" stroke="#5a3422" stroke-width="9"/>
    <path d="M48 355L72 418M48 355L78 346" stroke="#e2b154" stroke-width="6" stroke-linecap="round"/>
    <path d="M196 132L214 112L234 132L214 152Z" fill="#d9aa4d"/>
    <text x="36" y="466" font-family="${FONT}" font-size="38" font-weight="700" fill="#ffe4a0" writing-mode="tb">门神</text>
    <text x="212" y="476" font-family="${FONT}" font-size="30" font-weight="700" fill="#ffd77e">安</text>
  </g>`;
  const koi = `<g>
    <rect x="19" y="19" width="218" height="474" fill="#173c46"/>
    ${[60,120,180,240,300,360,420,470].map(y => `<path d="M19 ${y} Q80 ${y-16} 128 ${y} T237 ${y}" fill="none" stroke="#2c6d72" stroke-width="4" opacity=".7"/>`).join('')}
    <path d="M72 242C62 160 134 110 186 148C222 176 216 242 178 252C144 260 112 288 82 334C62 362 42 322 52 286C58 266 66 258 72 242Z" fill="#ef7a23" stroke="#ffd783" stroke-width="5"/>
    <path d="M64 240C92 214 132 196 168 204M78 270C110 250 146 242 182 246" fill="none" stroke="#ffd27a" stroke-width="3" opacity=".8"/>
    <path d="M100 170C140 146 178 154 196 176C170 172 144 190 132 214Z" fill="#f7d58a"/>
    <path d="M68 330C40 350 50 394 86 406C98 380 96 350 78 330Z" fill="#f3c66d"/>
    <path d="M188 154C208 128 230 128 232 146C226 168 204 182 182 176Z" fill="#f6d486"/>
    <circle cx="184" cy="172" r="7" fill="#15100d"/><circle cx="186" cy="170" r="2" fill="#fff"/>
    <path d="M50 172C74 150 104 150 122 170C100 168 82 180 72 198Z" fill="#e74b38"/>
    <g fill="#f6b6c6" stroke="#ffe6d8" stroke-width="2">
      <ellipse cx="182" cy="338" rx="25" ry="13" transform="rotate(-28 182 338)"/>
      <ellipse cx="156" cy="356" rx="24" ry="12" transform="rotate(22 156 356)"/>
      <ellipse cx="204" cy="360" rx="21" ry="11" transform="rotate(48 204 360)"/>
      <circle cx="180" cy="360" r="14" fill="#f4d27a"/>
    </g>
    <path d="M56 428C86 404 124 424 146 456" fill="none" stroke="#5aa7a0" stroke-width="5"/>
    <text x="36" y="466" font-family="${FONT}" font-size="38" font-weight="700" fill="#ffe4a0" writing-mode="tb">锦鲤</text>
    <circle cx="206" cy="84" r="15" fill="#e2b154"/><text x="206" y="94" text-anchor="middle" font-family="${FONT}" font-size="24" font-weight="700" fill="#7c1515">福</text>
  </g>`;
  const lion = `<g>
    <rect x="19" y="19" width="218" height="474" fill="#a4251e"/>
    <circle cx="128" cy="224" r="112" fill="#d59a3b" opacity=".25"/>
    ${Array.from({length: 14}, (_, i) => `<circle cx="${128 + Math.cos(i * Math.PI * 2 / 14) * 98}" cy="${224 + Math.sin(i * Math.PI * 2 / 14) * 98}" r="22" fill="${i % 3 === 0 ? '#9c1d19' : i % 3 === 1 ? '#e2b154' : '#f3d489'}" stroke="#6e1613" stroke-width="4"/>`).join('')}
    <circle cx="128" cy="224" r="78" fill="#b8261f" stroke="#f1c96f" stroke-width="7"/>
    <path d="M94 222C94 186 112 170 128 170C144 170 162 186 162 222C152 202 140 194 128 194C116 194 104 202 94 222Z" fill="#f1c96f"/>
    <circle cx="128" cy="164" r="22" fill="#efc66b" stroke="#7e4f15" stroke-width="5"/>
    <circle cx="128" cy="172" r="10" fill="#f8f1dd"/>
    <ellipse cx="100" cy="224" rx="21" ry="23" fill="#fff5df" stroke="#6e1613" stroke-width="4"/>
    <ellipse cx="156" cy="224" rx="21" ry="23" fill="#fff5df" stroke="#6e1613" stroke-width="4"/>
    <circle cx="102" cy="226" r="11" fill="#1a1311"/><circle cx="154" cy="226" r="11" fill="#1a1311"/>
    <circle cx="106" cy="221" r="3" fill="#fff"/><circle cx="158" cy="221" r="3" fill="#fff"/>
    <ellipse cx="128" cy="250" rx="23" ry="15" fill="#e0ae4e" stroke="#702015" stroke-width="4"/>
    <path d="M90 270C108 294 148 294 166 270C156 306 100 306 90 270Z" fill="#6f1714" stroke="#f1c96f" stroke-width="4"/>
    <path d="M104 286H152" stroke="#f8f1dd" stroke-width="7" stroke-dasharray="8 6"/>
    <path d="M88 182C68 162 48 164 38 182C58 186 70 198 78 214Z" fill="#b8261f" stroke="#f1c96f" stroke-width="4"/>
    <path d="M168 182C188 162 208 164 218 182C198 186 186 198 178 214Z" fill="#b8261f" stroke="#f1c96f" stroke-width="4"/>
    <text x="36" y="466" font-family="${FONT}" font-size="38" font-weight="700" fill="#ffe4a0" writing-mode="tb">瑞狮</text>
    <circle cx="206" cy="84" r="15" fill="#e2b154"/><text x="206" y="94" text-anchor="middle" font-family="${FONT}" font-size="24" font-weight="700" fill="#7c1515">春</text>
  </g>`;
  const peony = `<g>
    <rect x="19" y="19" width="218" height="474" fill="#1c4c46"/>
    <path d="M58 430C78 366 170 356 198 430L188 456H68Z" fill="#d9a94a" stroke="#6f4b1f" stroke-width="5"/>
    <path d="M84 374C70 336 88 306 126 294M130 394C142 350 172 330 190 308M122 350C102 318 76 300 64 262" fill="none" stroke="#3c7b52" stroke-width="8" stroke-linecap="round"/>
    <g fill="#3f8058" stroke="#173f2c" stroke-width="4">
      <ellipse cx="76" cy="330" rx="34" ry="15" transform="rotate(-32 76 330)"/>
      <ellipse cx="168" cy="342" rx="34" ry="15" transform="rotate(26 168 342)"/>
      <ellipse cx="106" cy="292" rx="30" ry="13" transform="rotate(-58 106 292)"/>
      <ellipse cx="164" cy="282" rx="30" ry="13" transform="rotate(52 164 282)"/>
    </g>
    <g stroke="#7e1819" stroke-width="4">
      <ellipse cx="128" cy="220" rx="38" ry="58" fill="#f3a6b8"/>
      <ellipse cx="92" cy="236" rx="36" ry="52" transform="rotate(-36 92 236)" fill="#ee7d9b"/>
      <ellipse cx="164" cy="236" rx="36" ry="52" transform="rotate(36 164 236)" fill="#ee7d9b"/>
      <ellipse cx="102" cy="272" rx="34" ry="44" transform="rotate(-70 102 272)" fill="#f6c1cd"/>
      <ellipse cx="154" cy="272" rx="34" ry="44" transform="rotate(70 154 272)" fill="#f6c1cd"/>
      <ellipse cx="128" cy="252" rx="34" ry="40" fill="#d93b5f"/>
      <ellipse cx="128" cy="248" rx="18" ry="22" fill="#ffd77e"/>
    </g>
    <circle cx="128" cy="250" r="10" fill="#b8862e"/>
    <g fill="#ffe6a0"><circle cx="128" cy="94" r="5"/><circle cx="90" cy="106" r="4"/><circle cx="166" cy="106" r="4"/></g>
    <path d="M52 118C72 92 92 92 104 110C90 112 78 124 74 140Z" fill="#b8261f" stroke="#f1c96f" stroke-width="3"/>
    <path d="M204 118C184 92 164 92 152 110C166 112 178 124 182 140Z" fill="#b8261f" stroke="#f1c96f" stroke-width="3"/>
    <text x="36" y="466" font-family="${FONT}" font-size="38" font-weight="700" fill="#ffe4a0" writing-mode="tb">牡丹</text>
    <circle cx="206" cy="84" r="15" fill="#e2b154"/><text x="206" y="94" text-anchor="middle" font-family="${FONT}" font-size="24" font-weight="700" fill="#7c1515">春</text>
  </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512"><defs>${panelDefs}</defs>
    <g transform="translate(0 0)">${frame}${doorGod}</g>
    <g transform="translate(256 0)">${frame}${koi}</g>
    <g transform="translate(512 0)">${frame}${lion}</g>
    <g transform="translate(768 0)">${frame}${peony}</g>
  </svg>`;
}

function riddlesSvg() {
  const CW = 256, CH = 1024 / 3;
  const cell = (i) => ({ x: (i % 4) * CW, y: Math.floor(i / 4) * CH, w: CW, h: CH });
  let body = '';
  RIDDLES.forEach((riddle, i) => {
    const c = cell(i);
    const maxLen = Math.max(...riddle.q.map(line => [...line].length));
    const size = Math.min(38, Math.floor(212 / maxLen));
    const gap = Math.min(60, (c.h - 128) / Math.max(1, riddle.q.length - 1));
    const startY = c.y + 96 + (c.h - 142 - (riddle.q.length - 1) * gap) / 2;
    body += `<g>
      <rect x="${c.x + 2}" y="${c.y + 2}" width="${c.w - 4}" height="${c.h - 4}" fill="url(#redGrad)"/>
      <rect x="${c.x + 2}" y="${c.y + 2}" width="${c.w - 4}" height="${c.h - 4}" fill="url(#silk)"/>
      <rect x="${c.x + 8}" y="${c.y + 8}" width="${c.w - 16}" height="${c.h - 16}" fill="none" stroke="url(#goldGrad)" stroke-width="4"/>
      <text x="${c.x + CW / 2}" y="${c.y + 46}" text-anchor="middle" font-family="${FONT}" font-size="34" font-weight="700" fill="#ffe39a" stroke="#551010" stroke-width="2">灯 谜</text>
      <path d="M${c.x + 52} ${c.y + 64}H${c.x + CW - 52}" stroke="#efc76b" stroke-width="2"/>
      ${riddle.q.map((line, j) => `<text x="${c.x + CW / 2}" y="${startY + j * gap}" text-anchor="middle" font-family="${FONT}" font-size="${size}" font-weight="600" fill="#fff2cc">${esc(line)}</text>`).join('')}
      <text x="${c.x + CW / 2}" y="${c.y + c.h - 24}" text-anchor="middle" font-family="${FONT}" font-size="20" fill="#f5d27c">点一下看谜底</text>
    </g>`;
    const a = cell(RIDDLES.length + i);
    const answerSize = Math.min(76, Math.floor(196 / Math.max(1, [...riddle.a].length)));
    body += `<g>
      <rect x="${a.x + 2}" y="${a.y + 2}" width="${a.w - 4}" height="${a.h - 4}" fill="#f4d17f"/>
      <rect x="${a.x + 2}" y="${a.y + 2}" width="${a.w - 4}" height="${a.h - 4}" fill="url(#silk)" opacity=".5"/>
      <rect x="${a.x + 8}" y="${a.y + 8}" width="${a.w - 16}" height="${a.h - 16}" fill="none" stroke="#9e1b18" stroke-width="5"/>
      <rect x="${a.x + 16}" y="${a.y + 16}" width="${a.w - 32}" height="${a.h - 32}" fill="none" stroke="#b47a24" stroke-width="1.5" stroke-dasharray="5 5"/>
      <text x="${a.x + CW / 2}" y="${a.y + 94}" text-anchor="middle" font-family="${FONT}" font-size="32" font-weight="700" fill="#8c1716">谜 底</text>
      <path d="M${a.x + 58} ${a.y + 118}H${a.x + CW - 58}" stroke="#a52a1c" stroke-width="2"/>
      <circle cx="${a.x + CW / 2}" cy="${a.y + c.h / 2 + 18}" r="88" fill="#a51c19" opacity=".92"/>
      <circle cx="${a.x + CW / 2}" cy="${a.y + c.h / 2 + 18}" r="78" fill="none" stroke="#f7d57e" stroke-width="4"/>
      <text x="${a.x + CW / 2}" y="${a.y + c.h / 2 + 36}" text-anchor="middle" font-family="${FONT}" font-size="${answerSize}" font-weight="700" fill="#ffe7a3">${esc(riddle.a)}</text>
      <text x="${a.x + CW / 2}" y="${a.y + c.h - 24}" text-anchor="middle" font-family="${FONT}" font-size="20" fill="#8c1716">再点一下翻回去</text>
    </g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><defs>${panelDefs}</defs>${body}</svg>`;
}

function signsExtraSvg() {
  const signs = ['糖画', '炒货', '灯谜', '祈福'];
  let body = '';
  signs.forEach((text, i) => {
    const y = i * 128, bg = i % 2 ? 'url(#jadeGrad)' : 'url(#redGrad)';
    body += `<g transform="translate(0 ${y})">
      <rect width="512" height="128" fill="${bg}"/><rect width="512" height="128" fill="url(#silk)"/>
      <rect x="5" y="5" width="502" height="118" fill="none" stroke="url(#goldGrad)" stroke-width="6"/>
      <rect x="15" y="15" width="482" height="98" fill="none" stroke="#f7d986" stroke-width="1.4" stroke-opacity=".7"/>
      ${cornerMark(19, 19, .72)}${cornerMark(493, 19, .72)}${cornerMark(19, 109, .72)}${cornerMark(493, 109, .72)}
      ${horizontal(text, 256, 68, 78, '#ffe6a0', '#2c1710', 24)}
    </g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><defs>${panelDefs}</defs>${body}</svg>`;
}

function shadowWheelSvg() {
  const horse = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${c}">
    <ellipse cx="0" cy="0" rx="44" ry="20"/>
    <path d="M30 -8C46 -36 62 -44 78 -46C66 -28 62 -14 54 -2Z"/>
    <path d="M56 -34C70 -48 82 -48 88 -54C82 -40 72 -34 64 -26Z"/>
    <path d="M-22 12L-46 52M-4 14L-8 56M24 12L42 54M40 6L62 44" stroke="${c}" stroke-width="8" stroke-linecap="round"/>
    <path d="M-44 -4C-68 -10 -78 -28 -64 -40C-56 -24 -44 -22 -34 -18Z"/>
    <path d="M42 -22C48 -24 54 -26 58 -32" stroke="${c}" stroke-width="5" fill="none" stroke-linecap="round"/>
  </g>`;
  let horses = '';
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) horses += horse(92 + c * 170 + (r % 2) * 40, 94 + r * 168, .82, '#8f1b16');
  let clouds = '';
  for (let i = 0; i < 12; i++) { const x = (i % 4) * 136 + (i % 2) * 50, y = 44 + Math.floor(i / 4) * 160; clouds += `<path d="M${x} ${y}C${x + 18} ${y - 18} ${x + 38} ${y - 8} ${x + 44} ${y + 8}C${x + 64} ${y + 2} ${x + 74} ${y + 20} ${x + 58} ${y + 30}H${x - 12}C${x - 28} ${y + 22} ${x - 20} ${y + 4} ${x} ${y}Z" fill="none" stroke="#c7432b" stroke-width="5" opacity=".65"/>`; }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    <defs><linearGradient id="p" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff0b5"/><stop offset="55%" stop-color="#ffd277"/><stop offset="100%" stop-color="#e9a345"/></linearGradient></defs>
    <rect width="512" height="512" fill="url(#p)"/>
    <g opacity=".75">${clouds}</g>${horses}
    <rect x="8" y="8" width="496" height="496" fill="none" stroke="#a52a1c" stroke-width="10"/>
    <rect x="24" y="24" width="464" height="464" fill="none" stroke="#c7432b" stroke-width="3" stroke-dasharray="8 8"/>
  </svg>`;
}

async function toImage(svg, width, height, format = 'png') {
  const pipeline = sharp(Buffer.from(svg)).resize(width, height);
  return format === 'webp' ? pipeline.webp({ quality: 88, effort: 6 }).toBuffer() : pipeline.png().toBuffer();
}

// ---------- 3. glTF 文档、贴图与材质 ----------
const doc = new Document();
const buffer = doc.createBuffer();
const root = doc.getRoot();
const scene = doc.createScene('NewyearCity');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
doc.createExtension(EXTTextureWebP).setRequired(true);
const emissiveExt = doc.createExtension(KHRMaterialsEmissiveStrength);

async function texture(name, svg, w, h, format = 'webp') {
  return doc.createTexture(name).setImage(await toImage(svg, w, h, format)).setMimeType(format === 'webp' ? 'image/webp' : 'image/png');
}
const tex = {
  wood: await texture('newyear_wood', woodSvg(), 256, 256, 'webp'),
  roof: await texture('newyear_roof_tiles', roofSvg(), 256, 256, 'webp'),
  snow: await texture('newyear_snow', snowSvg(), 128, 128, 'webp'),
  stone: await texture('newyear_stone', stoneSvg(), 256, 256, 'webp'),
  brocade: await texture('newyear_brocade', brocadeSvg(), 512, 512, 'webp'),
  lanternRed: await texture('newyear_lantern_red', lanternPaperSvg(false), 512, 512, 'webp'),
  lanternGold: await texture('newyear_lantern_gold', lanternPaperSvg(true), 512, 512, 'webp'),
  couplets: await texture('newyear_couplet_atlas', coupletAtlas(), 1024, 1024, 'png'),
  plaques: await texture('newyear_plaque_atlas', plaqueAtlas(), 1024, 1024, 'png'),
  signs: await texture('newyear_stall_sign_atlas', signAtlas(), 512, 512, 'png'),
  fu: await texture('newyear_fu', fuSvg(), 256, 256, 'png'),
  windowCut: await texture('newyear_window_cut', windowCutSvg(), 256, 256, 'png'),
  paintings: await texture('newyear_paintings', paintingsSvg(), 1024, 512, 'png'),
  riddles: await texture('newyear_riddles', riddlesSvg(), 1024, 1024, 'png'),
  signsExtra: await texture('newyear_signs_extra', signsExtraSvg(), 512, 512, 'png'),
  shadowWheel: await texture('newyear_shadow_wheel', shadowWheelSvg(), 512, 512, 'webp'),
};

const mats = {};
function makeMat(key, name, { base, rough = .7, metal = 0, emissive, strength = 1, map, emissiveMap, alpha = false, doubleSided = true, alphaMode, alphaCutoff } = {}) {
  const m = doc.createMaterial(name);
  if (base) m.setBaseColorFactor([...base, 1]);
  else m.setBaseColorFactor([1, 1, 1, 1]);
  m.setRoughnessFactor(rough);
  m.setMetallicFactor(metal);
  if (map) m.setBaseColorTexture(map);
  if (emissive) {
    m.setEmissiveFactor(emissive);
    if (emissiveMap) m.setEmissiveTexture(emissiveMap);
    if (strength !== 1) m.setExtension('KHR_materials_emissive_strength', emissiveExt.createEmissiveStrength().setEmissiveStrength(strength));
  }
  m.setDoubleSided(doubleSided);
  if (alpha) m.setAlphaMode('BLEND');
  if (alphaMode) m.setAlphaMode(alphaMode);
  if (alphaCutoff !== undefined) m.setAlphaCutoff(alphaCutoff);
  mats[key] = m;
  return m;
}
makeMat('lacquer', 'NewyearLacquerRed', { base: col(0x7e1815), rough: .48, metal: .08 });
makeMat('red', 'NewyearCrimson', { base: col(0xb72821), rough: .55, metal: .04 });
makeMat('deepRed', 'NewyearDeepRed', { base: col(0x4e0b0d), rough: .62, metal: .04 });
makeMat('gold', 'NewyearGold', { base: col(0xe2b154), rough: .28, metal: .82, emissive: col(0x3a2208) });
makeMat('paleGold', 'NewyearPaleGold', { base: col(0xf6dc9b), rough: .26, metal: .7, emissive: col(0x31220b) });
makeMat('wood', 'NewyearWood', { base: [1, 1, 1], rough: .82, metal: 0, map: tex.wood });
makeMat('darkWood', 'NewyearDarkWood', { base: col(0x3a251a), rough: .88, metal: 0 });
makeMat('teal', 'NewyearPaintedTeal', { base: col(0x1d5050), rough: .52, metal: .12 });
makeMat('blue', 'NewyearPaintedBlue', { base: col(0x1c3458), rough: .5, metal: .12 });
makeMat('roof', 'NewyearGlazedRoof', { base: [1, 1, 1], rough: .34, metal: .18, map: tex.roof });
makeMat('roofDark', 'NewyearRoofRidge', { base: col(0x14343a), rough: .36, metal: .2 });
makeMat('snow', 'NewyearSnow', { base: [1, 1, 1], rough: .9, metal: 0, map: tex.snow });
makeMat('ice', 'NewyearIcicle', { base: col(0xcfe5f5), rough: .16, metal: .06, emissive: col(0x0d1d2a) });
makeMat('stone', 'NewyearStone', { base: [1, 1, 1], rough: .92, metal: 0, map: tex.stone });
makeMat('stoneDark', 'NewyearStoneDark', { base: col(0x64625b), rough: .94 });
makeMat('brocade', 'NewyearBrocade', { base: [1, 1, 1], rough: .62, metal: .1, map: tex.brocade });
makeMat('paperRed', 'NewyearLanternRed', { base: [1, 1, 1], rough: .52, metal: 0, map: tex.lanternRed, emissive: [1, .82, .7], emissiveMap: tex.lanternRed, strength: 1.25 });
makeMat('paperGold', 'NewyearLanternGold', { base: [1, 1, 1], rough: .5, metal: 0, map: tex.lanternGold, emissive: [1, .86, .62], emissiveMap: tex.lanternGold, strength: 1.35 });
makeMat('tassel', 'NewyearTassel', { base: col(0xc3261d), rough: .78, metal: 0 });
makeMat('cord', 'NewyearCord', { base: col(0x4b2b1c), rough: .82, metal: 0 });
makeMat('callA', 'NewyearCalligraphyCouplets', { base: [1, 1, 1], rough: .78, metal: 0, map: tex.couplets, emissive: [.1, .065, .02] });
makeMat('callB', 'NewyearCalligraphyPlaques', { base: [1, 1, 1], rough: .76, metal: 0, map: tex.plaques, emissive: [.1, .07, .025] });
makeMat('signs', 'NewyearStallSigns', { base: [1, 1, 1], rough: .72, metal: 0, map: tex.signs, emissive: [.08, .055, .02] });
makeMat('fu', 'NewyearFu', { base: [1, 1, 1], rough: .74, metal: 0, map: tex.fu, emissive: [.08, .03, .01] });
makeMat('windowCut', 'NewyearWindowCut', { base: [1, 1, 1], rough: .82, metal: 0, map: tex.windowCut, emissive: [.16, .035, .03], alphaMode: 'MASK', alphaCutoff: .42 });
makeMat('paintings', 'NewyearPaintings', { base: [1, 1, 1], rough: .76, metal: 0, map: tex.paintings, emissive: [.1, .065, .03] });
makeMat('riddles', 'NewyearRiddles', { base: [1, 1, 1], rough: .8, metal: 0, map: tex.riddles, emissive: [.1, .075, .04] });
makeMat('signsExtra', 'NewyearMoreSigns', { base: [1, 1, 1], rough: .72, metal: 0, map: tex.signsExtra, emissive: [.08, .055, .02] });
makeMat('shadowWheel', 'NewyearShadowWheel', { base: [1, 1, 1], rough: .55, metal: 0, map: tex.shadowWheel, emissive: [.95, .7, .4], emissiveMap: tex.shadowWheel, strength: 1.35 });
makeMat('black', 'NewyearCoal', { base: col(0x171210), rough: .62, metal: .05 });
makeMat('white', 'NewyearCream', { base: col(0xf3e7cf), rough: .68, metal: 0 });
makeMat('carrot', 'NewyearCarrot', { base: col(0xe56e22), rough: .56, metal: 0 });
makeMat('green', 'NewyearJadeGreen', { base: col(0x376f49), rough: .68, metal: 0 });
makeMat('bamboo', 'NewyearBamboo', { base: col(0xa98a4e), rough: .68, metal: 0 });
makeMat('tanghulu', 'NewyearCandiedHaw', { base: col(0xb31412), rough: .14, metal: .04, emissive: col(0x3a0604) });
makeMat('fruit', 'NewyearTangerine', { base: col(0xed7a1b), rough: .62, metal: 0 });
makeMat('pink', 'NewyearPlumPink', { base: col(0xec8a98), rough: .74, metal: 0, emissive: col(0x4a161d) });
makeMat('palePink', 'NewyearPlumPale', { base: col(0xffd7cf), rough: .76, metal: 0, emissive: col(0x3a2420) });
makeMat('dark', 'NewyearDarkIron', { base: col(0x211b18), rough: .48, metal: .45 });
makeMat('tea', 'NewyearTeaJar', { base: col(0x6a4530), rough: .32, metal: .12 });
makeMat('ceramic', 'NewyearCeramic', { base: col(0xd8e4e0), rough: .25, metal: .04 });

function uvRect(x, y, w, h, atlas = 1024) {
  return [x / atlas, y / atlas, (x + w) / atlas, (y + h) / atlas];
}

// 写字板：木框 + 金边 + 两面贴字。
function callBoard(w, h, rect, thick = .07, frameMat = 'deepRed', callMat = 'callB', doubleSidedText = true) {
  const parts = [];
  parts.push([frameMat, rbox(w + .13, h + .13, thick, .035)]);
  const fw = .028;
  for (const sx of [-1, 1]) parts.push(['gold', xform(box(fw, h + .15, thick + .025), { pos: [sx * (w / 2 + .06), 0, 0] })]);
  for (const sy of [-1, 1]) parts.push(['gold', xform(box(w + .15, fw, thick + .025), { pos: [0, sy * (h / 2 + .06), 0] })]);
  parts.push([callMat, xform(planeXY(w, h, rect), { pos: [0, 0, thick / 2 + .008] })]);
  if (doubleSidedText)
    parts.push([callMat, xform(planeXY(w, h, rect), { pos: [0, 0, -thick / 2 - .008], rot: [0, Math.PI, 0] })]);
  return parts;
}

class Pack {
  constructor(name) { this.name = name; this.parts = new Map(); }
  add(mat, geom) {
    const list = this.parts.get(mat);
    if (list) list.push(geom); else this.parts.set(mat, [geom]);
  }
  addAt(mat, geom, pos, yaw = 0, scale = 1, rot = null) {
    this.add(mat, xform(geom, { pos, rot: rot ?? [0, yaw, 0], scale }));
  }
  addParts(parts, pos, yaw = 0, scale = 1, rot = null) {
    for (const [mat, geom] of parts) this.addAt(mat, geom, pos, yaw, scale, rot);
  }
  addTransformed(parts, { pos = [0, 0, 0], rot = [0, 0, 0], scale = 1 } = {}) {
    for (const [mat, geom] of parts) this.add(mat, xform(geom, { pos, rot, scale }));
  }
  toNode(docInstance, sceneInstance, bufferInstance, name = this.name, position = null, rotationY = 0) {
    const node = docInstance.createNode(name);
    if (position) node.setTranslation(position);
    if (rotationY) node.setRotation([0, Math.sin(rotationY / 2), 0, Math.cos(rotationY / 2)]);
    const mesh = docInstance.createMesh(name + '_mesh');
    const toAccessor = (type, array) => docInstance.createAccessor().setType(type).setArray(array).setBuffer(bufferInstance);
    for (const [mat, geoms] of this.parts) {
      const merged = merge(...geoms);
      const prim = docInstance.createPrimitive()
        .setAttribute('POSITION', toAccessor('VEC3', new Float32Array(merged.pos)))
        .setAttribute('NORMAL', toAccessor('VEC3', new Float32Array(merged.norm)))
        .setAttribute('TEXCOORD_0', toAccessor('VEC2', new Float32Array(merged.uv)))
        .setIndices(toAccessor('SCALAR', new Uint32Array(merged.idx)))
        .setMaterial(mats[mat]);
      mesh.addPrimitive(prim);
    }
    node.setMesh(mesh);
    sceneInstance.addChild(node);
    return node;
  }
}

// ---------- 4. 花灯与挂饰 ----------
/** 返回以顶部挂点为原点的元宵花灯部件。 */
function lanternParts(style = 'round', size = 1, paper = style === 'lotus' ? 'paperGold' : 'paperRed') {
  const parts = [];
  const ring = (R, r, seg = 7) => torus(R, r, seg, 3);
  const cord = .15;
  parts.push(['cord', xform(cyl(.013, .013, cord, 4), { pos: [0, -cord / 2, 0] })]);
  parts.push(['gold', xform(ring(.04, .012, 6), { pos: [0, -cord + .01, 0], rot: [Math.PI / 2, 0, 0] })]);
  parts.push(['gold', xform(lathe([[.12, -.05], [.165, -.025], [.12, 0]], 6), { pos: [0, -cord, 0] })]);
  const cy = -cord - .025;
  if (style === 'palace') {
    parts.push([paper, xform(lathe([[.16, -.5], [.28, -.4], [.31, -.25], [.24, -.08], [.19, 0]], 8), { pos: [0, cy, 0] })]);
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6;
      parts.push(['gold', xform(box(.024, .44, .026), { pos: [Math.cos(a) * .28, cy - .26, Math.sin(a) * .28], rot: [0, -a, 0] })]);
    }
    parts.push(['gold', xform(ring(.275, .018), { pos: [0, cy - .12, 0] })]);
    parts.push(['gold', xform(ring(.30, .018), { pos: [0, cy - .4, 0] })]);
    parts.push(['gold', xform(lathe([[.12, -.05], [.16, -.025], [.12, 0]], 6), { pos: [0, cy - .5, 0], rot: [Math.PI, 0, 0] })]);
  } else if (style === 'lotus') {
    parts.push([paper, xform(ellipsoid(.19, .22, .19, 8, 5), { pos: [0, cy - .26, 0] })]);
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6;
      parts.push(['paperGold', xform(ellipsoid(.09, .2, .045, 4, 3), { pos: [Math.cos(a) * .2, cy - .25, Math.sin(a) * .2], rot: [0, -a, .42] })]);
    }
    parts.push(['gold', xform(lathe([[.1, -.04], [.15, -.015], [.1, 0]], 6), { pos: [0, cy - .48, 0], rot: [Math.PI, 0, 0] })]);
  } else if (style === 'fish') {
    parts.push([paper, xform(ellipsoid(.36, .21, .15, 8, 5), { pos: [0, cy - .28, 0] })]);
    parts.push([paper, xform(ellipsoid(.16, .16, .045, 4, 3), { pos: [-.38, cy - .26, .08], rot: [0, .5, .45] })]);
    parts.push([paper, xform(ellipsoid(.16, .16, .045, 4, 3), { pos: [-.38, cy - .26, -.08], rot: [0, -.5, -.45] })]);
    for (const s of [-1, 1]) {
      parts.push(['gold', xform(ellipsoid(.13, .08, .035, 4, 3), { pos: [-.2, cy - .43, s * .11], rot: [s * .6, 0, .5] })]);
      parts.push(['black', xform(sphere(.035, 4, 3), { pos: [.22, cy - .3, s * .132] })]);
      parts.push(['gold', xform(ring(.05, .012, 5), { pos: [.225, cy - .3, s * .138], rot: [Math.PI / 2, 0, 0] })]);
    }
    parts.push(['gold', xform(ring(.145, .016, 8), { pos: [0, cy - .28, 0], rot: [0, Math.PI / 2, 0] })]);
  } else {
    parts.push([paper, xform(ellipsoid(.28, .27, .28, 8, 5), { pos: [0, cy - .27, 0] })]);
    parts.push(['gold', xform(ring(.15, .022, 8), { pos: [0, cy - .02, 0], rot: [Math.PI / 2, 0, 0] })]);
    parts.push(['gold', xform(ring(.15, .022, 8), { pos: [0, cy - .52, 0], rot: [Math.PI / 2, 0, 0] })]);
    parts.push(['gold', xform(ring(.283, .014, 8), { pos: [0, cy - .27, 0], rot: [0, 0, Math.PI / 2] })]);
  }
  const bottomY = style === 'fish' ? cy - .45 : style === 'lotus' ? cy - .51 : cy - .55;
  parts.push(['gold', xform(sphere(.045, 5, 3), { pos: [0, bottomY - .04, 0] })]);
  parts.push(['cord', xform(cyl(.018, .018, .1, 4), { pos: [0, bottomY - .065, 0] })]);
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3;
    parts.push(['tassel', xform(cone(.036, .34, 4), { pos: [Math.cos(a) * .032, bottomY - .27, Math.sin(a) * .032], rot: [Math.sin(a) * .08, 0, -Math.cos(a) * .08] })]);
  }
  parts.push(['gold', xform(ring(.065, .016, 6), { pos: [0, bottomY - .14, 0], rot: [Math.PI / 2, 0, 0] })]);
  return parts.map(([mat, geom]) => [mat, size === 1 ? geom : xform(geom, { scale: size })]);
}

function garlandPack(length, seed) {
  const random = rng(seed), pack = new Pack('garland');
  const L = length, half = L / 2;
  const ropeY = x => -.78 * (1 - (x / half) ** 2);
  const pts = [];
  for (let i = 0; i <= 24; i++) { const x = -half + L * i / 24; pts.push([x, ropeY(x), 0]); }
  pack.add('cord', tube(pts, .035, { sides: 6, segments: 30, caps: true }));
  const styles = ['palace', 'lotus', 'round', 'lotus', 'palace'];
  const xs = [-.82, -.42, 0, .42, .82];
  xs.forEach((f, i) => {
    const x = f * half, y = ropeY(x) - .02;
    const style = styles[i % styles.length];
    const size = .78 + random() * .2;
    pack.addParts(lanternParts(style, size, style === 'lotus' || i % 4 === 2 ? 'paperGold' : 'paperRed'), [x, y, 0], 0, 1);
    pack.add('gold', xform(sphere(.055, 8, 6), { pos: [x, ropeY(x), 0] }));
    if (i % 2 === 1) pack.add('paperRed', xform(ribbon([[x - .03, ropeY(x) - .02, 0], [x - .08, ropeY(x) - .35, .03], [x - .05, ropeY(x) - .64, -.02]], .12, [1, 0, 0])));
  });
  return pack;
}

// 石基红漆灯柱，顶高 5.12 米，端点接花灯绳。
function lanternPostParts() {
  const parts = [];
  parts.push(['stoneDark', xform(lathe([[.44, 0], [.44, .12], [.36, .22], [.27, .26]], 8))]);
  parts.push(['stone', xform(lathe([[.3, .26], [.24, .42], [.18, .5]], 8))]);
  parts.push(['snow', xform(snowMound(.42, .09, .42, 21, 9, 3), { pos: [0, .26, .08] })]);
  parts.push(['lacquer', xform(cyl(.115, .15, 4.44, 8), { pos: [0, 2.72, 0] })]);
  for (const y of [.72, 2.55, 4.62]) parts.push(['gold', xform(lathe([[.162, -.05], [.185, 0], [.162, .05]], 8), { pos: [0, y, 0] })]);
  parts.push(['lacquer', xform(lathe([[.12, 0], [.25, .14], [.2, .2], [.1, .26]], 8), { pos: [0, 4.86, 0] })]);
  parts.push(['roofDark', xform(fromThree(new THREE.ConeGeometry(.3, .28, 4)), { pos: [0, 5.13, 0], rot: [0, Math.PI / 4, 0] })]);
  parts.push(['snow', xform(fromThree(new THREE.ConeGeometry(.24, .25, 4)), { pos: [0, 5.16, 0], rot: [0, Math.PI / 4, 0] })]);
  parts.push(['gold', xform(sphere(.08, 7, 4), { pos: [0, 5.34, 0] })]);
  parts.push(['gold', xform(torus(.34, .025, 8, 3), { pos: [0, 4.95, 0], rot: [Math.PI / 2, 0, 0] })]);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    parts.push(['tassel', xform(cone(.035, .32, 4), { pos: [Math.cos(a) * .26, 4.78, Math.sin(a) * .26], rot: [0, 0, 0] })]);
  }
  return parts;
}

function mergePack(dst, src, { pos = [0, 0, 0], rot = [0, 0, 0], scale = 1 } = {}) {
  for (const [mat, geoms] of src.parts) for (const g of geoms) dst.add(mat, xform(g, { pos, rot, scale }));
}

// ---------- 5. 牌楼 ----------
function paifangPack(plaqueIndex) {
  const p = new Pack('paifang');
  const innerX = 2.55, outerX = 5.05;
  // 基础石墩与抱鼓石
  for (const x of [-innerX, innerX, -outerX, outerX]) {
    const inner = Math.abs(x) < 3;
    p.add('stone', xform(lathe([[.52, 0], [.52, .18], [.42, .34], [.3, .5], [.26, .72]], 12), { pos: [x, 0, 0] }));
    p.add('stoneDark', xform(lathe([[.44, .72], [.36, .82], [.3, .9]], 12), { pos: [x, 0, 0] }));
    p.add('snow', xform(snowMound(.4, .09, .3, 11 + Math.round(x * 10), 10, 4), { pos: [x, .58, .34] }));
    if (!inner) {
      for (const s of [-1, 1]) {
        p.add('stone', xform(ellipsoid(.28, .32, .2, 12, 8), { pos: [x + s * .42, .42, 0] }));
        p.add('gold', xform(torus(.29, .022, 16, 5), { pos: [x + s * .42, .42, 0], rot: [0, 0, Math.PI / 2], scale: [1, 1, .72] }));
      }
    }
  }
  // 红漆立柱与鎏金箍
  for (const x of [-innerX, innerX]) {
    p.add('lacquer', xform(cyl(.2, .25, 7.15, 14), { pos: [x, 3.575, 0] }));
    for (const y of [.95, 4.2, 5.2, 6.05]) p.add('gold', xform(lathe([[.25, -.055], [.28, -.035], [.28, .035], [.25, .055]], 14), { pos: [x, y, 0] }));
  }
  for (const x of [-outerX, outerX]) {
    p.add('lacquer', xform(cyl(.16, .21, 5.12, 12), { pos: [x, 2.56, 0] }));
    for (const y of [.9, 2.5, 4.05, 4.72]) p.add('gold', xform(lathe([[.2, -.05], [.23, -.03], [.23, .03], [.2, .05]], 12), { pos: [x, y, 0] }));
  }
  // 额枋、雀替与彩画
  p.add('teal', xform(rbox(5.9, .34, .4, .05), { pos: [0, 6.34, 0] }));
  for (const s of [-1, 1]) p.add('gold', xform(box(.1, .38, .43), { pos: [s * 2.92, 6.34, 0] }));
  p.add('lacquer', xform(rbox(5.25, .2, .3, .04), { pos: [0, 5.46, 0] }));
  p.add('gold', xform(box(5.3, .045, .33), { pos: [0, 5.58, 0] }));
  for (const s of [-1, 1]) {
    const cx = s * 3.82;
    p.add('teal', xform(rbox(2.7, .3, .34, .045), { pos: [cx, 4.78, 0] }));
    p.add('lacquer', xform(rbox(2.45, .18, .26, .035), { pos: [cx, 4.28, 0] }));
    p.add('gold', xform(box(2.5, .04, .28), { pos: [cx, 4.38, 0] }));
    for (const dx of [-.82, .82]) p.add('gold', xform(box(.22, .26, .38), { pos: [cx + dx, 4.78, 0] }));
    // 雀替：柱侧斜撑与卷云金饰
    for (const dx of [-1.05, 1.05]) {
      p.add('gold', xform(ellipsoid(.4, .12, .12, 10, 6), { pos: [cx + dx, 4.55, 0] }));
      p.add('teal', xform(box(.5, .12, .22), { pos: [cx + dx * .86, 4.48, 0] }));
    }
  }
  for (const s of [-1, 1]) {
    for (const dx of [-1.7, -.56, .56, 1.7]) {
      p.add('gold', xform(ellipsoid(.36, .11, .14, 10, 6), { pos: [dx, 6.07, 0] }));
      p.add('teal', xform(box(.42, .12, .22), { pos: [dx, 6.01, 0] }));
    }
  }
  // 斗拱
  const bracket = (x, y) => {
    const parts = [];
    parts.push(['teal', box(.28, .14, .44)]);
    parts.push(['gold', xform(box(.46, .12, .62), { pos: [0, .14, 0] })]);
    parts.push(['lacquer', xform(box(.26, .14, .48), { pos: [0, .27, 0] })]);
    parts.push(['paleGold', xform(box(.14, .12, .76), { pos: [0, .2, 0] })]);
    for (const [mat, g] of parts) p.add(mat, xform(g, { pos: [x, y, 0] }));
  };
  for (const x of [-2.0, -1.0, 0, 1.0, 2.0]) bracket(x, 6.51);
  for (const cx of [-3.82, 3.82]) for (const dx of [-.65, 0, .65]) bracket(cx + dx, 4.93);
  // 屋面与积雪
  const roofSpecs = [
    { x: 0, W: 6.75, D: 2.95, H: 1.16, base: 6.9, ridge: .42, curl: .34, seed: 31 },
    { x: -3.82, W: 3.2, D: 2.35, H: .8, base: 5.18, ridge: .3, curl: .25, seed: 32 },
    { x: 3.82, W: 3.2, D: 2.35, H: .8, base: 5.18, ridge: .3, curl: .25, seed: 33 },
  ];
  for (const r of roofSpecs) {
    const opts = { ridgeRatio: r.ridge, curl: r.curl };
    p.add('roof', xform(hipRoof(r.W, r.D, r.H, opts), { pos: [r.x, r.base, 0] }));
    p.add('gold', xform(tube([[r.x - r.W * r.ridge * .5 - .15, r.base + r.H + .02, 0], [r.x - r.W * r.ridge * .25, r.base + r.H + .13, 0], [r.x, r.base + r.H + .18, 0], [r.x + r.W * r.ridge * .25, r.base + r.H + .13, 0], [r.x + r.W * r.ridge * .5 + .15, r.base + r.H + .02, 0]], [.08, .1, .12, .1, .08], { sides: 8, segments: 12 })));
    p.add('gold', xform(sphere(.18, 12, 8), { pos: [r.x, r.base + r.H + .22, 0] }));
    p.add('gold', xform(cone(.1, .24, 8), { pos: [r.x, r.base + r.H + .42, 0] }));
    p.add('snow', xform(snowRoof(r.W - .14, r.D - .12, r.H * .99, { ...opts, seed: r.seed }), { pos: [r.x, r.base + .07, 0] }));
    p.add('snow', xform(snowMound(.42, .13, .3, r.seed + 3, 10, 4), { pos: [r.x, r.base + r.H + .11, 0] }));
  }
  // 匾额
  const col = plaqueIndex % 2, row = Math.floor(plaqueIndex / 2);
  p.addParts(callBoard(2.8, .7, uvRect(col * 512, 256 + row * 128, 512, 128), .09, 'lacquer', 'callB', true), [0, 5.88, 0], 0, 1);
  // 两侧宫灯与流苏
  for (const s of [-1, 1]) {
    p.addParts(lanternParts('palace', 1.02, 'paperRed'), [s * 3.82, 4.12, 0], 0, 1);
    p.add('gold', xform(tube([[s * 3.82, 4.28, 0], [s * 3.82, 4.24, 0]], .025, { sides: 5, segments: 3 })));
  }
  for (const s of [-1, 1]) {
    p.addParts(lanternParts('round', .82, 'paperGold'), [s * 1.5, 5.26, .24], 0, 1);
  }
  return p;
}

// ---------- 6. 城门对联、灯笼与积雪 ----------
const GATES = [
  { id: 'north', center: [362, 331], n: [0, 0, 1], pair: 0, plaque: 0, yaw: 0 },
  { id: 'south', center: [362, 393], n: [0, 0, -1], pair: 1, plaque: 1, yaw: Math.PI },
  { id: 'east', center: [409, 362], n: [-1, 0, 0], pair: 2, plaque: 2, yaw: -Math.PI / 2 },
  { id: 'west', center: [315, 362], n: [1, 0, 0], pair: 3, plaque: 3, yaw: Math.PI / 2 },
];
const WALL_SEGMENTS = [
  [314, 330, 43, 2], [367, 330, 43, 2], [314, 392, 43, 2], [367, 392, 43, 2],
  [314, 330, 2, 27], [314, 367, 2, 27], [408, 330, 2, 27], [408, 367, 2, 27],
];
const TOWERS = [
  [312, 328, 5, 5, true], [407, 328, 5, 5, true], [312, 391, 5, 5, true], [407, 391, 5, 5, true],
  [352, 328, 5, 6, false], [367, 328, 5, 6, false], [352, 390, 5, 6, false], [367, 390, 5, 6, false],
  [312, 352, 6, 5, false], [312, 367, 6, 5, false], [406, 352, 6, 5, false], [406, 367, 6, 5, false],
];

function addGateDressing(staticPack, gate) {
  const [cx, cz] = gate.center, [nx, , nz] = gate.n;
  const yaw = Math.atan2(nx, nz);
  const right = [nz, 0, -nx];
  const faceAt = (lateral, out, y) => [cx + right[0] * lateral + nx * out, y, cz + right[2] * lateral + nz * out];
  // 上下联贴在门洞两侧塔楼朝城内的墙面；门楼立面只有 10 米宽门洞，贴门洞边会被门侧塔遮住。
  for (const side of [1, -1]) {
    const strip = gate.pair * 2 + (side > 0 ? 0 : 1);
    const rect = uvRect(strip * 128, 0, 128, 1024);
    const parts = callBoard(.62, 3.36, rect, .07, 'deepRed', 'callA', false);
    // 只保留朝城内的正面和木框，背面贴墙不重复贴字。
    staticPack.addParts(parts, faceAt(side * 7.42, 3.04, 3.85), yaw, 1);
    // 额外金色小挂钩与流苏
    staticPack.addAt('gold', sphere(.055, 8, 6), faceAt(side * 7.42, 3.09, 5.59), yaw, 1);
    staticPack.addAt('tassel', xform(tube([[0, 0, 0], [.03, -.18, .02], [-.02, -.38, 0]], [.03, .035, .015], { sides: 5, segments: 5 })), faceAt(side * 7.42, 3.09, 2.12), yaw, 1);
  }
  // 横批
  const pcol = gate.plaque % 2, prow = Math.floor(gate.plaque / 2);
  staticPack.addParts(callBoard(2.95, .74, uvRect(pcol * 512, prow * 128, 512, 128), .08, 'teal', 'callB', false), faceAt(0, 1.62, 5.45), yaw, 1);
  // 门楼内侧大宫灯与锦幡
  for (const side of [-1, 1]) {
    staticPack.addParts(lanternParts('palace', 1.16, 'paperRed'), faceAt(side * 3.9, 1.85, 7.7), yaw, 1);
    const banner = ribbon([[0, 0, 0], [side * .05, -.55, .04], [side * -.03, -1.2, 0], [side * .04, -1.75, .03]], .54, [1, 0, 0]);
    staticPack.addAt('brocade', banner, faceAt(side * 4.78, 1.64, 7.7), yaw, 1);
    staticPack.addAt('gold', xform(box(.62, .06, .06)), faceAt(side * 4.78, 1.64, 7.7), yaw, 1);
    staticPack.addAt('gold', xform(box(.58, .05, .05)), faceAt(side * 4.78, 1.64, 5.95), yaw, 1);
    staticPack.addAt('tassel', xform(cone(.07, .28, 6), { rot: [Math.PI, 0, 0] }), faceAt(side * 4.78, 1.64, 5.84), yaw, 1);
    staticPack.addAt('red', xform(ribbon([[0, 0, 0], [side * .08, -.25, .02], [side * -.04, -.55, 0]], .18, [1, 0, 0])), faceAt(side * 4.18, 1.86, 6.35), yaw, 1);
  }
  // 门洞内侧檐下两侧挂鞭炮串
  for (const side of [-1, 1]) {
    staticPack.addParts(firecrackerStringParts(10, 1.35), faceAt(side * 1.3, 1.95, 6.9), yaw, 1);
  }
  // 城门屋顶雪盖
  const gateSnow = xform(snowRoof(9.72, 4.34, 1.72, { ridgeRatio: .02, curl: .01, curve: 1, seed: 41 + gate.pair }), { pos: [cx, 8.66, cz] });
  staticPack.add('snow', gateSnow);
  staticPack.add('snow', xform(snowMound(.5, .17, .36, 45 + gate.pair, 10, 4), { pos: [cx, 10.34, cz] }));
  // 檐角垂冰
  for (let i = 0; i < 8; i++) {
    const lateral = -4.5 + i * 9 / 7;
    const len = .22 + ((i * 37 + gate.pair * 13) % 10) * .025;
    staticPack.addAt('ice', xform(cone(.055, len, 6), { rot: [Math.PI, 0, 0] }), faceAt(lateral, 2.12, 8.42 - len / 2), yaw, 1);
  }
}

function addWallAndTowerSnow(staticPack) {
  for (const [x, z, w, d] of WALL_SEGMENTS) {
    const horiz = w >= d;
    const cx = x + w / 2, cz = z + d / 2;
    const innerX = cx < 362 ? 1 : cx > 362 ? -1 : 0;
    const innerZ = cz < 362 ? 1 : cz > 362 ? -1 : 0;
    if (horiz) {
      staticPack.addAt('snow', xform(snowMound(w * .49, .13, .23, x + z, 16, 4)), [cx, 5.9, cz + innerZ * .82], 0, 1);
      staticPack.addAt('snow', rbox(w * .96, .1, .22, .05), [cx, 5.19, cz + (cz < 362 ? -1 : 1) * .8], 0, 1);
    } else {
      staticPack.addAt('snow', xform(snowMound(.23, .13, d * .49, x + z, 16, 4)), [cx + innerX * .82, 5.9, cz], 0, 1);
      staticPack.addAt('snow', rbox(.22, .1, d * .96, .05), [cx + (cx < 362 ? -1 : 1) * .8, 5.19, cz], 0, 1);
    }
  }
  for (const [x, z, w, d, corner] of TOWERS) {
    const cx = x + w / 2, cz = z + d / 2;
    if (corner) {
      staticPack.addAt('snow', snowMound(w * .34, .14, d * .34, x + z * 3, 12, 4), [cx, 7.46, cz], 0, 1);
    } else {
      const top = 7.05;
      staticPack.addAt('snow', snowRoof(w + .64, d + .64, 1.46, { ridgeRatio: .02, curl: .01, curve: 1, seed: 60 + x % 7 }), [cx, top + 1.43, cz], 0, 1);
      staticPack.addAt('snow', snowMound(.22, .11, .2, x + z, 9, 4), [cx, top + 2.95, cz], 0, 1);
    }
  }
}

// ---------- 7. 城内房屋：门联、福字、檐灯、屋顶积雪 ----------
import houses from '../../packages/shared/src/houseCatalog.json' with { type: 'json' };
const HOUSE_POS = {
  stonewatch_northwest: { x: 327, z: 338 }, stonewatch_north: { x: 339, z: 338 },
  tidebound_northeast: { x: 369, z: 337 }, tidebound_northwest: { x: 382, z: 338 },
  stonewatch_southwest: { x: 322, z: 349 }, tidebound_southeast: { x: 397, z: 349 },
  stonewatch_southeast: { x: 334, z: 378 }, tidebound_southwest: { x: 380, z: 378 },
};
const CITY_HOUSES = houses.filter(h => HOUSE_POS[h.id]).map(h => ({ ...h, ...HOUSE_POS[h.id] }));

function addHouseDressing(staticPack, house, index) {
  const cx = house.x + house.w / 2, cz = house.z + house.d / 2;
  let door, n;
  if (house.door === 'north') { door = [cx, house.z]; n = [0, 0, -1]; }
  else if (house.door === 'south') { door = [cx, house.z + house.d]; n = [0, 0, 1]; }
  else if (house.door === 'west') { door = [house.x, cz]; n = [-1, 0, 0]; }
  else { door = [house.x + house.w, cz]; n = [1, 0, 0]; }
  // 面向门外看时的右手方向，上联贴在右侧。
  const right = [n[2], 0, -n[0]];
  const yaw = Math.atan2(n[0], n[2]);
  const face = (lat, out, y) => [door[0] + right[0] * lat + n[0] * out, y, door[1] + right[1] * lat + n[1] * out];
  const pair = index % HOUSE_PAIRS.length;
  for (const [side, slot] of [[1, 0], [-1, 1]]) {
    const strip = pair * 2 + slot;
    const rect = uvRect(strip * 128, 512, 128, 512);
    const parts = callBoard(.36, 1.46, rect, .045, 'deepRed', 'callB', false);
    staticPack.addParts(parts, face(side * 1.48, .2, 1.68), yaw, 1);
  }
  // 福字
  staticPack.addAt('fu', planeXY(.48, .48, [0, 0, 1, 1]), face(0, .21, 2.5), yaw, 1);
  staticPack.addAt('deepRed', rbox(.54, .54, .04, .025), face(0, .17, 2.5), yaw, 1);
  // 檐下红灯笼
  for (const side of [-1, 1]) {
    staticPack.addParts(lanternParts('round', .58, index % 3 === 1 ? 'paperGold' : 'paperRed'), face(side * 1.72, .42, 2.72), yaw, 1);
  }
  // 屋顶雪盖与檐口冰凌
  const W = house.w + 1.06, D = house.d + 1.06, topY = house.h + .04, bottomY = 2.26;
  const slab = roofSnowSlab(W, D, topY, bottomY, 100 + index * 13);
  staticPack.addAt('snow', slab, [cx, 0, cz], 0, 1);
  staticPack.addAt('snow', tube([[-W * .5 + .1, topY + .12, 0], [-W * .2, topY + .18, 0], [0, topY + .2, 0], [W * .2, topY + .18, 0], [W * .5 - .1, topY + .12, 0]], [.12, .17, .19, .17, .12], { sides: 8, segments: 12, cap: false }), [cx, 0, cz], 0, 1);
  // 屋脊两端小兽 / 雪团
  for (const s of [-1, 1]) staticPack.addAt('snow', snowMound(.24, .13, .22, index * 5 + s + 3, 8, 4), [cx + s * W * .44, topY + .18, cz], 0, 1);
  // 檐口垂冰（四边分布）
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const lat = -house.w * .36 + i * house.w * .18 + (index % 3) * .08;
      const len = .1 + ((i * 29 + index * 11) % 7) * .022;
      staticPack.addAt('ice', xform(cone(.036, len, 5), { rot: [Math.PI, 0, 0] }), [cx + lat, bottomY - len / 2, cz + s * (D * .5)], 0, 1);
    }
  }
}

// ---------- 8. 集市摊位、年货摊与雪人 ----------
const EXISTING_STALLS = [
  [326, 343, 3, 3, 2.3], [331, 349, 3, 3, 2.1], [377, 343, 3, 3, 2.2],
  [392, 349, 3, 3, 2.2], [341, 374, 3, 3, 2.1], [374, 374, 3, 3, 2.2],
];
function addStallDressing(staticPack, x, z, w, d, h, index) {
  const cx = x + w / 2, cz = z + d / 2;
  const baseY = h - .42;
  staticPack.addAt('roof', hipRoof(w + .42, d + .42, .58, { ridgeRatio: .18, curl: .16, nx: 12, nz: 6 }), [cx, baseY, cz], 0, 1);
  staticPack.addAt('snow', snowRoof(w + .32, d + .32, .57, { ridgeRatio: .18, curl: .04, seed: 80 + index }), [cx, baseY + .04, cz], 0, 1);
  // 檐下金边与红绒球
  for (const sx of [-1, 1]) {
    const px = cx + sx * (w / 2 + .1), pz = cz + d / 2 + .1;
    staticPack.addParts(lanternParts(index % 2 ? 'round' : 'palace', .68, index % 3 === 0 ? 'paperGold' : 'paperRed'), [px, h - .32, pz], 0, 1);
  }
  // 彩绘垂幔
  const valance = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      valance.push(['brocade', xform(ribbon([[0, 0, 0], [.03, -.17, 0], [-.02, -.34, 0]], .28, [1, 0, 0]), { pos: [0, baseY - .05, side * (d / 2 + .28)] })]);
      valance.push(['gold', xform(sphere(.035, 6, 4), { pos: [0, baseY - .39, side * (d / 2 + .28)] })]);
    }
  }
  for (const [mat, geom] of valance) staticPack.addAt(mat, geom, [cx, 0, cz], 0, 1);
}

function addSnowman(staticPack, x, z, scale, seed, hat = 'bucket', yaw = 0) {
  const parts = [];
  parts.push(['snow', snowMound(.7, .08, .65, seed + 1, 10, 3)]);
  parts.push(['snow', xform(ellipsoid(.42, .4, .4, 10, 6), { pos: [0, .42, 0] })]);
  parts.push(['snow', xform(ellipsoid(.3, .29, .29, 9, 5), { pos: [0, .98, 0] })]);
  parts.push(['snow', xform(ellipsoid(.2, .19, .2, 9, 5), { pos: [0, 1.39, 0] })]);
  for (const s of [-1, 1]) parts.push(['black', xform(sphere(.032, 5, 3), { pos: [s * .08, 1.45, .176] })]);
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * .23;
    parts.push(['black', xform(sphere(.02, 4, 2), { pos: [Math.sin(a) * .13, 1.33 - Math.cos(a) * .025 + i * .002, .184] })]);
  }
  parts.push(['carrot', xform(cone(.05, .23, 6), { pos: [0, 1.4, .27], rot: [Math.PI / 2, 0, 0] })]);
  for (let i = 0; i < 3; i++) parts.push(['black', xform(sphere(.04, 5, 3), { pos: [0, .32 + i * .22, .38 + (i === 1 ? .015 : 0)] })]);
  for (const s of [-1, 1]) {
    parts.push(['darkWood', tube([[s * .34, .82, 0], [s * .62, 1.02, .05], [s * .88, 1.18, .02]], [.035, .03, .016], { sides: 5, segments: 6 })]);
    parts.push(['darkWood', tube([[s * .64, 1.03, .04], [s * .74, 1.23, .08], [s * .82, 1.3, .1]], [.022, .017, .01], { sides: 4, segments: 4 })]);
  }
  parts.push(['tassel', xform(torus(.29, .055, 12, 4), { pos: [0, 1.19, 0], rot: [Math.PI / 2, 0, 0] })]);
  parts.push(['tassel', xform(ribbon([[.11, 1.18, .27], [.17, .93, .32], [.11, .68, .3]], .13, [1, 0, 0]))]);
  parts.push(['gold', xform(sphere(.04, 5, 3), { pos: [.11, 1.14, .31] })]);
  if (hat === 'bucket') {
    parts.push(['teal', xform(cyl(.18, .23, .24, 10), { pos: [.04, 1.67, 0], rot: [0, 0, -.13] })]);
    parts.push(['gold', xform(torus(.225, .02, 10, 3), { pos: [.02, 1.56, 0], rot: [0, 0, -.13] })]);
    parts.push(['snow', xform(snowMound(.16, .05, .16, seed + 4, 7, 3), { pos: [.06, 1.79, 0] })]);
  } else {
    parts.push(['lacquer', xform(lathe([[.24, 0], [.27, .05], [.23, .12], [.17, .3], [.06, .36]], 10), { pos: [0, 1.52, 0] })]);
    parts.push(['gold', xform(torus(.25, .022, 12, 3), { pos: [0, 1.55, 0], rot: [Math.PI / 2, 0, 0] })]);
    parts.push(['gold', xform(sphere(.055, 6, 4), { pos: [0, 1.9, 0] })]);
  }
  staticPack.addTransformed(parts, { pos: [x, 0, z], rot: [0, yaw, 0], scale });
}

// ---------- 9. 许愿树 ----------
function addWishingTree(staticPack, x, z, scale, seed, lanternPaper = 'paperRed') {
  const random = rng(seed), parts = [];
  // 树池与覆雪
  parts.push(['stone', xform(lathe([[1.32, 0], [1.32, .18], [1.16, .3], [1.02, .34]], 16))]);
  parts.push(['stoneDark', xform(lathe([[1.04, .34], [.94, .44], [.88, .46]], 16))]);
  parts.push(['snow', xform(snowMound(1.12, .16, 1.12, seed + 2, 16, 5), { pos: [0, .34, 0] })]);
  // 主干与枝杈
  const trunk = [[0, .32, 0], [.04, 1.2, .02], [-.05, 2.1, -.04], [.05, 3.0, .03], [-.02, 3.7, 0]];
  parts.push(['wood', tube(trunk, [.36, .31, .25, .18, .1], { sides: 8, segments: 10, ellipse: .9 })]);
  const tips = [];
  const branchCount = 9;
  for (let i = 0; i < branchCount; i++) {
    const a = i * 2.39996 + seed * .7, r = 1.55 + random() * .75, y0 = 2.25 + random() * .75, y1 = 3.65 + random() * .9;
    const pts = [[.02, y0, 0], [Math.cos(a) * r * .5, y0 + .42, Math.sin(a) * r * .5], [Math.cos(a + .25) * r * .86, y1 - .2, Math.sin(a + .25) * r * .86], [Math.cos(a + .1) * r, y1, Math.sin(a + .1) * r]];
    parts.push(['darkWood', tube(pts, [.14, .09, .055, .024], { sides: 5, segments: 8 })]);
    tips.push(pts[3]);
    // 细枝
    const twigA = a + .7, twigB = a - .65;
    for (const ta of [twigA, twigB]) {
      const bx = Math.cos(ta) * r * .72, bz = Math.sin(ta) * r * .72;
      const tip = [bx * 1.08, y1 + .45 + random() * .25, bz * 1.08];
      parts.push(['darkWood', tube([[Math.cos(a) * r * .55, y1 - .35, Math.sin(a) * r * .55], [Math.cos(ta) * r * .8, y1 + .06, Math.sin(ta) * r * .8], tip], [.052, .036, .016], { sides: 4, segments: 5 })]);
      tips.push(tip);
    }
  }
  // 梅花团簇
  const palettes = ['pink', 'palePink', 'pink', 'red', 'palePink'];
  for (const tip of tips) {
    const count = 3 + Math.floor(random() * 2);
    for (let k = 0; k < count; k++) {
      const off = [(random() - .5) * .62, (random() - .5) * .44, (random() - .5) * .62];
      const r = .1 + random() * .11;
      parts.push([palettes[Math.floor(random() * palettes.length)], xform(sphere(r, 5, 3), { pos: [tip[0] + off[0], tip[1] + off[1], tip[2] + off[2]] })]);
    }
    if (random() > .58) parts.push(['snow', xform(snowMound(.28, .1, .26, seed + k0(tip), 6, 3), { pos: [tip[0], tip[1] + .16, tip[2]] })]);
  }
  // 红丝带、许愿牌与小灯
  const tipsForHang = tips.slice().sort((a, b) => a[0] - b[0]);
  tipsForHang.forEach((tip, i) => {
    if (i % 2 === 0) {
      const len = .45 + random() * .45;
      const start = [tip[0] * .86 + (random() - .5) * .3, tip[1] - .08, tip[2] * .86 + (random() - .5) * .3];
      parts.push(['tassel', ribbon([start, [start[0] + .05, start[1] - len * .5, start[2] + .04], [start[0] - .03, start[1] - len, start[2]], [start[0] + .04, start[1] - len - .12, start[2]]], .11, [1, 0, 0])]);
      parts.push(['gold', xform(box(.13, .2, .025), { pos: [start[0], start[1] - .28, start[2] + .02], rot: [0, random() * .7 - .35, .08] })]);
    }
    if (i % 6 === 0) {
      const top = [tip[0] * .72, tip[1] - .22, tip[2] * .72];
      parts.push(...lanternParts('round', .48, lanternPaper).map(([mat, geom]) => [mat, xform(geom, { pos: top })]));
    }
  });
  staticPack.addTransformed(parts, { pos: [x, 0, z], rot: [0, 0, 0], scale });
}
const k0 = tip => (Math.abs(Math.round(tip[0] * 97 + tip[2] * 31)) + 5);

// ---------- 10. 年货摊 ----------
function specialStallPack(kind, signIndex) {
  const p = new Pack('stall_' + kind);
  const postH = 2.42, halfW = 1.08, halfD = .74;
  // 底板、柜台与木柱
  p.add('stoneDark', xform(box(2.5, .12, 1.9), { pos: [0, .06, 0] }));
  p.add('wood', xform(rbox(2.14, .72, .64, .04), { pos: [0, .5, .36] }));
  p.add('wood', xform(rbox(2.28, .09, .8, .035), { pos: [0, .9, .36] }));
  p.add('gold', xform(box(2.16, .045, .04), { pos: [0, .78, .69] }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    p.add('lacquer', xform(cyl(.065, .08, postH, 8), { pos: [sx * halfW, postH / 2 + .08, sz * halfD] }));
    p.add('gold', xform(torus(.09, .02, 10, 5), { pos: [sx * halfW, 2.18, sz * halfD], rot: [Math.PI / 2, 0, 0] }));
    p.add('stone', xform(lathe([[.18, 0], [.18, .1], [.1, .18]], 8), { pos: [sx * halfW, .1, sz * halfD] }));
  }
  // 后架与背板
  p.add('wood', xform(rbox(2.08, 1.35, .14, .03), { pos: [0, 1.62, -.67] }));
  for (const sy of [1.18, 1.62, 2.06]) p.add('darkWood', xform(box(2.0, .05, .28), { pos: [0, sy, -.58] }));
  // 织锦棚顶与积雪
  p.add('brocade', xform(hipRoof(2.65, 2.12, .56, { ridgeRatio: .35, curl: .16, nx: 12, nz: 6 }), { pos: [0, 2.38, 0] }));
  p.add('snow', xform(snowRoof(2.52, 1.98, .55, { ridgeRatio: .35, curl: .04, seed: 130 + signIndex }), { pos: [0, 2.43, 0] }));
  p.add('gold', xform(tube([[-1.1, 2.95, 0], [-.55, 3.02, 0], [0, 3.04, 0], [.55, 3.02, 0], [1.1, 2.95, 0]], [.04, .055, .06, .055, .04], { sides: 6, segments: 10 })));
  p.add('gold', xform(sphere(.1, 8, 6), { pos: [0, 3.09, 0] }));
  // 垂幔、灯与招牌
  for (let i = 0; i < 7; i++) {
    const x = -1.0 + i * 2.0 / 6;
    p.add('red', xform(ribbon([[x, 2.32, .84], [x + .03, 2.16, .88], [x - .02, 2.02, .86]], .24, [1, 0, 0])));
    p.add('gold', xform(sphere(.035, 6, 4), { pos: [x, 1.99, .87] }));
  }
  for (const sx of [-1, 1]) p.addParts(lanternParts('round', .58, sx > 0 ? 'paperGold' : 'paperRed'), [sx * 1.0, 2.45, .8], 0, 1);
  p.addParts(callBoard(1.76, .44, uvRect(0, signIndex * 128, 512, 128, 512), .055, 'deepRed', 'signs', true), [0, 2.12, .86], 0, 1);
  // 摊主坐凳与篮筐
  p.add('bamboo', xform(lathe([[.24, 0], [.28, .16], [.25, .34], [.2, .36]], 12), { pos: [.7, .16, -.28] }));
  for (let i = 0; i < 5; i++) p.add('fruit', xform(sphere(.075, 8, 6), { pos: [.62 + (i % 3) * .09, .4 + (i % 2) * .03, -.3 + (i > 2 ? .06 : -.05)] }));
  if (kind === 'tanghulu') {
    // 草靶与糖葫芦
    p.add('bamboo', xform(lathe([[.13, 0], [.21, .08], [.26, .55], [.2, .68], [.1, .74]], 12), { pos: [-.52, 1.22, .42] }));
    const r = rng(301);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.1, rad = .13 + r() * .15, tilt = (r() - .5) * .9, yBase = 1.45 + r() * .42;
      const stick = xform(cyl(.014, .014, .64, 5), { pos: [0, .28, 0] });
      const balls = [stick];
      for (let k = 0; k < 5; k++) balls.push(xform(sphere(.058, 6, 4), { pos: [0, .28 + k * .085, 0] }));
      const skewer = merge(...balls.map(g => xform(g, { pos: [0, 0, 0] })));
      p.add('tanghulu', xform(skewer, { pos: [-.52 + Math.cos(a) * rad, yBase + .05, .42 + Math.sin(a) * rad], rot: [tilt, a, tilt * .4] }));
    }
    // 柜台托盘与散放糖葫芦
    p.add('wood', xform(rbox(.78, .1, .42, .03), { pos: [.38, .97, .36] }));
    for (let i = 0; i < 4; i++) {
      const skewer = [xform(cyl(.012, .012, .5, 4), { pos: [0, 0, 0], rot: [0, 0, Math.PI / 2] })];
      for (let k = 0; k < 5; k++) skewer.push(xform(sphere(.054, 6, 4), { pos: [-.16 + k * .08, 0, 0] }));
      p.add(i % 2 ? 'red' : 'tanghulu', merge(...skewer.map(g => xform(g, { pos: [.38 + (i % 2 ? .04 : -.03), 1.04 + Math.floor(i / 2) * .07, .24 + Math.floor(i / 2) * .1], rot: [0, .1 * i, 0] }))));
    }
    p.add('white', xform(planeXY(.24, .3), { pos: [.72, 1.21, .3], rot: [-.2, -.2, 0] }));
  } else if (kind === 'dumpling') {
    // 蒸笼、饺子与铜锅
    for (let s = 0; s < 2; s++) {
      const x = -.55 + s * .07, z = .42 - s * .05, y = .96 + s * .17;
      p.add('bamboo', xform(lathe([[.35, 0], [.36, .13], [.34, .15]], 18), { pos: [x, y, z] }));
      p.add('bamboo', xform(torus(.355, .022, 20, 6), { pos: [x, y + .14, z], rot: [Math.PI / 2, 0, 0] }));
      p.add('white', xform(cyl(.31, .31, .035, 16), { pos: [x, y + .13, z] }));
      if (s === 1) {
        for (const [dx, dz] of [[-.14, -.1], [.13, -.12], [0, .14], [-.16, .12], [.16, .1]]) p.add('white', xform(ellipsoid(.075, .055, .075, 8, 5), { pos: [x + dx, y + .19, z + dz] }));
        p.add('bamboo', xform(lathe([[.3, 0], [.26, .06], [.1, .1], [.04, .16]], 16), { pos: [x, y + .22, z] }));
      }
    }
    p.add('wood', xform(rbox(.75, .08, .44, .03), { pos: [.36, .97, .36] }));
    for (let i = 0; i < 8; i++) {
      const dx = -.25 + (i % 4) * .17, dz = -.08 + Math.floor(i / 4) * .16;
      p.add('white', xform(ellipsoid(.068, .05, .064, 8, 5), { pos: [.36 + dx, 1.03, .36 + dz] }));
    }
    p.add('tea', xform(lathe([[.13, 0], [.18, .12], [.17, .28], [.12, .34], [.16, .38]], 14), { pos: [-.2, 1.02, -.25] }));
    p.add('gold', xform(torus(.155, .022, 16, 5), { pos: [-.2, 1.32, -.25], rot: [Math.PI / 2, 0, 0] }));
  } else if (kind === 'trinkets') {
    // 春联卷、红包、小灯笼与金元宝
    for (let i = 0; i < 5; i++) p.add('red', xform(cyl(.055, .055, .56, 9), { pos: [-.66 + (i % 2) * .11, 1.04 + Math.floor(i / 2) * .1, .3 + (i % 2) * .12], rot: [0, 0, Math.PI / 2] }));
    p.add('gold', xform(ribbon([[-.95, 1.17, .36], [0, 1.17, .36]], .035, [0, 0, 1])));
    for (let i = 0; i < 4; i++) p.add('red', xform(rbox(.2, .027, .28, .012), { pos: [.24 + (i % 2) * .16, 1.04 + Math.floor(i / 2) * .035, .3 + (i % 2) * .08], rot: [0, .1 * i - .15, 0] }));
    p.add('gold', xform(ellipsoid(.13, .09, .1, 10, 6), { pos: [.72, 1.02, .3] }));
    p.add('gold', xform(ellipsoid(.09, .07, .08, 10, 6), { pos: [.72, 1.1, .3] }));
    p.addParts(lanternParts('round', .36, 'paperRed'), [.58, 2.08, .4], 0, 1);
    p.addParts(lanternParts('lotus', .34, 'paperGold'), [.86, 2.02, .32], 0, 1);
    p.add('red', xform(planeXY(.3, .3, [0, 0, 1, 1]), { pos: [-.14, 1.26, .15], rot: [0, 0, Math.PI / 4] }));
    p.add('gold', xform(rbox(.32, .32, .025, .02), { pos: [-.14, 1.26, .14], rot: [0, 0, Math.PI / 4] }));
  } else {
    // 茶壶、酒坛、茶杯与点心
    for (let i = 0; i < 3; i++) {
      const x = -.7 + i * .33, z = .32 + (i % 2) * .1;
      p.add('tea', xform(lathe([[.12, 0], [.19, .12], [.2, .3], [.15, .4], [.09, .43]], 14), { pos: [x, .96, z] }));
      p.add('red', xform(box(.15, .15, .012), { pos: [x, 1.15, z + .195], rot: [-.15, 0, Math.PI / 4] }));
    }
    // 茶壶
    p.add('ceramic', xform(ellipsoid(.17, .14, .17, 14, 8), { pos: [.38, 1.08, .32] }));
    p.add('ceramic', xform(tube([[.5, 1.06, .32], [.66, 1.12, .34], [.72, 1.22, .35]], [.05, .04, .028], { sides: 7, segments: 7 })));
    p.add('ceramic', xform(torus(.11, .022, 14, 5), { pos: [.22, 1.08, .32], rot: [0, Math.PI / 2, 0] }));
    p.add('ceramic', xform(sphere(.05, 8, 6), { pos: [.38, 1.23, .32] }));
    p.add('gold', xform(torus(.18, .018, 16, 5), { pos: [.38, 1.2, .32], rot: [Math.PI / 2, 0, 0] }));
    for (let i = 0; i < 4; i++) p.add('ceramic', xform(lathe([[.045, 0], [.06, .07], [.05, .08]], 10), { pos: [.16 + (i % 2) * .16, 1.03, .22 + Math.floor(i / 2) * .17] }));
    p.add('white', xform(rbox(.48, .06, .34, .02), { pos: [.35, 1.0, .62] }));
    for (let i = 0; i < 6; i++) p.add('paleGold', xform(ellipsoid(.06, .045, .06, 8, 5), { pos: [.2 + (i % 3) * .13, 1.07, .56 + Math.floor(i / 3) * .11] }));
    p.add('wood', xform(cyl(.26, .24, .1, 12), { pos: [-.35, 1.02, .58] }));
    for (let i = 0; i < 5; i++) p.add('fruit', xform(sphere(.09, 8, 6), { pos: [-.45 + (i % 3) * .11, 1.12 + (i % 2) * .03, .55 + (i > 2 ? .06 : -.03)] }));
  }
  // 屋顶与柜台上的雪
  p.add('snow', xform(snowMound(.32, .06, .2, 151 + signIndex, 8, 4), { pos: [-.72, 2.56, .16] }));
  p.add('snow', xform(snowMound(.3, .05, .16, 157 + signIndex, 8, 4), { pos: [.68, 2.5, -.12] }));
  return p;
}

// ---------- 11. 醒狮戏台 ----------
function stagePack() {
  const p = new Pack('stage');
  const W = 5.1, D = 4.2, topY = .52;
  p.add('stoneDark', xform(rbox(W + .18, .2, D + .18, .05), { pos: [0, .1, 0] }));
  p.add('wood', xform(rbox(W, .36, D, .05), { pos: [0, .36, 0] }));
  p.add('gold', xform(box(W + .04, .055, .055), { pos: [0, .46, D / 2 + .01] }));
  p.add('gold', xform(box(W + .04, .055, .055), { pos: [0, .46, -D / 2 - .01] }));
  p.add('brocade', xform(planeXY(W - .7, 1.15, [0, 0, 2, 1]), { pos: [0, .535, .35], rot: [-Math.PI / 2, 0, 0] }));
  // 台阶
  p.add('wood', xform(rbox(2.2, .18, .48, .04), { pos: [0, .26, D / 2 + .28] }));
  p.add('wood', xform(rbox(2.5, .16, .5, .04), { pos: [0, .1, D / 2 + .64] }));
  // 四角栏杆柱与灯
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const px = sx * (W / 2 - .12), pz = sz * (D / 2 - .1);
    p.add('lacquer', xform(cyl(.075, .095, 1.18, 10), { pos: [px, .52 + .59, pz] }));
    p.add('gold', xform(sphere(.12, 10, 7), { pos: [px, 1.74, pz] }));
    p.add('snow', xform(snowMound(.13, .06, .13, 170 + sx + sz * 3, 8, 4), { pos: [px, 1.82, pz] }));
    p.addParts(lanternParts('round', .58, sx * sz > 0 ? 'paperGold' : 'paperRed'), [px + sx * .14, 1.45, pz + sz * .12], 0, 1);
  }
  for (const sx of [-1, 1]) {
    p.add('lacquer', xform(rbox(W / 2 - .25, .08, .08, .03), { pos: [sx * W / 4, 1.0, D / 2 - .1] }));
    p.add('gold', xform(rbox(W / 2 - .25, .035, .1, .015), { pos: [sx * W / 4, 1.11, D / 2 - .1] }));
  }
  // 后屏与福字
  p.add('wood', xform(rbox(W - .8, 2.15, .16, .04), { pos: [0, 1.55, -D / 2 + .1] }));
  p.add('brocade', xform(planeXY(W - 1.15, 1.72, [0, 0, 2, 1.3]), { pos: [0, 1.55, -D / 2 + .2] }));
  for (const sx of [-1, 1]) p.add('lacquer', xform(cyl(.11, .13, 2.35, 10), { pos: [sx * (W / 2 - .48), 1.68, -D / 2 + .28] }));
  p.add('lacquer', xform(rbox(W - .8, .18, .26, .04), { pos: [0, 2.82, -D / 2 + .28] }));
  p.add('gold', xform(box(W - .7, .05, .3), { pos: [0, 2.94, -D / 2 + .28] }));
  p.add('snow', xform(snowMound(W / 2 - .38, .11, .2, 181, 14, 4), { pos: [0, 2.95, -D / 2 + .28] }));
  p.add('fu', xform(planeXY(.8, .8, [0, 0, 1, 1]), { pos: [0, 1.78, -D / 2 + .215] }));
  for (const sx of [-1, 1]) p.addParts(lanternParts('palace', .72, 'paperRed'), [sx * 1.25, 2.67, -D / 2 + .6], 0, 1);
  // 大鼓放置于后左
  const dx = -1.15, dz = -1.05, cy = 1.18;
  p.add('lacquer', xform(cyl(.52, .52, .5, 22), { pos: [dx, cy, dz], rot: [Math.PI / 2, 0, 0] }));
  p.add('white', xform(cyl(.49, .49, .025, 22), { pos: [dx, cy, dz + .255], rot: [Math.PI / 2, 0, 0] }));
  p.add('white', xform(cyl(.49, .49, .025, 22), { pos: [dx, cy, dz - .255], rot: [Math.PI / 2, 0, 0] }));
  for (const zz of [dz + .265, dz - .265]) p.add('gold', xform(torus(.52, .03, 22, 6), { pos: [dx, cy, zz], rot: [Math.PI / 2, 0, 0] }));
  for (let i = 0; i < 16; i++) {
    const a = i * TAU / 16;
    p.add('gold', xform(sphere(.026, 6, 4), { pos: [dx + Math.cos(a) * .43, cy + Math.sin(a) * .43, dz + .258] }));
  }
  for (const sx of [-1, 1]) p.add('wood', xform(rbox(.1, 1.0, .12, .03), { pos: [dx + sx * .42, .95, dz], rot: [0, 0, sx * -.24] }));
  p.add('wood', xform(rbox(1.1, .08, .5, .03), { pos: [dx, .88, dz] }));
  return p;
}

/** 沿 Z 轴放样的狮身。 */
function loftBody(stations, seg = 18) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    for (let j = 0; j <= seg; j++) {
      const a = TAU * j / seg;
      pos.push(Math.cos(a) * s.rx, s.cy + Math.sin(a) * s.ry, s.z);
      uv.push(j / seg * 1.5, i / (stations.length - 1) * 1.4);
    }
  }
  for (let i = 0; i < stations.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1, c = a + 1, d = b + 1;
    idx.push(a, c, b, b, c, d);
  }
  // 两端用中心点封口
  for (const [end, s] of [[0, stations[0]], [stations.length - 1, stations[stations.length - 1]]]) {
    const center = pos.length / 3;
    pos.push(0, s.cy, s.z + (end ? .05 : -.05)); uv.push(.5, .5);
    const ring = end * (seg + 1);
    for (let j = 0; j < seg; j++) {
      if (end) idx.push(center, ring + j, ring + j + 1);
      else idx.push(center, ring + j + 1, ring + j);
    }
  }
  return indexed(pos, uv, idx);
}

/** 醒狮：金红鬃毛、铜铃大眼、锦缎狮身与四只绒爪，整体节点由运行时上下起伏。 */
function lionPack(seed, accent = 'paperGold') {
  const p = new Pack('lion'), random = rng(seed);
  const body = loftBody([
    { z: -.78, rx: .18, ry: .2, cy: .84 }, { z: -.6, rx: .33, ry: .34, cy: .86 },
    { z: -.25, rx: .38, ry: .39, cy: .86 }, { z: .1, rx: .39, ry: .4, cy: .88 },
    { z: .38, rx: .36, ry: .38, cy: .92 }, { z: .52, rx: .26, ry: .3, cy: .95 },
  ], 18);
  p.add('brocade', body);
  // 背脊金毛
  for (let i = 0; i < 10; i++) {
    const z = -.62 + i * .12, y = .86 + .39 - Math.pow((z + .05) / .65, 2) * .12;
    p.add(i % 2 ? 'gold' : 'paleGold', xform(cone(.065, .24, 6), { pos: [0, y + .07, z], rot: [-.55, 0, 0] }));
  }
  // 腹部与后缘金边，四脚
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const z = -.68 + i * .14;
      p.add(i % 3 === 2 ? 'red' : 'gold', xform(sphere(.065, 6, 4), { pos: [side * .34, .57 - Math.sin(i * .35) * .02, z] }));
    }
  }
  for (const [x, z, front] of [[-.26, .36, true], [.26, .36, true], [-.28, -.48, false], [.28, -.48, false]]) {
    const hip = [x, .78, z], knee = [x + Math.sign(x) * .03, .42, z + (front ? .05 : -.03)], foot = [x + Math.sign(x) * .02, .1, z + .02];
    p.add('brocade', tube([hip, knee, foot], [.17, .14, .105], { sides: 9, segments: 8 }));
    p.add('paleGold', xform(torus(.115, .045, 9, 4), { pos: foot, rot: [Math.PI / 2, 0, 0] }));
    p.add('red', xform(ellipsoid(.145, .085, .2, 12, 7), { pos: [foot[0], .075, foot[2] + .07] }));
    p.add('gold', xform(sphere(.055, 6, 4), { pos: [foot[0], .095, foot[2] + .23] }));
  }
  // 卷尾
  p.add('brocade', tube([[0, .95, -.74], [.08, 1.12, -.98], [-.05, 1.34, -1.03], [.03, 1.48, -.92]], [.15, .13, .1, .06], { sides: 8, segments: 12 }));
  for (const [i, [dx, dy, dz, r]] of [[0, .1, 0, .15], [-.1, .05, -.08, .11], [.11, .03, .06, .11], [0, .2, -.13, .12]].entries()) p.add(i === 3 ? accent : 'paleGold', xform(ellipsoid(r, r * .8, r, 8, 5), { pos: [.03 + dx, 1.52 + dy, -.92 + dz] }));
  // 狮头主体
  const hz = .64, hy = 1.08;
  p.add('lacquer', xform(ellipsoid(.44, .39, .41, 12, 8), { pos: [0, hy, hz] }));
  p.add('gold', xform(ellipsoid(.36, .3, .25, 10, 6), { pos: [0, hy - .07, hz + .23] }));
  // 额头镜与金角
  p.add('gold', xform(torus(.15, .03, 18, 6), { pos: [0, hy + .18, hz + .36], rot: [.25, 0, 0] }));
  p.add('ceramic', xform(sphere(.115, 14, 8), { pos: [0, hy + .18, hz + .365], scale: [1, 1, .32] }));
  p.add('gold', xform(lathe([[.14, 0], [.12, .08], [.075, .22], [.03, .32], [.012, .38]], 12), { pos: [0, hy + .35, hz - .06], rot: [-.12, 0, 0] }));
  p.add('red', xform(sphere(.085, 10, 7), { pos: [0, hy + .52, hz + .22] }));
  // 双耳
  for (const s of [-1, 1]) {
    p.add('lacquer', xform(ellipsoid(.14, .17, .09, 12, 7), { pos: [s * .34, hy + .3, hz - .06], rot: [0, s * .5, s * -.3] }));
    p.add('gold', xform(ellipsoid(.085, .11, .04, 10, 6), { pos: [s * .34, hy + .3, hz - .01], rot: [0, s * .5, s * -.3] }));
  }
  // 大眼、眼皮与绒眉
  for (const s of [-1, 1]) {
    p.add('white', xform(ellipsoid(.13, .135, .1, 9, 6), { pos: [s * .2, hy + .06, hz + .32] }));
    p.add('black', xform(sphere(.068, 8, 5), { pos: [s * .2, hy + .06, hz + .405] }));
    p.add('white', xform(sphere(.025, 5, 3), { pos: [s * .2 + .03, hy + .09, hz + .455] }));
    p.add('gold', xform(torus(.142, .026, 9, 4), { pos: [s * .2, hy + .06, hz + .33], rot: [0, 0, 0], scale: [1, 1, .8] }));
    p.add('gold', xform(torus(.15, .034, 9, 4), { pos: [s * .2, hy + .15, hz + .3], rot: [Math.PI / 2, 0, 0] }));
    // 卷曲眉毛与绒球
    for (let k = 0; k < 4; k++) p.add(k % 2 ? 'paleGold' : 'gold', xform(ellipsoid(.085, .07, .08, 6, 4), { pos: [s * (.25 + k * .065), hy + .25 + k * .035, hz + .28 - k * .03] }));
    p.add('red', xform(sphere(.075, 10, 7), { pos: [s * .385, hy - .06, hz + .27] }));
  }
  // 鼻子与张开的嘴
  p.add('teal', xform(ellipsoid(.16, .11, .12, 9, 6), { pos: [0, hy - .05, hz + .42] }));
  p.add('gold', xform(torus(.12, .025, 9, 4), { pos: [0, hy - .02, hz + .45], rot: [Math.PI / 2, 0, 0], scale: [1.15, 1, 1] }));
  for (const s of [-1, 1]) p.add('black', xform(sphere(.03, 8, 5), { pos: [s * .075, hy - .07, hz + .53] }));
  p.add('deepRed', xform(ellipsoid(.25, .14, .12, 9, 6), { pos: [0, hy - .27, hz + .35] }));
  p.add('tassel', xform(ellipsoid(.16, .06, .11, 8, 5), { pos: [0, hy - .32, hz + .43] }));
  for (let i = 0; i < 5; i++) {
    const x = -.2 + i * .1;
    p.add('white', xform(box(.07, .07, .04), { pos: [x, hy - .19, hz + .45], rot: [.15, 0, 0] }));
    if (i % 2 === 0) p.add('white', xform(box(.06, .075, .04), { pos: [x, hy - .36, hz + .43], rot: [-.15, 0, 0] }));
  }
  p.add('lacquer', xform(ellipsoid(.28, .13, .18, 9, 6), { pos: [0, hy - .43, hz + .25] }));
  // 下颌白须
  for (let i = 0; i < 9; i++) {
    const x = -.23 + i * .0575;
    p.add(i % 2 ? 'white' : 'paleGold', xform(tube([[x, hy - .46, hz + .32], [x * 1.1, hy - .64, hz + .28], [x * 1.18 + (random() - .5) * .05, hy - .86 - (i % 3) * .05, hz + .24]], [.05, .045, .012], { sides: 6, segments: 5 })));
  }
  // 脑后鬃毛与颈部绒圈
  for (let i = 0; i < 17; i++) {
    const a = Math.PI * .18 + i * (Math.PI * 1.64 / 16);
    const x = Math.cos(a) * .48, y = hy + Math.sin(a) * .32 - .06, z = hz - .16 - Math.sin(a) * .08;
    const c = i % 3 === 0 ? 'red' : i % 3 === 1 ? 'gold' : 'paleGold';
    p.add(c, xform(ellipsoid(.14, .11, .17, 6, 4), { pos: [x, y, z], rot: [0, -a, 0] }));
    if (i % 2 === 0) p.add('paleGold', xform(cone(.055, .24, 6), { pos: [x * 1.12, y + .12, z - .16], rot: [-.8, 0, 0] }));
  }
  // 颈圈
  p.add('brocade', xform(torus(.38, .075, 12, 4), { pos: [0, .95, .42], rot: [.22, 0, 0], scale: [1.08, 1, 1] }));
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * .1 + i * (Math.PI * .8 / 8);
    p.add('gold', xform(sphere(.06, 8, 6), { pos: [Math.cos(a) * .4, .82 + Math.sin(a) * .07, .43 + Math.abs(Math.cos(a)) * .24] }));
  }
  // 颈下铜铃
  p.add('gold', xform(sphere(.1, 10, 7), { pos: [0, .78, .72] }));
  p.add('black', xform(sphere(.028, 6, 4), { pos: [0, .74, .805] }));
  // 狮子脚下舞台雪屑
  p.add('snow', xform(snowMound(.62, .06, .5, seed + 4, 9, 4), { pos: [.12, .01, -.2] }));
  return p;
}

// ---------- 11.5 地面焰火架 ----------
/** 与客户端 FIREWORK_LAUNCH_POINTS 对齐的八处地面焰火发射位。 */
const FIREWORK_SITES = [
  [324.0, 336.2], [399.5, 336.2], [347.5, 335.0], [376.5, 335.0],
  [324.0, 387.2], [399.5, 387.2], [347.5, 388.4], [376.5, 388.4],
];

/** 地面焰火架：石台、木橇、五管红漆发射筒、铁箍、备用焰火与信号幡，烟花从这里升空。 */
function fireworkRackPack(index) {
  const p = new Pack('firework_rack_' + index);
  // 石台与积雪
  p.add('stoneDark', box(2.02, .16, 1.36));
  p.add('stone', xform(box(1.8, .1, 1.14), { pos: [0, .2, -.02] }));
  p.add('snow', xform(snowMound(.86, .11, .5, 250 + index, 8, 3), { pos: [.25, .22, .36] }));
  p.add('snow', xform(snowMound(.4, .08, .3, 260 + index, 7, 3), { pos: [-.66, .2, -.3] }));
  // 木橇底架与斜撑
  for (const sx of [-.58, .58]) {
    p.add('darkWood', xform(box(.14, .14, 1.14), { pos: [sx, .32, .02] }));
    p.add('wood', xform(box(.12, .92, .12), { pos: [sx, .76, -.34], rot: [-.13, 0, 0] }));
    p.add('lacquer', xform(box(.1, .8, .1), { pos: [sx, .64, .34], rot: [-.38, 0, 0] }));
    p.add('gold', xform(cyl(.085, .085, .07, 7), { pos: [sx, .77, -.31], rot: [-.13, 0, 0] }));
  }
  p.add('wood', xform(box(1.28, .11, .13), { pos: [0, .52, .3] }));
  p.add('wood', xform(box(1.28, .11, .13), { pos: [0, .94, -.22] }));
  for (const sx of [-.46, .46]) p.add('gold', xform(sphere(.06, 5, 3), { pos: [sx, .94, -.14] }));
  // 五根红漆发射筒，略微扇形朝城内倾斜
  for (let i = 0; i < 5; i++) {
    const x = -.44 + i * .22;
    const tiltZ = -x * .58;
    const tiltX = .16 + (i % 2) * .025;
    const tubeParts = [
      ['lacquer', xform(cyl(.105, .13, .88, 8), { pos: [0, 0, 0] })],
      ['gold', xform(cyl(.136, .142, .07, 8), { pos: [0, .28, 0] })],
      ['gold', xform(cyl(.148, .154, .07, 8), { pos: [0, -.04, 0] })],
      ['dark', xform(cyl(.122, .116, .12, 8), { pos: [0, .43, 0] })],
      ['dark', xform(cyl(.136, .14, .055, 8), { pos: [0, .48, 0] })],
    ];
    p.addTransformed(tubeParts, { pos: [x, .88, .34], rot: [tiltX, 0, tiltZ] });
  }
  // 捆扎横档与铜箍
  p.add('darkWood', xform(box(1.2, .085, .1), { pos: [0, .66, .39] }));
  p.add('gold', xform(box(1.24, .035, .11), { pos: [0, .7, .39] }));
  p.add('gold', xform(box(1.2, .08, .1), { pos: [0, 1.04, .38] }));
  for (const sx of [-.62, .62]) p.add('gold', xform(torus(.1, .024, 7, 3), { pos: [sx, .9, .36], rot: [Math.PI / 2, 0, 0] }));
  // 备用焰火木箱与斜靠的三支礼花弹
  p.add('wood', xform(box(.5, .36, .44), { pos: [.76, .42, -.14] }));
  p.add('deepRed', xform(box(.52, .07, .46), { pos: [.76, .57, -.14] }));
  p.add('gold', xform(box(.08, .38, .46), { pos: [.76, .43, -.14] }));
  for (let i = 0; i < 3; i++) {
    const rocket = [
      ['bamboo', xform(cyl(.014, .014, .7, 4), { pos: [0, 0, 0] })],
      ['lacquer', xform(cyl(.07, .075, .2, 6), { pos: [0, .22, 0] })],
      ['gold', xform(cyl(.082, .082, .05, 6), { pos: [0, .16, 0] })],
      ['paperGold', xform(cone(.075, .16, 6), { pos: [0, .4, 0] })],
    ];
    p.addTransformed(rocket, { pos: [.62 + i * .13, .38 + (i % 2) * .03, -.2 + i * .05], rot: [.18, .3, .62 + i * .22] });
  }
  // 信号幡
  p.add('darkWood', xform(cyl(.028, .042, 1.95, 6), { pos: [-.84, 1.08, -.42] }));
  p.add('gold', xform(sphere(.07, 6, 4), { pos: [-.84, 2.08, -.42] }));
  p.add('snow', xform(snowMound(.16, .06, .16, 270 + index, 6, 3), { pos: [-.84, 2.08, -.42] }));
  p.add('brocade', xform(ribbon([[-.82, 1.94, -.4], [-1.02, 1.86, -.36], [-1.25, 1.9, -.3], [-1.48, 1.82, -.24]], .28, [0, 0, 1])));
  p.add('tassel', xform(cone(.055, .28, 5), { pos: [-1.48, 1.66, -.24] }));
  p.add('gold', xform(sphere(.04, 5, 3), { pos: [-1.48, 1.81, -.24] }));
  // 盘好的引线
  p.add('cord', xform(tube([[-.2, .22, .56], [.1, .23, .6], [.32, .22, .46], [.18, .23, .3], [-.08, .23, .36], [.02, .23, .55]], .022, { sides: 4, segments: 8 })));
  // 后架挂一盏小红灯，夜间也能一眼认出焰火架。
  p.addParts(lanternParts('round', .56, 'paperRed'), [-.58, 1.42, -.12], 0, 1);
  return p;
}

// ---------- 11.6 街巷年味细节 ----------
function triangleFlag(w, h) {
  return indexed(
    [-w / 2, 0, 0, w / 2, 0, 0, 0, -h, 0],
    [0, 0, 1, 0, .5, 1],
    [0, 1, 2],
  );
}

/** 两柱之间的彩旗绳，局部沿 X，柱高约 4 米。 */
function flagStringPack(length, count, seed) {
  const p = new Pack('flag_string'), random = rng(seed);
  const half = length / 2;
  for (const sx of [-1, 1]) {
    p.add('stoneDark', xform(lathe([[.34, 0], [.34, .14], [.26, .24], [.17, .3]], 8), { pos: [sx * half, 0, 0] }));
    p.add('lacquer', xform(cyl(.045, .065, 3.95, 8), { pos: [sx * half, 2.08, 0] }));
    p.add('gold', xform(lathe([[.075, -.05], [.095, 0], [.075, .05]], 8), { pos: [sx * half, 3.92, 0] }));
    p.add('gold', xform(sphere(.095, 7, 5), { pos: [sx * half, 4.14, 0] }));
    p.add('snow', xform(snowMound(.18, .06, .18, seed + sx + 3, 7, 3), { pos: [sx * half, .24, .14] }));
  }
  const ropeY = x => 3.72 - .5 * (1 - (x / half) ** 2);
  const pts = [];
  for (let i = 0; i <= 20; i++) { const x = -half + length * i / 20; pts.push([x, ropeY(x), 0]); }
  p.add('cord', tube(pts, .028, { sides: 5, segments: 24 }));
  const colors = ['red', 'paperGold', 'teal', 'brocade', 'lacquer'];
  for (let i = 0; i < count; i++) {
    const x = -half + length * (i + .5) / count;
    const y = ropeY(x) - .02;
    const w = .3 + random() * .08, h = .36 + random() * .1;
    p.add(colors[i % colors.length], xform(triangleFlag(w, h), { pos: [x, y, .02], rot: [.08 * Math.sin(i * 1.7), 0, 0] }));
    p.add('gold', xform(sphere(.035, 5, 3), { pos: [x, y - h - .03, .02] }));
  }
  return p;
}

/** 中国结：盘长菱形结、四角小环与流苏，挂点在最上方。 */
function chineseKnotParts(scale = 1) {
  const parts = [];
  parts.push(['cord', xform(cyl(.016, .016, .16, 5), { pos: [0, -.08, 0] })]);
  parts.push(['tassel', xform(torus(.07, .022, 8, 4), { pos: [0, -.17, 0], rot: [Math.PI / 2, 0, 0] })]);
  parts.push(['tassel', xform(box(.34, .055, .04), { pos: [0, -.38, 0], rot: [0, 0, Math.PI / 4] })]);
  parts.push(['tassel', xform(box(.34, .055, .04), { pos: [0, -.38, 0], rot: [0, 0, -Math.PI / 4] })]);
  parts.push(['tassel', xform(torus(.105, .03, 10, 4), { pos: [0, -.38, .015] })]);
  parts.push(['gold', xform(sphere(.05, 7, 5), { pos: [0, -.38, .05] })]);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    parts.push(['tassel', xform(torus(.055, .02, 7, 3), { pos: [sx * .16, -.38 + sy * .16, 0] })]);
    parts.push(['gold', xform(sphere(.028, 5, 3), { pos: [sx * .17, -.38 + sy * .17, .02] })]);
  }
  parts.push(['gold', xform(lathe([[.075, -.05], [.09, 0], [.075, .05]], 8), { pos: [0, -.62, 0] })]);
  parts.push(['gold', xform(sphere(.05, 7, 5), { pos: [0, -.7, 0] })]);
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3;
    parts.push(['tassel', xform(cone(.04, .34, 4), { pos: [Math.cos(a) * .03, -.91, Math.sin(a) * .03], rot: [0, 0, Math.cos(a) * .06] })]);
  }
  return parts.map(([mat, geom]) => [mat, scale === 1 ? geom : xform(geom, { scale })]);
}

/** 挂在檐下的鞭炮串，挂点在最上方。 */
function firecrackerStringParts(count = 10, length = 1.3) {
  const parts = [];
  parts.push(['cord', xform(torus(.045, .014, 7, 3), { pos: [0, -.045, 0], rot: [Math.PI / 2, 0, 0] })]);
  parts.push(['cord', xform(cyl(.012, .012, length, 4), { pos: [0, -length / 2, 0] })]);
  for (let i = 0; i < count; i++) {
    const y = -.14 - i * (length - .24) / Math.max(1, count - 1);
    const x = (i % 2 ? 1 : -1) * .058;
    const tilt = (i % 2 ? 1 : -1) * .24;
    parts.push(['red', xform(cyl(.03, .03, .115, 6), { pos: [x, y, .015], rot: [0, 0, tilt] })]);
    parts.push(['gold', xform(cyl(.034, .034, .026, 6), { pos: [x + tilt * .03, y + .045, .015], rot: [0, 0, tilt] })]);
  }
  parts.push(['gold', xform(sphere(.05, 7, 5), { pos: [0, -length - .02, 0] })]);
  parts.push(['tassel', xform(cone(.055, .26, 5), { pos: [0, -length - .18, 0] })]);
  parts.push(['gold', xform(torus(.06, .015, 7, 3), { pos: [0, -length - .06, 0], rot: [Math.PI / 2, 0, 0] })]);
  return parts;
}

/** 房屋外墙窗花：按 build-village 相同的分段规则找出真实窗格位置。 */
function addHouseWindows(staticPack) {
  for (const house of CITY_HOUSES) {
    const catalogIndex = houses.findIndex(entry => entry.id === house.id);
    const cx = house.x + house.w / 2, cz = house.z + house.d / 2;
    const sides = [
      { name: 'north', length: house.w, axis: 'x', fixed: -house.d / 2, yaw: Math.PI },
      { name: 'east', length: house.d, axis: 'z', fixed: house.w / 2, yaw: Math.PI / 2 },
      { name: 'south', length: house.w, axis: 'x', fixed: house.d / 2, yaw: 0 },
      { name: 'west', length: house.d, axis: 'z', fixed: -house.w / 2, yaw: -Math.PI / 2 },
    ];
    for (const side of sides) {
      const opening = house.door === side.name ? Math.floor((side.length - 2) / 2) : -1;
      let at = 0, segment = 0;
      while (at < side.length) {
        const width = at === opening ? 2 : Math.min(2, side.length - at, opening > at ? opening - at : 2);
        if (at !== opening && width === 2 && (segment + Math.max(0, catalogIndex)) % 2 === 0) {
          const pos = -side.length / 2 + at + width / 2;
          const px = side.axis === 'x' ? cx + pos : cx + side.fixed + Math.sign(side.fixed) * .19;
          const pz = side.axis === 'x' ? cz + side.fixed + Math.sign(side.fixed) * .19 : cz + pos;
          staticPack.addAt('windowCut', planeXY(.92, .92, [0, 0, 1, 1]), [px, 1.38, pz], side.yaw, 1);
        }
        at += width;
        segment++;
      }
    }
  }
}

/** 城墙内侧的八幅年画：门神、锦鲤、瑞狮、牡丹。 */
function addWallPaintings(staticPack) {
  const rects = [0, 1, 2, 3].map(i => uvRectSize(i * 256, 0, 256, 512, 1024, 512));
  const panels = [
    { x: 344.0, z: 332.28, yaw: 0 }, { x: 380.0, z: 332.28, yaw: 0 },
    { x: 344.0, z: 391.72, yaw: Math.PI }, { x: 380.0, z: 391.72, yaw: Math.PI },
    { x: 407.72, z: 344.0, yaw: -Math.PI / 2 }, { x: 407.72, z: 380.0, yaw: -Math.PI / 2 },
    { x: 316.28, z: 344.0, yaw: Math.PI / 2 }, { x: 316.28, z: 380.0, yaw: Math.PI / 2 },
  ];
  panels.forEach((panel, i) => {
    staticPack.addParts(callBoard(1.0, 2.0, rects[i % 4], .07, 'deepRed', 'paintings', false), [panel.x, 3.1, panel.z], panel.yaw, 1);
  });
}

/** 地上散落的红纸爆竹屑。 */
function addGroundPaper(staticPack, x, z, radius, count, seed) {
  const random = rng(seed);
  for (let i = 0; i < count; i++) {
    const a = random() * TAU, r = radius * Math.sqrt(random());
    const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    const w = .07 + random() * .09, d = .035 + random() * .04;
    const mat = random() < .7 ? 'red' : 'paperGold';
    staticPack.addAt(mat, xform(box(w, .012, d), { rot: [0, random() * TAU, 0] }), [px, .052 + random() * .015, pz], 0, 1);
  }
}

/** 灯谜架本体（静态），三张可翻面的大灯谜牌由运行时节点承载。 */
function riddleRackPack() {
  const p = new Pack('riddle_rack');
  p.add('stoneDark', xform(box(5.3, .12, 1.05), { pos: [0, .06, 0] }));
  p.add('stone', xform(box(4.9, .08, .76), { pos: [0, .16, 0] }));
  for (const sx of [-2.3, 2.3]) {
    p.add('lacquer', xform(cyl(.1, .14, 3.6, 10), { pos: [sx, 1.95, 0] }));
    p.add('stone', xform(lathe([[.28, .2], [.26, .36], [.19, .48]], 8), { pos: [sx, 0, 0] }));
    p.add('gold', xform(lathe([[.15, -.05], [.18, 0], [.15, .05]], 8), { pos: [sx, 2.7, 0] }));
    p.add('snow', xform(snowMound(.24, .07, .22, 330 + sx, 7, 3), { pos: [sx * .95, .2, .24] }));
  }
  p.add('wood', xform(rbox(4.92, .16, .24, .04), { pos: [0, 3.26, 0] }));
  p.add('gold', xform(box(5.0, .05, .27), { pos: [0, 3.36, 0] }));
  p.add('wood', xform(rbox(4.7, .1, .14, .03), { pos: [0, 3.15, .12] }));
  p.add('brocade', xform(hipRoof(5.45, 1.26, .5, { ridgeRatio: .48, curl: .15, nx: 16, nz: 5 }), { pos: [0, 3.42, 0] }));
  p.add('snow', xform(snowRoof(5.25, 1.1, .49, { ridgeRatio: .48, curl: .03, seed: 331 }), { pos: [0, 3.47, 0] }));
  p.add('gold', xform(tube([[-2.15, 3.95, 0], [-1.05, 4.02, 0], [0, 4.05, 0], [1.05, 4.02, 0], [2.15, 3.95, 0]], [.045, .06, .065, .06, .045], { sides: 6, segments: 10 })));
  p.add('gold', xform(sphere(.11, 8, 6), { pos: [0, 4.12, 0] }));
  p.addParts(callBoard(1.95, .46, uvRect(0, 2 * 128, 512, 128, 512), .06, 'deepRed', 'signsExtra', true), [0, 3.55, .52], 0, 1);
  for (const sx of [-1, 1]) {
    p.addParts(lanternParts('round', .64, sx > 0 ? 'paperGold' : 'paperRed'), [sx * 2.48, 3.58, .44], 0, 1);
    p.add('gold', xform(tube([[sx * 2.3, 3.55, .1], [sx * 2.48, 3.64, .38]], .026, { sides: 5, segments: 4 })));
  }
  // 架脚堆放的谜笺卷与红绸
  for (let i = 0; i < 4; i++) p.add('red', xform(rbox(.34, .13, .22, .035), { pos: [-1.7 + i * .4, .3, .3], rot: [0, .15 * i, 0] }));
  p.add('red', xform(ribbon([[1.45, 3.32, .5], [1.72, 3.12, .52], [1.56, 2.88, .5], [1.78, 2.68, .52]], .17, [1, 0, 0])));
  return p;
}

/** 单张大型灯谜牌：以牌面中心为原点，正面谜面、背面谜底。 */
function riddleCardParts(questionRect, answerRect) {
  const parts = [];
  parts.push(['deepRed', xform(rbox(1.2, 1.64, .05, .04), { pos: [0, 0, 0] })]);
  parts.push(['riddles', xform(planeXY(1.14, 1.56, questionRect), { pos: [0, 0, .032] })]);
  parts.push(['riddles', xform(planeXY(1.14, 1.56, answerRect), { pos: [0, 0, -.032], rot: [0, Math.PI, 0] })]);
  return parts;
}

/** 祈福墙本体（静态）。 */
function prayerWallPack() {
  const p = new Pack('prayer_wall');
  p.add('stoneDark', xform(box(4.5, .14, 1.25), { pos: [0, .07, 0] }));
  p.add('wood', xform(box(4.05, 2.1, .2), { pos: [0, 1.3, -.28] }));
  p.add('brocade', xform(planeXY(3.65, 1.62, [0, 0, 2, 1]), { pos: [0, 1.34, -.17] }));
  for (const sx of [-1.92, 1.92]) {
    p.add('lacquer', xform(cyl(.1, .13, 3.15, 10), { pos: [sx, 1.72, 0] }));
    p.add('stone', xform(lathe([[.27, .14], [.25, .3], [.18, .42]], 8), { pos: [sx, 0, 0] }));
    p.add('gold', xform(lathe([[.14, -.045], [.165, 0], [.14, .045]], 8), { pos: [sx, 2.42, 0] }));
  }
  p.add('wood', xform(rbox(4.1, .16, .24, .04), { pos: [0, 3.16, 0] }));
  p.add('gold', xform(box(4.18, .045, .27), { pos: [0, 3.26, 0] }));
  p.add('roof', xform(hipRoof(4.7, 1.35, .52, { ridgeRatio: .45, curl: .16, nx: 14, nz: 5 }), { pos: [0, 3.3, 0] }));
  p.add('snow', xform(snowRoof(4.52, 1.18, .51, { ridgeRatio: .45, curl: .03, seed: 345 }), { pos: [0, 3.35, 0] }));
  p.add('gold', xform(tube([[-1.8, 3.86, 0], [-.9, 3.92, 0], [0, 3.94, 0], [.9, 3.92, 0], [1.8, 3.86, 0]], [.04, .055, .06, .055, .04], { sides: 6, segments: 10 })));
  p.addParts(callBoard(1.72, .44, uvRect(0, 3 * 128, 512, 128, 512), .055, 'deepRed', 'signsExtra', true), [0, 3.42, .5], 0, 1);
  // 三排木架与许愿牌
  const random = rng(346);
  for (let row = 0; row < 3; row++) {
    const y = 2.34 - row * .46;
    p.add('darkWood', xform(box(3.55, .07, .1), { pos: [0, y, .02] }));
    for (let i = 0; i < 8; i++) {
      if (row === 0 && i >= 3 && i <= 4) continue;
      const x = -1.55 + i * .44;
      const len = .22 + random() * .16;
      const tag = random() < .45 ? 'red' : row % 2 ? 'brocade' : 'wood';
      p.add('cord', xform(cyl(.009, .009, .12, 4), { pos: [x, y - .09, .05] }));
      p.add(tag, xform(rbox(.22, .27, .028, .015), { pos: [x, y - .27, .06], rot: [0, (random() - .5) * .5, (random() - .5) * .16] }));
      p.add('gold', xform(sphere(.025, 5, 3), { pos: [x, y - .42, .07] }));
      p.add('tassel', xform(cone(.028, len, 4), { pos: [x, y - .47 - len / 2, .06] }));
    }
  }
  for (const sx of [-1, 1]) {
    p.addParts(lanternParts('round', .58, sx > 0 ? 'paperGold' : 'paperRed'), [sx * 2.14, 3.38, .36], 0, 1);
    p.add('gold', xform(tube([[sx * 1.92, 3.3, .05], [sx * 2.14, 3.42, .3]], .025, { sides: 5, segments: 4 })));
  }
  p.add('snow', xform(snowMound(.9, .09, .32, 349, 10, 4), { pos: [.3, .16, .38] }));
  return p;
}

/** 可点击的祈福大牌，以顶部挂点为原点。 */
function prayerPlaqueParts() {
  const parts = [];
  parts.push(['cord', xform(cyl(.016, .016, .32, 5), { pos: [0, -.16, 0] })]);
  parts.push(['gold', xform(torus(.06, .02, 8, 4), { pos: [0, -.04, 0], rot: [Math.PI / 2, 0, 0] })]);
  parts.push(['gold', xform(torus(.43, .04, 16, 6), { pos: [0, -.7, 0] })]);
  parts.push(['deepRed', xform(rbox(.8, .8, .06, .04), { pos: [0, -.7, 0] })]);
  parts.push(['fu', xform(planeXY(.68, .68, [0, 0, 1, 1]), { pos: [0, -.7, .036] })]);
  parts.push(['fu', xform(planeXY(.68, .68, [0, 0, 1, 1]), { pos: [0, -.7, -.036], rot: [0, Math.PI, 0] })]);
  parts.push(['gold', xform(sphere(.06, 7, 5), { pos: [0, -1.16, 0] })]);
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3;
    parts.push(['tassel', xform(cone(.045, .34, 4), { pos: [Math.cos(a) * .035, -1.37, Math.sin(a) * .035] })]);
  }
  return parts;
}

/** 小型年俗推车：糖画、炒货。 */
function smallCartPack(kind, signRow) {
  const p = new Pack('cart_' + kind), random = rng(kind === 'sugar' ? 360 : 361);
  const halfW = .78, halfD = .42, postH = 2.16;
  p.add('stoneDark', xform(box(1.8, .1, 1.0), { pos: [0, .05, 0] }));
  p.add('wood', xform(rbox(1.58, .46, .72, .04), { pos: [0, .72, 0] }));
  p.add('wood', xform(rbox(1.7, .08, .82, .03), { pos: [0, .99, 0] }));
  for (const sx of [-1, 1]) {
    // 车轮
    p.add('darkWood', xform(cyl(.3, .3, .09, 12), { pos: [sx * .86, .46, .06], rot: [0, 0, Math.PI / 2] }));
    p.add('gold', xform(torus(.3, .025, 12, 4), { pos: [sx * .91, .46, .06], rot: [0, Math.PI / 2, 0] }));
    p.add('gold', xform(sphere(.07, 6, 4), { pos: [sx * .92, .46, .06] }));
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 4;
      p.add('wood', xform(box(.045, .56, .04), { pos: [sx * .915, .46, .06], rot: [a, 0, 0] }));
    }
    for (const sz of [-1, 1]) {
      p.add('lacquer', xform(cyl(.045, .055, postH, 8), { pos: [sx * halfW, postH / 2 + .5, sz * halfD] }));
    }
  }
  p.add('brocade', xform(hipRoof(2.0, 1.32, .42, { ridgeRatio: .34, curl: .14, nx: 10, nz: 5 }), { pos: [0, 2.64, 0] }));
  p.add('snow', xform(snowRoof(1.9, 1.22, .41, { ridgeRatio: .34, curl: .03, seed: 362 + signRow }), { pos: [0, 2.68, 0] }));
  p.add('gold', xform(tube([[-.78, 3.07, 0], [0, 3.13, 0], [.78, 3.07, 0]], [.04, .05, .04], { sides: 6, segments: 8 })));
  p.addParts(callBoard(1.45, .37, uvRect(0, signRow * 128, 512, 128, 512), .05, 'deepRed', 'signsExtra', true), [0, 2.38, .54], 0, 1);
  for (const sx of [-1, 1]) p.addParts(lanternParts('round', .48, sx > 0 ? 'paperGold' : 'paperRed'), [sx * .86, 2.72, .48], 0, 1);
  for (let i = 0; i < 5; i++) {
    const x = -.62 + i * .31;
    p.add('red', xform(ribbon([[x, 2.58, .56], [x + .02, 2.45, .58], [x - .01, 2.34, .56]], .18, [1, 0, 0])));
  }
  if (kind === 'sugar') {
    // 糖画：大理石板、铜锅、糖画转盘与插在草靶上的金色糖画
    p.add('ceramic', xform(rbox(.76, .06, .48, .02), { pos: [-.28, 1.07, .05] }));
    const swirl = [];
    for (let i = 0; i < 18; i++) { const a = i * .55, r = .03 + i * .016; swirl.push([-.28 + Math.cos(a) * r, 1.13, .05 + Math.sin(a) * r]); }
    p.add('gold', tube(swirl, [.022, .022], { sides: 5, segments: 26 }));
    p.add('dark', xform(lathe([[.12, 0], [.17, .08], [.16, .19], [.12, .22]], 10), { pos: [.37, 1.03, -.05] }));
    p.add('tanghulu', xform(cyl(.13, .13, .025, 10), { pos: [.37, 1.25, -.05] }));
    p.add('bamboo', xform(cyl(.02, .02, .5, 5), { pos: [.16, 1.15, .26], rot: [0, 0, -.65] }));
    p.add('bamboo', xform(lathe([[.1, 0], [.15, .1], [.13, .42], [.08, .48]], 10), { pos: [.62, 1.03, .28] }));
    for (let i = 0; i < 5; i++) {
      const x = .62 + (i - 2) * .035, z = .3 + (i % 2) * .03, tilt = (i - 2) * .12;
      p.add('paleGold', xform(torus(.085, .016, 9, 3), { pos: [x, 1.58 + i * .04, z], rot: [0, tilt, 0], scale: [1, 1.1, 1] }));
      p.add('bamboo', xform(cyl(.01, .01, .26, 4), { pos: [x, 1.42 + i * .03, z] }));
    }
    p.add('wood', xform(cyl(.19, .17, .05, 10), { pos: [-.45, 1.55, -.28], rot: [.2, 0, 0] }));
  } else {
    // 炒货：铁锅、板栗、花生筐与纸袋
    p.add('dark', xform(lathe([[.12, 0], [.32, .12], [.4, .26], [.44, .3]], 14), { pos: [-.32, 1.02, -.02] }));
    p.add('darkWood', xform(cyl(.05, .05, .62, 6), { pos: [.02, 1.25, -.02], rot: [0, 0, -1.0] }));
    for (let i = 0; i < 16; i++) {
      const a = i * 2.1, r = .05 + (i % 4) * .055;
      p.add('tea', xform(ellipsoid(.06, .045, .055, 6, 4), { pos: [-.32 + Math.cos(a) * r, 1.28 + (i % 3) * .015, -.02 + Math.sin(a) * r] }));
    }
    p.add('bamboo', xform(lathe([[.2, 0], [.28, .08], [.3, .3], [.26, .34]], 12), { pos: [.48, 1.03, .12] }));
    for (let i = 0; i < 10; i++) p.add(i % 3 === 0 ? 'tanghulu' : 'paleGold', xform(ellipsoid(.055, .04, .05, 5, 3), { pos: [.4 + (i % 4) * .055, 1.38 + (i % 2) * .025, .06 + Math.floor(i / 4) * .07] }));
    for (let i = 0; i < 3; i++) p.add('bamboo', xform(rbox(.16, .32, .1, .03), { pos: [-.7 + i * .02, 1.2 + i * .02, .22 + i * .09], rot: [.05 * i, .1 * i, 0] }));
    p.add('white', xform(rbox(.34, .05, .26, .015), { pos: [.45, 1.05, .25] }));
  }
  return p;
}

// ---------- 11.7 四组主题花灯与孔明灯 ----------
/** 俯视可见的层叠牡丹/莲花花头，中心在原点，朝上绽放。 */
function peonyHeadParts(scale = 1, palette = ['paperRed', 'pink', 'palePink']) {
  const parts = [];
  const petals = (count, radius, size, y, mat, phase = 0) => {
    for (let i = 0; i < count; i++) {
      const a = phase + i * TAU / count;
      const petal = xform(ellipsoid(size * .27, size * .075, size * .15, 6, 4), {
        pos: [Math.cos(a) * radius, y, Math.sin(a) * radius], rot: [0, -a, 0],
      });
      parts.push([mat, petal]);
    }
  };
  petals(8, .27, 1.0, .05, palette[0], .2);
  petals(7, .19, .82, .13, palette[1], .55);
  petals(6, .11, .62, .21, palette[2], .1);
  for (let i = 0; i < 7; i++) {
    const a = i * TAU / 7;
    parts.push(['gold', xform(sphere(.05, 6, 4), { pos: [Math.cos(a) * .07, .3, Math.sin(a) * .07] })]);
  }
  parts.push(['paleGold', xform(sphere(.085, 7, 5), { pos: [0, .31, 0] })]);
  return parts.map(([mat, geom]) => [mat, scale === 1 ? geom : xform(geom, { scale })]);
}

/** 锦鲤灯组底座：石台、水面、莲花、荷叶与托珠。 */
function koiBasePack() {
  const p = new Pack('koi_base');
  p.add('stoneDark', xform(lathe([[1.5, 0], [1.5, .14], [1.38, .26], [1.12, .34]], 14)));
  p.add('stone', xform(lathe([[1.15, .34], [1.05, .46], [.92, .52]], 14)));
  p.add('snow', xform(snowMound(1.0, .1, .92, 401, 12, 4), { pos: [.22, .47, .26] }));
  p.add('gold', xform(torus(1.08, .045, 16, 5), { pos: [0, .52, 0], rot: [Math.PI / 2, 0, 0] }));
  p.add('teal', xform(lathe([[1.0, .5], [.94, .56], [.62, .61], [.14, .66]], 16)));
  p.add('gold', xform(torus(.94, .035, 16, 5), { pos: [0, .58, 0], rot: [Math.PI / 2, 0, 0] }));
  // 荷叶、莲花与水纹
  for (const [x, z, s, rot] of [[-.55, .28, 1.0, .3], [.5, .35, .86, 1.4], [.38, -.55, .78, 2.5], [-.35, -.52, .72, .8]]) {
    p.add('green', xform(ellipsoid(.3 * s, .04, .24 * s, 10, 4), { pos: [x, .65, z], rot: [0, rot, .06] }));
    p.add('green', xform(lathe([[.07, 0], [.12, .05], [.1, .2], [.03, .28]], 7), { pos: [x + .14, .64, z - .08], rot: [0, 0, .25] }));
  }
  p.addTransformed(peonyHeadParts(.6, ['palePink', 'pink', 'paperGold']), { pos: [-.42, .65, .42], scale: 1 });
  p.addTransformed(peonyHeadParts(.45, ['paperGold', 'palePink', 'pink']), { pos: [.52, .64, -.1], scale: 1 });
  for (const [x, y, z, rot] of [[-.2, .68, .1, .2], [.3, .7, .24, 1.6]]) {
    p.add('teal', xform(torus(.42, .022, 12, 4), { pos: [x, y, z], rot: [Math.PI / 2, 0, rot] }));
  }
  // 托起明珠的弯曲灯杆与祥云水柱
  p.add('gold', tube([[.05, .58, .02], [-.25, 1.35, .1], [.18, 2.05, 0], [0, 2.72, 0]], [.075, .06, .05, .04], { sides: 6, segments: 14 }));
  p.add('teal', tube([[-.5, .58, .12], [-.75, 1.15, .2], [-.48, 1.65, .14]], [.05, .045, .03], { sides: 5, segments: 8 }));
  p.add('paleGold', xform(sphere(.25, 10, 7), { pos: [0, 2.86, 0] }));
  p.add('gold', xform(torus(.3, .035, 12, 4), { pos: [0, 2.86, 0], rot: [Math.PI / 2, 0, 0] }));
  p.add('gold', xform(sphere(.11, 8, 5), { pos: [0, 3.16, 0] }));
  return p;
}

/** 大型锦鲤：头朝 +X，尾巴在 -X，原点在鱼身中心。 */
function koiFishPack(flipSeed = 1) {
  const p = new Pack('koi_fish');
  const r = rng(flipSeed);
  p.add('paperGold', xform(ellipsoid(.72, .28, .22, 14, 8), { pos: [0, 0, 0] }));
  p.add('paleGold', xform(ellipsoid(.58, .14, .19, 12, 6), { pos: [-.03, -.13, 0] }));
  // 金色鳞片点缀
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    const x = -.36 + i * .19;
    p.add('gold', xform(ellipsoid(.065, .075, .02, 5, 3), { pos: [x, .06 - (i % 2) * .05, s * .205] }));
  }
  // 尾鳍与背鳍、胸鳍
  p.add('paperRed', xform(ellipsoid(.38, .32, .035, 10, 5), { pos: [-.82, .15, .09], rot: [0, .35, .48] }));
  p.add('paperRed', xform(ellipsoid(.38, .32, .035, 10, 5), { pos: [-.82, .15, -.09], rot: [0, -.35, .48] }));
  p.add('paleGold', xform(ellipsoid(.3, .24, .03, 9, 5), { pos: [-.76, -.15, 0], rot: [0, 0, -.35] }));
  p.add('paleGold', xform(ellipsoid(.3, .14, .035, 9, 5), { pos: [.08, .26, 0], rot: [0, 0, -.25] }));
  for (const s of [-1, 1]) {
    p.add('paleGold', xform(ellipsoid(.24, .11, .035, 8, 5), { pos: [.12, -.08, s * .24], rot: [s * .5, 0, -.35] }));
    p.add('black', xform(sphere(.055, 8, 5), { pos: [.52, .09, s * .16] }));
    p.add('white', xform(sphere(.02, 5, 3), { pos: [.545, .11, s * .195] }));
    p.add('gold', xform(torus(.07, .018, 8, 4), { pos: [.52, .09, s * .18], rot: [Math.PI / 2, 0, 0], scale: [1, 1, .8] }));
    p.add('gold', xform(tube([[.68, .02, s * .06], [.86, .1, s * .14], [.94, .2, s * .08], [.88, .26, s * .16]], [.02, .018, .012, .006], { sides: 5, segments: 8 })));
  }
  p.add('gold', xform(ellipsoid(.14, .1, .17, 8, 5), { pos: [.64, .01, 0] }));
  p.add('paperRed', xform(ellipsoid(.1, .05, .08, 6, 4), { pos: [.62, -.02, 0] }));
  void r;
  return p;
}

/** 牡丹花灯组：三段花茎与层叠发光花朵。 */
function peonyLanternPack() {
  const p = new Pack('peony_lantern');
  p.add('stoneDark', xform(lathe([[1.4, 0], [1.4, .14], [1.25, .28], [1.0, .36]], 14)));
  p.add('stone', xform(lathe([[1.02, .36], [.92, .48], [.78, .54]], 14)));
  p.add('snow', xform(snowMound(.92, .09, .84, 411, 11, 4), { pos: [-.22, .48, .28] }));
  p.add('gold', xform(torus(.9, .035, 14, 5), { pos: [0, .56, 0], rot: [Math.PI / 2, 0, 0] }));
  // 花茎与叶片
  const stems = [
    { pts: [[0, .58, 0], [-.1, 1.25, .06], [.08, 1.95, 0], [0, 2.55, 0]], radii: [.085, .065, .05, .04] },
    { pts: [[-.15, .58, .05], [-.55, 1.1, .18], [-.78, 1.65, .12], [-.62, 2.12, .05]], radii: [.07, .055, .045, .035] },
    { pts: [[.18, .58, -.05], [.55, 1.05, -.15], [.74, 1.55, -.2], [.58, 2.02, -.16]], radii: [.07, .055, .04, .03] },
  ];
  for (const stem of stems) p.add('green', tube(stem.pts, stem.radii, { sides: 7, segments: 12 }));
  for (const [x, y, z, a, s] of [[-.32, 1.18, .25, .4, 1], [.34, 1.18, -.32, 2.1, .95], [-.58, 1.72, -.18, 1.15, .85], [.46, 1.82, .16, 2.8, .8], [.14, 1.5, .3, .2, .75]]) {
    p.add('green', xform(ellipsoid(.3 * s, .045, .2 * s, 8, 4), { pos: [x, y, z], rot: [0, a, .12] }));
  }
  p.addTransformed(peonyHeadParts(.95 * 1.28), { pos: [0, 2.63, 0], rot: [0, 0, 0] });
  p.addTransformed(peonyHeadParts(.78 * 1.22, ['pink', 'palePink', 'paperGold']), { pos: [-.62, 2.16, .05], rot: [0, .4, 0] });
  p.addTransformed(peonyHeadParts(.68 * 1.22, ['paperGold', 'pink', 'palePink']), { pos: [.58, 2.06, -.16], rot: [0, .7, 0] });
  // 花苞与金色花蕊点缀
  for (const [x, y, z, s] of [[-.24, 2.25, .26, 1], [.35, 2.32, .2, .8], [.12, 1.4, -.34, .7]]) {
    p.add('pink', xform(ellipsoid(.11 * s, .2 * s, .11 * s, 8, 5), { pos: [x, y, z] }));
    p.add('palePink', xform(ellipsoid(.07 * s, .16 * s, .07 * s, 7, 4), { pos: [x + .07 * s, y + .05 * s, z], rot: [0, 0, -.35] }));
    p.add('green', xform(ellipsoid(.12 * s, .06 * s, .12 * s, 7, 4), { pos: [x, y - .14 * s, z] }));
  }
  for (let i = 0; i < 8; i++) {
    const a = i * 2.3;
    p.add('paleGold', xform(sphere(.05, 5, 3), { pos: [Math.cos(a) * (.55 + (i % 3) * .18), 1.25 + (i % 4) * .3, Math.sin(a) * (.45 + (i % 2) * .16)] }));
  }
  return p;
}

/** 盘龙灯底座与明珠。 */
function dragonBasePack() {
  const p = new Pack('dragon_base');
  p.add('stoneDark', xform(lathe([[1.42, 0], [1.42, .14], [1.28, .28], [1.0, .38]], 8)));
  p.add('stone', xform(lathe([[1.04, .38], [.92, .5], [.76, .58]], 8)));
  p.add('gold', xform(torus(.88, .04, 14, 5), { pos: [0, .58, 0], rot: [Math.PI / 2, 0, 0] }));
  p.add('snow', xform(snowMound(.95, .1, .86, 421, 11, 4), { pos: [.25, .55, .28] }));
  p.add('lacquer', xform(cyl(.17, .23, 4.05, 12), { pos: [0, 2.55, 0] }));
  for (const y of [.95, 2.15, 3.35, 4.25]) p.add('gold', xform(lathe([[.22, -.06], [.25, 0], [.22, .06]], 10), { pos: [0, y, 0] }));
  // 云纹底座与宝顶
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6 + .3;
    p.add('gold', xform(torus(.24, .05, 10, 4), { pos: [Math.cos(a) * .62, .72, Math.sin(a) * .62], rot: [Math.PI / 2, 0, 0], scale: [1, 1, .72] }));
    p.add('snow', xform(snowMound(.22, .07, .19, 423 + i, 7, 3), { pos: [Math.cos(a) * .62, .66, Math.sin(a) * .62] }));
  }
  p.add('gold', xform(lathe([[.42, 0], [.28, .12], [.16, .2], [.06, .38]], 10), { pos: [0, 4.5, 0] }));
  p.add('paperGold', xform(sphere(.25, 10, 7), { pos: [0, 3.98, 0] }));
  p.add('gold', xform(torus(.3, .04, 12, 4), { pos: [0, 3.98, 0], rot: [Math.PI / 2, 0, 0] }));
  p.add('paperGold', xform(sphere(.12, 8, 5), { pos: [0, 5.05, 0] }));
  p.add('snow', xform(snowMound(.28, .08, .24, 427, 8, 3), { pos: [0, 4.88, .06] }));
  return p;
}

/** 绕柱盘旋的龙灯，局部以柱轴为 Y 轴，运行时缓慢旋转。 */
function dragonPack() {
  const p = new Pack('dragon_light');
  const bodyPts = [];
  const turns = 1.28, R = .9;
  for (let i = 0; i <= 22; i++) {
    const t = i / 22, a = -.5 + t * TAU * turns;
    bodyPts.push([Math.cos(a) * R * (1 - .12 * Math.sin(Math.PI * t)), -1.45 + t * 2.35, Math.sin(a) * R * (1 - .12 * Math.sin(Math.PI * t))]);
  }
  p.add('brocade', tube(bodyPts, [.1, .14, .17, .18, .2, .21, .23, .24, .24, .23], { sides: 8, segments: 30 }));
  p.add('paleGold', tube(bodyPts.map(([x, y, z]) => [x * .94, y - .09, z * .94]), .08, { sides: 6, segments: 26 }));
  // 背鳍与鳞片金刺
  for (let i = 1; i < 18; i++) {
    const [x, y, z] = bodyPts[i];
    const out = .22, a = Math.atan2(z, x);
    p.add(i % 3 === 0 ? 'paperGold' : 'gold', xform(cone(.065, .24, 5), {
      pos: [x + Math.cos(a) * out, y + .1, z + Math.sin(a) * out], rot: [.55 * Math.sin(a), 0, -.55 * Math.cos(a)],
    }));
  }
  // 两只前爪
  for (const [t, side] of [[.46, 1], [.7, -1]]) {
    const i = Math.round(t * 22), [x, y, z] = bodyPts[i];
    const a = Math.atan2(z, x);
    const ox = Math.cos(a) * (R + .14) + -Math.sin(a) * side * .12;
    const oz = Math.sin(a) * (R + .14) + Math.cos(a) * side * .12;
    p.add('brocade', tube([[x, y - .05, z], [ox, y - .28, oz], [ox + Math.cos(a) * .16, y - .44, oz + Math.sin(a) * .16]], [.12, .085, .055], { sides: 6, segments: 7 }));
    for (let c = -1; c <= 1; c++) p.add('gold', xform(cone(.035, .14, 5), {
      pos: [ox + Math.cos(a) * .22 - Math.sin(a) * c * .05, y - .5, oz + Math.sin(a) * .22 + Math.cos(a) * c * .05],
      rot: [Math.PI / 2, 0, -a],
    }));
  }
  // 龙头：放在盘旋顶端，朝外
  const end = bodyPts[bodyPts.length - 1], aEnd = Math.atan2(end[2], end[0]);
  const headParts = new Pack('dragon_head');
  headParts.add('lacquer', xform(ellipsoid(.3, .26, .36, 12, 8), { pos: [0, 0, .12] }));
  headParts.add('lacquer', xform(ellipsoid(.22, .16, .26, 10, 6), { pos: [0, -.05, .42] }));
  headParts.add('deepRed', xform(ellipsoid(.2, .09, .2, 9, 5), { pos: [0, -.21, .36] }));
  headParts.add('gold', xform(ellipsoid(.16, .1, .1, 8, 5), { pos: [0, .04, .62] }));
  for (const s of [-1, 1]) {
    headParts.add('black', xform(sphere(.03, 5, 3), { pos: [s * .08, .06, .69] }));
    headParts.add('white', xform(ellipsoid(.115, .11, .08, 9, 6), { pos: [s * .2, .14, .32] }));
    headParts.add('black', xform(sphere(.06, 8, 5), { pos: [s * .2, .14, .39] }));
    headParts.add('white', xform(sphere(.02, 5, 3), { pos: [s * .2 + .025, .16, .44] }));
    headParts.add('gold', xform(torus(.13, .028, 9, 4), { pos: [s * .2, .14, .34], rot: [0, 0, 0], scale: [1, 1, .8] }));
    headParts.add('gold', xform(tube([[s * .1, .24, -.02], [s * .26, .46, -.16], [s * .38, .62, -.26], [s * .34, .76, -.4]], [.07, .06, .045, .02], { sides: 6, segments: 9 })));
    headParts.add('paleGold', xform(tube([[s * .13, .02, .65], [s * .34, .08, .76], [s * .5, -.02, .78], [s * .58, -.16, .66]], [.026, .024, .018, .01], { sides: 5, segments: 10 })));
    headParts.add('paleGold', xform(cone(.055, .16, 5), { pos: [s * .11, -.24, .44], rot: [Math.PI, 0, 0] }));
    headParts.add(s % 2 ? 'pink' : 'palePink', xform(ellipsoid(.12, .1, .16, 8, 5), { pos: [s * .3, .3, -.06], rot: [0, s * .4, 0] }));
  }
  for (let i = 0; i < 7; i++) {
    const a = -.75 + i * 1.5 / 6;
    headParts.add(i % 2 ? 'paperGold' : 'pink', xform(ellipsoid(.11, .13, .18, 7, 4), { pos: [Math.sin(a) * .34, .14 + Math.cos(a) * .26, -.18], rot: [0, a, 0] }));
  }
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) headParts.add('white', xform(cone(.03, .09, 5), { pos: [s * (.06 + i * .055), -.13, .55], rot: [Math.PI / 2, 0, 0] }));
  headParts.add('tassel', tube([[0, -.25, .4], [0, -.34, .5], [0, -.36, .64]], [.04, .03, .012], { sides: 5, segments: 5 }));
  const hx = end[0], hy = end[1] + .28, hz = end[2];
  const yaw = Math.PI / 2 - aEnd;
  for (const [mat, list] of headParts.parts) for (const geom of list) p.add(mat, xform(geom, { pos: [hx, hy, hz], rot: [0, yaw, 0] }));
  // 尾鳍
  for (const [s, mat] of [[-1, 'paperGold'], [0, 'pink'], [1, 'paleGold']]) {
    p.add(mat, xform(ellipsoid(.3, .16, .035, 8, 5), { pos: [bodyPts[0][0] - s * .08, bodyPts[0][1] - .18, bodyPts[0][2] + s * .08], rot: [0, .4 * s, s * .5] }));
  }
  return p;
}

/** 走马宫灯底座与灯亭外壳。 */
function wheelLanternBasePack() {
  const p = new Pack('wheel_lantern_base');
  p.add('stoneDark', xform(lathe([[1.6, 0], [1.6, .14], [1.42, .28], [1.14, .36]], 8)));
  p.add('stone', xform(lathe([[1.16, .36], [1.06, .48], [.9, .56]], 8)));
  p.add('snow', xform(snowMound(.98, .08, .9, 431, 10, 4), { pos: [.22, .56, .23] }));
  p.add('lacquer', xform(rbox(1.88, .28, 1.88, .05), { pos: [0, .7, 0] }));
  p.add('gold', xform(box(1.96, .06, 1.96), { pos: [0, .56, 0] }));
  p.add('gold', xform(box(1.9, .055, 1.9), { pos: [0, .86, 0] }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    p.add('lacquer', xform(cyl(.085, .11, 2.92, 10), { pos: [sx * 1.0, 2.3, sz * 1.0] }));
    p.add('gold', xform(lathe([[.13, -.045], [.15, 0], [.13, .045]], 8), { pos: [sx * 1.0, 1.12, sz * 1.0] }));
    p.add('gold', xform(lathe([[.13, -.045], [.15, 0], [.13, .045]], 8), { pos: [sx * 1.0, 3.42, sz * 1.0] }));
    p.add('stone', xform(lathe([[.24, .76], [.2, .9], [.13, 1.0]], 8), { pos: [sx * 1.0, 0, sz * 1.0] }));
    p.addParts(lanternParts('round', .58, sx * sz > 0 ? 'paperGold' : 'paperRed'), [sx * 1.26, 3.5, sz * 1.26], 0, 1);
  }
  for (const s of [-1, 1]) {
    p.add('wood', xform(rbox(2.18, .14, .16, .035), { pos: [0, 3.82, s * 1.0] }));
    p.add('wood', xform(rbox(.16, .14, 2.18, .035), { pos: [s * 1.0, 3.82, 0] }));
    p.add('gold', xform(box(2.24, .04, .19), { pos: [0, 3.92, s * 1.0] }));
  }
  // 垂幔与挂饰
  for (let i = 0; i < 4; i++) {
    const z = -.72 + i * .48;
    for (const s of [-1, 1]) {
      p.add('brocade', xform(ribbon([[0, 0, 0], [.02, -.16, 0], [-.01, -.3, 0]], .3, [1, 0, 0]), { pos: [s * 1.08, 3.8, z] }));
      p.add('gold', xform(sphere(.032, 5, 3), { pos: [s * 1.08, 3.48, z] }));
    }
  }
  p.add('roof', xform(hipRoof(3.0, 3.0, .64, { ridgeRatio: .18, curl: .26, nx: 18, nz: 8 }), { pos: [0, 3.98, 0] }));
  p.add('snow', xform(snowRoof(2.82, 2.82, .63, { ridgeRatio: .18, curl: .05, seed: 433 }), { pos: [0, 4.04, 0] }));
  p.add('lacquer', xform(lathe([[.46, 0], [.5, .12], [.36, .24], [.16, .34]], 10), { pos: [0, 4.62, 0] }));
  p.add('roof', xform(hipRoof(1.55, 1.55, .5, { ridgeRatio: .2, curl: .2, nx: 12, nz: 6 }), { pos: [0, 4.78, 0] }));
  p.add('snow', xform(snowRoof(1.4, 1.4, .49, { ridgeRatio: .2, curl: .04, seed: 435 }), { pos: [0, 4.83, 0] }));
  p.add('gold', xform(lathe([[.16, 0], [.2, .12], [.1, .24], [.03, .5]], 8), { pos: [0, 5.14, 0] }));
  p.add('gold', xform(sphere(.1, 8, 5), { pos: [0, 5.72, 0] }));
  p.add('gold', xform(torus(1.25, .05, 16, 5), { pos: [0, 1.02, 0], rot: [Math.PI / 2, 0, 0] }));
  return p;
}

/** 走马灯内胆：六面剪影灯片与骨架，运行时绕 Y 轴缓慢旋转。 */
function wheelPack() {
  const p = new Pack('lantern_wheel');
  p.add('gold', xform(cyl(.065, .065, 2.0, 8), { pos: [0, 0, 0] }));
  p.add('gold', xform(lathe([[.26, -.06], [.32, 0], [.26, .06]], 10), { pos: [0, -.98, 0] }));
  p.add('gold', xform(lathe([[.26, -.06], [.32, 0], [.26, .06]], 10), { pos: [0, .98, 0] }));
  const radius = .9, halfW = radius * Math.tan(Math.PI / 6) + .04;
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6;
    const px = Math.sin(a) * radius, pz = Math.cos(a) * radius;
    p.add('shadowWheel', xform(planeXY(halfW * 1.7, 1.62, [0, 0, 1, 1]), { pos: [px, 0, pz], rot: [0, a, 0] }));
    p.add('gold', xform(box(.04, 1.74, .04), { pos: [Math.sin(a + Math.PI / 6) * radius / Math.cos(Math.PI / 6), 0, Math.cos(a + Math.PI / 6) * radius / Math.cos(Math.PI / 6)] }));
    p.add('gold', xform(box(.055, .09, halfW * 1.8), { pos: [px, .84, pz], rot: [0, a, 0] }));
    p.add('gold', xform(box(.055, .09, halfW * 1.8), { pos: [px, -.84, pz], rot: [0, a, 0] }));
    if (i % 2 === 0) p.add('tassel', xform(cone(.055, .3, 5), { pos: [px * .96, -1.12, pz * .96] }));
  }
  return p;
}

/** 可升空的孔明灯，运行时会提取这个节点做实例网格。 */
function kongmingPack() {
  const p = new Pack('kongming');
  // 圆柱形纸罩、略收口的顶部和加厚底沿，在俯视镜头里也像一盏孔明灯而不是叶片。
  p.add('paperGold', lathe([[.25, -.44], [.32, -.41], [.35, -.08], [.34, .2], [.29, .36], [.18, .43], [.05, .44]], 10));
  p.add('paperGold', xform(torus(.27, .035, 10, 4), { pos: [0, -.44, 0], rot: [Math.PI / 2, 0, 0] }));
  p.add('paperGold', xform(torus(.2, .028, 9, 4), { pos: [0, .31, 0], rot: [Math.PI / 2, 0, 0] }));
  return p;
}

// ---------- 12. 归桥城总装 ----------
const staticPack = new Pack('NewyearStatic');

for (const gate of GATES) addGateDressing(staticPack, gate);
const PAIFANG_PLACES = [
  { x: 362, z: 347.8, yaw: 0, plaque: 0 },
  { x: 362, z: 376.8, yaw: 0, plaque: 1 },
  { x: 346.0, z: 362, yaw: Math.PI / 2, plaque: 2 },
  { x: 378.0, z: 362, yaw: Math.PI / 2, plaque: 3 },
];
for (const place of PAIFANG_PLACES) {
  mergePack(staticPack, paifangPack(place.plaque), { pos: [place.x, 0, place.z], rot: [0, place.yaw, 0] });
  // 牌楼正中前后各挂一只中国结
  for (const side of [-1, 1]) {
    const off = side * .36;
    staticPack.addParts(chineseKnotParts(1.08),
      [place.x + Math.sin(place.yaw) * off, 5.5, place.z + Math.cos(place.yaw) * off],
      side > 0 ? place.yaw : place.yaw + Math.PI, 1);
  }
}
addWallAndTowerSnow(staticPack);
addWallPaintings(staticPack);
CITY_HOUSES.forEach((house, i) => addHouseDressing(staticPack, house, i));
addHouseWindows(staticPack);
EXISTING_STALLS.forEach(([x, z, w, d, h], i) => addStallDressing(staticPack, x, z, w, d, h, i));

const SPECIAL_STALLS = [
  { kind: 'tanghulu', sign: 0, x: 352.0, z: 361.0, yaw: Math.PI / 2 },
  { kind: 'dumpling', sign: 1, x: 372.5, z: 361.0, yaw: -Math.PI / 2 },
  { kind: 'trinkets', sign: 2, x: 350.4, z: 354.8, yaw: Math.PI / 2 },
  { kind: 'tea', sign: 3, x: 372.5, z: 354.8, yaw: -Math.PI / 2 },
];
for (const stall of SPECIAL_STALLS)
  mergePack(staticPack, specialStallPack(stall.kind, stall.sign), { pos: [stall.x, 0, stall.z], rot: [0, stall.yaw, 0] });

// 糖画与炒货小推车
mergePack(staticPack, smallCartPack('sugar', 0), { pos: [345.4, 0, 369.8], rot: [0, Math.PI / 2, 0] });
mergePack(staticPack, smallCartPack('snack', 1), { pos: [368.8, 0, 379.0], rot: [0, -Math.PI / 2, 0] });
// 灯谜架、祈福墙、广场彩旗
mergePack(staticPack, riddleRackPack(), { pos: [376.0, 0, 351.8], rot: [0, 0, 0] });
mergePack(staticPack, prayerWallPack(), { pos: [352.0, 0, 388.2], rot: [0, Math.PI, 0] });
mergePack(staticPack, flagStringPack(24.4, 17, 371), { pos: [362.0, 0, 364.8], rot: [0, 0, 0] });
// 四组主题花灯底座
mergePack(staticPack, koiBasePack(), { pos: [339.5, 0, 350.2], rot: [0, 0, 0] });
mergePack(staticPack, peonyLanternPack(), { pos: [386.5, 0, 346.8], rot: [0, .45, 0] });
mergePack(staticPack, dragonBasePack(), { pos: [334.2, 0, 358.2], rot: [0, 0, 0] });
mergePack(staticPack, wheelLanternBasePack(), { pos: [371.0, 0, 372.0], rot: [0, 0, 0] });

for (const [i, [x, z]] of FIREWORK_SITES.entries())
  mergePack(staticPack, fireworkRackPack(i), { pos: [x, 0, z], rot: [0, Math.atan2(362 - x, 362 - z), 0] });

mergePack(staticPack, stagePack(), { pos: [341.2, 0, 364.4], rot: [0, Math.PI / 2, 0] });

const TREES = [
  { x: 344.0, z: 345.8, scale: .94, seed: 501, paper: 'paperRed' },
  { x: 349.2, z: 373.2, scale: .86, seed: 502, paper: 'paperGold' },
  { x: 387.4, z: 353.8, scale: .82, seed: 503, paper: 'paperRed' },
];
for (const tree of TREES) addWishingTree(staticPack, tree.x, tree.z, tree.scale, tree.seed, tree.paper);

const SNOWMEN = [
  { x: 336.2, z: 346.2, s: .96, seed: 601, hat: 'bucket', yaw: .4 },
  { x: 381.8, z: 348.4, s: .9, seed: 602, hat: 'red', yaw: -.6 },
  { x: 329.4, z: 363.0, s: .92, seed: 603, hat: 'bucket', yaw: .2 },
  { x: 396.5, z: 361.5, s: .9, seed: 604, hat: 'red', yaw: -.4 },
  { x: 332.6, z: 385.2, s: 1.0, seed: 605, hat: 'bucket', yaw: .3 },
  { x: 394.5, z: 385.8, s: .95, seed: 606, hat: 'red', yaw: -.3 },
];
for (const s of SNOWMEN) addSnowman(staticPack, s.x, s.z, s.s, s.seed, s.hat, s.yaw);

// 街面零散积雪与雪堆
const PATCHES = [
  [330, 354.5, 4.2, 1.2, 701], [348.6, 348.2, 3.1, 1.5, 702], [377.2, 353.6, 3.4, 1.2, 703], [394.0, 355.2, 3.2, 1.35, 704],
  [333.5, 362.0, 3.0, 3.7, 705], [352.6, 357.2, 1.9, 1.1, 706], [370.8, 356.6, 1.8, 1.05, 707], [345.1, 369.8, 2.5, 1.4, 708],
  [386.0, 369.8, 4.4, 1.4, 709], [336.5, 376.4, 2.5, 2.1, 710], [388.4, 377.4, 3.0, 2.0, 711], [358.0, 387.0, 4.8, 1.2, 712],
  [367.5, 339.8, 4.3, 1.2, 713], [386.0, 340.2, 3.0, 1.1, 714], [342.2, 377.6, 2.2, 1.2, 715], [369.8, 381.8, 2.4, 1.3, 716],
];
for (const [x, z, rx, rz, seed] of PATCHES) staticPack.addAt('snow', snowMound(rx, .045 + (seed % 3) * .012, rz, seed, 18, 5), [x, .02, z], seed * .7, 1);
// 灯柱脚、雪人脚与树池边的雪堆
for (const [x, z] of [[326.8, 344.6], [332.8, 350.2], [378.8, 344.6], [393.4, 350.7], [342.6, 375.2], [375.0, 375.4]])
  staticPack.addAt('snow', snowMound(.62, .14, .5, Math.round(x * 3 + z), 10, 4), [x, 0, z], 0, 1);
// 焰火架和城门口的红纸爆竹屑
for (const [i, [x, z]] of FIREWORK_SITES.entries()) addGroundPaper(staticPack, x, z, 1.25, 6, 5100 + i * 31);
for (const gate of GATES) {
  const [cx, cz] = gate.center, [nx, , nz] = gate.n;
  addGroundPaper(staticPack, cx + nx * 2.1 + nz * 3.2, cz + nz * 2.1 - nx * 3.2, 1.2, 7, 5300 + gate.pair * 13);
  addGroundPaper(staticPack, cx + nx * 2.1 - nz * 3.2, cz + nz * 2.1 + nx * 3.2, 1.2, 7, 5310 + gate.pair * 13);
}
addGroundPaper(staticPack, 341.5, 356.5, 1.8, 8, 5401);
addGroundPaper(staticPack, 373.5, 369.0, 1.8, 8, 5402);

// 花灯长街：南北街与东西街各四道花灯绳，两端立红漆灯柱。
const GARLANDS = [];
for (const [i, z] of [341.0, 353.2, 370.5, 384.2].entries())
  GARLANDS.push({ i, cx: 362, cz: z, yaw: 0, length: 11.5, seed: 810 + i, axis: 'x' });
for (const [j, x] of [339.5, 352.8, 371.2, 384.5].entries())
  GARLANDS.push({ i: 4 + j, cx: x, cz: 362, yaw: Math.PI / 2, length: 11.5, seed: 820 + j, axis: 'z' });
const postSet = new Set();
for (const g of GARLANDS) {
  for (const side of [-1, 1]) {
    const px = g.axis === 'x' ? g.cx + side * 5.75 : g.cx;
    const pz = g.axis === 'x' ? g.cz : g.cz + side * 5.75;
    const key = `${px.toFixed(1)}:${pz.toFixed(1)}`;
    if (postSet.has(key)) continue;
    postSet.add(key);
    staticPack.addParts(lanternPostParts(), [px, 0, pz], 0, 1);
  }
}

staticPack.toNode(doc, scene, buffer, 'NewyearStatic');

// 主题花灯的动态部件
const koiA = koiFishPack(451);
koiA.toNode(doc, scene, buffer, 'NewyearKoi_0', [338.65, 2.38, 350.0], -0.45);
const koiB = koiFishPack(452);
koiB.toNode(doc, scene, buffer, 'NewyearKoi_1', [340.45, 2.08, 350.5], Math.PI + 0.35);
dragonPack().toNode(doc, scene, buffer, 'NewyearDragon', [334.2, 2.45, 358.2], 0.6);
wheelPack().toNode(doc, scene, buffer, 'NewyearLanternWheel', [371.0, 2.52, 372.0], 0);
kongmingPack().toNode(doc, scene, buffer, 'NewyearKongming');

// 三张可翻面的大灯谜牌（正面谜面、背面谜底）
const RIDDLE_BOARDS = 3;
for (let i = 0; i < RIDDLE_BOARDS; i++) {
  const cellRect = index => {
    const col = index % 4, row = Math.floor(index / 4);
    return uvRectSize(col * 256, row * 1024 / 3, 256, 1024 / 3, 1024, 1024);
  };
  const parts = new Pack('riddle_card');
  for (const [mat, geom] of riddleCardParts(cellRect(i), cellRect(RIDDLES.length + i))) parts.add(mat, geom);
  parts.toNode(doc, scene, buffer, `NewyearRiddle_${i}`, [376.0 + (i - 1) * 1.42, 2.38, 351.98], 0);
}
// 祈福大牌挂在祈福墙前
const prayerPlaque = new Pack('prayer_plaque');
for (const [mat, geom] of prayerPlaqueParts()) prayerPlaque.add(mat, geom);
prayerPlaque.toNode(doc, scene, buffer, 'NewyearPrayerPlaque', [352.0, 2.8, 387.82], Math.PI);

for (const g of GARLANDS) {
  const parts = garlandPack(g.length, g.seed);
  parts.toNode(doc, scene, buffer, `NewyearGarland_${g.i}`, [g.cx, 5.15, g.cz], g.yaw);
}

const lionA = lionPack(901, 'paperGold');
const nodeA = lionA.toNode(doc, scene, buffer, 'NewyearLion_0', [341.32, .52, 363.62], Math.PI / 2);
nodeA.setScale([.95, .95, .95]);
const lionB = lionPack(902, 'paperRed');
const nodeB = lionB.toNode(doc, scene, buffer, 'NewyearLion_1', [341.64, .52, 365.28], Math.PI / 2);
nodeB.setScale([.88, .88, .88]);

// ---------- 13. 写出 ----------
fs.mkdirSync(path.dirname(output), { recursive: true });
await doc.transform(dedup(), prune({ keepLeaves: true }), quantize({ pattern: /^(POSITION|NORMAL|TEXCOORD_\d+)$/ }));
await io.write(output, doc);
const stat = fs.statSync(output);
let triangles = 0, vertices = 0;
for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
  triangles += (prim.getIndices()?.getCount() ?? prim.getAttribute('POSITION')?.getCount() ?? 0) / 3;
  vertices += prim.getAttribute('POSITION')?.getCount() ?? 0;
}
const manifest = {
  source: 'generated by tools/models/build-newyear-city.mjs',
  license: 'SEE LICENSE IN ../../LICENSE',
  file: path.basename(output),
  bytes: stat.size,
  triangles,
  vertices,
  fireworkSites: FIREWORK_SITES.map(([x, z]) => ({ x, z })),
  riddleCount: RIDDLE_BOARDS,
  nodes: root.listNodes().map(n => n.getName()).filter(Boolean),
  textures: root.listTextures().map(t => t.getName()),
  materials: root.listMaterials().map(m => m.getName()),
};
fs.writeFileSync(path.join(path.dirname(output), 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({ output, bytes: stat.size, nodes: root.listNodes().length, meshes: root.listMeshes().length, triangles, vertices, textures: root.listTextures().length, materials: root.listMaterials().length }));
