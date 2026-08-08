// backend/scripts/inspect_category_keys.js
// 探查：逐分类打印 i18n 键 + 值摘要，辅助识别「哪些键是产品」。
// 用法：node backend/scripts/inspect_category_keys.js [分类名]

'use strict';

const path = require('path');

const REGIONS = require(path.resolve(__dirname, '../.tmp_i18n_regions.json'));
const CATS = [
  'generalPurposeEpoxyResin',
  'epoxyDiluents',
  'aminoAcids',
  'catalystsAndAdditives',
  'crossLinkingAgents',
];

function main() {
  const zh = REGIONS[0].value;
  const en = REGIONS[1].value;
  const only = process.argv[2];
  for (const cat of CATS) {
    if (only && cat !== only) continue;
    const o = zh[cat] || {};
    const oe = en[cat] || {};
    const ks = Object.keys(o);
    console.log(`\n################ ${cat}  (${ks.length} keys) ################`);
    ks.forEach((k, i) => {
      const v = String(o[k] ?? '');
      const ve = String(oe[k] ?? '');
      const flagZhCn = /[\u4e00-\u9fa5]/.test(v);
      const long = v.length >= 20;
      const mark = long && flagZhCn ? 'L' : ' ';
      console.log(
        `${String(i).padStart(3)} ${mark} ${k.padEnd(42)} | ${v.slice(0, 60)} || EN: ${ve.slice(0, 45)}`,
      );
    });
  }
}

main();
