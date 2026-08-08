// backend/scripts/inspect_bundle_i18n.js
// 探查：解析原站 bundle 中 zh / en 两套 i18n，输出结构概览（键名、子键数量）。
// 用法：node backend/scripts/inspect_bundle_i18n.js

'use strict';

const fs = require('fs');
const path = require('path');
const { parseSiblingsFrom } = require('./lib/bundle_parser');

const BUNDLE = path.resolve(__dirname, '../../site/assets/index-BoXrfYAS.js');

/**
 * 找出 bundle 中所有 `productCenter:{` 的位置。
 * @param {string} src bundle 源码
 * @returns {number[]} 位置数组
 */
function findProductCenterAnchors(src) {
  const anchors = [];
  let i = -1;
  while ((i = src.indexOf('productCenter:{', i + 1)) !== -1) anchors.push(i);
  return anchors;
}

function main() {
  const src = fs.readFileSync(BUNDLE, 'utf8');
  const anchors = findProductCenterAnchors(src);
  console.log('anchors:', anchors.join(', '));

  const dumps = [];
  anchors.forEach((pos, idx) => {
    const { value, next } = parseSiblingsFrom(src, pos);
    const keys = Object.keys(value);
    console.log(`\n===== REGION #${idx} @${pos} → ${next} (len ${next - pos}) =====`);
    console.log('top-level sibling keys count:', keys.length);
    for (const k of keys) {
      const v = value[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        console.log(`  ${k}: {object, ${Object.keys(v).length} keys}`);
      } else {
        console.log(`  ${k}: ${JSON.stringify(v).slice(0, 80)}`);
      }
    }
    dumps.push({ pos, next, value });
  });

  const outPath = path.resolve(__dirname, '../.tmp_i18n_regions.json');
  fs.writeFileSync(outPath, JSON.stringify(dumps, null, 2), 'utf8');
  console.log('\nwritten →', outPath);
}

main();
