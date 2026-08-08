// ============================================================================
// probe_slug_map.mjs — 探针：authoritative.json 的 slug ↔ site.db 产品 的映射核对
// ----------------------------------------------------------------------------
// 只读脚本，不写任何存储。用于在正式导入前确认：
//   1) 原站 31 个产品 slug 是否都能在统一产品树里找到对应叶子；
//   2) 每个叶子是否都绑定到了唯一的 site.db 产品行；
//   3) 14 张系列表的 slug 是否都能在树里找到对应的 group/series 节点；
//   4) 18 个 nodeContent slug 是否都能在树里找到对应节点。
//
// 映射链路完全复用前端权威实现（frontend/src/data/productTree.js 的
// buildProductTree），不在本脚本内另写一套匹配规则，避免出现第二套真相。
// ============================================================================

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = path.resolve(HERE, '..');
const REPO_DIR = path.resolve(BACKEND_DIR, '..');
const DB_PATH = path.join(BACKEND_DIR, 'site.db');
const TREE_MODULE = path.join(REPO_DIR, 'frontend', 'src', 'data', 'productTree.js');
const AUTH_ZH = '/tmp/orig_extract/authoritative.json';
const AUTH_EN = '/tmp/orig_extract/authoritative.en.json';

/**
 * 读取 site.db 中的全部产品（仅取映射所需字段）。
 * @returns {Array<object>} 产品行数组
 */
function loadProducts() {
  const db = new DatabaseSync(DB_PATH);
  const rows = db
    .prepare('SELECT id, category, name, name_en, sub_series FROM products ORDER BY id')
    .all();
  db.close();
  return rows;
}

/**
 * 深度优先遍历树，收集所有节点。
 * @param {Array<object>} roots 根节点数组
 * @returns {Array<object>} 全部节点
 */
function flatten(roots) {
  const out = [];
  const walk = (n) => {
    if (!n) return;
    out.push(n);
    (n.children || []).forEach(walk);
  };
  roots.forEach(walk);
  return out;
}

const { buildProductTree } = await import(pathToFileURL(TREE_MODULE).href);

const products = loadProducts();
const roots = buildProductTree(products);
const nodes = flatten(roots);

const auth = JSON.parse(readFileSync(AUTH_ZH, 'utf8'));
const authEn = JSON.parse(readFileSync(AUTH_EN, 'utf8'));

// —— 按 path 建索引；同 path 可能出现多次（同型号双系列），全部记录下来
const byPath = new Map();
for (const n of nodes) {
  if (!n.path) continue;
  if (!byPath.has(n.path)) byPath.set(n.path, []);
  byPath.get(n.path).push(n);
}

console.log('=== 树规模 ===');
console.log('roots:', roots.length, '| nodes:', nodes.length, '| db products:', products.length);
console.log(
  'product leaves:',
  nodes.filter((n) => n.type === 'product').length,
  '| resolved:',
  nodes.filter((n) => n.type === 'product' && n.resolvedProduct).length,
);

console.log('\n=== 1) products slug → DB 行 ===');
const productSlugs = Object.keys(auth.products);
let ok = 0;
const problems = [];
for (const slug of productSlugs) {
  const hits = (byPath.get(slug) || []).filter((n) => n.type === 'product');
  if (!hits.length) {
    problems.push(`${slug}: 树中无 product 叶子`);
    continue;
  }
  const resolved = hits.filter((n) => n.resolvedProduct);
  if (!resolved.length) {
    problems.push(`${slug}: 叶子存在但未绑定 DB 产品 (code=${hits[0].code})`);
    continue;
  }
  const ids = [...new Set(resolved.map((n) => n.resolvedProduct.id))];
  if (ids.length > 1) {
    problems.push(`${slug}: 命中多个 DB 产品 id=${ids.join(',')}`);
    continue;
  }
  ok += 1;
}
console.log(`命中 ${ok}/${productSlugs.length}`);
problems.forEach((p) => console.log('  ✗', p));

console.log('\n=== 2) seriesTables slug → 树节点 ===');
const seriesSlugs = Object.keys(auth.seriesTables);
const seriesMiss = [];
for (const slug of seriesSlugs) {
  const hits = byPath.get(slug) || [];
  if (!hits.length) seriesMiss.push(slug);
  else console.log(`  ✓ ${slug} → ${hits.map((h) => `${h.type}:${h.label}`).join(' | ')}`);
}
console.log(`命中 ${seriesSlugs.length - seriesMiss.length}/${seriesSlugs.length}`);
seriesMiss.forEach((s) => console.log('  ✗', s, '树中无节点'));

console.log('\n=== 3) nodeContent slug → 树节点 ===');
const ncSlugs = Object.keys(auth.nodeContent);
const ncMiss = [];
for (const slug of ncSlugs) {
  const hits = byPath.get(slug) || [];
  if (!hits.length) ncMiss.push(slug);
}
console.log(`命中 ${ncSlugs.length - ncMiss.length}/${ncSlugs.length}`);
ncMiss.forEach((s) => console.log('  ✗', s, '树中无节点'));

console.log('\n=== 4) 中英数据包 slug 对齐 ===');
const zhSet = new Set(productSlugs);
const enSet = new Set(Object.keys(authEn.products));
const onlyZh = [...zhSet].filter((s) => !enSet.has(s));
const onlyEn = [...enSet].filter((s) => !zhSet.has(s));
console.log('zh only:', onlyZh.length ? onlyZh.join(',') : '(无)');
console.log('en only:', onlyEn.length ? onlyEn.join(',') : '(无)');

console.log('\n=== 5) slug → DB 明细 ===');
for (const slug of productSlugs) {
  const hit = (byPath.get(slug) || []).find((n) => n.type === 'product' && n.resolvedProduct);
  const p = hit?.resolvedProduct;
  console.log(
    `  ${slug.padEnd(22)} id=${String(p?.id ?? '-').padStart(4)} name=${p?.name ?? '(未绑定)'}`,
  );
}

const pass = problems.length === 0 && seriesMiss.length === 0;
console.log(`\nIS_PASS: ${pass ? 'YES' : 'NO'}`);
