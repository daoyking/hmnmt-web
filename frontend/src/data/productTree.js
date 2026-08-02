// 统一产品树（全部分类）
// 节点字段：id / label / labelEn / type('category'|'group'|'series'|'product') / children / description / descriptionEn / subSeries / resolvedProduct
// - category: 分类根（如 功能性树脂）
// - group:    中间分组（对齐原站 useBaseData 的中间层级，如 环氧树脂 / 丙烯酸树脂 / 水性树脂）
// - series:   子系列叶子节点（点开即展示该系列产品表 / 卡片网格）；subSeries 用于匹配后端产品
// - product:  真实产品叶子
//
// 层级严格对齐原站 hmnmt.com 的 useBaseData（依据原站 i18n 字典 functionalResin + 懒加载 chunk 反推）：
//   功能性树脂 → 环氧树脂(group) → [通用型环氧树脂, 多功能环氧树脂(HM170), 酚醛环氧树脂, 氯醚树脂]
//              → 丙烯酸树脂(group) → [溶剂型 / 热固性 / 热塑性丙烯酸树脂]
//              → 水性树脂(group)   → [水性环氧树脂, 水性醇酸树脂]
//   注：原站无「双酚F型环氧树脂」标签，HM170(双酚F) 归入「多功能环氧树脂(HMEpoxyResin)」系列
//   其余分类沿用后端 sub_series 分组。

// 分类顺序（与原站一致）
export const CATEGORY_ORDER = ['功能性树脂', '催化剂与助剂', '胺类产品', '环氧稀释剂', '固化剂'];

// 各分类双语描述（用于右侧内容区头）
export const CATEGORY_META = {
  功能性树脂: {
    en: 'Functional Resin',
    desc: '涵盖环氧树脂及其改性、水性、丙烯酸、酚醛、聚氨酯等多系列功能性树脂，广泛应用于涂料、胶粘剂、复合材料与电子电气领域。',
    descEn:
      'A broad portfolio of epoxy and modified resins—waterborne, acrylic, phenolic and polyurethane—for coatings, adhesives, composites and electrical applications.',
  },
  催化剂与助剂: {
    en: 'Catalysts & Additives',
    desc: '提供固化促进剂、催化剂及各类加工助剂，提升反应效率与终端产品性能。',
    descEn:
      'Curing accelerators, catalysts and processing aids that improve reaction efficiency and end-product performance.',
  },
  胺类产品: {
    en: 'Amine Products',
    desc: '包括脂肪胺、脂环胺及改性胺类，是环氧固化体系的核心组分，决定涂层的交联与耐性。',
    descEn:
      'Aliphatic, cycloaliphatic and modified amines—the core building blocks of epoxy curing systems that define crosslinking and durability.',
  },
  环氧稀释剂: {
    en: 'Epoxy Diluents',
    desc: '单/多官能度活性稀释剂，调节体系黏度与柔韧性，兼顾施工性与最终物性。',
    descEn:
      'Mono- and multi-functional reactive diluents that tune viscosity and flexibility while preserving final properties.',
  },
  固化剂: {
    en: 'Curing Agents',
    desc: '胺类、聚酰胺及改性固化剂系列，匹配不同工艺与性能需求，构建完整固化解决方案。',
    descEn:
      'Amine, polyamide and modified hardeners engineered for diverse processes and performance targets.',
  },
};

// 分类中文名 ↔ 路由 slug（slug 对齐原站 hmnmt.com 的 7 分类路由命名）
export const CATEGORY_SLUGS = {
  功能性树脂: 'functionalResin',
  催化剂与助剂: 'catalystsAndAdditives',
  胺类产品: 'aminoAcids',
  环氧稀释剂: 'epoxyDiluents',
  固化剂: 'crossLinkingAgents',
};
export const SLUG_TO_CATEGORY = Object.fromEntries(
  Object.entries(CATEGORY_SLUGS).map(([zh, slug]) => [slug, zh]),
);
// 由分类中文名取 slug（用于构造 /products/:slug 链接）
export function categorySlug(cat) {
  return CATEGORY_SLUGS[cat] || '';
}

