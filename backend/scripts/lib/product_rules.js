// backend/scripts/lib/product_rules.js
// 原站产品识别规则：把 i18n 扁平键还原成「产品 → 字段」结构。
//
// 原站 i18n 的两种产品表达：
//   A. 详情页产品：键名本身就是编码/名称（如 HM128 / BenzylAlcohol / IPDA），
//      值 = 展示名或短描述；描述另见 `<key>Content`。
//   B. 表格行产品：键名 = `<编码><字段后缀>`（如 HM8150KeyFeatures / HM6501Appearance）。
//
// 判定一个编码是「真实产品」的充分条件：它至少拥有一个 CORE_FIELD_SUFFIXES 里的字段。
// 这样可以排除 HM190PackagingSpecifications（HM190 并非产品，只是 HM901 段落里的笔误键）
// 以及 HM126FloorCoatings（HM126F 并非产品）之类的伪编码。

'use strict';

/** 判定产品成立的核心字段后缀（顺序无关）。 */
const CORE_FIELD_SUFFIXES = [
  '', // 键名自身即产品
  'Content',
  'KeyFeatures',
  'MainApplications',
  'Application',
  'Appearance',
  'Properties',
  'Remarks',
];

/** 产品的全部可识别字段后缀（用于收集该产品的所有原文片段）。 */
const ALL_FIELD_SUFFIXES = [
  '',
  'Content',
  'KeyFeatures',
  'MainApplications',
  'Application',
  'Appearance',
  'Properties',
  'Remarks',
  'Solubility',
  'Viscosity',
  'MolecularWeight',
  'ActiveHydrogenEquivalent',
  'BoilingPoint',
  'MeltingPoint',
  'Density',
  'Toxicity',
  'Alkalinity',
  'Basicity',
  'Characteristics',
  'PhysicalProperties',
  'StorageConditions',
  'OperationInstructions',
  'PackagingSpecifications',
  'PackagingandStorage',
  'Packaging',
  'MainApplicationFields',
  'MainApplicationFieldsContent',
  'Reactivity',
  'ReactivityContent',
  'Solubility1',
];

/** 编码形态：HM128 / HM90175 / HM207 / HMAGE / HMWT40 / HMWA43E / CAHM6611。 */
const CODE_RE = /^(?:CAHM|HM)(?:AGE|WT\d{2}|WA\d{2,3}[A-Z]?|\d{2,5}[A-Z]?)$/;

/**
 * 非 HM 前缀的具名产品白名单（键名即产品，值为展示名）。
 * 这些产品在原站均有独立路由页（site bundle 的 productCenter/*.vue 映射可佐证）。
 */
const NAMED_PRODUCT_KEYS = new Set([
  'BenzylAlcohol', // epoxyDiluents/benzylAlcohol.vue
  'DMP30', // catalystsAndAdditives/dmp30.vue
  'Benzyldimethylamine', // catalystsAndAdditives/benzyldimethylamine.vue
  'Dodecylphenol', // catalystsAndAdditives/dodecylphenol.vue
  'HMDA', // aminoAcids/hmda.vue
  'IPDA', // aminoAcids/ipda.vue
  'MXDA', // aminoAcids/mxda.vue
  'Hexamethylenediamine', // aminoAcids/hexamethylenediamine.vue
  'Pentamethylenediamine', // aminoAcids/pentamethylenediamine.vue
  'NovolacEpoxyResin', // functionalResin/novolacEpoxyResin.vue → 酚醛环氧树脂 HM51
  'ChloroetherResin', // functionalResin/chloroetherResin.vue → 氯醚树脂
]);

/**
 * 把一个 i18n 键切分为「编码 + 字段后缀」。
 * 规则：在所有「前缀符合编码形态」的切分点中，优先取字段后缀命中白名单的那个；
 * 若有多个命中，取编码更长者（例如 HM8150EKeyFeatures → HM8150E 而非 HM8150）。
 * @param {string} key i18n 键名
 * @param {string[]} suffixWhitelist 允许的字段后缀集合
 * @returns {{code: string, field: string}|null} 切分结果，无法切分返回 null
 */
function splitKey(key, suffixWhitelist) {
  let best = null;
  for (let len = 4; len <= key.length; len += 1) {
    const head = key.slice(0, len);
    if (!CODE_RE.test(head)) continue;
    const field = key.slice(len);
    if (!suffixWhitelist.includes(field)) continue;
    if (!best || head.length > best.code.length) best = { code: head, field };
  }
  return best;
}

/**
 * 把 HM 内部编码规范化为原站对外展示的编码写法。
 * 例：HM90175 → HM901-75；epoxyDiluents 分类下 HM207 → HM-207。
 * @param {string} code 内部编码
 * @param {string} category 分类 i18n 键
 * @returns {string} 展示编码
 */
function normalizeCode(code, category) {
  if (code === 'HM90175') return 'HM901-75';
  if (category === 'epoxyDiluents') {
    // 原站稀释剂详情页统一写作 HM-207 / HM-AGE；表格页则写作 HM501 / HMWA715（不带连字符）
    const HYPHENATED = new Set([
      'HM207',
      'HM215',
      'HM216',
      'HM669',
      'HM692',
      'HM622',
      'HM632',
      'HM678',
      'HM691',
      'HMAGE',
    ]);
    if (HYPHENATED.has(code)) return `HM-${code.slice(2)}`;
  }
  return code;
}

module.exports = {
  CORE_FIELD_SUFFIXES,
  ALL_FIELD_SUFFIXES,
  CODE_RE,
  NAMED_PRODUCT_KEYS,
  splitKey,
  normalizeCode,
};
