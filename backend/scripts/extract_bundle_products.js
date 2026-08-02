// backend/scripts/extract_bundle_products.js
// 从缓存的原站 JS bundle (/tmp/hm_bundle.js) 中提取产品详情内容
// 该 bundle 中英双语内容以重复 key 形式出现（先中文后英文），本脚本按语言分离。
// 输出 backend/bundle_products.json，按产品名索引，字段带 _zh / _en 后缀。
const fs = require('fs');
const path = require('path');

const BUNDLE_PATH = '/tmp/hm_bundle.js';
const OUT_PATH = path.join(__dirname, '..', 'bundle_products.json');
const FULL_PATH = path.join(__dirname, '..', 'products_full.json');

function hasChinese(s) {
  return /[\u4e00-\u9fa5]/.test(s || '');
}

function loadBundleStrings(filePath) {
  const s = fs.readFileSync(filePath, 'utf8');
  const map = {}; // key -> { zh: longestChinese, en: longestEnglish }

  function parseWith(re) {
    let m;
    while ((m = re.exec(s)) !== null) {
      const key = m[1];
      const val = m[2].replace(/\\(.)/g, '$1');
      if (!map[key]) map[key] = { zh: '', en: '' };
      if (hasChinese(val)) {
        if (val.length > map[key].zh.length) map[key].zh = val;
      } else {
        if (val.length > map[key].en.length) map[key].en = val;
      }
    }
  }

  // 双引号字符串：可包含单引号
  parseWith(/\b([A-Za-z0-9_]+)\s*:\s*"((?:\\.|[^"\\])*)"/g);
  // 单引号字符串：可包含双引号
  parseWith(/\b([A-Za-z0-9_]+)\s*:\s*'((?:\\.|[^'\\])*)'/g);

  return map;
}

function normalizePrefix(name) {
  return name.replace(/[-_/\s]+/g, '');
}

// 为产品名提取可能的 bundle 前缀，如 "聚醚胺HM2000" -> ["聚醚胺HM2000","HM2000"]
// 若存在英文名（如 Benzyl Alcohol），也加入 "BenzylAlcohol" 前缀。
function candidatePrefixes(name, nameEn) {
  const set = new Set([normalizePrefix(name)]);
  const codes = name.match(/[A-Za-z]+[\dA-Za-z-]*/g) || [];
  codes.forEach((c) => set.add(normalizePrefix(c)));
  if (nameEn) set.add(normalizePrefix(nameEn));
  return [...set];
}

function getValue(bundle, key) {
  const e = bundle[key];
  if (!e) return { zh: '', en: '' };
  return { zh: e.zh, en: e.en };
}

// 主要特点字段映射：英文后缀 -> [中文标签, 英文标签]
const FEATURE_SUFFIX_MAP = {
  Reactivity: ['反应活性', 'Reactivity'],
  FlexibleSegments: ['柔性链段', 'Flexible Chain Segment'],
  HydrolysisResistance: ['耐水解性', 'Hydrolysis Resistance'],
  LowToxicity: ['低毒性', 'Low Toxicity'],
  Toxicity: ['毒性', 'Toxicity'],
  Internalplasticizingeffect: ['内增塑效应', 'Internal Plasticizing Effect'],
  Excellenthydrophobicity: ['优异疏水性', 'Excellent Hydrophobicity'],
  Excellenttougheningeffect: ['优异增韧效果', 'Excellent Toughening Effect'],
};

function extractFeatures(bundle, prefix, matchedKeys) {
  // 1) 原站有合并的 KeyFeatures / Characteristics 时直接使用
  const combined = getValue(bundle, prefix + 'KeyFeatures');
  if (combined.zh || combined.en) return combined;
  const chars = getValue(bundle, prefix + 'Characteristics');
  if (chars.zh || chars.en) return chars;

  // 2) 否则收集独立的特点键（如 HM230Reactivity）并拼成列表
  const zhParts = [];
  const enParts = [];
  for (const [suffix, [zhLabel, enLabel]] of Object.entries(FEATURE_SUFFIX_MAP)) {
    const k = prefix + suffix;
    if (!matchedKeys.includes(k)) continue;
    const v = getValue(bundle, k);
    if (v.zh) zhParts.push(`${zhLabel}：${v.zh}`);
    if (v.en) enParts.push(`${enLabel}: ${v.en}`);
  }
  if (zhParts.length || enParts.length) {
    return { zh: zhParts.join('\n'), en: enParts.join('\n') };
  }
  return { zh: '', en: '' };
}

