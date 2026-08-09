/**
 * extract_old_i18n.cjs
 *
 * 从旧站打包产物 site/assets/index-BoXrfYAS.js 中提取 zh-CN / en-US i18n 资源。
 *
 * 旧站 i18n 为嵌套 JSON（非 flat key），结构形如：
 *   const M8e = { common: {...}, menu: {...}, bannerTip: {...}, ... }  // zh
 *   const x8e = { common: {...}, menu: {...}, bannerTip: {...}, ... }  // en
 *
 * 本脚本：
 *   1. 用括号匹配提取完整对象字面量文本
 *   2. 用 new Function 安全求值（纯数据，无可执行代码）
 *   3. 递归扁平化为 "section.key" 形式
 *   4. 输出 JSON 到 scripts/old_i18n_zh.json 和 scripts/old_i18n_en.json
 */
'use strict';

const fs = require('fs');
const path = require('path');

const BUNDLE_PATH = path.resolve(__dirname, '../site/assets/index-BoXrfYAS.js');
const OUT_ZH = path.resolve(__dirname, 'old_i18n_zh.json');
const OUT_EN = path.resolve(__dirname, 'old_i18n_en.json');

/**
 * 从源码中提取以 start 位置开始的完整对象字面量（括号匹配）。
 * @param {string} src - 源码
 * @param {number} start - 对象起始位置（指向 "varname={" 中的 v）
 * @returns {string|null} 对象字面量文本
 */
function extractObjectLiteral(src, start) {
  const braceStart = src.indexOf('{', start);
  if (braceStart === -1) return null;
  let depth = 0;
  let inStr = false;
  let strChar = '';
  let escaped = false;
  for (let i = braceStart; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (c === '\\') {
        escaped = true;
        continue;
      }
      if (c === strChar) {
        inStr = false;
      }
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      inStr = true;
      strChar = c;
      continue;
    }
    if (c === '{') depth++;
    if (c === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  return null;
}

/**
 * 安全求值 JS 对象字面量（纯数据，无可执行代码）。
 * @param {string} literal - 形如 "varname={...}" 的文本
 * @returns {object} 解析后的对象
 */
function evalObjectLiteral(literal) {
  // 去掉 "varname=" 前缀，只保留 "{...}"
  const eqIdx = literal.indexOf('=');
  const objStr = literal.slice(eqIdx + 1);
  // 使用 new Function 求值（比 eval 更安全，作用域隔离）
  // eslint-disable-next-line no-new-func
  const fn = new Function('return (' + objStr + ')');
  return fn();
}

/**
 * 递归扁平化嵌套对象为 "section.subsection.key" 形式。
 * @param {object} obj - 嵌套对象
 * @param {string} prefix - 当前前缀
 * @returns {object} 扁平化后的 { "full.key": value }
 */
function flatten(obj, prefix = '') {
  const result = {};
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    const fullKey = prefix ? prefix + '.' + key : key;
    if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
      Object.assign(result, flatten(val, fullKey));
    } else {
      result[fullKey] = val;
    }
  }
  return result;
}

function main() {
  const js = fs.readFileSync(BUNDLE_PATH, 'utf8');

  // 定位 zh 对象：M8e={common:{hmnmt:"湖北...
  const zhStart = js.indexOf('M8e={common:{hmnmt:"湖北');
  if (zhStart === -1) {
    console.error('ERROR: Cannot find zh i18n object (M8e)');
    process.exit(1);
  }

  // 定位 en 对象：x8e={common:{hmnmt:"Hubei...
  const enStart = js.indexOf('x8e={common:{hmnmt:"Hubei');
  if (enStart === -1) {
    console.error('ERROR: Cannot find en i18n object (x8e)');
    process.exit(1);
  }

  console.log('zh object found at position:', zhStart);
  console.log('en object found at position:', enStart);

  // 提取完整对象字面量
  const zhLiteral = extractObjectLiteral(js, zhStart);
  const enLiteral = extractObjectLiteral(js, enStart);

  if (!zhLiteral) {
    console.error('ERROR: Failed to extract zh object literal');
    process.exit(1);
  }
  if (!enLiteral) {
    console.error('ERROR: Failed to extract en object literal');
    process.exit(1);
  }

  console.log('zh literal length:', zhLiteral.length);
  console.log('en literal length:', enLiteral.length);

  // 求值为对象
  const zhObj = evalObjectLiteral(zhLiteral);
  const enObj = evalObjectLiteral(enLiteral);

  // 扁平化
  const zhFlat = flatten(zhObj);
  const enFlat = flatten(enObj);

  console.log('zh flat keys:', Object.keys(zhFlat).length);
  console.log('en flat keys:', Object.keys(enFlat).length);

  // 输出 JSON
  fs.writeFileSync(OUT_ZH, JSON.stringify(zhFlat, null, 2), 'utf8');
  fs.writeFileSync(OUT_EN, JSON.stringify(enFlat, null, 2), 'utf8');

  console.log('Written:', OUT_ZH);
  console.log('Written:', OUT_EN);

  // 打印顶层 sections
  const zhSections = Object.keys(zhObj);
  const enSections = Object.keys(enObj);
  console.log('zh top-level sections:', zhSections);
  console.log('en top-level sections:', enSections);
}

main();
