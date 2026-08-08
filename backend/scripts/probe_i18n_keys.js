// backend/scripts/probe_i18n_keys.js
// 目的：为「原站 77 个产品编码」在 i18n 区域中定位其 i18n 键名与所属分类命名空间。
// 输出：backend/.tmp_code_key_map.json
'use strict';

const fs = require('fs');
const path = require('path');

const REGIONS_PATH = path.join(__dirname, '..', '.tmp_i18n_regions.json');
const CANON_PATH = path.join(__dirname, '..', 'bundle_products.json');
const OUT_PATH = path.join(__dirname, '..', '.tmp_code_key_map.json');

/** 产品所属的分类命名空间（i18n 键 → 中文分类名）。 */
const CATEGORY_NS = {
  generalPurposeEpoxyResin: '功能性树脂',
  epoxyDiluents: '环氧稀释剂',
  crossLinkingAgents: '固化剂',
  aminoAcids: '胺类产品',
  catalystsAndAdditives: '催化剂与助剂',
};

/**
 * 由产品编码派生一组可能的 i18n 键候选。
 * @param {string} code 产品编码，如 'HM901-75' / '聚醚胺HM230'
 * @returns {string[]} 候选键名列表（按优先级）
 */
function candidateKeys(code) {
  const set = [];
  const push = (v) => {
    if (v && !set.includes(v)) set.push(v);
  };
  push(code);
  push(code.replace(/-/g, ''));
  // 括号内英文缩写：4,4'-二氨基二环己基甲烷(HMDA) → HMDA
  const paren = /[（(]([A-Za-z0-9,\-']+)[）)]\s*$/.exec(code);
  if (paren) {
    push(paren[1]);
    push(paren[1].replace(/-/g, ''));
  }
  // 中文前缀 + 英文编码：聚醚胺HM230 → HM230
  const tail = /([A-Za-z]+[0-9A-Za-z-]*)$/.exec(code);
  if (tail) {
    push(tail[1]);
    push(tail[1].replace(/-/g, ''));
  }
  return set;
}

function main() {
  const regions = JSON.parse(fs.readFileSync(REGIONS_PATH, 'utf8'));
  const zh = regions[0].value;
  const canon = JSON.parse(fs.readFileSync(CANON_PATH, 'utf8'));
  const codes = Object.keys(canon);

  const result = {};
  const unresolved = [];

  codes.forEach((code) => {
    const cands = candidateKeys(code);
    let hit = null;
    for (const ns of Object.keys(CATEGORY_NS)) {
      const bag = zh[ns];
      if (!bag || typeof bag !== 'object') continue;
      for (const c of cands) {
        if (Object.prototype.hasOwnProperty.call(bag, c)) {
          hit = { ns, key: c, category: CATEGORY_NS[ns] };
          break;
        }
      }
      if (hit) break;
    }
    if (hit) result[code] = hit;
    else unresolved.push({ code, cands });
  });

  fs.writeFileSync(OUT_PATH, JSON.stringify({ resolved: result, unresolved }, null, 2), 'utf8');

  const byCat = {};
  Object.values(result).forEach((r) => {
    byCat[r.category] = (byCat[r.category] || 0) + 1;
  });
  console.log('已解析:', Object.keys(result).length, '/ 总数', codes.length);
  console.log('分类分布:', JSON.stringify(byCat, null, 2));
  console.log('未解析:', unresolved.length);
  unresolved.forEach((u) => console.log('  ✗', u.code, '候选:', u.cands.join(' | ')));
}

main();
