// frontend/src/store/site.js
// 整站数据单次加载 + 响应式共享（Header/Home/Products 共用），并提供产品全局搜索。
//
// ---------------------------------------------------------------------------
// 权威数据映射层
// ---------------------------------------------------------------------------
// 后端 /api/site/full 除既有字段外，还返回原站 1:1 提取的权威数据：
//   products[].detail_component / detail_title(_en) / descriptions(_en)_json /
//            table(_en)_json / collapse(_en)_json / detail_packaging(_en) /
//            intro(_en)_json / title_note(_en)_json
//   series_tables[]  —— 系列节点页的原站表格（slug + seq 唯一，columns/rows）
//   node_contents[]  —— 节点页的原站标题 / 描述 / 折叠面板
//
// 本层只做两件事：
//   1) 把 *_json 列 JSON.parse 成对象/数组（失败兜底为 null / []）
//   2) 挂上 camelCase 别名，别名按 locale 在中/英之间切换
// 【铁律】解析出来的值本身一个字符都不许改：不 trim、不 replace、不 normalize、
//        不做大小写/标点转换。原站真的存在 "地坪漆: "（尾空格）、
//        "氯含量\n        (%)"（换行 + 8 空格缩进）这类值，必须原样透传。
import { reactive, ref } from 'vue';
import { getSiteFull } from '../api';
import { locale } from '../i18n';

const state = reactive({
  settings: null,
  banners: [],
  about: {},
  products: [],
  milestones: [],
  enterprise: {},
  news: [],
  contact: {},
  footer: [],
  pages: [],
  // 原站权威数据（后端 /api/site/full 已返回，此处声明占位以便响应式追踪）
  series_tables: [],
  node_contents: [],
});

const loaded = ref(false);
let pending = null;

/**
 * 提取脚本对未能静态求值的原站表达式写入的占位符。
 * 目前仅 HM901 的 descriptions（4 条）命中；渲染层需要跳过这些条目，
 * 既不能把占位符显示给用户，也绝不允许用本地文案回填冒充。
 */
export const UNPARSED_SENTINEL = '«UNPARSED»';

// 隐藏的分类（用户确认：化工中间体 / 化工试剂在源数据中无产品，直接隐藏不展示）
export const HIDDEN_CATEGORIES = ['化工中间体', '化工试剂'];

// 过滤掉隐藏分类后的产品列表（展示层统一入口，DB 数据保持忠实不变）
export function visibleProducts() {
  return state.products.filter((p) => !HIDDEN_CATEGORIES.includes(p.category));
}

// ---------------------------------------------------------------------------
// 解析 / 取值工具
// ---------------------------------------------------------------------------

/**
 * 安全解析 JSON 列。解析失败或值为空时返回 fallback，绝不抛错。
 * 解析成功时原样返回，不对内部字符串做任何加工。
 * @param {string|null|undefined} raw 原始 JSON 字符串
 * @param {*} fallback 解析失败/空值时的兜底
 * @returns {*} 解析结果或 fallback
 */
export function parseJsonColumn(raw, fallback = null) {
  if (raw === null || raw === undefined || raw === '') return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch {
    return fallback;
  }
}

/**
 * 判断一个本地化取值是否为「空」（null / undefined / 空串 / 空数组）。
 * @param {*} v 待判断值
 * @returns {boolean} 为空返回 true
 */
function isEmptyValue(v) {
  if (v === null || v === undefined || v === '') return true;
  return Array.isArray(v) && v.length === 0;
}

/**
 * 按当前 locale 在中/英两份数据里取值，缺失时回退到另一语言（与 i18n.pick 同语义）。
 * @param {*} zhValue 中文值
 * @param {*} enValue 英文值
 * @returns {*} 命中的值，两者皆空时返回 null
 */
function chooseByLocale(zhValue, enValue) {
  const preferred = locale.value === 'en' ? enValue : zhValue;
  if (!isEmptyValue(preferred)) return preferred;
  const other = locale.value === 'en' ? zhValue : enValue;
  if (!isEmptyValue(other)) return other;
  // 两语皆空：保留首选值的类型（null / '' / []），不做类型转换
  return preferred === undefined ? (other === undefined ? null : other) : preferred;
}

/**
 * 在目标对象上定义一个随 locale 切换的只读别名（不可枚举，避免污染序列化/展开）。
 * 值在闭包里预先解析好，getter 只做语言选择，因此无重复解析开销。
 * @param {object} target 宿主对象
 * @param {string} name 别名属性名
 * @param {*} zhValue 中文值
 * @param {*} enValue 英文值
 * @returns {void}
 */
function defineLocaleAlias(target, name, zhValue, enValue) {
  Object.defineProperty(target, name, {
    enumerable: false,
    configurable: true,
    get() {
      return chooseByLocale(zhValue, enValue);
    },
  });
}

/**
 * 在目标对象上定义一个与语言无关的只读别名（不可枚举）。
 * @param {object} target 宿主对象
 * @param {string} name 别名属性名
 * @param {*} value 取值
 * @returns {void}
 */
