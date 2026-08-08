// backend/scripts/build_products_from_bundle.js
// 依据原站 bundle 的 productCenter i18n，生成权威产品清单 products_full.json。
//
// 规则：
//   1. 产品集合 = 原站 i18n 严谨枚举结果（.tmp_original_products.json），自动排除我方杜撰产品；
//   2. 文案字段（description / features / application / packaging）**逐字**取自原站 i18n；
//      原站无对应原文时，回退沿用现有 products_full.json 的文案，并记入异常清单；
//   3. specs：标签优先取原站 i18n 的标签译文，数值逐字取原站；原站缺失的数值项沿用现有
//      products_full.json 的 best-effort 数值，并打 pending 标记（待线上 /prod-api 核验）；
//   4. image 一律为空串（由前端 utils/placeholder.js 渲染占位图）。
//
// 用法：node scripts/build_products_from_bundle.js [--write]
'use strict';

const fs = require('fs');
const path = require('path');

const ORIG_PATH = path.join(__dirname, '..', '.tmp_original_products.json');
const REGIONS_PATH = path.join(__dirname, '..', '.tmp_i18n_regions.json');
const FULL_PATH = path.join(__dirname, '..', 'products_full.json');
const REPORT_PATH = path.join(__dirname, '..', '.tmp_build_report.json');

/** 分类展示顺序（与前端 productTree.js CATEGORY_ORDER 保持一致）。 */
const CATEGORY_ORDER = ['功能性树脂', '催化剂与助剂', '胺类产品', '环氧稀释剂', '固化剂'];

/** 我方展示名 → 原站 i18n 基名。 */
const NAME_TO_BASE = {
  'DMP-30': 'DMP30',
  苯甲醇: 'BenzylAlcohol',
  苄基二甲胺: 'Benzyldimethylamine',
  十二烷基酚: 'Dodecylphenol',
  聚醚胺HM230: 'HM230',
  聚醚胺HM400: 'HM400',
  聚醚胺HM403: 'HM403',
  聚醚胺HM2000: 'HM2000',
  聚醚胺HM5000: 'HM5000',
  聚醚胺HM600: 'HM600',
  "4,4'-二氨基二环己基甲烷(HMDA)": 'HMDA',
  '异佛尔酮二胺(IPDA)': 'IPDA',
  '间苯二甲胺(MXDA)': 'MXDA',
  '己二胺(1,6-己二胺)': 'Hexamethylenediamine',
  '戊二胺(1,5-戊二胺)': 'Pentamethylenediamine',
};

// 子系列归一化：前端 productTree.js 的「功能性树脂」为手工骨架树，
// 只有 subSeries 精确命中骨架节点的产品才会挂到树上。历史数据里有一批产品的
// sub_series 是粗粒度的「丙烯酸树脂」或自造的「溶剂型环氧树脂」/空值，会导致产品在树中不可见。
// 这里按产品编码族归一到骨架已有的子系列（与既有同族产品的归类完全一致），不改动前端。
/** 骨架树中「功能性树脂」已存在的子系列。 */
const RESIN_SKELETON_SUB_SERIES = new Set([
  '通用型环氧树脂',
  '丙烯酸树脂（溶剂型）',
  '丙烯酸树脂（热固性）',
  '丙烯酸树脂（热塑性）',
  '水性环氧树脂',
  '水性醇酸树脂',
]);

/**
 * 按产品编码族推断「功能性树脂」的子系列。
 * @param {string} base 原站 i18n 基名，如 'HM8150E'
 * @returns {string} 归一化后的子系列名；无法判定时返回空串
 */
function resinSubSeriesByFamily(base) {
  if (/^HM81\d/.test(base)) return '丙烯酸树脂（溶剂型）'; // HM8150/8160/8170/8180 族
  if (/^HM62\d/.test(base)) return '丙烯酸树脂（热固性）'; // HM6260/6270/6275/6280 族
  if (/^HM21\d/.test(base)) return '丙烯酸树脂（热塑性）'; // HM2140/2150/2152/2155 族
  if (/^HMWT\d/.test(base)) return '水性环氧树脂';
  if (/^HMWA\d/.test(base)) return '水性醇酸树脂';
  if (/^HM(?:12[678]|170|190|901|90175)$/.test(base)) return '通用型环氧树脂';
  return '';
}

