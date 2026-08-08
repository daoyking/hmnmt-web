// ============================================================================
// import_authoritative.mjs — 把原站权威数据包灌入三份存储（幂等，可反复执行）
// ----------------------------------------------------------------------------
// 数据源（只读）：
//   /tmp/orig_extract/authoritative.json      中文包（31 产品 / 14 系列表 / 18 节点）
//   /tmp/orig_extract/authoritative.en.json   英文包（同结构）
//
// 写入目标（三份存储，保持一致）：
//   backend/site.db                （权威库）
//   backend/products_full.json     （全量镜像）
//   backend/products_seed.json     （种子镜像，与 full 逐字节一致）
//
// ⚠️ 搬运纪律（本轮硬约束）：
//   本脚本对原站文案「只搬运、不加工」。全文不出现 .trim() / .replace() /
//   .normalize() / toUpperCase() / toLowerCase() 等任何字符串加工调用，
//   下标（C₇H₈O）、单位大小写（Ppm）、连接号（0.98–1.06 vs 285-333）、
//   温标（117°C / 205.4℃）、术语（水解氯 / 固形份）、句末标点与空格
//   全部按原样落库。JSON 列一律用 JSON.stringify 原样序列化（往返无损）。
//   已知可疑值（hm207/hm215/hmAGE 的分子式）也照抄，不修正。
//
// slug → 产品行 的映射不在本脚本内另写规则，直接复用前端权威实现
//   frontend/src/data/productTree.js 的 buildProductTree()，避免出现第二套真相。
//
// 用法：node backend/scripts/import_authoritative.mjs [--dry-run]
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

const DRY_RUN = process.argv.includes('--dry-run');

// —— products 表新增列：全部为本脚本独占，其它写入方不碰 ——
const NEW_PRODUCT_COLUMNS = [
  'detail_component', // 'HmDescriptions' | 'HmTable'
  'detail_title', // 原站详情页标题（仅 HmTable 型可信，见 README 说明）
  'detail_title_en',
  'descriptions_json', // [{label, content, suspect?}]
  'descriptions_en_json',
  'table_json', // {columns:[], rows:[[]]}
  'table_en_json',
  'collapse_json', // [{title, content}]
  'collapse_en_json',
  'detail_packaging', // 原站包装规格整段文本
  'detail_packaging_en',
  'intro_json', // [{key, value}] 原站 i18n 段落（仅 3 款有）
  'intro_en_json',
  'title_note_json', // hm90175 的「树标签 vs 详情标题」考证记录
  'title_note_en_json',
];

/**
 * 读取 JSON 文件。
 * @param {string} file 文件绝对路径
 * @returns {*} 解析结果
 */
function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/**
 * 生成形如 20260101-120000 的时间戳（用于备份文件名）。
 * @returns {string} 时间戳
 */
function stamp() {
  const d = new Date();
  const p2 = (n) => String(n).padStart(2, '0');
  return [
    d.getFullYear(),
    p2(d.getMonth() + 1),
    p2(d.getDate()),
    '-',
    p2(d.getHours()),
    p2(d.getMinutes()),
    p2(d.getSeconds()),
  ].join('');
}

/**
 * 先做 WAL checkpoint 再备份数据库与两份 JSON 镜像。
 * 必须先 checkpoint：否则 -wal 里未回写的事务不在 site.db 主文件中，备份会缺数据。
 * @returns {string} 备份后缀
 */
function backupStores() {
  const suffix = `.bak-${stamp()}`;
  const db = new DatabaseSync(DB_PATH);
  db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get();
  db.close();
  fs.copyFileSync(DB_PATH, DB_PATH + suffix);
  fs.copyFileSync(FULL_JSON, FULL_JSON + suffix);
  fs.copyFileSync(SEED_JSON, SEED_JSON + suffix);
  return suffix;
}

/**
 * products 表加列（幂等；列已存在时 ALTER 抛错，忽略即可）。
 * series_tables / node_contents 两张表由本脚本独占，每次运行整表重建，
 * 因此建表语句放在各自的导入函数里（DROP + CREATE），不留历史结构债。
 * @param {object} db 数据库句柄
 * @returns {void}
 */
