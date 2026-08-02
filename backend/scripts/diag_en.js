const { db, init } = require('./db');
init();
const N = db.prepare('SELECT COUNT(*) c FROM products').get().c;
const en = (col) =>
  db.prepare(`SELECT COUNT(*) c FROM products WHERE ${col} IS NOT NULL AND ${col} <> ''`).get().c;
console.log('total', N);
console.log('name_en', en('name_en'), '/', N);
console.log('description_en', en('description_en'), '/', N);
console.log('application', en('application'), '/', N);
console.log('packaging', en('packaging'), '/', N);
console.log('chemical_name', en('chemical_name'), '/', N);
console.log('sub_series', en('sub_series'), '/', N);
const samp = db
  .prepare(
    "SELECT name, name_en, description_en, sub_series, application, packaging FROM products WHERE category='功能性树脂' LIMIT 3",
  )
  .all();
console.log(JSON.stringify(samp, null, 1));
// application/packaging sample values
const ap = db
  .prepare(
    "SELECT name, application, packaging FROM products WHERE application <> '' OR packaging <> '' LIMIT 4",
  )
  .all();
console.log('--- application/packaging samples ---');
console.log(JSON.stringify(ap, null, 1));
