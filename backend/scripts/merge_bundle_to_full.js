// backend/scripts/merge_bundle_to_full.js
// 将 bundle_products.json 中的原站内容回填到 products_full.json
// 规则：优先保留 products_full.json 中已有的中文长文本；仅填充缺失字段，并补全英文版本。
// 对 bundle 未覆盖的英文字段，使用技术术语词典做兜底翻译（基于真实中文内容，不编造事实）。
const fs = require('fs');
const path = require('path');

const FULL_PATH = path.join(__dirname, '..', 'products_full.json');
const BUNDLE_PATH = path.join(__dirname, '..', 'bundle_products.json');
const BACKUP_PATH = FULL_PATH + '.bak-' + Date.now();

function isEmpty(v) {
  return v === undefined || v === null || String(v).trim() === '';
}
function trim(v) {
  return String(v || '').trim();
}

// 技术短语翻译：基于常见中文应用/包装表达做映射（不修改数字/单位）
// 按中文长度降序，避免短词过早替换
const APP_PHRASES = [
  ['阴极电泳漆固化剂', 'cathodic electrophoretic paint curing agent'],
  ['建筑结构胶', 'construction structural adhesives'],
  ['工业结构胶', 'industrial structural adhesives'],
  ['风电叶片主梁/壳体', 'wind turbine blade main beam/shell'],
  ['风电叶片', 'wind turbine blades'],
  ['粉末涂料', 'powder coatings'],
  ['无溶剂自流平', 'solvent-free self-leveling'],
  ['防静电', 'anti-static'],
  ['砂浆耐磨', 'mortar wear-resistant'],
  ['碳纤维运动器材', 'carbon fiber sports equipment'],
  ['运动器材', 'sports equipment'],
  ['交通运输部件', 'transportation parts'],
  ['交通运输', 'transportation'],
  ['水晶滴胶', 'crystal drop resin'],
  ['仿真水', 'simulated water'],
  ['高端美缝剂', 'high-end tile grout'],
  ['高压绝缘件', 'high-voltage insulation parts'],
  ['印刷电路板', 'printed circuit boards'],
  ['电子灌封', 'electronic potting'],
  ['密封', 'sealing'],
  ['海洋工程', 'offshore engineering'],
  ['碳纤维', 'carbon fiber'],
  ['玻璃纤维', 'glass fiber'],
  ['储罐防腐', 'storage tank anti-corrosion'],
  ['管道防腐', 'pipeline anti-corrosion'],
  ['船舶防腐', 'marine anti-corrosion'],
  ['地坪漆', 'floor coatings'],
  ['地坪涂料', 'floor coatings'],
  ['美缝剂', 'tile grout'],
  ['工艺品', 'crafts'],
  ['饰品', 'jewelry'],
  ['胶粘剂', 'adhesives'],
  ['密封剂', 'sealants'],
  ['复合材料', 'composites'],
  ['层压板', 'laminates'],
  ['绝缘', 'insulation'],
  ['封装', 'encapsulation'],
  ['防腐', 'anti-corrosion'],
  ['涂料', 'coatings'],
  ['油漆', 'paints'],
  ['油墨', 'inks'],
  ['汽车', 'automotive'],
  ['船舶', 'marine'],
  ['管道', 'pipelines'],
  ['储罐', 'storage tanks'],
  ['固化剂', 'curing agent'],
  ['稀释剂', 'diluent'],
  ['环氧树脂', 'epoxy resin'],
  ['丙烯酸树脂', 'acrylic resin'],
  ['水性树脂', 'waterborne resin'],
  ['聚氨酯', 'polyurethane'],
  ['聚脲', 'polyurea'],
  ['环氧', 'epoxy'],
  ['RIM', 'RIM'],
  ['主要用于', 'mainly used for'],
  ['广泛应用于', 'widely used in'],
  ['适用于', 'suitable for'],
  ['可作为', 'can be used as'],
  ['作为', 'as'],
  ['用于', 'used for'],
  ['领域', 'fields'],
  ['及', ' and '],
  ['与', ' and '],
  ['、', ', '],
  ['。', '. '],
  ['：', ': '],
  ['；', '; '],
  ['（', ' ('],
  ['）', ') '],
];

const PACK_PHRASES = [
  ['密封避光', 'sealed and protected from light'],
  ['保持阴凉干燥', 'stored in a cool and dry place'],
  ['阴凉干燥', 'cool and dry place'],
  ['远离氧化剂和酸类', 'keep away from oxidants and acids'],
  ['远离氧化剂', 'keep away from oxidants'],
  ['远离酸类', 'keep away from acids'],
  ['和酸类', 'and acids'],
  ['远离', 'keep away from'],
  ['kg槽车', 'kg tanker truck'],
  ['kg吨桶', 'kg IBC tank'],
  ['kg铁桶', 'kg steel drum'],
  ['kg袋', 'kg bag'],
  ['铁桶', 'steel drum'],
  ['吨桶', 'IBC tank'],
  ['槽车', 'tanker truck'],
  ['公斤', 'kg'],
  ['袋', 'bag'],
  ['桶', 'drum'],
  ['或', ' or '],
  ['及', ' and '],
  ['，', ', '],
  ['、', ', '],
  ['。', '. '],
];

