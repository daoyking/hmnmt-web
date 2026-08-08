// ============================================================================
// verify_authoritative.mjs — 逐字段零漂移校验（本轮核心验收项）
// ----------------------------------------------------------------------------
// 把 backend/site.db 里灌入的原站数据与 /tmp/orig_extract/authoritative(.en).json
// 逐字段、逐字符比对。任何一个字符不同即 FAIL，并打印：
//   字段路径 / 首个差异字符下标 / 该字符两侧上下文 / 双方码点
//
// 覆盖范围：
//   A. products    31 款 × 8 个字段（detailComponent/title/descriptions/table/
//                  collapse/packaging/intro/titleNote），中英各一份
//   B. seriesTables 14 slug / 15 张表（含 hmEpoxyResin 一对多）× columns/rows
//   C. nodeContent  18 节点 × title/description/titleKey/descriptionKey/
//                   descriptionNote + 系列节点级 collapse
//   D. 三存储一致性 site.db ↔ products_full.json ↔ products_seed.json
//
// 用法：node backend/scripts/verify_authoritative.mjs
// ============================================================================

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = path.resolve(HERE, '..');
const REPO_DIR = path.resolve(BACKEND_DIR, '..');

const DB_PATH = path.join(BACKEND_DIR, 'site.db');
const FULL_JSON = path.join(BACKEND_DIR, 'products_full.json');
const SEED_JSON = path.join(BACKEND_DIR, 'products_seed.json');
const TREE_MODULE = path.join(REPO_DIR, 'frontend', 'src', 'data', 'productTree.js');
const AUTH_ZH = '/tmp/orig_extract/authoritative.json';
const AUTH_EN = '/tmp/orig_extract/authoritative.en.json';

const MIRROR_COLUMNS = [
  'detail_component',
  'detail_title',
  'detail_title_en',
  'descriptions_json',
  'descriptions_en_json',
  'table_json',
  'table_en_json',
  'collapse_json',
  'collapse_en_json',
  'detail_packaging',
  'detail_packaging_en',
  'intro_json',
  'intro_en_json',
  'title_note_json',
  'title_note_en_json',
];

const failures = [];

/**
 * 记录一条差异。
 * @param {string} scope 归类（products / seriesTables / …）
 * @param {string} pathStr 字段路径
 * @param {string} detail 差异描述
 * @returns {void}
 */
function fail(scope, pathStr, detail) {
  failures.push({ scope, path: pathStr, detail });
}

/**
 * 把值渲染成可读片段。
 * @param {*} v 值
 * @returns {string} 片段
 */
function brief(v) {
  if (v === null) return 'null';
  if (v === undefined) return 'undefined';
  if (typeof v === 'string') return JSON.stringify(v.length > 80 ? v.slice(0, 80) + '…' : v);
  return JSON.stringify(v);
}

/**
 * 定位两个字符串的首个差异位置，并给出上下文与码点。
 * @param {string} a 期望值（数据包）
 * @param {string} b 实际值（数据库）
 * @returns {string} 差异描述
 */
function strDiff(a, b) {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i += 1;
  const ca = a[i];
  const cb = b[i];
  const ctx = (s) => JSON.stringify(s.slice(Math.max(0, i - 12), i + 12));
  const cp = (c) => (c === undefined ? '(越界)' : `U+${c.codePointAt(0).toString(16).toUpperCase()}`);
  return [
    `首差下标 ${i}（长度 期望${a.length} / 实际${b.length}）`,
    `期望字符 ${cp(ca)} 上下文 ${ctx(a)}`,
    `实际字符 ${cp(cb)} 上下文 ${ctx(b)}`,
  ].join(' | ');
}

/**
 * 递归逐字符比对，任何差异都记为 FAIL。
 * @param {string} scope 归类
 * @param {string} pathStr 字段路径
 * @param {*} expected 期望（数据包）
 * @param {*} actual 实际（数据库）
 * @returns {void}
 */