// ---------------------------------------------------------------------------
// 以下两组归一化依据原站导航数据 useBaseData（/tmp/useBaseData-DYUTwRch.js），
// 该文件是原站左侧产品树的权威定义，逐节点列出了每个系列下挂的产品。
// ---------------------------------------------------------------------------

/**
 * 原站「环氧稀释剂 → 通用型活性稀释剂」节点下显式列出的 10 个产品
 * （useBaseData: generalPurposeReactiveDiluent.children）。
 * 除这 10 个 + 苯甲醇 + 高纯度 + 低卤素 之外的稀释剂，
 * 在原站树中只可能归属第 4 个兄弟节点「单双以及多官能团特种稀释剂」。
 */
const DILUENT_GENERAL_PURPOSE = new Set([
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

/** 原站 epoxyDiluents 第 4 个兄弟节点的中文标签（i18n: Monodiandmultifunctionalspecialreactivediluents）。 */
const DILUENT_MONO_MULTI = '单双以及多官能团特种稀释剂';

/** 原站树中「环氧稀释剂」的合法子系列集合。 */
const DILUENT_SKELETON_SUB_SERIES = new Set([
  '通用型活性稀释剂',
  '高纯度活性稀释剂',
  '低卤素活性稀释剂',
  DILUENT_MONO_MULTI,
]);

/**
 * 按原站导航树推断「环氧稀释剂」的子系列。
 * @param {string} base 原站 i18n 基名，如 'HM305'
 * @param {string} current 现有 sub_series
 * @returns {string} 归一化后的子系列名；苯甲醇等无系列产品返回空串
 */
function diluentSubSeries(base, current) {
  if (base === 'BenzylAlcohol') return ''; // 原站为分类根下的独立产品节点
  if (DILUENT_GENERAL_PURPOSE.has(base)) return '通用型活性稀释剂';
  // 高纯度 / 低卤素 由既有数据判定，保持不变
  if (current === '高纯度活性稀释剂' || current === '低卤素活性稀释剂') return current;
  return DILUENT_MONO_MULTI;
}

/**
 * 原站「胺类产品 → 特种胺」节点下显式列出的 5 个产品
 * （useBaseData: SpecialtyAmines.children）。己二胺/戊二胺在原站同属特种胺，
 * 本地历史数据误置于自造的「脂肪族二胺」子系列。
 */
const AMINE_SPECIALTY = new Set([
  'HMDA',
  'IPDA',
  'MXDA',
  'Hexamethylenediamine',
  'Pentamethylenediamine',
]);

/** 原站「胺类产品 → 聚醚胺」节点下显式列出的 6 个产品。 */
const AMINE_POLYETHER = new Set(['HM230', 'HM400', 'HM403', 'HM2000', 'HM5000', 'HM600']);

/**
 * 按原站导航树推断「胺类产品」的子系列。
 * @param {string} base 原站 i18n 基名
 * @param {string} current 现有 sub_series
 * @returns {string} 归一化后的子系列名
 */
function amineSubSeries(base, current) {
  if (AMINE_POLYETHER.has(base)) return '聚醚胺';
  if (AMINE_SPECIALTY.has(base)) return '特种胺';
  return current;
}

/** 描述类字段的取值优先级（原站 i18n 后缀）。 */
const DESCRIPTION_ORDER = [
  'Content',
  '_self',
  'KeyFeatures',
  'MainApplications',
  'Application',
  'Remarks',
  'Properties',
  'Characteristics',
];
/** 主要特点字段优先级。 */
const FEATURES_ORDER = ['KeyFeatures', 'Characteristics', 'Properties'];
/** 应用领域字段优先级。 */
const APPLICATION_ORDER = [
  'MainApplications',
  'MainApplicationFields',
  'MainApplicationFieldsContent',
  'Application',
  'Remarks',
];
/** 包装规格字段优先级。 */
const PACKAGING_ORDER = ['PackagingSpecifications', 'PackagingandStorage'];

/** 规格表字段（值为具体指标，进入 specs）。 */
const SPEC_SUFFIXES = [
  'Appearance',
  'Viscosity',
  'Solubility',
  'MolecularWeight',
  'ActiveHydrogenEquivalent',
  'ActiveHydrogenEquivalentWeight',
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
  'PhysicalProperties',
];

/** 后缀 → 兜底中文标签（当原站 i18n 未提供标签译文时使用）。 */
const SUFFIX_LABEL_FALLBACK = {
  Appearance: '外观',
  Viscosity: '粘度',
  Solubility: '溶解性',
  MolecularWeight: '分子量',
  ActiveHydrogenEquivalent: '活泼氢当量',
  ActiveHydrogenEquivalentWeight: '活泼氢当量',
  BoilingPoint: '沸点',
  MeltingPoint: '熔点',
  Density: '密度',
  Purity: '纯度',
  Alkalinity: '碱性',
  Basicity: '碱性',
  AmineValue: '胺值',
  MoistureContent: '水分',
  Functionality: '官能度',
  TotalAmineValue: '总胺值',
  PrimaryAmineRatio: '伯胺率',
  ColorValue: '色值',
  PhysicalProperties: '物理性质',
};

/** 后缀 → 英文标签。 */
const SUFFIX_LABEL_EN = {
  Appearance: 'Appearance',
  Viscosity: 'Viscosity',
  Solubility: 'Solubility',
  MolecularWeight: 'Molecular Weight',
  ActiveHydrogenEquivalent: 'Active Hydrogen Equivalent',
  ActiveHydrogenEquivalentWeight: 'Active Hydrogen Equivalent Weight',
  BoilingPoint: 'Boiling Point',
  MeltingPoint: 'Melting Point',
  Density: 'Density',
  Purity: 'Purity',
  Alkalinity: 'Alkalinity',
  Basicity: 'Basicity',
  AmineValue: 'Amine Value',
  MoistureContent: 'Moisture Content',
  Functionality: 'Functionality',
  TotalAmineValue: 'Total Amine Value',
  PrimaryAmineRatio: 'Primary Amine Ratio',
  ColorValue: 'Color Value',
  PhysicalProperties: 'Physical Properties',
};

/**
 * 按优先级从字段字典中取第一个非空值。
 * @param {Object<string,string>} fields 字段字典
 * @param {string[]} order 优先级顺序
 * @returns {{value: string, from: string}|null} 命中的值与来源后缀
 */
function pickField(fields, order) {
  for (const key of order) {
    const v = fields[key];
    if (typeof v === 'string' && v.trim()) return { value: v.trim(), from: key };
  }
  return null;
}

/**
 * 标签归一化（用于 specs 去重）。
 * @param {string} label 标签文本
 * @returns {string} 归一化结果
 */
function normLabel(label) {
  return String(label || '')
    .toLowerCase()
    .replace(/[\s\-_()（）/、,，.。:：%]/g, '')
    .trim();
}

/**
 * 安全解析 JSON 数组。
 * @param {string} text JSON 文本
 * @returns {Array<*>} 解析结果，失败返回空数组
 */
function parseArraySafe(text) {
  try {
    const v = JSON.parse(text || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function main() {
  const write = process.argv.includes('--write');
  const orig = JSON.parse(fs.readFileSync(ORIG_PATH, 'utf8'));
  const regions = JSON.parse(fs.readFileSync(REGIONS_PATH, 'utf8'));
  const zh = regions[0].value;
  const en = regions[1].value;
  const currentFull = JSON.parse(fs.readFileSync(FULL_PATH, 'utf8'));

  // 现有记录按「原站基名」索引，用于沿用展示名与 best-effort 数值
  const currentByBase = new Map();
  currentFull.forEach((p) => {
    const base = NAME_TO_BASE[p.name] || p.name.replace(/-/g, '');
    currentByBase.set(base, p);
  });

  const anomalies = [];
  const dropped = [];
  const built = [];

  orig.products.forEach((op) => {
    const cur = currentByBase.get(op.code);
    if (!cur) {
      anomalies.push({
        code: op.code,
        type: 'no_local_record',
        note: '原站有但本地无记录，已按原站文案新建',
      });
    }
    const zhBag = zh[op.ns] || {};
    const enBag = en[op.ns] || {};

    // ---- 文案字段：原站逐字优先 ----
    const descHit = pickField(op.fields, DESCRIPTION_ORDER);
    const descEnHit = pickField(op.fields_en, DESCRIPTION_ORDER);
    const description = descHit ? descHit.value : (cur && cur.description) || '';
    const descriptionEn = descEnHit ? descEnHit.value : (cur && cur.description_en) || '';
    if (!descHit) {
      anomalies.push({
        code: op.code,
        type: 'description_fallback',
        note: '原站无描述原文，沿用现有文案',
      });
    }

    // 专项字段一律取原站原文（不因与 description 同源而清空，避免丢失原站信息）
    const featHit = pickField(op.fields, FEATURES_ORDER);
    const featEnHit = pickField(op.fields_en, FEATURES_ORDER);
    const features = featHit ? featHit.value : (cur && cur.features) || '';
    const featuresEn = featEnHit ? featEnHit.value : (cur && cur.features_en) || '';

    const appHit = pickField(op.fields, APPLICATION_ORDER);
    const appEnHit = pickField(op.fields_en, APPLICATION_ORDER);
    const application = appHit ? appHit.value : (cur && cur.application) || '';
    const applicationEn = appEnHit ? appEnHit.value : (cur && cur.application_en) || '';

    // 原站中文字段里混入纯英文的情况（原站自身数据瑕疵）——逐字保留，仅记录异常
    if (descHit && !/[\u4e00-\u9fa5]/.test(description)) {
      anomalies.push({
        code: op.code,
        type: 'zh_text_is_english',
        note: `原站中文文案本身为英文（逐字保留）：${description.slice(0, 40)}`,
      });
    }

    const packHit = pickField(op.fields, PACKAGING_ORDER);
    const packEnHit = pickField(op.fields_en, PACKAGING_ORDER);
    const packaging = packHit ? packHit.value : (cur && cur.packaging) || '';
    const packagingEn = packEnHit ? packEnHit.value : (cur && cur.packaging_en) || '';

    // ---- specs：原站逐字数值优先，其余沿用 best-effort 并标 pending ----
    const specs = [];
    const seen = new Set();
    SPEC_SUFFIXES.forEach((suffix) => {
      const val = op.fields[suffix];
      if (typeof val !== 'string' || !val.trim()) return;
      const label =
        (typeof zhBag[suffix] === 'string' && zhBag[suffix].length <= 12 ? zhBag[suffix] : '') ||
        SUFFIX_LABEL_FALLBACK[suffix] ||
        suffix;
      const labelEn =
        (typeof enBag[suffix] === 'string' && enBag[suffix].length <= 40 ? enBag[suffix] : '') ||
        SUFFIX_LABEL_EN[suffix] ||
        suffix;
      specs.push({
        label,
        label_en: labelEn,
        unit: '',
        value: val.trim(),
        value_en: (op.fields_en[suffix] || '').trim(),
        source: 'original',
      });
      seen.add(normLabel(label));
      seen.add(normLabel(labelEn));
    });

    const legacySpecs = cur ? parseArraySafe(cur.specs_json) : [];
    legacySpecs.forEach((s) => {
      const key = normLabel(s.label);
      if (!key || seen.has(key)) return;
      seen.add(key);
      specs.push({
        label: s.label,
        unit: s.unit || '',
        value: s.value,
        source: 'best-effort',
        pending_verification: true,
      });
    });

    // ---- 化学标识字段 ----
    const chemicalName =
      (typeof op.fields.ChemicalName === 'string' && op.fields.ChemicalName.trim()) ||
      (cur && cur.chemical_name) ||
      '';
    const molecularFormula =
      (typeof op.fields.MolecularFormula === 'string' && op.fields.MolecularFormula.trim()) ||
      (cur && cur.molecular_formula) ||
      '';

    // ---- 子系列归一化（对齐原站导航树 useBaseData）----
    let subSeries = (cur && cur.sub_series) || '';
    if (op.category === '功能性树脂' && !RESIN_SKELETON_SUB_SERIES.has(subSeries)) {
      const fixed = resinSubSeriesByFamily(op.code);
      if (fixed) {
        anomalies.push({
          code: op.code,
          type: 'sub_series_normalized',
          note: `子系列由「${subSeries || '(空)'}」归一为「${fixed}」，否则前端骨架树无法挂载`,
        });
        subSeries = fixed;
      } else {
        anomalies.push({
          code: op.code,
          type: 'sub_series_unmatched',
          note: `子系列「${subSeries || '(空)'}」未命中前端骨架树，产品将不可见`,
        });
      }
    } else if (op.category === '环氧稀释剂') {
      const fixed = diluentSubSeries(op.code, subSeries);
      if (fixed !== subSeries) {
        anomalies.push({
          code: op.code,
          type: 'sub_series_normalized',
          note: `子系列由「${subSeries || '(空)'}」归一为「${fixed || '(空)'}」，依据原站 useBaseData 导航树`,
        });
        subSeries = fixed;
      }
      if (subSeries && !DILUENT_SKELETON_SUB_SERIES.has(subSeries)) {
        anomalies.push({
          code: op.code,
          type: 'sub_series_unmatched',
          note: `子系列「${subSeries}」不在原站环氧稀释剂树中`,
        });
      }
    } else if (op.category === '胺类产品') {
      const fixed = amineSubSeries(op.code, subSeries);
      if (fixed !== subSeries) {
        anomalies.push({
          code: op.code,
          type: 'sub_series_normalized',
          note: `子系列由「${subSeries || '(空)'}」归一为「${fixed}」，依据原站 useBaseData 导航树`,
        });
        subSeries = fixed;
      }
    }

    built.push({
      category: op.category,
      name: cur ? cur.name : op.code,
      name_en: (cur && cur.name_en) || op.code,
      description,
      description_en: descriptionEn,
      tags: parseArraySafe(cur && cur.tags_json),
      image: '',
      sort: 0, // 稍后按分类重排
      specs,
      sub_series: subSeries,
      chemical_name: chemicalName,
      molecular_formula: molecularFormula,
      cas: (cur && cur.cas) || '',
      application,
      packaging,
      application_en: applicationEn,
      packaging_en: packagingEn,
      features,
      features_en: featuresEn,
      _base: op.code,
      _description_source: descHit ? descHit.from : 'local-fallback',
    });
  });

  // 我方存在但原站无证据的产品 → 剔除
  const keptBases = new Set(built.map((b) => b._base));
  currentFull.forEach((p) => {
    const base = NAME_TO_BASE[p.name] || p.name.replace(/-/g, '');
    if (!keptBases.has(base)) dropped.push({ name: p.name, category: p.category });
  });

  // 排序：分类按 CATEGORY_ORDER，分类内沿用现有 sort 的相对次序后重新连续编号
  const curOrder = new Map();
  currentFull.forEach((p, i) => {
    const base = NAME_TO_BASE[p.name] || p.name.replace(/-/g, '');
    curOrder.set(base, typeof p.sort === 'number' ? p.sort * 1000 + i : 1e9 + i);
  });
  built.sort((a, b) => {
    const ca = CATEGORY_ORDER.indexOf(a.category);
    const cb = CATEGORY_ORDER.indexOf(b.category);
    if (ca !== cb) return ca - cb;
    return (curOrder.get(a._base) ?? 1e9) - (curOrder.get(b._base) ?? 1e9);
  });
  const perCat = {};
  built.forEach((p) => {
    perCat[p.category] = (perCat[p.category] || 0) + 1;
    p.sort = perCat[p.category];
  });

  // 产出：去掉内部辅助字段，并补齐 *_json 便于直接入库
  const output = built.map((p) => {
    const { _base, _description_source, ...rest } = p;
    return {
      ...rest,
      tags_json: JSON.stringify(rest.tags),
      specs_json: JSON.stringify(rest.specs),
    };
  });

  const byCat = {};
  output.forEach((p) => {
    byCat[p.category] = (byCat[p.category] || 0) + 1;
  });
  const srcStat = {};
  built.forEach((p) => {
    srcStat[p._description_source] = (srcStat[p._description_source] || 0) + 1;
  });

  const report = {
    total: output.length,
    byCategory: byCat,
    descriptionSourceStat: srcStat,
    droppedCount: dropped.length,
    dropped,
    anomalies,
    specStat: {
      productsWithOriginalSpecs: built.filter((p) => p.specs.some((s) => s.source === 'original'))
        .length,
      productsWithBestEffortSpecs: built.filter((p) =>
        p.specs.some((s) => s.source === 'best-effort'),
      ).length,
    },
  };
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');

  console.log('生成产品数:', output.length);
  console.log('分类分布:', JSON.stringify(byCat, null, 2));
  console.log('description 来源统计:', JSON.stringify(srcStat, null, 2));
  console.log('剔除（无原站证据）:', dropped.length, dropped.map((d) => d.name).join(', '));
  console.log('异常条目:', anomalies.length);
  console.log('含原站逐字规格值的产品:', report.specStat.productsWithOriginalSpecs);
  console.log('含 best-effort 待核验规格的产品:', report.specStat.productsWithBestEffortSpecs);

  if (write) {
    const bak = `${FULL_PATH}.bak-1to1-${Date.now()}`;
    fs.copyFileSync(FULL_PATH, bak);
    fs.writeFileSync(FULL_PATH, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
    console.log('已写入:', FULL_PATH);
    console.log('原文件备份:', bak);
  } else {
    console.log('\n（试运行，未写入。加 --write 生效）');
  }
}

main();
