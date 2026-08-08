// backend/scripts/audit_bundle_products.js
// 审计：用 product_rules 规则枚举原站真实产品，并与
//   (a) backend/bundle_products.json（旧脚本抽出的 77 条）
//   (b) backend/products_full.json（我方 126 条）
// 做三方比对，输出差异清单。
// 用法：node backend/scripts/audit_bundle_products.js

'use strict';

const fs = require('fs');
const path = require('path');
const {
  CORE_FIELD_SUFFIXES,
  NAMED_PRODUCT_KEYS,
  splitKey,
  normalizeCode,
} = require('./lib/product_rules');

const REGIONS = require(path.resolve(__dirname, '../.tmp_i18n_regions.json'));
const CATS = [
  'generalPurposeEpoxyResin',
  'epoxyDiluents',
  'aminoAcids',
  'catalystsAndAdditives',
  'crossLinkingAgents',
];

/**
 * 枚举某分类下的真实产品编码。
 * @param {Object<string,string>} obj 分类 i18n 对象
 * @param {string} cat 分类键
 * @returns {Map<string, {code: string, fields: string[]}>} 编码 → 证据
 */
function collectCodes(obj, cat) {
  const map = new Map();
  for (const key of Object.keys(obj)) {
    if (NAMED_PRODUCT_KEYS.has(key)) {
      if (!map.has(key)) map.set(key, { code: key, fields: [] });
      map.get(key).fields.push('(SELF)');
      continue;
    }
    const sp = splitKey(key, CORE_FIELD_SUFFIXES);
    if (!sp) continue;
    const disp = normalizeCode(sp.code, cat);
    if (!map.has(disp)) map.set(disp, { code: sp.code, fields: [] });
    map.get(disp).fields.push(sp.field === '' ? '(SELF)' : sp.field);
  }
  return map;
}

function main() {
  const zh = REGIONS[0].value;
  const bundle77 = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../bundle_products.json'), 'utf8'),
  );
  const ours = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../products_full.json'), 'utf8'),
  );

  const originalAll = [];
  for (const cat of CATS) {
    const map = collectCodes(zh[cat] || {}, cat);
    console.log(`\n################ ${cat} — ${map.size} products ################`);
    for (const [disp, ev] of map) {
      console.log(`  ${disp.padEnd(24)} <- ${ev.fields.join(', ')}`);
      originalAll.push({ cat, disp, raw: ev.code, fields: ev.fields });
    }
  }

  console.log(`\n==================== TOTALS ====================`);
  console.log('原站真实产品数（严谨解析）:', originalAll.length);
  console.log('bundle_products.json（旧脚本）:', Object.keys(bundle77).length);
  console.log('我方 products_full.json:', ours.length);

  // 名称归一，便于跨源比对
  const norm = (s) =>
    String(s)
      .replace(/[\s]/g, '')
      .replace(/^聚醚胺/, '')
      .toUpperCase();

  const origSet = new Set(originalAll.map((p) => norm(p.disp)));
  const b77Set = new Set(Object.keys(bundle77).map(norm));
  const ourSet = new Set(ours.map((p) => norm(p.name)));

  const missIn77 = originalAll.filter((p) => !b77Set.has(norm(p.disp)));
  console.log(`\n--- 原站有、但旧 77 名单漏掉的 (${missIn77.length}) ---`);
  console.log(missIn77.map((p) => `${p.disp}[${p.cat}]`).join(', '));

  const extraIn77 = [...b77Set].filter((k) => !origSet.has(k));
  console.log(`\n--- 旧 77 名单有、但严谨解析没有的 (${extraIn77.length}) ---`);
  console.log(extraIn77.join(', '));

  const ourExtra = ours.filter((p) => !origSet.has(norm(p.name)));
  console.log(`\n--- 我方有、原站没有（真·自主新增，应删）(${ourExtra.length}) ---`);
  console.log(ourExtra.map((p) => `${p.name}[${p.category}]`).join(', '));

  const ourMissing = originalAll.filter((p) => !ourSet.has(norm(p.disp)));
  console.log(`\n--- 原站有、我方缺失（应补）(${ourMissing.length}) ---`);
  console.log(ourMissing.map((p) => `${p.disp}[${p.cat}]`).join(', '));
}

main();