function ensureSchema(db) {
  for (const col of NEW_PRODUCT_COLUMNS) {
    try {
      db.prepare(`ALTER TABLE products ADD COLUMN ${col} TEXT`).run();
    } catch {
      // 列已存在
    }
  }
}

/**
 * 用前端 buildProductTree 解析 slug → 产品行 id。
 * @param {Array<object>} products DB 产品行
 * @returns {Promise<Map<string, object>>} slug → 产品行
 */
async function buildSlugMap(products) {
  const { buildProductTree } = await import(pathToFileURL(TREE_MODULE).href);
  const roots = buildProductTree(products);
  const map = new Map();
  const walk = (n) => {
    if (!n) return;
    if (n.type === 'product' && n.path && n.resolvedProduct && !map.has(n.path)) {
      map.set(n.path, n.resolvedProduct);
    }
    (n.children || []).forEach(walk);
  };
  roots.forEach(walk);
  return map;
}

/**
 * 序列化为 JSON 列值：null / undefined 落库为 SQL NULL，其余原样 stringify。
 * @param {*} v 原始值
 * @returns {string|null} 列值
 */
function jsonCol(v) {
  if (v === null || v === undefined) return null;
  return JSON.stringify(v);
}

/**
 * 文本列值：保持 null，不做任何字符加工。
 * @param {*} v 原始值
 * @returns {string|null} 列值
 */
function textCol(v) {
  if (v === null || v === undefined) return null;
  return v;
}

/**
 * 把 31 款产品的原站详情灌入 products 表。
 * 每次运行先把这批列整体清空，再写入，保证幂等且不留历史残留。
 * @param {object} db 数据库句柄
 * @param {object} auth 中文数据包
 * @param {object} authEn 英文数据包
 * @param {Map<string, object>} slugMap slug → 产品行
 * @returns {{updated:number, missing:Array<string>}} 结果
 */
function importProducts(db, auth, authEn, slugMap) {
  const clearSql = NEW_PRODUCT_COLUMNS.map((c) => `${c}=NULL`).join(', ');
  db.prepare(`UPDATE products SET ${clearSql}`).run();

  const setSql = NEW_PRODUCT_COLUMNS.map((c) => `${c}=?`).join(', ');
  const stmt = db.prepare(`UPDATE products SET ${setSql} WHERE id=?`);

  const missing = [];
  let updated = 0;

  for (const [slug, zh] of Object.entries(auth.products)) {
    const row = slugMap.get(slug);
    if (!row) {
      missing.push(slug);
      continue;
    }
    const en = authEn.products[slug] || {};
    stmt.run(
      textCol(zh.detailComponent),
      textCol(zh.title),
      textCol(en.title),
      jsonCol(zh.descriptions),
      jsonCol(en.descriptions),
      jsonCol(zh.table),
      jsonCol(en.table),
      jsonCol(zh.collapse),
      jsonCol(en.collapse),
      textCol(zh.packaging),
      textCol(en.packaging),
      jsonCol(zh.intro),
      jsonCol(en.intro),
      jsonCol(zh.titleNote),
      jsonCol(en.titleNote),
      row.id,
    );
    updated += 1;
  }
  return { updated, missing };
}

/**
 * 灌入 14 个系列节点的规格表（hmEpoxyResin 一对多）。
 * @param {object} db 数据库句柄
 * @param {object} auth 中文数据包
 * @param {object} authEn 英文数据包
 * @returns {{slugs:number, tables:number}} 结果
 */
