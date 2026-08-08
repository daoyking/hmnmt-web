// ============================================================================
// 产品中心统一产品树
// ----------------------------------------------------------------------------
// 权威来源：hmnmt.com 原站导航数据 chunk `useBaseData-DYUTwRch.js`
//   - functionalResinData / catalystsAndAdditivesData / aminoAcidsData
//   - epoxyDiluentsData   / crossLinkingAgentsData
// 逐字转录结果固化在 ./productTreeData.js（由 scripts/generate_product_tree.mjs
// 生成），共 55 个节点，层级分布 d1-d4 = 8/22/20/5。
//
// —— 两条硬约束（曾经踩过的坑，勿再犯）——
// 1. 目录是「硬编码」的，不是数据驱动的。
//    原站左树 100% 来自 useBaseData 里的静态数组，与产品表无关。早期版本按后端
//    products 的 sub_series 动态挂载叶子，凭空多出 125 个节点、把目录撑成 182 项，
//    与原站完全对不上。因此本文件只做「筛选 + 克隆」，绝不按产品增删节点。
// 2. 原站「分类」是顶部 tab / 路由，不是树节点。
//    分类页 index.vue 直接把该分类的 roots 交给 HmTree，树的一级项就是 roots
//    本身。所以这里不包分类壳层，也不产出 type='category' 的节点；一级节点的
//    parentPath 为 null（它们没有真正的父节点）。
//    注意 epoxyDiluents 的分类 key 与其唯一一级节点 path 同名，若把分类 key 塞进
//    parentPath 会得到 parentPath === path 的自指环。
//
// 节点字段见 productTreeData.js 顶部注释；本文件在克隆时额外附加：
//   description / descriptionEn — 本地兜底文案（node_contents 未命中时才用）
//   resolvedProduct             — 尽力匹配到的后端产品行（匹配不到为 null，
//                                 不影响树的形态）
// ============================================================================

import { NODE_CONTENT } from './nodeContent.js';
import { CATEGORY_TREES } from './productTreeData.js';

// 分类顺序（对齐原站顶部导航 menu.ProductCenter 的 children 顺序）
export const CATEGORY_ORDER = [...CATEGORY_TREES]
  .sort((a, b) => a.menuOrder - b.menuOrder)
  .map((c) => c.category);

// 分类中文名 ↔ 路由 slug（对齐原站 /product/:slug 命名）
export const CATEGORY_SLUGS = Object.fromEntries(
  CATEGORY_TREES.map((c) => [c.category, c.categoryKey]),
);

export const SLUG_TO_CATEGORY = Object.fromEntries(
  CATEGORY_TREES.map((c) => [c.categoryKey, c.category]),
);

// 分类英文名（原站 productCenter.* 的 en-US 值）
export const CATEGORY_LABELS_EN = Object.fromEntries(
  CATEGORY_TREES.map((c) => [c.category, c.categoryEn]),
);

// 分类中文名 → 该分类的一级节点数组（原站 roots，逐字）
const ROOTS_BY_CATEGORY = Object.fromEntries(CATEGORY_TREES.map((c) => [c.category, c.roots]));

/**
 * 由分类中文名取路由 slug。
 * @param {string} cat 分类中文名
 * @returns {string} slug，未知分类返回空串
 */
export function categorySlug(cat) {
  return CATEGORY_SLUGS[cat] || '';
}

// 默认选中节点：空串表示由调用方决定（通常取第一个一级节点）
export const defaultNodeId = '';

// ---------------------------------------------------------------------------
// 产品匹配（只影响节点上挂的 resolvedProduct，绝不影响树的形态）
// ---------------------------------------------------------------------------

/**
 * 归一化型号码 / 产品名，用于树节点标签与后端 name 的匹配。
 * 规则：全角括号转半角、去空白与连字符、统一大写。
 * @param {string} s 原始字符串
 * @returns {string} 归一化结果
 */
export function normalizeCode(s = '') {
  return String(s ?? '')
    .replace(/[（）]/g, (m) => (m === '（' ? '(' : ')'))
    .replace(/[\s\u3000-]/g, '')
    .toUpperCase();
}

/**
 * 由产品列表建立「归一化名 → 产品」索引。
 * 同名重复时先到先得，保持与产品表读取顺序一致。
 * @param {Array<object>} products 后端产品列表
 * @returns {Map<string, object>} 索引
 */
