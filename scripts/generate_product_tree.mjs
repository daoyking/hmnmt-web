// ============================================================================
// 产品目录树代码生成器
// ----------------------------------------------------------------------------
// 用法: node scripts/generate_product_tree.mjs [--truth <path>]
//
// 输入真值: /tmp/orig_extract/tree.json
//   —— 从原站 assets/useBaseData-DYUTwRch.js 的 HmTree `data` prop 逐字提取，
//      含 5 个分类各自的独立树（functionalResin / catalystsAndAdditives /
//      aminoAcids / epoxyDiluents / crossLinkingAgents），共 55 个节点。
//
// 输出: frontend/src/data/productTreeData.js（提交进仓库，运行时不依赖 /tmp）
//
// 逐字铁律：labelZh / labelEn / path / 同级顺序全部原样搬运，
//   不 trim、不归一化、不改大小写、不动标点。
//   典型：aminoAcids 的 "Polyetheramine" 节点，其 labelEn 尾部带一个空格
//   （"Polyetheramine "），必须原样保留。
//
// 层级约定（与验收闸门 /tmp/qa3/regress_tree.mjs 一致）：
//   原站「分类」是顶部 tab / 路由，不是树节点。因此一级节点没有真正的父节点，
//   其 parentPath 一律为 null；分类归属另用 categoryKey / category 字段承载。
//   注意 epoxyDiluents 的分类 key 与它唯一的一级节点 path 同名，若把分类 key
//   写进 parentPath 会造成 parentPath === path 的自指环。
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

const argv = process.argv.slice(2);
const truthIdx = argv.indexOf('--truth');
const TRUTH = truthIdx >= 0 ? argv[truthIdx + 1] : '/tmp/orig_extract/tree.json';
const OUT = path.join(ROOT, 'frontend/src/data/productTreeData.js');

/** 分类 slug → 分类中文名（原站 productCenter 顶部导航文案） */
const CATEGORY_ZH = {
  functionalResin: '功能性树脂',
  catalystsAndAdditives: '催化剂与助剂',
  aminoAcids: '胺类产品',
  epoxyDiluents: '环氧稀释剂',
  crossLinkingAgents: '固化剂',
};

/**
 * 推断节点语义类型。原站树里没有 type 字段，按「有无孙节点」归类：
 *   product — 叶子；series — 子节点全是叶子；group — 至少一个子节点还有子节点。
 * 绝不产出 'category'：原站树中不存在分类节点。
 * @param {object} node 真值节点
 * @returns {'group'|'series'|'product'} 语义类型
 */
function inferType(node) {
  const children = node.children || [];
  if (children.length === 0) return 'product';
  return children.some((c) => (c.children || []).length > 0) ? 'group' : 'series';
}

/**
 * 递归转换真值节点为前端节点。
 * @param {object} node 真值节点
 * @param {string} categoryKey 分类 slug
 * @param {string} category 分类中文名
 * @param {string} idPrefix 祖先 id 前缀（一级节点为空串）
 * @param {string|null} parentPath 父节点 path，一级节点为 null
 * @returns {object} 前端节点
 */
function convert(node, categoryKey, category, idPrefix, parentPath) {
  const id = idPrefix ? `${idPrefix}/${node.path}` : node.path;
  return {
    id,
    path: node.path,
    label: node.labelZh,
    labelEn: node.labelEn,
    parentPath,
    type: inferType(node),
    category,
    categoryKey,
    renders: node.renders,
    children: (node.children || []).map((c) => convert(c, categoryKey, category, id, node.path)),
  };
}

/**
 * 生成模块源码。
 * @param {object} truth 真值 JSON
 * @returns {string} JS 源码
 */
function render(truth) {
  const trees = truth.categories.map((c) => {
    const category = CATEGORY_ZH[c.categoryKey];
    if (!category) throw new Error(`未知分类 key: ${c.categoryKey}`);
    return {
      categoryKey: c.categoryKey,
      category,
      categoryEn: c.labelEn,
      route: c.route,
      menuOrder: c.menuOrder,
      roots: c.roots.map((r) => convert(r, c.categoryKey, category, '', null)),
    };
  });

  let count = 0;
  const walk = (ns) => ns.forEach((n) => (count++, walk(n.children)));
  trees.forEach((t) => walk(t.roots));

  const body = JSON.stringify(trees, null, 2);
  return `// ============================================================================
// 产品目录树静态数据（自动生成，请勿手改）
// ----------------------------------------------------------------------------
// 生成器: scripts/generate_product_tree.mjs
// 真值源: ${truth._meta?.source || TRUTH}
// 节点数: ${count}（原站 5 棵分类树逐字转录，一级 ${trees.reduce((s, t) => s + t.roots.length, 0)} 项）
//
// 逐字铁律：label / labelEn / path / 同级顺序与原站完全一致，未做任何
// trim、归一化、大小写或标点转换。注意 aminoAcids 的 "Polyetheramine" 节点
// 其 labelEn 尾部带一个空格，是原站原貌，不可"顺手修掉"。
//
// 字段说明：
//   id          前端稳定唯一 id（祖先 path 链，'/' 连接）
//   path        原站 slug，全树唯一，用于匹配 node_contents / series_tables
//   label       中文标签（原站 zh-CN 逐字）
//   labelEn     英文标签（原站 en-US 逐字）
//   parentPath  父节点 path；一级节点为 null（原站分类是 tab 不是节点，
//               一级节点没有真正的父节点；且 epoxyDiluents 分类 key 与其
//               一级节点 path 同名，写入会造成自指环）
//   type        'group' | 'series' | 'product'（原站树中不存在 'category' 节点）
//   category    所属分类中文名
//   categoryKey 所属分类 slug（分类是路由 tab，不是树节点）
//   renders     原站渲染形态：'page' | 'occupancy' | 'NOT-IN-REGISTRY'
//   children    子节点（顺序即原站同级顺序）
// ============================================================================

/** @type {Array<{categoryKey: string, category: string, categoryEn: string, route: string, menuOrder: number, roots: Array<object>}>} */
export const CATEGORY_TREES = ${body};

export default CATEGORY_TREES;
`;
}

const truth = JSON.parse(fs.readFileSync(TRUTH, 'utf8'));
fs.writeFileSync(OUT, render(truth), 'utf8');

let n = 0;
const walk = (ns) => ns.forEach((x) => (n++, walk(x.children || [])));
JSON.parse(JSON.stringify(truth.categories)).forEach((c) => walk(c.roots));
console.log(`[generate_product_tree] ${TRUTH} -> ${OUT}  (${n} nodes)`);
