<template>
  <div v-if="roots.length" class="pc-layout">
    <!-- 左侧：分类树导航（对齐原站 HmTree：带边框、最小宽 200px、恒定全展开、标签不截断） -->
    <aside class="pc-sidebar" :class="{ open: treeOpen }">
      <div class="pc-sidebar-head">
        <h2>{{ t('pageTitleProducts') }}</h2>
        <p>{{ t('productTreeHint') }}</p>
      </div>
      <nav class="pc-tree" aria-label="产品分类导航">
        <TreeNode
          v-for="rootNode in roots"
          :key="rootNode.id"
          :node="rootNode"
          :active-id="activeId"
          :depth="0"
          @select="onSelect"
        />
      </nav>
    </aside>

    <!-- 右侧：内容区 -->
    <main class="pc-content">
      <!-- 移动端：树开合 -->
      <button class="pc-tree-toggle" @click="treeOpen = !treeOpen">
        <el-icon><Menu /></el-icon>{{ t('treeToggle') }}
      </button>

      <!-- 面包屑（复刻原站 el-breadcrumb） -->
      <el-breadcrumb v-if="!q" class="pc-crumbs" separator="/">
        <el-breadcrumb-item>
          <a @click.prevent="goRoot">{{ t('crumbProducts') }}</a>
        </el-breadcrumb-item>
        <el-breadcrumb-item v-for="(c, i) in crumbPath" :key="c.id">
          <a v-if="i < crumbPath.length - 1" @click.prevent="goCrumb(c)">{{ nodeLabel(c) }}</a>
          <span v-else>{{ nodeLabel(c) }}</span>
        </el-breadcrumb-item>
      </el-breadcrumb>

      <!-- 搜索结果（站内搜索功能，非产品中心原生形态，保留卡片列表但不含任何分子图） -->
      <template v-if="q">
        <div class="pc-head">
          <h1 class="pc-title">
            {{ t('searchResults') }}
          </h1>
          <p class="pc-sub">
            {{ t('searchResultsFor') }} <strong>{{ q }}</strong> · {{ resultCount }}
          </p>
        </div>
        <div class="pc-filterbar">
          <el-input
            v-model="filterKw"
            class="pc-search"
            size="large"
            :placeholder="t('filterPlaceholder')"
            clearable
          >
            <template #prefix>
              <el-icon><Search /></el-icon>
            </template>
          </el-input>
        </div>
        <el-row v-if="pagedProducts.length" :gutter="20" class="pc-row">
          <el-col v-for="p in pagedProducts" :key="p.id" :xs="24" :sm="12" :md="8" :lg="6">
            <ProductCard :product="p" />
          </el-col>
        </el-row>
        <p v-else class="pc-empty">
          {{ t('searchNoResult') }}
        </p>
        <Pagination
          v-if="totalPages > 1"
          :page="page"
          :total="filteredProducts.length"
          :page-size="pageSize"
          @change="onPage"
        />
      </template>

      <!-- 产品详情（叶子产品 → 对齐原站 hm126 详情模板） -->
      <template v-else-if="showDetail">
        <ProductDetailPanel :product="selectedProduct" :node-label="detailNodeLabel" />
      </template>

      <!--
        父级节点（分类 / 分组 / 系列）→ 原站节点页形态：
          描述文案 → 原站表格（series_tables）→ 原站折叠面板（node_contents.collapse_json）
        三者一律以后端权威数据为准，缺失即不渲染，绝不用本地文案回填。
      -->
      <template v-else-if="selectedNode">
        <div class="pc-head">
          <h1 class="pc-title">
            {{ nodeTitle(selectedNode) }}
          </h1>
          <p v-if="localeName" class="pc-sub pc-sub-alt">
            {{ localeName }}
          </p>
        </div>

        <!--
          描述文案：node_contents 命中即为权威，其 description 为 null 表示原站该节点
          本就没有描述（cycloaliphaticAmine / highPurity / hmEpoxyResin / lowhalogen /
          monodiandmulti / waterborneResin 共 6 个），直接不渲染，绝不回落本地 NODE_CONTENT。
          仅当 node_contents 完全没有该 slug 时，才回退旧的本地 i18n 文案兜底。
        -->
        <p v-if="nodeDesc(selectedNode)" class="pc-desc">
          {{ nodeDesc(selectedNode) }}
        </p>

        <!-- 原站系列表格：一个 slug 可能挂多张（hmEpoxyResin 有 2 张），按 seq 升序 -->
        <section v-if="nodeSeriesTables.length" class="pc-series">
          <ProductSeriesTable :slug="selectedNode.path" />
        </section>

        <!--
          原站折叠面板：collapse_json 是多个 HmCollapse 实例被提取脚本 flat 后的结果，
          store 已按「name 在组内重复」还原分组（如 chloroetherResin = 5 项 + 8 项两组）。
        -->
        <section v-if="nodeCollapseGroups.length" class="pc-collapse">
          <HmCollapse
            v-for="(group, gi) in nodeCollapseGroups"
            :key="gi"
            :collapse-data="group"
            class="pc-collapse-item"
          />
        </section>

        <!-- banner 占位（对齐原站 HmOccupancy 分类横幅，工业风装饰图，不含分子图形） -->
        <div class="pc-banner">
          <img :src="bannerImage(selectedNode)" :alt="nodeTitle(selectedNode)" />
        </div>

        <!-- 引导语：从左侧目录选择具体型号（原站左树导航，本站合并为统一树） -->
        <p v-if="hasChildren(selectedNode)" class="pc-guide">
          {{ t('selectNodeHint') }}
        </p>
      </template>
    </main>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import { Search, Menu } from '@element-plus/icons-vue';