function indexProducts(products) {
  const idx = new Map();
  for (const p of products) {
    for (const key of [normalizeCode(p.name), normalizeCode(p.name_en)]) {
      if (key && !idx.has(key)) idx.set(key, p);
    }
  }
  return idx;
}

/**
 * 尽力为节点匹配一条后端产品记录。
 * 依次尝试：中文标签 → 英文标签 → 标签首段型号（如「HM-207 聚丙二醇…」取 HM-207）→ path。
 * @param {object} node 静态树节点
 * @param {Map<string, object>} idx 产品索引
 * @returns {object|null} 命中的产品行
 */
function resolveProduct(node, idx) {
  const firstToken = (s) => String(s ?? '').split(/\s+/)[0] || '';
  const candidates = [
    node.label,
    node.labelEn,
    firstToken(node.label),
    firstToken(node.labelEn),
    node.path,
  ];
  for (const c of candidates) {
    const key = normalizeCode(c);
    if (key && idx.has(key)) return idx.get(key);
  }
  return null;
}

/**
 * 深拷贝静态节点并附加运行时字段。静态数据是模块级单例，必须克隆后再挂
 * resolvedProduct，否则会在多次 build 之间串数据。
 * @param {object} node 静态树节点
 * @param {Map<string, object>} idx 产品索引
 * @returns {object} 运行时节点
 */
function cloneNode(node, idx) {
  const content = NODE_CONTENT[node.path];
  return {
    id: node.id,
    path: node.path,
    label: node.label,
    labelEn: node.labelEn,
    parentPath: node.parentPath,
    type: node.type,
    category: node.category,
    categoryKey: node.categoryKey,
    renders: node.renders,
    description: content?.zh || '',
    descriptionEn: content?.en || '',
    resolvedProduct: node.type === 'product' ? resolveProduct(node, idx) : null,
    children: node.children.map((c) => cloneNode(c, idx)),
  };
}

/**
 * 构建产品树。
 *
 * 返回「入参产品所覆盖的那些分类」的一级节点并集，顺序按原站顶部导航分类顺序。
 * 传入单个分类的产品 → 只返回该分类的一级项（等价原站分类页的左树）；
 * 传入全部 156 个产品 → 返回全部 5 个分类的一级项，展开共 55 个节点；
 * 传空数组 → 返回完整树（无产品数据时仍应显示完整目录）。
 *
 * 注意：树的形态与 products 无关，products 只用来决定"显示哪几棵分类树"以及
 * 给叶子挂 resolvedProduct。
 * @param {Array<object>} products 后端产品列表
 * @returns {Array<object>} 一级节点数组
 */
export function buildProductTree(products = []) {
  const list = Array.isArray(products) ? products : [];
  const present = new Set(list.map((p) => p.category).filter(Boolean));
  const cats = present.size
    ? CATEGORY_ORDER.filter((cat) => present.has(cat))
    : [...CATEGORY_ORDER];
  const idx = indexProducts(list);

  const out = [];
  for (const cat of cats) {
    for (const root of ROOTS_BY_CATEGORY[cat] || []) out.push(cloneNode(root, idx));
  }
  return out;
}

/**
 * 首页分类展示数据：按分类（而非一级节点）聚合。
 *
 * 首页要的是「5 个大类各一张卡片」，与左侧目录的一级项（8 个）不是一回事，
 * 因此单独提供该聚合，不要拿 buildProductTree 的返回值去数分类。
 * @param {Array<object>} products 后端产品列表
 * @returns {Array<{id: string, category: string, categoryEn: string, slug: string, products: Array<object>, count: number}>} 分类聚合
 */
export function buildCategoryShowcase(products = []) {
  const list = Array.isArray(products) ? products : [];
  const byCat = new Map();
  for (const p of list) {
    const key = p.category || '';
    if (!byCat.has(key)) byCat.set(key, []);
    byCat.get(key).push(p);
  }
  return CATEGORY_ORDER.filter((cat) => (byCat.get(cat) || []).length).map((cat) => {
    const items = byCat.get(cat);
    return {
      id: CATEGORY_SLUGS[cat],
      category: cat,
      categoryEn: CATEGORY_LABELS_EN[cat] || cat,
      slug: CATEGORY_SLUGS[cat],
      products: items,
      count: items.length,
    };
  });
}