function main() {
  if (!fs.existsSync(BUNDLE_PATH)) {
    console.error('bundle 不存在:', BUNDLE_PATH);
    process.exit(1);
  }

  const bundle = loadBundleStrings(BUNDLE_PATH);
  const bundleKeys = Object.keys(bundle);

  const full = JSON.parse(fs.readFileSync(FULL_PATH, 'utf8'));
  const products = Array.isArray(full) ? full : full.products || [];

  const out = {};

  products.forEach((p) => {
    const name = p.name;
    const prefixes = candidatePrefixes(name, p.name_en);

    // 找到能匹配到 bundle key 的前缀
    let prefix = '';
    let matchedKeys = [];
    for (const pr of prefixes) {
      const keys = bundleKeys.filter((k) => k.startsWith(pr));
      if (keys.length) {
        prefix = pr;
        matchedKeys = keys;
        break;
      }
    }
    if (!matchedKeys.length) return;

    const entry = { name };

    // 1) 描述：优先取 prefix 本身；若为空则尝试 prefix+Content（如 BenzylAlcoholContent）
    const desc = getValue(bundle, prefix);
    const descFromContent =
      !desc.zh && !desc.en ? getValue(bundle, prefix + 'Content') : { zh: '', en: '' };
    if (desc.zh || descFromContent.zh) entry.description_zh = desc.zh || descFromContent.zh;
    if (desc.en || descFromContent.en) entry.description_en = desc.en || descFromContent.en;

    // 2) 包装（兼容多种原站 key 命名）
    const packKey = matchedKeys.find(
      (k) => /Packaging(Specifications|andStorage)$/i.test(k) || /Packaging$/i.test(k),
    );
    if (packKey) {
      const pack = getValue(bundle, packKey);
      if (pack.zh) entry.packaging_zh = pack.zh;
      if (pack.en) entry.packaging_en = pack.en;
    }

    // 3) 应用：优先完整内容键
    const appSuffixes = [
      'MainApplicationFieldsContent',
      'MainApplicationFields',
      'Application',
      'Properties',
      'Content',
    ];
    let appZh = '';
    let appEn = '';
    for (const suf of appSuffixes) {
      const k = prefix + suf;
      const v = getValue(bundle, k);
      if (!appZh && v.zh) appZh = v.zh;
      if (!appEn && v.en) appEn = v.en;
      if (appZh && appEn) break;
    }

    // 分类详情键：形如 HM126FloorCoatingsContent（同时存在 HM126FloorCoatings 作为标题）
    const categoryContentKeys = matchedKeys.filter((k) => {
      const suffix = k.slice(prefix.length);
      if (!suffix || suffix.length <= 'Content'.length) return false;
      if (!/Content$/i.test(suffix)) return false;
      const labelKey = k.slice(0, -'Content'.length);
      return matchedKeys.includes(labelKey);
    });

    if (categoryContentKeys.length) {
      const zhParts = [];
      const enParts = [];
      categoryContentKeys.forEach((k) => {
        const labelKey = k.slice(0, -'Content'.length);
        const label = getValue(bundle, labelKey);
        const content = getValue(bundle, k);
        if (!appZh && content.zh) {
          zhParts.push(`${label.zh || label.en || labelKey.slice(prefix.length)}:\n${content.zh}`);
        }
        if (!appEn && content.en) {
          enParts.push(`${label.en || label.zh || labelKey.slice(prefix.length)}:\n${content.en}`);
        }
      });
      if (!appZh && zhParts.length) appZh = zhParts.join('\n\n');
      if (!appEn && enParts.length) appEn = enParts.join('\n\n');
    }

    if (appZh) entry.application_zh = appZh;
    if (appEn) entry.application_en = appEn;

    // 4) 主要特点
    const feat = extractFeatures(bundle, prefix, matchedKeys);
    if (feat.zh) entry.features_zh = feat.zh;
    if (feat.en) entry.features_en = feat.en;

    // 5) 技术指标：排除已用作应用/包装/说明/特点的键
    const usedAsApplicationOrPack = new Set([
      prefix,
      ...(packKey ? [packKey] : []),
      ...appSuffixes.map((s) => prefix + s),
      ...categoryContentKeys,
      ...categoryContentKeys.map((k) => k.slice(0, -'Content'.length)),
    ]);

    const specKeys = matchedKeys.filter((k) => {
      if (usedAsApplicationOrPack.has(k)) return false;
      const suffix = k.slice(prefix.length);
      if (!suffix) return false;
      if (
        /Remarks|KeyFeatures|OperationInstructions|StorageConditions|Comparison|Advantages|Reactivity|Solubility|Toxicity|HydrolysisResistance|FlexibleSegments|LowToxicity|Internalplasticizingeffect|Excellenthydrophobicity|Excellenttougheningeffect/i.test(
          suffix,
        )
      )
        return false;
      return true;
    });

    if (specKeys.length) {
      const specsZh = [];
      const specsEn = [];
      specKeys.forEach((k) => {
        const suffix = k.slice(prefix.length);
        const v = getValue(bundle, k);
        const label = suffix.replace(/([A-Z])/g, ' $1').trim();
        const labelMapZh = {
          'Active Hydrogen Equivalent': '活泼氢当量',
          Appearance: '外观',
          Viscosity: '粘度',
          'Molecular Weight': '分子量',
          Color: '色度',
          'Epoxy Equivalent': '环氧当量',
          'Total Chlorine': '总氯',
          'Inorganic Chlorine': '无机氯',
          'Hydrolyzable Chlorine': '可水解氯',
          Moisture: '水份',
        };
        const labelZh = labelMapZh[suffix] || label;
        if (v.zh) specsZh.push({ label: labelZh, value: v.zh, unit: '' });
        if (v.en) specsEn.push({ label, value: v.en, unit: '' });
      });
      if (specsZh.length) entry.specs_zh = specsZh;
      if (specsEn.length) entry.specsEn = specsEn;
    }

    out[name] = entry;
  });

  fs.writeFileSync(OUT_PATH, JSON.stringify(out, null, 2), 'utf8');
  console.log(
    `[extract] 共提取 ${Object.keys(out).length}/${products.length} 个产品的 bundle 内容，输出 ${OUT_PATH}`,
  );
}

main();