import { t, locale } from '../i18n';
import { decorImage } from '../utils/placeholder';
import TreeNode from '../components/TreeNode.vue';
import ProductCard from '../components/ProductCard.vue';
import ProductDetailPanel from '../components/ProductDetailPanel.vue';
import ProductSeriesTable from '../components/ProductSeriesTable.vue';
import HmCollapse from '../components/HmCollapse.vue';
import Pagination from '../components/Pagination.vue';
import { nodeContentBySlug, seriesTablesBySlug } from '../store/site';
import {
  buildProductTree,
  findNodeById,
  findCategoryNode,
  findProductNodeByProductId,
  defaultNodeId,
  categorySlug,
} from '../data/productTree';

const props = defineProps({
  products: { type: Array, default: () => [] },
  slug: { type: String, default: '' }, // 当前分类路由 slug（/products/:slug）
  query: { type: String, default: '' }, // 搜索关键字
  cat: { type: String, default: '' }, // ?cat= 深链分类名
  node: { type: String, default: '' }, // ?node= 深链节点 id
  id: { type: [String, Number], default: '' }, // 产品路由 id，命中时右侧展示详情
});
const router = useRouter();

const roots = computed(() => buildProductTree(props.products));
const activeId = ref(defaultNodeId);
const treeOpen = ref(false);

const q = computed(() => (props.query || '').trim());

// 当前选中的真实产品（按路由 id）
const selectedProduct = computed(() => {
  if (!props.id) return null;
  return props.products.find((p) => String(p.id) === String(props.id)) || null;
});
const showDetail = computed(() => !!selectedProduct.value);

// 详情页对应的树节点标签（如「HM126 (E44)」），作为 el-descriptions 标题
const detailNode = computed(() =>
  props.id ? findProductNodeByProductId(roots.value, props.id) : null,
);
const detailNodeLabel = computed(() => (detailNode.value ? nodeLabel(detailNode.value) : ''));

// 深链与路由同步
function applyRouteState() {
  if (props.id) {
    const n = findProductNodeByProductId(roots.value, props.id);
    if (n) activeId.value = n.id;
  } else if (props.node && findNodeById(roots.value, props.node)) {
    activeId.value = props.node;
  } else if (props.cat) {
    const n = findCategoryNode(roots.value, props.cat);
    if (n) activeId.value = n.id; // 进入分类页默认选中分类根（原站分类落地页）
  } else if (!activeId.value && roots.value.length) {
    activeId.value = roots.value[0].id;
  }
}
onMounted(applyRouteState);
watch(() => [props.id, props.node, props.cat], applyRouteState, { flush: 'post' });
watch(roots, applyRouteState, { flush: 'post' });

const selectedNode = computed(
  () => findNodeById(roots.value, activeId.value) || roots.value[0] || null,
);

// 副标题：展示另一语言的节点名（中文态显英文，英文态显中文），无差异则不显示
const localeName = computed(() => {
  const n = selectedNode.value;
  if (!n) return '';
  const other = locale.value === 'en' ? n.label : n.labelEn;
  return other && other !== nodeLabel(n) ? other : '';
});

function nodeLabel(node) {
  if (!node) return '';
  return locale.value === 'en' ? node.labelEn || node.label : node.label;
}

// —— 节点页权威内容（node_contents / series_tables）
// 节点的 path 即原站 slug（大小写敏感：胺类的 'Polyetheramine' ≠ 固化剂的 'polyetheramine'）。
const nodeContent = computed(() => nodeContentBySlug(selectedNode.value?.path || ''));
const nodeSeriesTables = computed(() => seriesTablesBySlug(selectedNode.value?.path || ''));
const nodeCollapseGroups = computed(() => {
  const groups = nodeContent.value?.collapseGroups;
  return Array.isArray(groups) ? groups : [];
});

