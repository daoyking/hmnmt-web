// backend/scripts/lib/bundle_parser.js
// 可靠的 JS 对象字面量解析器：用于从原站压缩 bundle 中还原 i18n 对象。
// 设计目标：不依赖正则拼凑，逐字符扫描，保证「逐字」还原字符串值（含转义）。

'use strict';

/** 可作为标识符起始的字符集合判定。 */
function isIdentStart(ch) {
  return /[A-Za-z_$\u4e00-\u9fa5]/.test(ch);
}

/** 可作为标识符后续的字符集合判定。 */
function isIdentPart(ch) {
  return /[A-Za-z0-9_$\u4e00-\u9fa5]/.test(ch);
}

/**
 * 跳过空白字符。
 * @param {string} src 源码
 * @param {number} i 当前下标
 * @returns {number} 跳过空白后的下标
 */
function skipWs(src, i) {
  while (i < src.length && /\s/.test(src[i])) i += 1;
  return i;
}

/**
 * 解析 JS 字符串字面量（支持 ' " ` 三种引号与常见转义）。
 * @param {string} src 源码
 * @param {number} i 指向起始引号的下标
 * @returns {{value: string, next: number}} 解析结果
 */
function parseString(src, i) {
  const quote = src[i];
  let out = '';
  let p = i + 1;
  while (p < src.length) {
    const ch = src[p];
    if (ch === '\\') {
      const nx = src[p + 1];
      switch (nx) {
        case 'n':
          out += '\n';
          p += 2;
          break;
        case 't':
          out += '\t';
          p += 2;
          break;
        case 'r':
          out += '\r';
          p += 2;
          break;
        case 'b':
          out += '\b';
          p += 2;
          break;
        case 'f':
          out += '\f';
          p += 2;
          break;
        case 'v':
          out += '\v';
          p += 2;
          break;
        case '0':
          out += '\0';
          p += 2;
          break;
        case 'u': {
          if (src[p + 2] === '{') {
            const close = src.indexOf('}', p + 3);
            out += String.fromCodePoint(parseInt(src.slice(p + 3, close), 16));
            p = close + 1;
          } else {
            out += String.fromCharCode(parseInt(src.slice(p + 2, p + 6), 16));
            p += 6;
          }
          break;
        }
        case 'x': {
          out += String.fromCharCode(parseInt(src.slice(p + 2, p + 4), 16));
          p += 4;
          break;
        }
        case '\n':
          p += 2; // 续行
          break;
        default:
          out += nx;
          p += 2;
      }
      continue;
    }
    if (ch === quote) {
      return { value: out, next: p + 1 };
    }
    out += ch;
    p += 1;
  }
  throw new Error(`未闭合的字符串字面量，起始位置 ${i}`);
}

/**
 * 解析数组字面量。
 * @param {string} src 源码
 * @param {number} i 指向 '[' 的下标
 * @returns {{value: Array<*>, next: number}} 解析结果
 */
function parseArray(src, i) {
  const arr = [];
  let p = skipWs(src, i + 1);
  if (src[p] === ']') return { value: arr, next: p + 1 };
  while (p < src.length) {
    p = skipWs(src, p);
    if (src[p] === ',') {
      // 稀疏数组占位
      arr.push(null);
      p += 1;
      continue;
    }
    if (src[p] === ']') return { value: arr, next: p + 1 };
    const res = parseValue(src, p);
    arr.push(res.value);
    p = skipWs(src, res.next);
    if (src[p] === ',') p += 1;
    else if (src[p] === ']') return { value: arr, next: p + 1 };
    else throw new Error(`数组解析异常 @${p}: ${JSON.stringify(src.slice(p, p + 40))}`);
  }
  throw new Error(`未闭合的数组，起始位置 ${i}`);
}

/**
 * 解析对象字面量。
 * @param {string} src 源码
 * @param {number} i 指向 '{' 的下标
 * @returns {{value: Object<string,*>, next: number}} 解析结果
 */