// 子系列英文标签（英文 locale 下展示）
export const SUB_SERIES_LABELS = {
  功能性树脂: {
    通用型环氧树脂: 'General Purpose Epoxy Resin',
    双酚F型环氧树脂: 'Multi-function Epoxy Resin',
    '丙烯酸树脂（溶剂型）': 'Solvent Acrylic Resin',
    '丙烯酸树脂（热固性）': 'Thermosetting Acrylic Resin',
    '丙烯酸树脂（热塑性）': 'Thermoplastic Acrylic Resin',
    水性环氧树脂: 'Waterborne Epoxy Resin',
    水性醇酸树脂: 'Waterborne Alkyd Resin',
  },
  胺类产品: {
    聚醚胺: 'Polyetheramine',
    特种胺: 'Specialty Amine',
  },
  环氧稀释剂: {
    通用型活性稀释剂: 'General Reactive Diluent',
    高纯度活性稀释剂: 'High Purity Reactive Diluent',
    低卤素活性稀释剂: 'Low Halogen Reactive Diluent',
  },
  固化剂: {
    聚醚胺固化剂: 'Polyetheramine Curing Agent',
    酚醛胺固化剂: 'Phenalkamine Curing Agent',
    脂环胺固化剂: 'Cycloaliphatic Curing Agent',
  },
};

export const defaultNodeId = '';

// 功能性树脂：严格对齐原站 hmnmt.com 的 useBaseData 树层级（来源 /tmp/useBaseData-DYUTwRch.js）
// 原站功能树脂页左侧树根节点为「环氧树脂」，其下结构为：
//   通用型环氧树脂(HM128/HM127/HM170/HM126/HM901/HM901-75)
//   多功能环氧树脂
//     丙烯酸树脂[溶剂 / 热固 / 热塑]
//     水性树脂[水性环氧 / 水性醇酸]
//   酚醛环氧树脂
//   氯醚树脂
// 注意：category 仍用「功能性树脂」以保证后端产品分组与路由 slug 不变，仅前端显示标签与层级照搬原站。
const RESIN_TREE = {
  id: 'cat-功能性树脂',
  label: '环氧树脂',
  labelEn: 'Epoxy Resin',
  type: 'category',
  category: '功能性树脂',
  description: CATEGORY_META['功能性树脂'].desc,
  descriptionEn: CATEGORY_META['功能性树脂'].descEn,
  children: [
    {
      id: 'series-generalEpoxy',
      label: '通用型环氧树脂',
      labelEn: 'General Purpose Epoxy Resin',
      type: 'series',
      category: '功能性树脂',
      subSeries: '通用型环氧树脂',
    },
    {
      id: 'grp-multifunction',
      label: '多功能环氧树脂',
      labelEn: 'Multi-function Epoxy Resin',
      type: 'group',
      category: '功能性树脂',
      children: [
        {
          id: 'grp-acrylic',
          label: '丙烯酸树脂',
          labelEn: 'Acrylic Resin',
          type: 'group',
          category: '功能性树脂',
          description:
            '溶剂型、热固性与热塑性丙烯酸树脂，适用于高装饰性面漆、木器漆与工业防护涂料。',
          descriptionEn:
            'Solvent-based, thermosetting and thermoplastic acrylic resins for decorative topcoats, wood coatings and industrial protective paints.',
          children: [
            {
              id: 'series-acrylic-solvent',
              label: '溶剂型丙烯酸树脂',
              labelEn: 'Solvent Acrylic Resin',
              type: 'series',
              category: '功能性树脂',
              subSeries: '丙烯酸树脂（溶剂型）',
            },
            {
              id: 'series-acrylic-thermoset',
              label: '热固性丙烯酸树脂',
              labelEn: 'Thermosetting Acrylic Resin',
              type: 'series',
              category: '功能性树脂',
              subSeries: '丙烯酸树脂（热固性）',
            },
            {
              id: 'series-acrylic-thermoplastic',
              label: '热塑性丙烯酸树脂',
              labelEn: 'Thermoplastic Acrylic Resin',
              type: 'series',
              category: '功能性树脂',
              subSeries: '丙烯酸树脂（热塑性）',
            },
          ],
        },
        {
          id: 'grp-waterborne',
          label: '水性树脂',
          labelEn: 'Waterborne Resin',
          type: 'group',
          category: '功能性树脂',
          description: '低 VOC、环保型水性树脂体系，满足工业防腐、地坪与木器涂料的绿色化需求。',
          descriptionEn:
            'Low-VOC, environmentally friendly waterborne resin systems for industrial anti-corrosion, floor and wood coatings.',
          children: [
            {
              id: 'series-waterborne-epoxy',
              label: '水性环氧树脂',
              labelEn: 'Waterborne Epoxy Resin',
              type: 'series',
              category: '功能性树脂',
              subSeries: '水性环氧树脂',
            },
            {
              id: 'series-waterborne-alkyd',
              label: '水性醇酸树脂',
              labelEn: 'Waterborne Alkyd Resin',
              type: 'series',
              category: '功能性树脂',
              subSeries: '水性醇酸树脂',
            },
          ],
        },
      ],
    },
    {
      id: 'series-novolac',
      label: '酚醛环氧树脂',
      labelEn: 'Novolac Epoxy Resin',
      type: 'series',
      category: '功能性树脂',
      subSeries: '__none__',
      description:
        '酚醛改性环氧树脂，兼具环氧附着力与酚醛耐热、耐化学特性，适用于高温及高耐蚀场景。',
      descriptionEn:
        'Phenolic-modified epoxy resins combining epoxy adhesion with phenolic heat and chemical resistance for demanding applications.',
    },
    {
      id: 'series-chloroether',
      label: '氯醚树脂',
      labelEn: 'Chloroether Resin',
      type: 'series',
      category: '功能性树脂',
      subSeries: '__none__',
      description: '氯醚树脂，具有优异的耐候性、耐化学性与附着力，常用于重防腐与海洋涂料。',
      descriptionEn:
        'Chloroether resin with excellent weatherability, chemical resistance and adhesion for heavy-duty and marine coatings.',
    },
  ],
};