function deepEqual(scope, pathStr, expected, actual) {
  if (expected === null || expected === undefined) {
    if (actual !== null && actual !== undefined) {
      fail(scope, pathStr, `期望空值，实际 ${brief(actual)}`);
    }
    return;
  }
  if (actual === null || actual === undefined) {
    fail(scope, pathStr, `期望 ${brief(expected)}，实际空值`);
    return;
  }
  if (typeof expected === 'string') {
    if (typeof actual !== 'string') {
      fail(scope, pathStr, `类型不符：期望 string，实际 ${typeof actual}`);
      return;
    }
    if (expected !== actual) fail(scope, pathStr, strDiff(expected, actual));
    return;
  }
  if (typeof expected === 'number' || typeof expected === 'boolean') {
    if (expected !== actual) fail(scope, pathStr, `期望 ${brief(expected)}，实际 ${brief(actual)}`);
    return;
  }
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) {
      fail(scope, pathStr, `类型不符：期望 array，实际 ${typeof actual}`);
      return;
    }
    if (expected.length !== actual.length) {
      fail(scope, pathStr, `数组长度不符：期望 ${expected.length}，实际 ${actual.length}`);
    }
    const n = Math.min(expected.length, actual.length);
    for (let i = 0; i < n; i += 1) deepEqual(scope, `${pathStr}[${i}]`, expected[i], actual[i]);
    return;
  }
  // object
  const ek = Object.keys(expected);
  const ak = Object.keys(actual);
  for (const k of ek) deepEqual(scope, `${pathStr}.${k}`, expected[k], actual[k]);
  for (const k of ak) {
    if (!ek.includes(k) && actual[k] !== null && actual[k] !== undefined) {
      fail(scope, `${pathStr}.${k}`, `数据包无此字段，库中却有 ${brief(actual[k])}`);
    }
  }
}

/**
 * 解析 JSON 列，空值返回 null。
 * @param {string|null} s 列值
 * @param {string} where 出错时的定位信息
 * @returns {*} 解析结果
 */
function parseCol(s, where) {
  if (s === null || s === undefined) return null;
  try {
    return JSON.parse(s);
  } catch {
    fail('json', where, `列值不是合法 JSON：${brief(s)}`);
    return null;
  }
}

// ---------------------------------------------------------------------------
const auth = JSON.parse(fs.readFileSync(AUTH_ZH, 'utf8'));
const authEn = JSON.parse(fs.readFileSync(AUTH_EN, 'utf8'));
const db = new DatabaseSync(DB_PATH);

const products = db.prepare('SELECT * FROM products ORDER BY id').all();
const { buildProductTree } = await import(pathToFileURL(TREE_MODULE).href);
const slugMap = new Map();
{
  const walk = (n) => {
    if (!n) return;
    if (n.type === 'product' && n.path && n.resolvedProduct && !slugMap.has(n.path)) {
      slugMap.set(n.path, n.resolvedProduct);
    }
    (n.children || []).forEach(walk);
  };
  buildProductTree(products).forEach(walk);
}
const byId = new Map(products.map((p) => [p.id, p]));

// ---- A. products ----------------------------------------------------------
let checkedProducts = 0;
for (const [slug, zh] of Object.entries(auth.products)) {
  const mapped = slugMap.get(slug);
  if (!mapped) {
    fail('products', slug, '数据包 slug 在产品树中未解析到任何产品行');
    continue;
  }
  const row = byId.get(mapped.id);
  if (!row) {
    fail('products', slug, `映射到 id=${mapped.id}，但库中无此行`);
    continue;
  }
  const en = authEn.products[slug] || {};
  const P = `${slug}(id=${row.id})`;

  deepEqual('products', `${P}.detailComponent`, zh.detailComponent, row.detail_component);
  deepEqual('products', `${P}.title`, zh.title, row.detail_title);
  deepEqual('products', `${P}.title#en`, en.title, row.detail_title_en);
  deepEqual(
    'products',
    `${P}.descriptions`,
    zh.descriptions,
    parseCol(row.descriptions_json, `${P}.descriptions_json`),
  );
  deepEqual(
    'products',
    `${P}.descriptions#en`,
    en.descriptions,
    parseCol(row.descriptions_en_json, `${P}.descriptions_en_json`),
  );
  deepEqual('products', `${P}.table`, zh.table, parseCol(row.table_json, `${P}.table_json`));
  deepEqual(
    'products',
    `${P}.table#en`,
    en.table,
    parseCol(row.table_en_json, `${P}.table_en_json`),
  );
  deepEqual(
    'products',
    `${P}.collapse`,
    zh.collapse,
    parseCol(row.collapse_json, `${P}.collapse_json`),
  );
  deepEqual(
    'products',
    `${P}.collapse#en`,
    en.collapse,
    parseCol(row.collapse_en_json, `${P}.collapse_en_json`),
  );
  deepEqual('products', `${P}.packaging`, zh.packaging, row.detail_packaging);
  deepEqual('products', `${P}.packaging#en`, en.packaging, row.detail_packaging_en);
  deepEqual('products', `${P}.intro`, zh.intro, parseCol(row.intro_json, `${P}.intro_json`));
  deepEqual(
    'products',
    `${P}.intro#en`,
    en.intro,
    parseCol(row.intro_en_json, `${P}.intro_en_json`),
  );
  deepEqual(
    'products',
    `${P}.titleNote`,
    zh.titleNote,
    parseCol(row.title_note_json, `${P}.title_note_json`),
  );
  deepEqual(
    'products',
    `${P}.titleNote#en`,
    en.titleNote,
    parseCol(row.title_note_en_json, `${P}.title_note_en_json`),
  );
  checkedProducts += 1;
}