/**
 * 节点标题：权威 node_contents.title 优先，未命中回退树骨架标签。
 * @param {object|null} node 树节点
 * @returns {string} 标题文本
 */
function nodeTitle(node) {
  if (!node) return '';
  const row = nodeContentBySlug(node.path);
  return row?.localizedTitle || nodeLabel(node);
}

/**
 * 节点描述：权威 node_contents 命中即为事实来源。
 * 命中行而描述为 null → 原站本就没有描述，返回空串（调用方不渲染），不回填本地文案。
 * 未命中行 → 回退树骨架上绑定的旧本地 NODE_CONTENT 文案兜底。
 * @param {object|null} node 树节点
 * @returns {string} 描述文本（原样，不做任何 trim / replace）
 */
function nodeDesc(node) {
  if (!node) return '';
  const row = nodeContentBySlug(node.path);
  if (row) return row.localizedDescription || '';
  return locale.value === 'en'
    ? node.descriptionEn || node.description || ''
    : node.description || node.descriptionEn || '';
}

function hasChildren(node) {
  return !!(node && node.children && node.children.length);
}

// banner 占位图：按节点 path 稳定生成工业风装饰图（不含分子图形）
function bannerImage(node) {
  return decorImage(node ? node.path || node.id : 'product');
}

// —— 搜索结果集（站内搜索）
const searchProducts = computed(() => {
  const s = q.value.toLowerCase();
  if (!s) return [];
  return props.products.filter((p) => {
    const hay = [
      p.name,
      p.name_en,
      p.category,
      p.sub_series,
      p.description,
      p.description_en,
      (p.tags_arr || []).join(' '),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(s);
  });
});

// 搜索结果二次筛选 + 分页
const filterKw = ref('');
const pageSize = 12;
const page = ref(1);

const filteredProducts = computed(() => {
  let list = searchProducts.value;
  const kw = filterKw.value.trim().toLowerCase();
  if (kw) {
    list = list.filter((p) => {
      const hay = [p.name, p.name_en, p.category, p.sub_series, p.description, p.description_en]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(kw);
    });
  }
  return list;
});

const totalPages = computed(() => Math.max(1, Math.ceil(filteredProducts.value.length / pageSize)));
const pagedProducts = computed(() => {
  const start = (page.value - 1) * pageSize;
  return filteredProducts.value.slice(start, start + pageSize);
});
const resultCount = computed(() => t('resultCount').replace('{n}', filteredProducts.value.length));

watch(filterKw, () => {
  page.value = 1;
});
watch(q, () => {
  page.value = 1;
  filterKw.value = '';
});

function onPage(p) {
  page.value = p;
  nextTick(() => document.querySelector('.pc-content')?.scrollTo?.(0, 0));
}

// 面包屑
const crumbPath = computed(() => {
  const path = [];
  let cur = selectedNode.value;
  while (cur) {
    path.unshift(cur);
    cur = parentOf(cur);
  }
  return path;
});
function parentOf(node) {
  let parent = null;
  roots.value.forEach((r) => {
    const walk = (n, par) => {
      if (n.id === node.id) {
        parent = par;
        return;
      }
      (n.children || []).forEach((c) => walk(c, n));
    };
    walk(r, null);
  });
  return parent;
}
// 由产品对象推断其所属分类 slug（优先用页面传入的 slug，回退到分类名映射）
function slugOf(p) {
  return props.slug || categorySlug(p?.category_zh || p?.category || '') || '';
}
function goRoot() {
  router.push('/products');
  treeOpen.value = false;
}
function goCrumb(node) {
  activeId.value = node.id;
  treeOpen.value = false;
  if (node.type === 'product' && node.resolvedProduct?.id) {
    router.push(`/products/${slugOf(node.resolvedProduct)}/${node.resolvedProduct.id}`);
    return;
  }
  const slug = categorySlug(node.category || '') || props.slug;
  if (slug) {
    if (node.type === 'category') router.push(`/products/${slug}`);
    else router.push(`/products/${slug}?node=${node.id}`);
  }
}

function onSelect(node) {
  treeOpen.value = false;
  if (node.type === 'product' && node.resolvedProduct?.id) {
    router.push(`/products/${slugOf(node.resolvedProduct)}/${node.resolvedProduct.id}`);
    return;
  }
  activeId.value = node.id;
  const slug = categorySlug(node.category || '') || props.slug;
  if (slug) {
    if (node.type === 'category') router.push(`/products/${slug}`);
    else router.push(`/products/${slug}?node=${node.id}`);
  }
}
</script>

<style scoped>
.pc-layout {
  display: grid;
  grid-template-columns: 280px 1fr;
  gap: 28px;
  align-items: start;
}

/* 左侧边栏（HmTree：带边框、最小宽 200px） */
.pc-sidebar {
  position: sticky;
  top: calc(var(--header-h) + 20px);
  min-width: 200px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow-sm);
  padding: 20px 16px;
}
.pc-sidebar-head {
  margin-bottom: 18px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border);
}
.pc-sidebar-head h2 {
  font-size: 18px;
  color: var(--heading);
  margin: 0 0 6px;
}
.pc-sidebar-head p {
  font-size: 12px;
  color: var(--text-light);
  margin: 0;
  line-height: 1.5;
}
.pc-tree {
  width: 100%;
  padding: 4px 0;
  overflow: auto;
  max-height: 800px;
  user-select: none;
}

