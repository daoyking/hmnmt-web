// backend/scripts/upsert_products_to_db.js
// 将 products_full.json 全量 upsert 到 SQLite：id 存在则 UPDATE，否则 INSERT（保留 id）。
const path = require('path');
const { db } = require(path.join(__dirname, '..', 'db'));

const FULL_PATH = path.join(__dirname, '..', 'products_full.json');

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

function normalize(v) {
  if (v === undefined || v === null) return '';
  return String(v).trim();
}
function toDbValue(p, col) {
  if (col === 'tags_json') return JSON.stringify(Array.isArray(p.tags) ? p.tags : []);
  if (col === 'specs_json') return JSON.stringify(Array.isArray(p.specs) ? p.specs : []);
  if (col === 'sort') return typeof p.sort === 'number' ? p.sort : 0;
  return normalize(p[col]);
}

function main() {
  const full = JSON.parse(require('fs').readFileSync(FULL_PATH, 'utf8'));
  const products = Array.isArray(full) ? full : full.products || [];

  const dbRows = db.prepare('SELECT id FROM products').all();
  const dbIds = new Set(dbRows.map((r) => r.id));

  const updateStmt = db.prepare(
    `UPDATE products SET ${COLUMNS.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
  );
  const insertStmt = db.prepare(
    `INSERT INTO products (id, ${COLUMNS.join(', ')}) VALUES (?, ${COLUMNS.map(() => '?').join(', ')})`,
  );

  let updated = 0;
  let inserted = 0;
  const errors = [];
  try {
    for (const p of products) {
      const vals = COLUMNS.map((c) => toDbValue(p, c));
      if (dbIds.has(p.id)) {
        updateStmt.run(...vals, p.id);
        updated++;
      } else {
        insertStmt.run(p.id, ...vals);
        inserted++;
      }
    }
  } catch (e) {
    errors.push(e.message);
  }

  console.log(`[upsert] 更新 ${updated} 条，插入 ${inserted} 条`);
  if (errors.length) errors.forEach((e) => console.log('  - ' + e));
}

main();
