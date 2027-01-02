// 从图鉴维护的春节原创模型制作源重建游戏发布资源，并可用 --check 逐字节核对。
// 图鉴位置默认 /root/workspace/renrenmmo-3dview，可用 MATERIAL_VIEWER 指定。
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { materialBatch } from './material-store.mjs';

const viewer = path.resolve(process.env.MATERIAL_VIEWER || path.join(import.meta.dirname, '../../../renrenmmo-3dview'));
const recipe = path.join(viewer, 'scripts/spring-festival.mjs');
if (!fs.existsSync(recipe)) throw Error('缺少图鉴制作源：' + recipe + '（请安装 renrenmmo-3dview 或设置 MATERIAL_VIEWER）');
const { buildSpringFestival } = await import(pathToFileURL(recipe));
const check = process.argv.includes('--check');
const outputIndex = process.argv.indexOf('--output');
if (outputIndex >= 0 && (!process.argv[outputIndex + 1] || process.argv[outputIndex + 1].startsWith('--')))
  throw Error('--output 需要独立输出目录');
const outRoot = outputIndex < 0 ? null : path.resolve(process.argv[outputIndex + 1]);
const batch = materialBatch(path.join(viewer, 'generated/spring-festival'), [viewer]);
const modelsOut = batch.output(outRoot ? path.join(outRoot, 'public/models') : new URL('../../packages/client/public/models/', import.meta.url));
const uiOut = batch.output(outRoot ? path.join(outRoot, 'public/ui') : new URL('../../packages/client/public/ui/', import.meta.url));
const sha = data => createHash('sha256').update(data).digest('hex');
const recipeBytes = fs.readFileSync(recipe);
const built = await buildSpringFestival();
const manifest = {
  version: 1,
  recipe: { file: 'scripts/spring-festival.mjs', sha256: sha(recipeBytes) },
  files: {},
};
for (const [name, { bytes, stats }] of built.models) {
  manifest.files[name] = { sha256: sha(bytes), bytes: bytes.length, ...stats };
  if (check) {
    const file = modelsOut.file(name);
    if (!fs.existsSync(file) || !fs.readFileSync(file).equals(bytes)) throw Error('春节模型与图鉴不一致：' + name);
  } else modelsOut.write(name, bytes);
}
for (const [name, bytes] of built.ui) {
  manifest.files[name] = { sha256: sha(bytes), bytes: bytes.length };
  if (check) {
    const file = uiOut.file(name);
    if (!fs.existsSync(file) || !fs.readFileSync(file).equals(bytes)) throw Error('春节界面图与图鉴不一致：' + name);
  } else uiOut.write(name, bytes);
}
const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2) + '\n');
if (check) {
  const file = modelsOut.file('spring-festival-manifest.json');
  if (!fs.existsSync(file) || !fs.readFileSync(file).equals(manifestBytes)) throw Error('春节模型清单不一致');
} else {
  modelsOut.write('spring-festival-manifest.json', manifestBytes);
  batch.commit();
}
const summary = [...built.models].map(([name, { bytes, stats }]) => `${name} ${(bytes.length / 1024).toFixed(1)} KiB ${stats.triangles} 三角`).join('，');
console.log(check ? '已核对' : '已生成', '春节原创模型：', summary, '，界面图', built.ui.size, '张');