// ---------------------------------------------------------------------------
// 遍历 / 查找工具
// ---------------------------------------------------------------------------

/**
 * 聚合某节点下的全部真实产品（去重）。
 * @param {object} node 树节点
 * @returns {Array<object>} 产品数组
 */
export function collectProducts(node) {
  const out = [];
  const seen = new Set();
  // 去重键：优先 id；无 id 时用「名称 + sub_series」，避免同名双记录被误合并
  const keyOf = (p) => String(p.id ?? p.key ?? `${p.name}|${p.sub_series || ''}`);
  const walk = (n) => {
    if (!n) return;
    if (n.resolvedProduct) {
      const k = keyOf(n.resolvedProduct);
      if (!seen.has(k)) {
        seen.add(k);
        out.push(n.resolvedProduct);
      }
    }
    (n.children || []).forEach(walk);
  };
  walk(node);
  return out;
}

/**
 * 通用深度优先遍历。
 * @param {object} node 起始节点
 * @param {(node: object, depth: number, parent: object|null) => void} fn 回调
 * @param {number} depth 当前深度
 * @param {object|null} parent 父节点
 * @returns {void}
 */
export function walkTree(node, fn, depth = 0, parent = null) {
  if (!node) return;
  fn(node, depth, parent);
  (node.children || []).forEach((c) => walkTree(c, fn, depth + 1, node));
}

/**
 * 按节点 id 查找。
 * @param {Array<object>} roots 根节点数组
 * @param {string} id 节点 id
 * @returns {object|null} 命中节点
 */
export function findNodeById(roots = [], id = '') {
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

/**
 * 按 path 查找节点。
 *
 * 原站 slug 大小写敏感（胺类的 'Polyetheramine' ≠ 固化剂的 'polyetheramine'），
 * 因此先做精确匹配；仅当精确匹配落空时才退化为忽略大小写，兼容旧链接。
 * @param {Array<object>} roots 根节点数组
 * @param {string} path 节点 path
 * @returns {object|null} 命中节点
 */
export function findNodeByPath(roots = [], path = '') {
  if (!path) return null;
  const target = String(path);
  const lower = target.toLowerCase();
  let exact = null;
  let loose = null;
  const walk = (n) => {
    if (!n || exact) return;
    const p = String(n.path || '');
    if (p === target) {
      exact = n;
      return;
    }
    if (!loose && p.toLowerCase() === lower) loose = n;
    (n.children || []).forEach(walk);
  };
  roots.forEach(walk);
  return exact || loose;
}

/**
 * 按分类中文名查找该分类的第一个一级节点（分类落地页的默认选中项）。
 * @param {Array<object>} roots 根节点数组
 * @param {string} catName 分类中文名
 * @returns {object|null} 节点
 */
export function findCategoryNode(roots = [], catName = '') {
  if (!catName) return null;
  return roots.find((r) => r.category === catName || r.label === catName) || null;
}

/**
 * 按真实产品 id 查找叶子节点。
 * @param {Array<object>} roots 根节点数组
 * @param {string|number} productId 后端产品 id
 * @returns {object|null} 命中叶子
 */
export function findProductNodeByProductId(roots = [], productId = '') {
  let found = null;
  const target = String(productId);
  const walk = (n) => {
    if (!n || found) return;
    if (n.resolvedProduct && String(n.resolvedProduct.id) === target) {
      found = n;
      return;
    }
    (n.children || []).forEach(walk);
  };
  roots.forEach(walk);
  return found;
}

/**
 * 获取目标节点到根的路径 id 集合。
 *
 * 原站左树恒定全展开，本站保持一致；该集合仅用于高亮当前选中链路。
 * @param {Array<object>} roots 根节点数组
 * @param {string} targetId 目标节点 id
 * @returns {Set<string>} 路径上的节点 id 集合
 */
export function getNodePathIds(roots = [], targetId = '') {
  const ids = new Set();
  let found = false;
  const walk = (n) => {
    if (found || !n) return false;
    ids.add(n.id);
    if (n.id === targetId) {
      found = true;
      return true;
    }
    for (const c of n.children || []) {
      if (walk(c)) return true;
    }
    ids.delete(n.id);
    return false;
  };
  roots.forEach(walk);
  return ids;
}
