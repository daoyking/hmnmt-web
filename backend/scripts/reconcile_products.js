// backend/scripts/reconcile_products.js
// 三方比对：原站 i18n 严谨枚举清单  ↔  我方 products_full.json  ↔  旧 bundle_products.json(77)
// 目的：确定「我方哪些产品有原站证据、哪些是自行新增、原站还有哪些我方缺失」。
// 输出：backend/.tmp_reconcile.json
'use strict';

const fs = require('fs');
const path = require('path');

const ORIG_PATH = path.join(__dirname, '..', '.tmp_original_products.json');
const FULL_PATH = path.join(__dirname, '..', 'products_full.json');
const OLD77_PATH = path.join(__dirname, '..', 'bundle_products.json');
const OUT_PATH = path.join(__dirname, '..', '.tmp_reconcile.json');

/** 我方产品名 → 原站 i18n 基名 的显式映射（中文名产品）。 */
const NAME_TO_BASE = {
  'DMP-30': 'DMP30',
  苯甲醇: 'BenzylAlcohol',
  苄基二甲胺: 'Benzyldimethylamine',
  十二烷基酚: 'Dodecylphenol',
  聚醚胺HM230: 'HM230',
  聚醚胺HM400: 'HM400',
  聚醚胺HM403: 'HM403',
  聚醚胺HM2000: 'HM2000',
  聚醚胺HM5000: 'HM5000',
  聚醚胺HM600: 'HM600',
  "4,4'-二氨基二环己基甲烷(HMDA)": 'HMDA',
  '异佛尔酮二胺(IPDA)': 'IPDA',
  '间苯二甲胺(MXDA)': 'MXDA',
  '己二胺(1,6-己二胺)': 'Hexamethylenediamine',
  '戊二胺(1,5-戊二胺)': 'Pentamethylenediamine',
};

/**
 * 把我方产品名归一化为原站 i18n 基名。
 * @param {string} name 我方产品名
 * @returns {string} 原站基名
 */
function toBase(name) {
  if (NAME_TO_BASE[name]) return NAME_TO_BASE[name];
  return name.replace(/-/g, '');
}

function main() {
  const orig = JSON.parse(fs.readFileSync(ORIG_PATH, 'utf8'));
  const full = JSON.parse(fs.readFileSync(FULL_PATH, 'utf8'));
  const old77 = Object.keys(JSON.parse(fs.readFileSync(OLD77_PATH, 'utf8')));

  const origByBase = new Map();
  orig.products.forEach((p) => origByBase.set(p.code, p));

  const matched = [];
  const selfAdded = [];
  full.forEach((p) => {
    const base = toBase(p.name);
    if (origByBase.has(base)) matched.push({ name: p.name, base, category: p.category });
    else selfAdded.push({ name: p.name, base, category: p.category });
  });

  const ourBases = new Set(full.map((p) => toBase(p.name)));
  const missing = orig.products
    .filter((p) => !ourBases.has(p.code))
    .map((p) => ({ base: p.code, category: p.category, fields: Object.keys(p.fields) }));

  const old77Bases = new Set(old77.map(toBase));
  const origNotIn77 = orig.products.filter((p) => !old77Bases.has(p.code)).map((p) => p.code);

  const byCatMatched = {};
  matched.forEach((m) => {
    byCatMatched[m.category] = (byCatMatched[m.category] || 0) + 1;
  });

  const report = {
    originalCount: orig.count,
    originalByCategory: orig.byCategory,
    ourCount: full.length,
    matchedCount: matched.length,
    matchedByCategory: byCatMatched,
    selfAddedCount: selfAdded.length,
    selfAdded,
    missingFromOursCount: missing.length,
    missingFromOurs: missing,
    old77Count: old77.length,
    originalCodesNotInOld77Count: origNotIn77.length,
    originalCodesNotInOld77: origNotIn77,
  };
  fs.writeFileSync(OUT_PATH, JSON.stringify(report, null, 2), 'utf8');

  console.log('原站严谨枚举总数:', orig.count, JSON.stringify(orig.byCategory));
  console.log('我方 products_full 总数:', full.length);
  console.log('—— 我方有原站证据（应保留）:', matched.length, JSON.stringify(byCatMatched));
  console.log('—— 我方无原站证据（真·自行新增）:', selfAdded.length);
  selfAdded.forEach((s) => console.log('     ✗', s.name, `[${s.category}]`));
  console.log('—— 原站有、我方缺失:', missing.length);
  missing.forEach((m) => console.log('     +', m.base, `[${m.category}]`, m.fields.join('/')));
  console.log('—— 旧 bundle_products.json(77) 遗漏的原站产品:', origNotIn77.length);
  console.log('    ', origNotIn77.join(', '));
}

main();