// ---- B. seriesTables ------------------------------------------------------
const seriesRows = db.prepare('SELECT * FROM series_tables ORDER BY slug, seq').all();
const seriesBySlug = new Map();
for (const r of seriesRows) {
  if (!seriesBySlug.has(r.slug)) seriesBySlug.set(r.slug, []);
  seriesBySlug.get(r.slug).push(r);
}
let checkedTables = 0;
for (const [slug, zh] of Object.entries(auth.seriesTables)) {
  const en = authEn.seriesTables[slug] || {};
  const rows = seriesBySlug.get(slug) || [];
  const zhTables = Array.isArray(zh.tables) ? zh.tables : [];
  if (rows.length !== zhTables.length) {
    fail('seriesTables', slug, `表数量不符：期望 ${zhTables.length}，实际 ${rows.length}`);
  }
  zhTables.forEach((tbl, i) => {
    const r = rows[i];
    if (!r) {
      fail('seriesTables', `${slug}[${i}]`, '库中缺少该表');
      return;
    }
    const enTbl = (Array.isArray(en.tables) ? en.tables : [])[i] || {};
    deepEqual('seriesTables', `${slug}[${i}].title`, zh.title, r.title);
    deepEqual('seriesTables', `${slug}[${i}].title#en`, en.title, r.title_en);
    deepEqual(
      'seriesTables',
      `${slug}[${i}].columns`,
      tbl.columns,
      parseCol(r.columns_json, `${slug}[${i}].columns_json`),
    );
    deepEqual(
      'seriesTables',
      `${slug}[${i}].rows`,
      tbl.rows,
      parseCol(r.rows_json, `${slug}[${i}].rows_json`),
    );
    deepEqual(
      'seriesTables',
      `${slug}[${i}].columns#en`,
      enTbl.columns,
      parseCol(r.columns_en_json, `${slug}[${i}].columns_en_json`),
    );
    deepEqual(
      'seriesTables',
      `${slug}[${i}].rows#en`,
      enTbl.rows,
      parseCol(r.rows_en_json, `${slug}[${i}].rows_en_json`),
    );
    checkedTables += 1;
  });
}

