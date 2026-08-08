/**
 * 产品树「同名双记录」绑定验证脚本（离线，无需启后端）。
 *
 * 背景：原站 hmnmt.com 的聚醚胺页 / 脂环胺页会展示同一批型号（HM6611~HM6620）但数据不同，
 * 稀释剂的 HM621 / HM501 亦同时出现在两个系列。本地按 sub_series 建成「同名双记录」，
 * 前端详情绑定必须能按 name + sub_series 命中正确版本，且列表不能把两条去重成一条。
 *
 * 用法： node frontend/scripts/verify_product_tree.mjs
 * 退出码：0 = 全部通过；1 = 存在失败断言。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildProductTree,
  collectProducts,
  findNodeByPath,
  findCategoryNode,
  findProductNodeByProductId,
  walkTree,
} from '../src/data/productTree.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.resolve(__dirname, '../../backend/products_full.json');

/** 与 store/site.js 保持一致的隐藏分类 */
const HIDDEN_CATEGORIES = ['化工中间体', '化工试剂'];

/** 需要验证的同名双记录：型号 -> 期望的两个 sub_series */
const DUAL_EXPECT = {
  HM6611: ['聚醚胺固化剂', '脂环胺固化剂'],
  HM6613: ['聚醚胺固化剂', '脂环胺固化剂'],
  HM6614: ['聚醚胺固化剂', '脂环胺固化剂'],
  HM6615: ['聚醚胺固化剂', '脂环胺固化剂'],
  HM6616: ['聚醚胺固化剂', '脂环胺固化剂'],
  HM6617: ['聚醚胺固化剂', '脂环胺固化剂'],
  HM6618: ['聚醚胺固化剂', '脂环胺固化剂'],
  HM6619: ['聚醚胺固化剂', '脂环胺固化剂'],
  HM6620: ['聚醚胺固化剂', '脂环胺固化剂'],
  HM621: ['高纯度活性稀释剂', '低卤素活性稀释剂'],
  HM501: ['高纯度活性稀释剂', '单双以及多官能团特种稀释剂'],
};

let failures = 0;
let checks = 0;

/**
 * 断言辅助。
 * @param {boolean} cond 条件
 * @param {string} msg 描述
 * @param {string} detail 失败时补充信息
 */
function assert(cond, msg, detail = '') {
  checks += 1;
  if (cond) {
    console.log(`  ✓ ${msg}`);
  } else {
    failures += 1;
    console.log(`  ✗ ${msg}${detail ? '  ->  ' + detail : ''}`);
  }
}

/** 载入产品并补齐 id（线上由 /api/site/full 从 site.db 返回自增 id，此处按序号模拟） */
function loadProducts() {
  const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
  return raw
    .map((p, i) => ({ ...p, id: i + 1 }))
    .filter((p) => !HIDDEN_CATEGORIES.includes(p.category));
}

const products = loadProducts();
const roots = buildProductTree(products);

console.log('='.repeat(78));
console.log('产品树同名双记录绑定验证');
console.log('='.repeat(78));
console.log(`数据源: ${DATA_FILE}`);
console.log(`可见产品数: ${products.length}   分类根节点数: ${roots.length}\n`);

/* ---------------------------------------------------------------- 1. 节点 id 唯一 */
console.log('[1] 树节点 id 唯一性');
const idSeen = new Map();
const dupIds = [];
roots.forEach((r) =>
  walkTree(r, (n) => {
    if (idSeen.has(n.id)) dupIds.push(n.id);
    else idSeen.set(n.id, n);
  }),
);
assert(dupIds.length === 0, `无重复节点 id（共 ${idSeen.size} 个节点）`, dupIds.join(', '));

/* ------------------------------------------------- 2. 叶子节点均携带 subSeries 字段 */
console.log('\n[2] 产品叶子节点携带 subSeries');
const leaves = [];
roots.forEach((r) => walkTree(r, (n) => n.type === 'product' && n.resolvedProduct && leaves.push(n)));
const missingSub = leaves.filter(
  (n) => n.subSeries === undefined && (n.resolvedProduct.sub_series || '') !== '',
);
assert(
  missingSub.length === 0,
  `${leaves.length} 个产品叶子中，有 sub_series 的均已带上 subSeries`,
  missingSub.map((n) => n.label).join(', '),
);
const wrongSub = leaves.filter(
  (n) => n.subSeries !== undefined && n.subSeries !== (n.resolvedProduct.sub_series || ''),
);
assert(
  wrongSub.length === 0,
  'subSeries 与 resolvedProduct.sub_series 完全一致',
  wrongSub.map((n) => `${n.label}(${n.subSeries}≠${n.resolvedProduct.sub_series})`).join(', '),
);

/* ------------------------------------------------------- 3. 同名双记录两页各自命中 */
console.log('\n[3] 同名双记录：两个页面各命中正确版本');
for (const [model, expectSubs] of Object.entries(DUAL_EXPECT)) {
  const hits = leaves.filter((n) => n.label === model);
  const gotSubs = hits.map((n) => n.resolvedProduct.sub_series).sort();
  const want = [...expectSubs].sort();
  const ok =
    hits.length === 2 && JSON.stringify(gotSubs) === JSON.stringify(want) &&
    hits[0].resolvedProduct.id !== hits[1].resolvedProduct.id;
  assert(ok, `${model.padEnd(8)} 树中 2 个叶子 → ${gotSubs.join(' / ')}`, `实得 ${hits.length} 条: ${gotSubs.join(' / ')}`);
}