// 其余分类沿用后端 sub_series 分组时的子系列展示顺序
export const SUB_SERIES_ORDER = {
  胺类产品: ['聚醚胺', '特种胺'],
  环氧稀释剂: ['通用型活性稀释剂', '高纯度活性稀释剂', '低卤素活性稀释剂'],
  固化剂: ['聚醚胺固化剂', '酚醛胺固化剂', '脂环胺固化剂'],
};

function productNode(p) {
  return {
    id: 'p-' + p.id,
    label: p.name,
    labelEn: p.name_en || p.name,
    type: 'product',
    resolvedProduct: p,
  };
}

// 将骨架节点绑定到真实产品（series 节点按 subSeries 匹配）
function bindSkeleton(node, products) {
  const copy = { ...node };
  if (node.type === 'series') {
    if (node.subSeries && node.subSeries !== '__none__') {
      copy.children = products.filter((p) => p.sub_series === node.subSeries).map(productNode);
    } else {
      copy.children = []; // 空系列（原站有节点但暂无产品）
    }
  } else if (node.children) {
    copy.children = node.children.map((c) => bindSkeleton(c, products));
  } else {
    copy.children = [];
  }
  return copy;
}

function groupBySubSeries(products, order) {
  const map = new Map();
  products.forEach((p) => {
    const ss = p.sub_series || '';
    if (!map.has(ss)) map.set(ss, []);
    map.get(ss).push(p);
  });

  const out = [];
  order.forEach((ss) => {
    if (map.has(ss)) {
      out.push({ sub_series: ss, products: map.get(ss) });
      map.delete(ss);
    }
  });
  map.forEach((prods, ss) => {
    if (ss) out.push({ sub_series: ss, products: prods });
  });
  if (map.has('')) {
    out.push({ sub_series: '', products: map.get('') });
  }
  return out;
}