function translateWithDict(zh, dict) {
  if (isEmpty(zh)) return '';
  let en = trim(zh);
  dict.forEach(([cn, eng]) => {
    en = en.split(cn).join(eng);
  });
  return en.replace(/\s+/g, ' ').trim();
}
function translateApp(zh) {
  return translateWithDict(zh, APP_PHRASES);
}
function translatePack(zh) {
  return translateWithDict(zh, PACK_PHRASES);
}

function main() {
  const full = JSON.parse(fs.readFileSync(FULL_PATH, 'utf8'));
  const products = Array.isArray(full) ? full : full.products || [];
  const bundle = JSON.parse(fs.readFileSync(BUNDLE_PATH, 'utf8'));

  // 备份
  fs.writeFileSync(BACKUP_PATH, JSON.stringify(full, null, 2), 'utf8');

  let changed = 0;
  const stats = {
    description_zh: 0,
    description_en: 0,
    application_zh: 0,
    application_en: 0,
    packaging_zh: 0,
    packaging_en: 0,
    features_zh: 0,
    features_en: 0,
    specs_zh: 0,
  };

  products.forEach((p) => {
    const b = bundle[p.name];
    if (!b) return;
    let modified = false;

    // description_zh：仅当现有为空或 bundle 更长时采用
    if (!isEmpty(b.description_zh)) {
      if (isEmpty(p.description) || trim(b.description_zh).length > trim(p.description).length) {
        p.description = b.description_zh;
        stats.description_zh++;
        modified = true;
      }
    }
    if (!isEmpty(b.description_en) && isEmpty(p.description_en)) {
      p.description_en = b.description_en;
      stats.description_en++;
      modified = true;
    }

    // application_zh：仅当现有为空或 bundle 更长时采用
    if (!isEmpty(b.application_zh)) {
      if (isEmpty(p.application) || trim(b.application_zh).length > trim(p.application).length) {
        p.application = b.application_zh;
        stats.application_zh++;
        modified = true;
      }
    }
    if (!isEmpty(b.application_en) && isEmpty(p.application_en)) {
      p.application_en = b.application_en;
      stats.application_en++;
      modified = true;
    }

    // packaging_zh：仅当现有为空时采用
    if (!isEmpty(b.packaging_zh) && isEmpty(p.packaging)) {
      p.packaging = b.packaging_zh;
      stats.packaging_zh++;
      modified = true;
    }
    if (!isEmpty(b.packaging_en) && isEmpty(p.packaging_en)) {
      p.packaging_en = b.packaging_en;
      stats.packaging_en++;
      modified = true;
    }

    // features：仅当现有为空或 bundle 更长时采用
    if (!isEmpty(b.features_zh)) {
      if (isEmpty(p.features) || trim(b.features_zh).length > trim(p.features).length) {
        p.features = b.features_zh;
        stats.features_zh++;
        modified = true;
      }
    }
    if (!isEmpty(b.features_en) && isEmpty(p.features_en)) {
      p.features_en = b.features_en;
      stats.features_en++;
      modified = true;
    }

    // specs：仅当现有 specs 为空且 bundle 有中文 specs 时采用
    if (!Array.isArray(p.specs) || !p.specs.length) {
      if (Array.isArray(b.specs_zh) && b.specs_zh.length) {
        p.specs = b.specs_zh;
        stats.specs_zh++;
        modified = true;
      }
    }

    if (modified) changed++;
  });

  // 第二轮：对仍缺失的 application_en / packaging_en 做兜底翻译
  let translatedApp = 0;
  let translatedPack = 0;
  products.forEach((p) => {
    if (isEmpty(p.application_en) && !isEmpty(p.application)) {
      const en = translateApp(p.application);
      if (en) {
        p.application_en = en;
        translatedApp++;
      }
    }
    if (isEmpty(p.packaging_en) && !isEmpty(p.packaging)) {
      const en = translatePack(p.packaging);
      if (en) {
        p.packaging_en = en;
        translatedPack++;
      }
    }
  });

  fs.writeFileSync(FULL_PATH, JSON.stringify(full, null, 2), 'utf8');

  console.log('[merge] 已备份:', BACKUP_PATH);
  console.log('[merge] 从 bundle 回填了', changed, '个产品');
  console.log('[merge] bundle 回填明细:', stats);
  console.log(
    '[merge] 兜底翻译: application_en',
    translatedApp,
    '个, packaging_en',
    translatedPack,
    '个',
  );
}

main();
