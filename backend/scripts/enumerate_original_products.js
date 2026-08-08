// backend/scripts/enumerate_original_products.js
// 严谨枚举「原站 i18n 中真实存在的产品」清单。
// 方法：对 5 个产品分类命名空间下的所有 i18n 键做「最长产品基名 + 合法字段后缀」切分，
//       只有能被切分出「合法产品基名」的键才归属为产品字段；再按基名聚合成产品。
// 输出：backend/.tmp_original_products.json
'use strict';

const fs = require('fs');
const path = require('path');

const REGIONS_PATH = path.join(__dirname, '..', '.tmp_i18n_regions.json');
const OUT_PATH = path.join(__dirname, '..', '.tmp_original_products.json');

/** 产品分类命名空间 → 中文分类名。 */
const CATEGORY_NS = {
  generalPurposeEpoxyResin: '功能性树脂',
  epoxyDiluents: '环氧稀释剂',
  crossLinkingAgents: '固化剂',
  aminoAcids: '胺类产品',
  catalystsAndAdditives: '催化剂与助剂',
};

/** 合法「字段后缀」白名单（空串表示产品主键本身）。 */
const FIELD_SUFFIXES = [
  '',
  'Content',
  'KeyFeatures',
  'MainApplications',
  'MainApplicationFields',
  'MainApplicationFieldsContent',
  'Application',
  'ApplicationFields1',
  'ApplicationFields2',
  'ApplicationFields3',
  'ApplicationFields4',
  'ApplicationFields5',
  'Remarks',
  'Appearance',
  'Properties',
  'PropertiesContent',
  'PhysicalProperties',
  'ChemicalProperties',
  'ChemicalName',
  'MolecularWeight',
  'MolecularFormula',
  'ActiveHydrogenEquivalent',
  'ActiveHydrogenEquivalentWeight',
  'Viscosity',
  'Solubility',
  'BoilingPoint',
  'MeltingPoint',
  'Density',
  'Purity',
  'Alkalinity',
  'Basicity',
  'AmineValue',
  'MoistureContent',
  'Functionality',
  'TotalAmineValue',
  'PrimaryAmineRatio',
  'ColorValue',
  'Toxicity',
  'ToxicityContent',
  'LowToxicity',
  'LowVolatility',
  'FlexibleSegments',
  'HydrolysisResistance',
  'Reactivity',
  'ReactivityContent',
  'Characteristics',
  'Cadaverine',
  'CuringAgent',
  'CuringAgentContent',
  'Polyurethane',
  'PolyurethaneContent',
  'PackagingSpecifications',
  'PackagingandStorage',
  'StorageConditions',
  'OStorageConditions',
  'OperationInstructions',
  'RubberIndustry',
  'RubberIndustryContent',
  'PlasticsIndustry',
];

/** 产品编码正则（HM / CAHM 体系）。 */
const CODE_RE = /^(?:CAHM|HM)(?:AGE|WT\d{2}|WA\d{2,4}[A-Z]?|\d{2,5}[A-Z]?)$/;

/** 以化学名/商品名直接命名的产品键白名单。 */
const NAMED_PRODUCT_KEYS = new Set([
  'DMP30',
  'BenzylAlcohol',
  'Benzyldimethylamine',
  'Dodecylphenol',
  'HMDA',
  'IPDA',
  'MXDA',
  'Hexamethylenediamine',
  'Pentamethylenediamine',
]);

/**
 * 判断某个基名是否为合法产品基名。
 * @param {string} base 基名
 * @returns {boolean} 是否为产品
 */
function isProductBase(base) {
  if (NAMED_PRODUCT_KEYS.has(base)) return true;
  return CODE_RE.test(base);
}

/**
 * 把 i18n 键切分为 {base, suffix}，取「能匹配合法后缀的最长合法产品基名」。
 * @param {string} key i18n 键
 * @returns {{base: string, suffix: string}|null} 切分结果，非产品字段返回 null
 */
function splitProductKey(key) {
  let best = null;
  for (const suffix of FIELD_SUFFIXES) {
    if (suffix && !key.endsWith(suffix)) continue;
    const base = suffix ? key.slice(0, key.length - suffix.length) : key;
    if (!base) continue;
    if (!isProductBase(base)) continue;
    if (!best || base.length > best.base.length) best = { base, suffix };
  }
  return best;
}

function main() {
  const regions = JSON.parse(fs.readFileSync(REGIONS_PATH, 'utf8'));
  const zh = regions[0].value;
  const en = regions[1].value;

  /** @type {Object<string, {code:string, category:string, ns:string, fields:Object, fields_en:Object}>} */
  const products = {};
  const orphanKeys = [];

  for (const [ns, category] of Object.entries(CATEGORY_NS)) {
    const zhBag = zh[ns] || {};
    const enBag = en[ns] || {};
    for (const key of Object.keys(zhBag)) {
      const val = zhBag[key];
      if (typeof val !== 'string') continue;
      const split = splitProductKey(key);
      if (!split) {
        orphanKeys.push(`${ns}.${key}`);
        continue;
      }
      const id = `${ns}::${split.base}`;
      if (!products[id]) {
        products[id] = { code: split.base, category, ns, fields: {}, fields_en: {} };
      }
      products[id].fields[split.suffix || '_self'] = val;
      if (typeof enBag[key] === 'string')
        products[id].fields_en[split.suffix || '_self'] = enBag[key];
    }
  }

  const list = Object.values(products);
  const byCat = {};
  list.forEach((p) => {
    byCat[p.category] = (byCat[p.category] || 0) + 1;
  });

  fs.writeFileSync(
    OUT_PATH,
    JSON.stringify({ count: list.length, byCategory: byCat, products: list, orphanKeys }, null, 2),
    'utf8',
  );

  console.log('原站 i18n 可识别产品总数:', list.length);
  console.log('分类分布:', JSON.stringify(byCat, null, 2));
  console.log('未归属键数（分类标题/表头等）:', orphanKeys.length);
  Object.entries(CATEGORY_NS).forEach(([ns, cat]) => {
    const codes = list.filter((p) => p.ns === ns).map((p) => p.code);
    console.log(`\n[${cat}] (${codes.length}) ${codes.join(', ')}`);
  });
}

main();
