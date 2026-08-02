// 全量回填：用文档完整数据重建 products 表
// 用法：node backend/scripts/import_products.js   （在 backend/ 目录下或 projects 根目录均可）
// 说明：读取 products_full.json（与 5 份产品文档一一对应，字段齐全），
//       先清空 products 表（保留后台结构），再按文档顺序写入。
//       列通过 db.js 的 init() 幂等 ALTER 保证存在，通用 CRUD 白名单自动纳入。

const path = require('path');
const { db, init } = require(path.join(__dirname, '..', 'db'));

function main() {
  // 1) 确保表结构 / 列存在（init 内已包含 products 的新列 ALTER）
  init();
  // 双保险：确保应用/包装列存在（prepare 后需 .run() 才生效）
  ['application', 'packaging', 'application_en', 'packaging_en'].forEach((c) => {
    try {
      db.prepare(`ALTER TABLE products ADD COLUMN ${c} TEXT`).run();
    } catch (e) {}
  });

  const jsonPath = path.join(__dirname, '..', 'products_full.json');
  const data = require(jsonPath);
  if (!Array.isArray(data) || !data.length) throw new Error('products_full.json 为空或格式错误');

  // 2) 清空现有产品（保留结构，供后台继续编辑）
  db.prepare('DELETE FROM products').run();

  // 3) 写入
  const stmt = db.prepare(
    `INSERT INTO products
      (category, name, name_en, description, description_en, tags_json, image, sort,
       specs_json, sub_series, chemical_name, molecular_formula, cas,
       application, packaging, application_en, packaging_en)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  );

  const cols = db
    .prepare(`PRAGMA table_info(products)`)
    .all()
    .map((r) => r.name);
  let n = 0;
  const errors = [];
  data.forEach((p, i) => {
    try {
      const specs = Array.isArray(p.specs) ? p.specs : [];
      stmt.run(
        p.category || '',
        p.name || '',
        p.name_en || '',
        p.description || '',
        p.description_en || '',
        JSON.stringify(Array.isArray(p.tags) ? p.tags : []),
        p.image || '',
        typeof p.sort === 'number' ? p.sort : i + 1,
        JSON.stringify(specs),
        p.sub_series || '',
        p.chemical_name || '',
        p.molecular_formula || '',
        p.cas || '',
        p.application || '',
        p.packaging || '',
        p.application_en || '',
        p.packaging_en || '',
      );
      n++;
    } catch (e) {
      errors.push(`#${i} ${p.name || '?'} -> ${e.message}`);
    }
  });

  console.log(`[import] 成功写入 ${n}/${data.length} 条产品`);
  if (errors.length) {
    console.log('[import] 失败条目：');
    errors.forEach((e) => console.log('  - ' + e));
  }
  console.log('[import] 当前 products 表列：', cols.join(', '));
}

main();