// ---- C. nodeContent -------------------------------------------------------
const nodeRows = db.prepare('SELECT * FROM node_contents').all();
const nodeBySlug = new Map(nodeRows.map((r) => [r.slug, r]));
let checkedNodes = 0;
for (const [slug, zh] of Object.entries(auth.nodeContent)) {
  const en = (authEn.nodeContent && authEn.nodeContent[slug]) || {};
  const r = nodeBySlug.get(slug);
  if (!r) {
    fail('nodeContent', slug, '库中缺少该节点');
    continue;
  }
  deepEqual('nodeContent', `${slug}.title`, zh.title, r.title);
  deepEqual('nodeContent', `${slug}.title#en`, en.title, r.title_en);
  deepEqual('nodeContent', `${slug}.description`, zh.description, r.description);
  deepEqual('nodeContent', `${slug}.description#en`, en.description, r.description_en);
  deepEqual('nodeContent', `${slug}.titleKey`, zh.titleKey, r.title_key);
  deepEqual('nodeContent', `${slug}.descriptionKey`, zh.descriptionKey, r.description_key);
  deepEqual('nodeContent', `${slug}.descriptionNote`, zh.descriptionNote, r.description_note);
  checkedNodes += 1;
}
// 系列节点级折叠面板
let checkedPanels = 0;
for (const [slug, zh] of Object.entries(auth.seriesTables)) {
  const en = (authEn.seriesTables && authEn.seriesTables[slug]) || {};
  const r = nodeBySlug.get(slug);
  if (!r) {
    fail('nodeContent', slug, '系列 slug 在 node_contents 中缺失，折叠面板无处安放');
    continue;
  }
  const zhCollapse = Array.isArray(zh.collapse) ? zh.collapse : null;
  const enCollapse = Array.isArray(en.collapse) ? en.collapse : null;
  deepEqual(
    'nodeContent',
    `${slug}.collapse`,
    zhCollapse,
    parseCol(r.collapse_json, `${slug}.collapse_json`),
  );
  deepEqual(
    'nodeContent',
    `${slug}.collapse#en`,
    enCollapse,
    parseCol(r.collapse_en_json, `${slug}.collapse_en_json`),
  );
  checkedPanels += (zhCollapse || []).length;
}

// ---- D. 三存储一致性 -------------------------------------------------------
const fullText = fs.readFileSync(FULL_JSON, 'utf8');
const seedText = fs.readFileSync(SEED_JSON, 'utf8');
if (fullText !== seedText) {
  fail('stores', 'products_full.json vs products_seed.json', '两份 JSON 镜像不逐字节一致');
}
const fullList = JSON.parse(fullText);
if (fullList.length !== products.length) {
  fail('stores', 'count', `JSON ${fullList.length} 条 vs DB ${products.length} 条`);
}
const keyOf = (o) => [o.name, o.category, o.sub_series || ''].join('|');
const jsonByKey = new Map(fullList.map((o) => [keyOf(o), o]));
let checkedMirror = 0;
for (const row of products) {
  const item = jsonByKey.get(keyOf(row));
  if (!item) {
    fail('stores', keyOf(row), 'DB 行在 JSON 镜像中不存在');
    continue;
  }
  for (const col of MIRROR_COLUMNS) {
    const a = row[col] === undefined ? null : row[col];
    const b = item[col] === undefined ? null : item[col];
    if (a !== b) {
      fail(
        'stores',
        `${row.name}.${col}`,
        typeof a === 'string' && typeof b === 'string'
          ? strDiff(a, b)
          : `DB ${brief(a)} vs JSON ${brief(b)}`,
      );
    }
  }
  checkedMirror += 1;
}

const total = db.prepare('SELECT COUNT(*) c FROM products').get().c;
db.close();

// ---- 报告 -----------------------------------------------------------------
console.log('=== 逐字段零漂移校验 ===');
console.log(`A. products    : ${checkedProducts}/${Object.keys(auth.products).length} 款 × 15 字段`);
console.log(`B. seriesTables: ${checkedTables} 张表 / ${Object.keys(auth.seriesTables).length} 个 slug`);
console.log(`C. nodeContent : ${checkedNodes} 个节点，节点级折叠面板 ${checkedPanels} 个`);
console.log(`D. 三存储一致性: ${checkedMirror} 条产品 × ${MIRROR_COLUMNS.length} 列`);
console.log(`产品总数: ${total}`);

if (failures.length) {
  console.log(`\n差异 ${failures.length} 条：`);
  failures.slice(0, 50).forEach((f, i) => {
    console.log(`  ${i + 1}. [${f.scope}] ${f.path}`);
    console.log(`     ${f.detail}`);
  });
  if (failures.length > 50) console.log(`  …还有 ${failures.length - 50} 条`);
  console.log('\nIS_PASS: NO');
  process.exit(1);
}
console.log('\n零漂移：数据库与数据包逐字符完全一致');
console.log('IS_PASS: YES');
