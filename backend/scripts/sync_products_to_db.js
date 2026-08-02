// backend/scripts/sync_products_to_db.js
// 将 products_full.json 的变更同步到 SQLite（按产品名匹配，只 UPDATE 变化的字段，保留后台其它修改）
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

  // 加载现有 DB 产品（按 name 索引）
  const dbRows = db.prepare('SELECT * FROM products').all();
  const dbByName = new Map(dbRows.map((r) => [r.name, r]));

  let updated = 0;
  let unchanged = 0;
  let missing = 0;
  const errors = [];

  const setStmt = db.prepare(
    `UPDATE products SET ${COLUMNS.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
  );

  products.forEach((p) => {
    const row = dbByName.get(p.name);
    if (!row) {
      missing++;
      errors.push(`DB 中未找到: ${p.name}`);
      return;
    }

    const changes = {};
    COLUMNS.forEach((col) => {
      const newVal = toDbValue(p, col);
      const oldVal = normalize(row[col]);
      if (newVal !== oldVal) changes[col] = newVal;
    });

    if (Object.keys(changes).length === 0) {
      unchanged++;
      return;
    }

    try {
      const values = COLUMNS.map((col) => toDbValue(p, col));
      values.push(row.id);
      setStmt.run(...values);
      updated++;
    } catch (e) {
      errors.push(`${p.name}: ${e.message}`);
    }
  });

  console.log(`[sync] 更新 ${updated} 条，未变化 ${unchanged} 条，DB 缺失 ${missing} 条`);
  if (errors.length) {
    console.log('[sync] 异常：');
    errors.forEach((e) => console.log('  - ' + e));
  }
}

main();
