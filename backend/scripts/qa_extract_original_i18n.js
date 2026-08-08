#!/usr/bin/env node
/**
 * QA 独立提取器（严过关 / QA Engineer）
 * 不复用工程师脚本，独立从原站 bundle 提取 zh-CN / en-US i18n 消息对象。
 * 输出： backend/.qa_i18n_zh.json / backend/.qa_i18n_en.json
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const BUNDLE = path.join(ROOT, 'site', 'assets', 'index-BoXrfYAS.js');

/** 从 `NAME={` 开始做括号配对，返回对象字面量文本 */
function extractObjectLiteral(src, declName) {
  const start = src.indexOf(declName + '={');
  if (start === -1) throw new Error('decl not found: ' + declName);
  const objStart = start + declName.length + 1; // 指向 '{'
  let depth = 0;
  let i = objStart;
  let inStr = null;
  let escaped = false;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === inStr) {
        inStr = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inStr = ch;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return src.slice(objStart, i + 1);
    }
  }
  throw new Error('unbalanced braces for ' + declName);
}

function main() {
  const src = fs.readFileSync(BUNDLE, 'utf8');
  const out = {};
  for (const [locale, decl] of [
    ['zh', 'M8e'],
    ['en', 'x8e'],
  ]) {
    const lit = extractObjectLiteral(src, decl);
    const obj = vm.runInNewContext('(' + lit + ')');
    out[locale] = obj;
    fs.writeFileSync(
      path.join(__dirname, '..', `.qa_i18n_${locale}.json`),
      JSON.stringify(obj, null, 2),
      'utf8',
    );
    console.log(
      `[${locale}] literal chars=${lit.length}, top-level namespaces=${Object.keys(obj).length}`,
    );
    console.log(`      namespaces: ${Object.keys(obj).join(', ')}`);
  }
  return out;
}

if (require.main === module) main();
module.exports = { extractObjectLiteral };