function parseObject(src, i) {
  const obj = {};
  let p = skipWs(src, i + 1);
  if (src[p] === '}') return { value: obj, next: p + 1 };
  while (p < src.length) {
    p = skipWs(src, p);
    if (src[p] === '}') return { value: obj, next: p + 1 };
    const kres = parseKey(src, p);
    p = skipWs(src, kres.next);
    if (src[p] !== ':') {
      throw new Error(`对象键后缺少冒号 @${p}: ${JSON.stringify(src.slice(p - 20, p + 30))}`);
    }
    p = skipWs(src, p + 1);
    const vres = parseValue(src, p);
    obj[kres.key] = vres.value;
    p = skipWs(src, vres.next);
    if (src[p] === ',') {
      p += 1;
      continue;
    }
    if (src[p] === '}') return { value: obj, next: p + 1 };
    throw new Error(`对象解析异常 @${p}: ${JSON.stringify(src.slice(p - 20, p + 40))}`);
  }
  throw new Error(`未闭合的对象，起始位置 ${i}`);
}

/**
 * 解析对象键（标识符 / 字符串 / 数字 / 计算属性）。
 * @param {string} src 源码
 * @param {number} i 当前下标
 * @returns {{key: string, next: number}} 解析结果
 */
function parseKey(src, i) {
  const ch = src[i];
  if (ch === '"' || ch === "'" || ch === '`') {
    const r = parseString(src, i);
    return { key: r.value, next: r.next };
  }
  if (ch === '[') {
    // 计算属性名：仅支持字符串常量
    let p = skipWs(src, i + 1);
    const r = parseValue(src, p);
    p = skipWs(src, r.next);
    if (src[p] !== ']') throw new Error(`计算属性名解析异常 @${p}`);
    return { key: String(r.value), next: p + 1 };
  }
  let p = i;
  while (p < src.length && (isIdentPart(src[p]) || /[.\-0-9]/.test(src[p]))) p += 1;
  if (p === i) throw new Error(`无法解析对象键 @${i}: ${JSON.stringify(src.slice(i, i + 30))}`);
  return { key: src.slice(i, p), next: p };
}

/**
 * 解析任意值（字符串 / 对象 / 数组 / 数字 / 布尔 / null / 标识符引用）。
 * @param {string} src 源码
 * @param {number} i 当前下标
 * @returns {{value: *, next: number}} 解析结果
 */
function parseValue(src, i) {
  const p = skipWs(src, i);
  const ch = src[p];
  if (ch === '"' || ch === "'" || ch === '`') return parseString(src, p);
  if (ch === '{') return parseObject(src, p);
  if (ch === '[') return parseArray(src, p);
  if (/[-+0-9.]/.test(ch)) {
    const m = /^[-+]?(?:0[xXbBoO][0-9a-fA-F]+|\d*\.?\d+(?:[eE][-+]?\d+)?)n?/.exec(src.slice(p));
    if (m) return { value: Number(m[0].replace(/n$/, '')), next: p + m[0].length };
  }
  if (src.startsWith('true', p)) return { value: true, next: p + 4 };
  if (src.startsWith('false', p)) return { value: false, next: p + 5 };
  if (src.startsWith('null', p)) return { value: null, next: p + 4 };
  if (src.startsWith('undefined', p)) return { value: undefined, next: p + 9 };
  if (isIdentStart(ch)) {
    let q = p;
    while (q < src.length && isIdentPart(src[q])) q += 1;
    return { value: { __ref: src.slice(p, q) }, next: q };
  }
  throw new Error(`无法解析值 @${p}: ${JSON.stringify(src.slice(p, p + 60))}`);
}

/**
 * 从某个 `key:{` 出现处开始，向后按「同级键值对」序列解析，直至父对象闭合。
 * @param {string} src 源码
 * @param {number} startKeyPos 指向键名首字符的下标
 * @returns {{value: Object<string,*>, next: number}} 同级键值对聚合结果
 */
function parseSiblingsFrom(src, startKeyPos) {
  const out = {};
  let p = startKeyPos;
  while (p < src.length) {
    p = skipWs(src, p);
    if (src[p] === '}' || src[p] === ')' || src[p] === ']') break;
    let kres;
    try {
      kres = parseKey(src, p);
    } catch {
      break;
    }
    let q = skipWs(src, kres.next);
    if (src[q] !== ':') break;
    q = skipWs(src, q + 1);
    let vres;
    try {
      vres = parseValue(src, q);
    } catch {
      break;
    }
    out[kres.key] = vres.value;
    p = skipWs(src, vres.next);
    if (src[p] === ',') {
      p += 1;
      continue;
    }
    break;
  }
  return { value: out, next: p };
}

module.exports = {
  parseObject,
  parseArray,
  parseString,
  parseValue,
  parseSiblingsFrom,
  skipWs,
};