function buildSeriesNode(cat, ss, products) {
  return {
    id: 'series-' + encodeURIComponent(cat + '-' + ss),
    label: ss,
    labelEn: SUB_SERIES_LABELS[cat]?.[ss] || ss,
    type: 'series',
    category: cat,
    subSeries: ss,
    children: products.map(productNode),
  };
}

// 非功能性树脂：仍按 sub_series 分组（数据驱动）
function buildCategoryTree(cat, products, meta) {
  const order = SUB_SERIES_ORDER[cat] || [];
  const groups = groupBySubSeries(products, order);
  const children = [];

  groups.forEach((g) => {
    if (g.sub_series) {
      children.push(buildSeriesNode(cat, g.sub_series, g.products));
    } else {
      children.push(...g.products.map(productNode));
    }
  });

  return {
    id: 'cat-' + cat,
    label: cat,
    labelEn: meta.en || cat,
    type: 'category',
    category: cat,
    description: meta.desc,
    descriptionEn: meta.descEn,
    children,
  };
}

// 构建统一产品树：返回根节点数组（每个分类一个根）
export function buildProductTree(products) {
  const byCat = {};
  products.forEach((p) => {
    const key = p.category_zh || p.category;
    (byCat[key] ||= []).push(p);
  });

  return CATEGORY_ORDER.filter((c) => byCat[c] && byCat[c].length).map((cat) => {
    if (cat === '功能性树脂' && byCat[cat]) {
      return bindSkeleton(RESIN_TREE, byCat[cat]);
    }
    return buildCategoryTree(cat, byCat[cat], CATEGORY_META[cat] || { en: cat });
  });
}

// 聚合某节点下的全部真实产品叶子
export function collectProducts(node) {
  const out = [];
  const keyOf = (p) => p.id ?? p.key ?? p.name;
  const walk = (n) => {
    if (!n) return;
    if (n.type === 'product' && n.resolvedProduct) {
      const p = n.resolvedProduct;
      const k = keyOf(p);
      if (!out.find((x) => keyOf(x) === k)) out.push(p);
    }
    (n.children || []).forEach(walk);
  };
  walk(node);
  return out;
}

// 通用遍历
export function walkTree(node, fn, depth = 0, parent = null) {
  if (!node) return;
  fn(node, depth, parent);
  (node.children || []).forEach((c) => walkTree(c, fn, depth + 1, node));
}

// 按 id 查找节点
export function findNodeById(roots, id) {
  let found = null;
  const walk = (n) => {
    if (!n || found) return;
    if (n.id === id) {
      found = n;
      return;
    }
    (n.children || []).forEach(walk);
  };
  roots.forEach(walk);
  return found;
}

// 按分类名查找根节点
export function findCategoryNode(roots, catName) {
  return roots.find((r) => r.label === catName || r.category === catName) || null;
}

// 按真实产品 id 查找叶子节点
export function findProductNodeByProductId(roots, productId) {
  let found = null;
  const walk = (n) => {
    if (!n || found) return;
    if (
      n.type === 'product' &&
      n.resolvedProduct &&
      String(n.resolvedProduct.id) === String(productId)
    ) {
      found = n;
      return;
    }
    (n.children || []).forEach(walk);
  };
  roots.forEach(walk);
  return found;
}

// 获取节点到根的路径 id 集合（用于自动展开树）
export function getNodePathIds(roots, targetId) {
  const ids = new Set();
  let found = false;
  const walk = (n) => {
    if (found || !n) return false;
    ids.add(n.id);
    if (n.id === targetId) {
      found = true;
      return true;
    }
    if (n.children) {
      for (const c of n.children) {
        if (walk(c)) return true;
      }
    }
    ids.delete(n.id);
    return false;
  };
  roots.forEach(walk);
  return ids;
}
