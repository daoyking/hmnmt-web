#!/usr/bin/env node
/**
 * QA 独立枚举器（严过关 / QA Engineer）
 * 目的：不复用工程师脚本，独立从原站 i18n 中枚举「产品节点」。
 *
 * 判定口径（两类并集）：
 *  A. 导航树叶子（/tmp/useBaseData-DYUTwRch.js）——每个叶子是一个产品详情页
 *  B. i18n 命名空间内的「型号行」——形如 HMxxx / CAHMxxx 的键前缀，
 *     一个型号只要出现过任一后缀键（Content/Application/Appearance/...）即算一个产品行
 */
'use strict';

const fs = require('fs');
const path = require('path');

const zh = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '.qa_i18n_zh.json'), 'utf8'));

const PRODUCT_NS = [
  'generalPurposeEpoxyResin',
  'epoxyResin',
  'functionalResin',
  'catalystsAndAdditives',
  'epoxyDiluents',
  'aminoAcids',
  'crossLinkingAgents',
];

// 型号前缀正则：HM + 数字（可带 -75 之类后缀），或 CAHM + 数字
const CODE_RE = /^(CA)?(HM\d+(?:-\d+)?)/;

const byNs = {};
for (const ns of PRODUCT_NS) {
  const obj = zh[ns] || {};
  const set = new Map(); // code -> [keys]
  for (const k of Object.keys(obj)) {
    const m = k.match(CODE_RE);
    if (!m) continue;
    const code = m[2];
    const tag = (m[1] || '') + code;
    if (!set.has(tag)) set.set(tag, []);
    set.get(tag).push(k);
  }
  byNs[ns] = set;
}

console.log('===== A. i18n 型号行枚举（按命名空间） =====');
let totalCodeRows = 0;
for (const ns of PRODUCT_NS) {
  const set = byNs[ns];
  if (!set.size) continue;
  totalCodeRows += set.size;
  console.log(`\n[${ns}] 型号数=${set.size}`);
  console.log('  ' + [...set.keys()].join(', '));
}
console.log(`\n>>> i18n 型号行合计 = ${totalCodeRows}`);

// ---- B. 导航树叶子 ----
const NAV = '/tmp/useBaseData-DYUTwRch.js';
if (fs.existsSync(NAV)) {
  const navSrc = fs.readFileSync(NAV, 'utf8');
  // 抓取所有 label:e("xxx") 与 label:"HMxxx" 以及 path:"yyy"
  const nodes = [];
  const re = /\{label:(?:e\("([^"]+)"\)|"([^"]+)"),path:"([^"]+)"(,children:\[)?/g;
  let m;
  while ((m = re.exec(navSrc)) !== null) {
    nodes.push({ label: m[1] || m[2], path: m[3], hasChildren: !!m[4] });
  }
  const leaves = nodes.filter((n) => !n.hasChildren);
  console.log('\n===== B. 导航树节点 =====');
  console.log(`节点总数=${nodes.length}，叶子(无 children)=${leaves.length}`);
  console.log('叶子列表：');
  for (const l of leaves) console.log('  - ' + l.label + '  [' + l.path + ']');
} else {
  console.log('\n[warn] 导航 chunk 不存在: ' + NAV);
}