/* 右侧内容 */
.pc-content {
  min-width: 0;
  position: relative;
}

/* 面包屑 */
.pc-crumbs {
  margin-bottom: 18px;
  font-size: 13px;
}
.pc-crumbs :deep(.el-breadcrumb__inner) a,
.pc-crumbs :deep(.el-breadcrumb__inner) span {
  color: var(--text-2);
  cursor: pointer;
  transition: color 0.2s;
}
.pc-crumbs :deep(.el-breadcrumb__inner) a:hover {
  color: var(--primary);
}
.pc-crumbs :deep(.el-breadcrumb__item:last-child .el-breadcrumb__inner) {
  color: var(--text-light);
  cursor: default;
}

.pc-head {
  margin-bottom: 20px;
  position: relative;
}
.pc-title {
  font-size: 28px;
  color: var(--heading);
  margin: 0 0 10px;
  padding-left: 14px;
  border-left: 4px solid var(--primary);
}
.pc-sub {
  font-size: 14px;
  color: var(--text-2);
  margin: 0 0 8px;
  line-height: 1.7;
}
.pc-sub-alt {
  color: var(--text-light);
  font-style: italic;
}

/* 节点描述 */
.pc-desc {
  font-size: 15px;
  color: var(--text);
  line-height: 1.9;
  margin: 0 0 24px;
  white-space: pre-line;
}

/* 原站系列表格区（series_tables） */
.pc-series {
  margin: 0 0 24px;
}

/* 原站折叠面板区（node_contents.collapse_json，可能多组） */
.pc-collapse {
  margin: 0 0 24px;
}
.pc-collapse-item + .pc-collapse-item {
  margin-top: 18px;
}

/* 分类横幅占位 */
.pc-banner {
  width: 100%;
  aspect-ratio: 16 / 5;
  border-radius: var(--radius);
  overflow: hidden;
  border: 1px solid var(--border);
  box-shadow: var(--shadow-sm);
}
.pc-banner img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.pc-guide {
  margin-top: 18px;
  font-size: 14px;
  color: var(--text-light);
  text-align: center;
}

/* 搜索筛选条 */
.pc-filterbar {
  display: flex;
  gap: 12px;
  margin-bottom: 22px;
  flex-wrap: wrap;
}
.pc-search {
  flex: 1;
  min-width: 220px;
}
.pc-search :deep(.el-input__wrapper) {
  border-radius: 999px;
  box-shadow: inset 0 0 0 1px var(--border);
}
.pc-search :deep(.el-input__wrapper.is-focus) {
  box-shadow:
    inset 0 0 0 1px var(--primary),
    0 0 0 3px rgba(64, 158, 255, 0.14);
}

/* 搜索结果网格 */
.pc-row {
  margin-top: 4px;
}
.pc-row :deep(.el-col) {
  margin-bottom: 20px;
  display: flex;
}
.pc-row :deep(.el-col) > .product-card {
  width: 100%;
}

.pc-empty {
  text-align: center;
  color: var(--text-light);
  padding: 80px 0;
}

/* 移动端树开合 */
.pc-tree-toggle {
  display: none;
  align-items: center;
  gap: 6px;
  margin-bottom: 14px;
  padding: 9px 16px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface);
  color: var(--primary);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

@media (max-width: 1100px) {
  .pc-layout {
    grid-template-columns: 240px 1fr;
    gap: 20px;
  }
}
@media (max-width: 768px) {
  .pc-layout {
    grid-template-columns: 1fr;
  }
  .pc-tree-toggle {
    display: inline-flex;
  }
  .pc-sidebar {
    position: static;
    max-height: none;
    display: none;
    margin-bottom: 18px;
  }
  .pc-sidebar.open {
    display: block;
  }
  .pc-title {
    font-size: 22px;
  }
  .pc-banner {
    aspect-ratio: 16 / 7;
  }
}
</style>