function definePlainAlias(target, name, value) {
  Object.defineProperty(target, name, {
    enumerable: false,
    configurable: true,
    get() {
      return value;
    },
  });
}

// ---------------------------------------------------------------------------
// 折叠面板分组
// ---------------------------------------------------------------------------

/**
 * 把扁平的折叠面板数组还原成原站的多个 HmCollapse 实例。
 *
 * 原站一个详情页往往挂多个 <HmCollapse>（例如「主要应用领域」一组、
 * 「包装与储存」一组），每组内部的 name 都从 "1" 重新开始编号。提取脚本
 * 把它们 flat 成了一个数组，组边界随之丢失，直接整体渲染会导致：
 *   - Vue :key 重复告警
 *   - el-collapse 同名面板联动展开/收起
 * 这里按「name 在当前组内重复出现」切分，纯结构还原，不改动任何一个字符。
 *
 * @param {Array<object>} list 扁平面板数组
 * @returns {Array<Array<object>>} 分组后的面板二维数组
 */
export function splitCollapseGroups(list) {
  if (!Array.isArray(list) || !list.length) return [];
  const groups = [];
  let current = [];
  let seen = new Set();
  list.forEach((item) => {
    const key = item && item.name !== undefined && item.name !== null ? String(item.name) : '';
    if (seen.has(key)) {
      groups.push(current);
      current = [];
      seen = new Set();
    }
    seen.add(key);
    current.push(item);
  });
  if (current.length) groups.push(current);
  return groups;
}

/**
 * 剔除内容为提取占位符的描述条目（目前仅 HM901 命中）。
 * 不做任何替换或回填，只是不渲染。
 * @param {Array<{label:string, content:string}>} items 描述条目
 * @returns {Array<{label:string, content:string}>} 过滤后的条目
 */
export function dropUnparsedItems(items) {
  if (!Array.isArray(items)) return [];
  return items.filter((it) => it && it.content !== UNPARSED_SENTINEL);
}

/**
 * 从原站 intro 键值对里按 key 后缀取值。
 * intro 形如 [{ key:'generalPurposeEpoxyResin.TechnicalSpecifications', value:'技术指标' }]。
 * @param {Array<{key:string, value:string}>|null} intro intro 数组
 * @param {string} suffix key 的后缀（点号后的部分）
 * @returns {string} 命中返回原样 value，未命中返回空串
 */
export function introValueBySuffix(intro, suffix) {
  if (!Array.isArray(intro) || !suffix) return '';
  const hit = intro.find((it) => {
    const key = it && typeof it.key === 'string' ? it.key : '';
    const tail = key.includes('.') ? key.slice(key.lastIndexOf('.') + 1) : key;
    return tail === suffix;
  });
  return hit && typeof hit.value === 'string' ? hit.value : '';
}

// ---------------------------------------------------------------------------
// 记录归一化
// ---------------------------------------------------------------------------

function normalizeTags(p) {
  try {
    p.tags_arr = JSON.parse(p.tags_json || '[]');
  } catch {
    p.tags_arr = [];
  }
}

/**
 * 给产品记录挂上权威详情数据的 camelCase 别名。
 * @param {object} p 后端产品行
 * @returns {void}
 */
function normalizeProduct(p) {
  if (!p || typeof p !== 'object') return;
  normalizeTags(p);

  const descriptionsZh = parseJsonColumn(p.descriptions_json, null);
  const descriptionsEn = parseJsonColumn(p.descriptions_en_json, null);
  const tableZh = parseJsonColumn(p.table_json, null);
  const tableEn = parseJsonColumn(p.table_en_json, null);
  const collapseZh = parseJsonColumn(p.collapse_json, null);
  const collapseEn = parseJsonColumn(p.collapse_en_json, null);
  const introZh = parseJsonColumn(p.intro_json, null);
  const introEn = parseJsonColumn(p.intro_en_json, null);
  const titleNoteZh = parseJsonColumn(p.title_note_json, null);
  const titleNoteEn = parseJsonColumn(p.title_note_en_json, null);

  definePlainAlias(p, 'detailComponent', p.detail_component || '');
  definePlainAlias(p, 'hasAuthoritativeDetail', !!p.detail_component);
  defineLocaleAlias(p, 'detailTitle', p.detail_title, p.detail_title_en);
  defineLocaleAlias(p, 'descriptions', descriptionsZh, descriptionsEn);
  defineLocaleAlias(p, 'table', tableZh, tableEn);
  defineLocaleAlias(p, 'collapse', collapseZh, collapseEn);
  defineLocaleAlias(p, 'intro', introZh, introEn);
  defineLocaleAlias(p, 'titleNote', titleNoteZh, titleNoteEn);
  // 【命名偏差】原计划别名叫 packaging，但 products 表本身已有 packaging / packaging_en 两列
  // （旧种子数据的包装文案）。同名 defineProperty 会把原列值直接覆盖掉，导致
  // pick(product,'packaging','packaging_en') 读到 detail_packaging，属于数据污染。
  // 因此改名为 detailPackaging，与 detail_packaging 列一一对应，旧列保持原样可用。
  defineLocaleAlias(p, 'detailPackaging', p.detail_packaging, p.detail_packaging_en);

  // 折叠面板分组（还原原站的多个 HmCollapse 实例）
  const groupsZh = splitCollapseGroups(collapseZh);
  const groupsEn = splitCollapseGroups(collapseEn);
  defineLocaleAlias(p, 'collapseGroups', groupsZh, groupsEn);
}