/* -------------------------------------- 4. 模拟详情路由 /products/:slug/:id 解析 */
console.log('\n[4] 模拟详情路由解析（ProductCenter.vue 按 route id 取产品）');
for (const [model, expectSubs] of Object.entries(DUAL_EXPECT)) {
  const hits = leaves.filter((n) => n.label === model);
  let ok = hits.length === 2;
  const detail = [];
  for (const n of hits) {
    const pid = n.resolvedProduct.id;
    const resolved = products.find((p) => String(p.id) === String(pid)) || null;
    const node = findProductNodeByProductId(roots, pid);
    const good =
      resolved &&
      resolved.name === model &&
      resolved.sub_series === n.resolvedProduct.sub_series &&
      node &&
      node.id === n.id;
    if (!good) ok = false;
    detail.push(`${n.resolvedProduct.sub_series}#${pid}=${resolved ? resolved.sub_series : 'null'}`);
  }
  assert(ok, `${model.padEnd(8)} 两条详情各自解析回正确版本`, detail.join(' , '));
  if (ok && expectSubs.includes('脂环胺固化剂')) {
    const poly = hits.find((n) => n.resolvedProduct.sub_series === '聚醚胺固化剂').resolvedProduct;
    const cyc = hits.find((n) => n.resolvedProduct.sub_series === '脂环胺固化剂').resolvedProduct;
    const polySpecs = (poly.specs || []).length;
    const cycSpecs = (cyc.specs || []).length;
    assert(
      polySpecs > 0 && cycSpecs > 0 && JSON.stringify(poly.specs) !== JSON.stringify(cyc.specs),
      `${model.padEnd(8)} 两版规格内容不同（聚醚胺 ${polySpecs} 条 / 脂环胺 ${cycSpecs} 条）`,
      `poly=${polySpecs} cyc=${cycSpecs}`,
    );
  }
}

/* -------------------------------------------- 5. 骨架 product 节点（苯甲醇）仍能绑定 */
// 苯甲醇是环氧稀释剂根下的直属叶子（原站 useBaseData 即如此），path='benzylAlcohol'
console.log('\n[5] 骨架硬编码 product 节点绑定（回归）');
const benzyl = findNodeByPath(roots, 'benzylAlcohol');
assert(!!benzyl, '存在 苯甲醇 (path=benzylAlcohol) 节点');
assert(
  !!(benzyl && benzyl.type === 'product' && benzyl.resolvedProduct && benzyl.resolvedProduct.name === '苯甲醇'),
  '苯甲醇 骨架节点仍正确绑定到产品',
  benzyl && benzyl.resolvedProduct ? benzyl.resolvedProduct.name : 'unresolved',
);

/* ------------------------------------------ 6. collectProducts 不会把双记录去重掉 */
console.log('\n[6] collectProducts 分类聚合无丢失');
let collectedTotal = 0;
for (const root of roots) {
  const cat = root.category;
  const inCat = products.filter((p) => (p.category_zh || p.category) === cat);
  const collected = collectProducts(root);
  collectedTotal += collected.length;
  assert(
    collected.length === inCat.length,
    `${cat.padEnd(8)} 聚合 ${collected.length} 条 = 数据源 ${inCat.length} 条`,
    `collected=${collected.length} source=${inCat.length}`,
  );
}
assert(
  collectedTotal === products.length,
  `全部分类聚合合计 ${collectedTotal} 条 = 可见产品 ${products.length} 条`,
  `${collectedTotal} vs ${products.length}`,
);

/* ------------------------------------------------- 7. 固化剂 / 稀释剂 两页各自完整 */
console.log('\n[7] 双记录所在系列节点各自完整');
const PAGE_CHECK = [
  ['固化剂', '聚醚胺固化剂'],
  ['固化剂', '脂环胺固化剂'],
  ['环氧稀释剂', '高纯度活性稀释剂'],
  ['环氧稀释剂', '低卤素活性稀释剂'],
  ['环氧稀释剂', '单双以及多官能团特种稀释剂'],
];
for (const [cat, ss] of PAGE_CHECK) {
  const root = findCategoryNode(roots, cat);
  let seriesNode = null;
  if (root) walkTree(root, (n) => {
    if (!seriesNode && n.type === 'series' && n.subSeries === ss) seriesNode = n;
  });
  const expect = products.filter(
    (p) => (p.category_zh || p.category) === cat && p.sub_series === ss,
  ).length;
  const got = seriesNode ? (seriesNode.children || []).length : -1;
  assert(got === expect, `${cat}/${ss} 系列 ${got} 条 = 数据源 ${expect} 条`, `got=${got} expect=${expect}`);
}

console.log('\n' + '='.repeat(78));
console.log(`断言 ${checks} 项，失败 ${failures} 项  ->  ${failures === 0 ? 'IS_PASS: YES' : 'IS_PASS: NO'}`);
console.log('='.repeat(78));
process.exit(failures === 0 ? 0 : 1);
