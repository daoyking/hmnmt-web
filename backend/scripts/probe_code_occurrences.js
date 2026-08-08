// backend/scripts/probe_code_occurrences.js
// 目的：在 i18n 中文区域内，为 77 个产品编码全域（递归）搜索「以编码开头的键名」，
//       用于确定每个产品的 i18n 命名空间与字段后缀集合。
// 输出：backend/.tmp_code_occurrences.json
'use strict';

const fs = require('fs');
const path = require('path');

const REGIONS_PATH = path.join(__dirname, '..', '.tmp_i18n_regions.json');
const CANON_PATH = path.join(__dirname, '..', 'bundle_products.json');
const OUT_PATH = path.join(__dirname, '..', '.tmp_code_occurrences.json');

/**
 * 递归收集 (路径, 键, 值) 三元组。
 * @param {*} node 当前节点
 * @param {string[]} trail 路径栈
 * @param {Array<{path:string,key:string,value:*}>} acc 累加器
 */
function walk(node, trail, acc) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return;
  for (const [k, v] of Object.entries(node)) {
    acc.push({ path: trail.join('.'), key: k, value: v });
    if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, trail.concat(k), acc);
  }
}

/**
 * 生成编码的「i18n 键名基」候选（去掉连字符等）。
 * @param {string} code 产品编码
 * @returns {string[]} 候选基名
 */
function baseCandidates(code) {
  const out = [];
  const push = (v) => {
    if (v && !out.includes(v)) out.push(v);
  };
  push(code);
  push(code.replace(/-/g, ''));
  push(code.replace(/[-,'()]/g, ''));
  const paren = /[（(]([A-Za-z0-9,\-']+)[）)]\s*$/.exec(code);
  if (paren) {
    push(paren[1]);
    push(paren[1].replace(/-/g, ''));
  }
  const tail = /([A-Za-z]+[0-9A-Za-z-]*)$/.exec(code);
  if (tail) {
    push(tail[1]);
    push(tail[1].replace(/-/g, ''));
  }
  return out;
}

function main() {
  const regions = JSON.parse(fs.readFileSync(REGIONS_PATH, 'utf8'));
  const zh = regions[0].value;
  const acc = [];
  walk(zh, [], acc);
  console.log('i18n 中文区域键总数（递归）:', acc.length);

  const canon = JSON.parse(fs.readFileSync(CANON_PATH, 'utf8'));
  const codes = Object.keys(canon);

  const report = {};
  const zero = [];
  codes.forEach((code) => {
    const bases = baseCandidates(code);
    const hits = acc.filter((e) => bases.some((b) => e.key === b || e.key.startsWith(b)));
    report[code] = {
      bases,
      hits: hits.map((h) => ({
        path: h.path,
        key: h.key,
        type: typeof h.value === 'string' ? 'str' : Array.isArray(h.value) ? 'arr' : typeof h.value,
        preview: typeof h.value === 'string' ? h.value.slice(0, 60) : undefined,
      })),
    };
    if (!hits.length) zero.push(code);
  });

  fs.writeFileSync(OUT_PATH, JSON.stringify(report, null, 2), 'utf8');
  console.log('零命中编码数:', zero.length);
  zero.forEach((c) => console.log('  ✗', c));

  // 打印几个样例，观察命名规律
  ['HM128', 'HM8150S', 'HMWT40', 'HM6610', 'CAHM6611', 'HM501', 'HM201'].forEach((c) => {
    console.log('='.repeat(70));
    console.log(c, JSON.stringify(report[c].hits.slice(0, 14), null, 1));
  });
}

main();