function importSeriesTables(db, auth, authEn) {
  // 系列表是节点级数据，不属于任何单个产品；hmEpoxyResin 一个 slug 挂两张表，
  // 因此用 (slug, seq) 复合唯一键承载一对多。整表重建，保证幂等。
  db.prepare('DROP TABLE IF EXISTS series_tables').run();
  db.prepare(
    `CREATE TABLE series_tables (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL,
      seq INTEGER NOT NULL DEFAULT 0,
      title TEXT,
      title_en TEXT,
      columns_json TEXT NOT NULL,
      rows_json TEXT NOT NULL,
      columns_en_json TEXT,
      rows_en_json TEXT
    )`,
  ).run();
  db.prepare(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_series_tables_slug_seq ON series_tables(slug, seq)',
  ).run();

  const stmt = db.prepare(
    `INSERT INTO series_tables
      (slug, seq, title, title_en, columns_json, rows_json, columns_en_json, rows_en_json)
     VALUES (?,?,?,?,?,?,?,?)`,
  );
  let tables = 0;
  const slugs = Object.keys(auth.seriesTables);
  for (const slug of slugs) {
    const zh = auth.seriesTables[slug];
    const en = authEn.seriesTables[slug] || {};
    const zhTables = Array.isArray(zh.tables) ? zh.tables : [];
    const enTables = Array.isArray(en.tables) ? en.tables : [];
    zhTables.forEach((tbl, i) => {
      const enTbl = enTables[i] || {};
      stmt.run(
        slug,
        i,
        textCol(zh.title),
        textCol(en.title),
        jsonCol(tbl.columns),
        jsonCol(tbl.rows),
        jsonCol(enTbl.columns),
        jsonCol(enTbl.rows),
      );
      tables += 1;
    });
  }
  return { slugs: slugs.length, tables };
}

/**
 * 灌入 18 个父节点文案（PATCH-B 后 title 18/18、description 12 有值）+ 系列节点级折叠面板。
 * description 为 null 表示原站该页本就没有引导段落（descriptionNote 里有考证记录），
 * 不是抽取缺口；前端据此只渲染标题，不臆造正文。
 * @param {object} db 数据库句柄
 * @param {object} auth 中文数据包
 * @param {object} authEn 英文数据包
 * @returns {{rows:number, withTitle:number, withDesc:number, withCollapse:number}} 结果
 */
