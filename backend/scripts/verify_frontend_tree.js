/**
 * 用「前端真实的 buildProductTree」对 products_full.json 做可见性校验。
 *
 * 目的：确保 backend/products_full.json 中的每一个产品，都能在前端 5 个分类
 * Tab 的产品树里被真正挂载出来（不可见 = 用户点不到 = 与原站不 1:1）。
 *
 * 用法：node scripts/verify_frontend_tree.js
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const FULL_PATH = path.join(ROOT, 'backend', 'products_full.json');
const TREE_MODULE = path.join(ROOT, 'frontend', 'src', 'data', 'productTree.js');

/**
 * 递归收集树中所有 product 叶子节点绑定到的产品名。
 * @param {object} node 树节点
 * @param {Set<string>} acc 结果累加器
 * @returns {void}
 */
function collectBoundProducts(node, acc) {
  if (!node || typeof node !== 'object') return;
  const bound = node.resolvedProduct || (node.type === 'product' ? node.product : null);
  if (bound && bound.name) acc.add(bound.name);
  if (Array.isArray(node.products)) {
    node.products.forEach((p) => {
      if (p && p.name) acc.add(p.name);
    });
  }
  if (Array.isArray(node.children)) {
    node.children.forEach((c) => collectBoundProducts(c, acc));
  }
}

async function main() {
  const products = JSON.parse(fs.readFileSync(FULL_PATH, 'utf8'));
  // 前端产品对象来自 /api/site/full，字段名与 products_full.json 一致
  const mod = await import(pathToFileURL(TREE_MODULE).href);
  const { buildProductTree, CATEGORY_ORDER } = mod;

  if (typeof buildProductTree !== 'function') {
    throw new Error('productTree.js 未导出 buildProductTree');
  }

  const tree = buildProductTree(products);
  const roots = Array.isArray(tree) ? tree : [tree];

  console.log(
    '分类 Tab 数:',
    roots.length,
    '=>',
    roots.map((r) => r.category || r.label).join(' | '),
  );
  console.log('CATEGORY_ORDER:', CATEGORY_ORDER.join(' | '));

  const visible = new Set();
  roots.forEach((r) => collectBoundProducts(r, visible));

  console.log('产品总数:', products.length);
  console.log('树上可见产品数:', visible.size);

  const invisible = products.filter((p) => !visible.has(p.name));
  if (invisible.length === 0) {
    console.log('✅ 全部产品均可在前端产品树中访问');
  } else {
    console.log(`❌ 不可见产品 ${invisible.length} 个:`);
    const byCat = {};
    invisible.forEach((p) => {
      const k = `${p.category} / ${p.sub_series || '(空)'}`;
      (byCat[k] = byCat[k] || []).push(p.name);
    });
    Object.entries(byCat).forEach(([k, v]) => {
      console.log(`   ${k} [${v.length}]: ${v.join(', ')}`);
    });
  }

  // 逐分类统计
  console.log('--- 各分类可见性 ---');
  for (const cat of CATEGORY_ORDER) {
    const all = products.filter((p) => p.category === cat);
    const vis = all.filter((p) => visible.has(p.name));
    console.log(`${cat}: ${vis.length}/${all.length}`);
  }

  process.exitCode = invisible.length === 0 ? 0 : 1;
}

main().catch((err) => {
  console.error('校验失败:', err.message);
  process.exitCode = 2;
});