/**
 * 给系列表格行挂上别名：columns / rows / localizedTitle。
 * @param {object} row series_tables 行
 * @returns {object} 同一个 row（就地挂别名）
 */
function normalizeSeriesTable(row) {
  if (!row || typeof row !== 'object') return row;
  const columnsZh = parseJsonColumn(row.columns_json, []);
  const columnsEn = parseJsonColumn(row.columns_en_json, []);
  const rowsZh = parseJsonColumn(row.rows_json, []);
  const rowsEn = parseJsonColumn(row.rows_en_json, []);

  // 中英列数不一致时以中文为准（避免表头/单元格错位）；英文缺失同样回退中文。
  const enUsable =
    Array.isArray(columnsEn) &&
    columnsEn.length > 0 &&
    Array.isArray(rowsEn) &&
    rowsEn.length === (Array.isArray(rowsZh) ? rowsZh.length : 0);

  defineLocaleAlias(row, 'localizedTitle', row.title, row.title_en);
  defineLocaleAlias(row, 'columns', columnsZh, enUsable ? columnsEn : null);
  defineLocaleAlias(row, 'rows', rowsZh, enUsable ? rowsEn : null);
  return row;
}

/**
 * 给节点内容行挂上别名：localizedTitle / localizedDescription / collapse / collapseGroups。
 * @param {object} row node_contents 行
 * @returns {object} 同一个 row（就地挂别名）
 */
function normalizeNodeContent(row) {
  if (!row || typeof row !== 'object') return row;
  const collapseZh = parseJsonColumn(row.collapse_json, null);
  const collapseEn = parseJsonColumn(row.collapse_en_json, null);

  defineLocaleAlias(row, 'localizedTitle', row.title, row.title_en);
  defineLocaleAlias(row, 'localizedDescription', row.description, row.description_en);
  defineLocaleAlias(row, 'collapse', collapseZh, collapseEn);
  defineLocaleAlias(
    row,
    'collapseGroups',
    splitCollapseGroups(collapseZh),
    splitCollapseGroups(collapseEn),
  );
  return row;
}

// ---------------------------------------------------------------------------
// 查询入口
// ---------------------------------------------------------------------------

/**
 * 取某个原站 slug 的全部权威表格，按 seq 升序（hmEpoxyResin 有 2 张）。
 * @param {string} slug 原站节点 slug（大小写敏感，与树节点 path 一致）
 * @returns {Array<object>} 归一化后的表格行数组，未命中返回空数组
 */
export function seriesTablesBySlug(slug) {
  if (!slug) return [];
  return state.series_tables
    .filter((r) => r && r.slug === slug)
    .slice()
    .sort((a, b) => Number(a.seq ?? 0) - Number(b.seq ?? 0));
}

/**
 * 取某个原站 slug 的节点内容行。
 * 命中即视为权威：description 为 null 表示原站本就没有描述，调用方不得回填本地文案。
 * @param {string} slug 原站节点 slug（大小写敏感）
 * @returns {object|null} 归一化后的节点内容行，未命中返回 null
 */
export function nodeContentBySlug(slug) {
  if (!slug) return null;
  return state.node_contents.find((r) => r && r.slug === slug) || null;
}

// ---------------------------------------------------------------------------
// 加载
// ---------------------------------------------------------------------------

async function load(force = false) {
  if (loaded.value && !force) return state;
  if (pending && !force) return pending;
  pending = getSiteFull()
    .then((d) => {
      const payload = d && typeof d === 'object' ? d : {};
      (payload.products || []).forEach(normalizeProduct);
      (payload.footer || []).forEach(normalizeTags);
      (payload.series_tables || []).forEach(normalizeSeriesTable);
      (payload.node_contents || []).forEach(normalizeNodeContent);
      Object.assign(state, payload);
      // 后端字段缺失时保持数组语义，避免下游 .filter / .find 崩溃
      if (!Array.isArray(state.series_tables)) state.series_tables = [];
      if (!Array.isArray(state.node_contents)) state.node_contents = [];
      loaded.value = true;
      return state;
    })
    .catch((e) => {
      console.error('加载站点数据失败', e);
      pending = null;
      return state;
    });
  return pending;
}

// 全局搜索：跨产品名(中/英)、分类、标签、描述 匹配
function searchProducts(q) {
  const s = (q || '').trim().toLowerCase();
  if (!s) return [];
  return state.products.filter((p) => {
    const hay = [
      p.name,
      p.name_en,
      p.category,
      p.description,
      p.description_en,
      (p.tags_arr || []).join(' '),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(s);
  });
}

export const site = {
  state,
  loaded,
  load,
  searchProducts,
  visibleProducts,
  seriesTablesBySlug,
  nodeContentBySlug,
  HIDDEN_CATEGORIES,
};
export default site;
