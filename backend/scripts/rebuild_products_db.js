// backend/scripts/rebuild_products_db.js
// 用 products_full.json 全量重建 SQLite 的 products 表（清空 + 按序重插）。
// 与 sync_products_to_db.js 的区别：本脚本保证「表内容与 JSON 完全一致」，
// 会删除 JSON 中不存在的产品（用于剔除非原站的自行新增条目）。
//
// 用法：node scripts/rebuild_products_db.js [--write]
'use strict';

const fs = require('fs');
const path = require('path');
const { db } = require(path.join(__dirname, '..', 'db'));

const FULL_PATH = path.join(__dirname, '..', 'products_full.json');
const DB_PATH = path.join(__dirname, '..', 'site.db');

/** 写入 products 表的列（与 db.js 的表结构保持一致）。 */
const COLUMNS = [
  'category',
  'name',
  'name_en',
  'description',
  'description_en',
  'tags_json',
  'image',
  'sort',
  'specs_json',
  'sub_series',
  'chemical_name',
  'molecular_formula',
  'cas',
  'application',
  'packaging',
  'application_en',
  'packaging_en',
  'features',
  'features_en',
];

/**
 * 取出产品对象对应列的入库值。
 * @param {Object} p 产品对象
 * @param {string} col 列名
 * @returns {string|number} 入库值
 */
function toDbValue(p, col) {
  if (col === 'tags_json') return JSON.stringify(Array.isArray(p.tags) ? p.tags : []);
  if (col === 'specs_json') return JSON.stringify(Array.isArray(p.specs) ? p.specs : []);
  if (col === 'sort') return typeof p.sort === 'number' ? p.sort : 0;
  const v = p[col];
  return v === undefined || v === null ? '' : String(v);
}

function main() {
  const write = process.argv.includes('--write');
  const products = JSON.parse(fs.readFileSync(FULL_PATH, 'utf8'));
  if (!Array.isArray(products) || !products.length)
    throw new Error('products_full.json 为空或格式异常');

  const before = db.prepare('SELECT COUNT(*) c FROM products').get().c;
  const beforeNames = new Set(
    db
      .prepare('SELECT name FROM products')
      .all()
      .map((r) => r.name),
  );
  const jsonNames = new Set(products.map((p) => p.name));
  const willDelete = [...beforeNames].filter((n) => !jsonNames.has(n));
  const willAdd = [...jsonNames].filter((n) => !beforeNames.has(n));

  console.log('DB 现有产品数:', before);
  console.log('JSON 产品数:', products.length);
  console.log('将删除:', willDelete.length, willDelete.join(', ') || '(无)');
  console.log('将新增:', willAdd.length, willAdd.join(', ') || '(无)');

  if (!write) {
    console.log('\n（试运行，未写库。加 --write 生效）');
    return;
  }

  const bak = `${DB_PATH}.bak-1to1-${Date.now()}`;
  fs.copyFileSync(DB_PATH, bak);
  console.log('数据库已备份:', bak);

  const insert = db.prepare(
    `INSERT INTO products (${COLUMNS.join(',')}) VALUES (${COLUMNS.map(() => '?').join(',')})`,
  );

  db.exec('BEGIN');
  try {
    db.exec('DELETE FROM products');
    db.exec("DELETE FROM sqlite_sequence WHERE name='products'");
    products.forEach((p) => insert.run(...COLUMNS.map((c) => toDbValue(p, c))));
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }

  const after = db.prepare('SELECT COUNT(*) c FROM products').get().c;
  const byCat = db
    .prepare('SELECT category, COUNT(*) c FROM products GROUP BY category ORDER BY c DESC')
    .all();
  const emptyImg = db
    .prepare("SELECT COUNT(*) c FROM products WHERE image IS NOT NULL AND image <> ''")
    .get().c;

  console.log('重建完成，products 表记录数:', after);
  byCat.forEach((r) => console.log(`  ${r.category}: ${r.c}`));
  console.log('image 非空条数（应为 0）:', emptyImg);
}

main();
