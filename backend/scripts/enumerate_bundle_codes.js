// backend/scripts/enumerate_bundle_codes.js
// 探查：把 5 个产品分类 i18n 对象里所有以 HM / CAHM 开头的键，按「编码 + 字段后缀」拆分并汇总，
// 便于人工确认「哪些编码是真实产品」。
// 用法：node backend/scripts/enumerate_bundle_codes.js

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

// 编码形态：HM128 / HM901-75 / HM-207 / HM-AGE / HMWT40 / HMWA43E / CAHM6611 …
const CODE_RE = /^(CAHM|HM)(?:-?(?:AGE|WT\d{2}|WA\d{2,3}[A-Z]?|\d{2,4}(?:-\d{2})?[A-Z]?))$/;

/**
 * 从键名中剥离最长的合法编码前缀。
 * @param {string} key i18n 键
 * @returns {{code: string, suffix: string}|null} 拆分结果
 */
function splitCode(key) {
  // 从长到短尝试，取「前缀是合法编码」的最长切分
  for (let len = Math.min(key.length, 12); len >= 4; len -= 1) {
    const head = key.slice(0, len);
    if (CODE_RE.test(head)) {
      return { code: head, suffix: key.slice(len) };
    }
  }
  return null;
}

function main() {
  const zh = REGIONS[0].value;
  for (const cat of CATS) {
    const obj = zh[cat] || {};
    const codeMap = new Map();
    const unmatched = [];
    for (const key of Object.keys(obj)) {
      if (!/^(CAHM|HM)/.test(key)) continue;
      const sp = splitCode(key);
      if (!sp) {
        unmatched.push(key);
        continue;
      }
      if (!codeMap.has(sp.code)) codeMap.set(sp.code, []);
      codeMap.get(sp.code).push(sp.suffix === '' ? '(SELF)' : sp.suffix);
    }
    console.log(`\n################ ${cat} — ${codeMap.size} codes ################`);
    for (const [code, suffixes] of codeMap) {
      const self = suffixes.includes('(SELF)') ? ' *SELF*' : '';
      console.log(
        `  ${code.padEnd(12)}${self.padEnd(8)} [${suffixes.length}] ${suffixes.join(', ')}`,
      );
    }
    if (unmatched.length) {
      console.log(`  -- unmatched HM* keys (${unmatched.length}): ${unmatched.join(', ')}`);
    }
  }
}

main();