function importNodeContents(db, auth, authEn) {
  // 整表重建，保证幂等且结构随数据包演进（PATCH-B 新增 titleKey/descriptionKey/descriptionNote）
  db.prepare('DROP TABLE IF EXISTS node_contents').run();
  db.prepare(
    `CREATE TABLE node_contents (
      slug TEXT PRIMARY KEY,
      title TEXT,
      title_en TEXT,
      description TEXT,
      description_en TEXT,
      title_key TEXT,
      description_key TEXT,
      description_note TEXT,
      collapse_json TEXT,
      collapse_en_json TEXT
    )`,
  ).run();

  const stmt = db.prepare(
    `INSERT INTO node_contents
      (slug, title, title_en, description, description_en,
       title_key, description_key, description_note, collapse_json, collapse_en_json)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
  );

  const slugs = new Set([...Object.keys(auth.nodeContent), ...Object.keys(auth.seriesTables)]);
  let withTitle = 0;
  let withDesc = 0;
  let withCollapse = 0;

  for (const slug of slugs) {
    const zh = auth.nodeContent[slug] || {};
    const en = (authEn.nodeContent && authEn.nodeContent[slug]) || {};
    const zhSeries = auth.seriesTables[slug] || {};
    const enSeries = (authEn.seriesTables && authEn.seriesTables[slug]) || {};
    const zhCollapse = Array.isArray(zhSeries.collapse) ? zhSeries.collapse : null;
    const enCollapse = Array.isArray(enSeries.collapse) ? enSeries.collapse : null;

    stmt.run(
      slug,
      textCol(zh.title),
      textCol(en.title),
      textCol(zh.description),
      textCol(en.description),
      textCol(zh.titleKey),
      textCol(zh.descriptionKey),
      textCol(zh.descriptionNote),
      jsonCol(zhCollapse),
      jsonCol(enCollapse),
    );
    if (zh.title !== null && zh.title !== undefined) withTitle += 1;
    if (zh.description !== null && zh.description !== undefined) withDesc += 1;
    if (zhCollapse && zhCollapse.length) withCollapse += 1;
  }
  return { rows: slugs.size, withTitle, withDesc, withCollapse };
}

/**
 * 把 DB 里的新列同步回两份 JSON 镜像，保持三存储一致。
 * 按 (name | category | sub_series) 复合键匹配，不依赖数组下标。
 * @param {object} db 数据库句柄
 * @returns {{synced:number, unmatched:number}} 结果
 */
function syncJsonStores(db) {
  const cols = ['name', 'category', 'sub_series', ...NEW_PRODUCT_COLUMNS].join(', ');
  const rows = db.prepare(`SELECT ${cols} FROM products ORDER BY id`).all();
  const keyOf = (o) => [o.name, o.category, o.sub_series || ''].join('|');
  const byKey = new Map(rows.map((r) => [keyOf(r), r]));

  const list = readJson(FULL_JSON);
  let synced = 0;
  let unmatched = 0;
  for (const item of list) {
    const row = byKey.get(keyOf(item));
    if (!row) {
      unmatched += 1;
      continue;
    }
    for (const col of NEW_PRODUCT_COLUMNS) {
      item[col] = row[col] === undefined ? null : row[col];
    }
    synced += 1;
  }

  const text = JSON.stringify(list, null, 2) + '\n';
  if (!DRY_RUN) {
    fs.writeFileSync(FULL_JSON, text, 'utf8');
    fs.writeFileSync(SEED_JSON, text, 'utf8');
  }
  return { synced, unmatched };
}

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------
const auth = readJson(AUTH_ZH);
const authEn = readJson(AUTH_EN);

console.log('=== 原站权威数据包导入 ===');
console.log(`数据包: products=${Object.keys(auth.products).length}`);
console.log(`        seriesTables=${Object.keys(auth.seriesTables).length}`);
console.log(`        nodeContent=${Object.keys(auth.nodeContent).length}`);
console.log(`模式  : ${DRY_RUN ? 'DRY-RUN（不落盘）' : '正式写入'}`);

const suffix = DRY_RUN ? '(dry-run 跳过备份)' : backupStores();
console.log(`备份  : ${suffix}`);

const db = new DatabaseSync(DB_PATH);
ensureSchema(db);

const products = db
  .prepare('SELECT id, category, name, name_en, sub_series FROM products ORDER BY id')
  .all();
const slugMap = await buildSlugMap(products);
console.log(`映射  : slug 命中 ${slugMap.size} / 树叶子，数据包需要 ${Object.keys(auth.products).length}`);

db.prepare('BEGIN').run();
let result;
try {
  const p = importProducts(db, auth, authEn, slugMap);
  const s = importSeriesTables(db, auth, authEn);
  const n = importNodeContents(db, auth, authEn);
  result = { p, s, n };
  if (DRY_RUN) db.prepare('ROLLBACK').run();
  else db.prepare('COMMIT').run();
} catch (err) {
  db.prepare('ROLLBACK').run();
  db.close();
  console.error('导入失败，已回滚：', err);
  process.exit(1);
}

const jsonResult = syncJsonStores(db);
const total = db.prepare('SELECT COUNT(*) c FROM products').get().c;
db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get();
db.close();

console.log('--- 结果 ---');
console.log(`products 更新: ${result.p.updated} / ${Object.keys(auth.products).length}`);
if (result.p.missing.length) console.log(`  ✗ 未命中 slug: ${result.p.missing.join(', ')}`);
console.log(`series_tables: ${result.s.slugs} 个 slug / ${result.s.tables} 张表`);
console.log(
  `node_contents: ${result.n.rows} 行（有标题 ${result.n.withTitle} / 有正文 ${result.n.withDesc} / 有折叠 ${result.n.withCollapse}）`,
);
console.log(`JSON 镜像同步: ${jsonResult.synced} 条（未匹配 ${jsonResult.unmatched}）`);
console.log(`产品总数: ${total}`);

const pass =
  result.p.missing.length === 0 && result.p.updated === Object.keys(auth.products).length && total === 156;
console.log(`IS_PASS: ${pass ? 'YES' : 'NO'}`);
if (!pass) process.exit(1);
