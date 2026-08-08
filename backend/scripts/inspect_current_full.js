// backend/scripts/inspect_current_full.js
// 探查：打印我方现有 backend/products_full.json 的结构与产品清单。
// 用法：node backend/scripts/inspect_current_full.js

'use strict';

const fs = require('fs');
const path = require('path');

const FULL = path.resolve(__dirname, '../products_full.json');

function main() {
  const raw = JSON.parse(fs.readFileSync(FULL, 'utf8'));
  const arr = Array.isArray(raw) ? raw : raw.products || raw.data || [];
  console.log('top-level type:', Array.isArray(raw) ? 'array' : `object keys=${Object.keys(raw)}`);
  console.log('count:', arr.length);
  console.log('sample[0]:', JSON.stringify(arr[0], null, 2).slice(0, 2500));

  const byCat = {};
  for (const p of arr) {
    const c = p.category || p.category_name || '(none)';
    (byCat[c] = byCat[c] || []).push(p.key || p.name || p.code || '?');
  }
  console.log('\n=== categories ===');
  for (const [c, list] of Object.entries(byCat)) {
    console.log(`\n-- ${c} (${list.length}) --`);
    console.log(list.join(', '));
  }

  const fieldSet = new Set();
  arr.forEach((p) => Object.keys(p).forEach((k) => fieldSet.add(k)));
  console.log('\n=== all fields ===');
  console.log([...fieldSet].join(', '));
}

main();
