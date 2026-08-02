<template>
  <div v-if="roots.length" class="pc-layout">
    <!-- 左侧：分类树导航 -->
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
          :expanded-ids="expandedIds"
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
      <el-breadcrumb v-if="!showDetail" class="pc-crumbs" separator="/">
        <el-breadcrumb-item>
          <a @click.prevent="goRoot">{{ t('crumbProducts') }}</a>
        </el-breadcrumb-item>
        <el-breadcrumb-item v-for="(c, i) in crumbPath" :key="c.id">
          <a
            v-if="i < crumbPath.length - 1 || c.type === 'category' || c.type === 'series'"
            @click.prevent="goCrumb(c)"
            >{{ nodeLabel(c) }}</a
          >
          <span v-else>{{ nodeLabel(c) }}</span>
        </el-breadcrumb-item>
      </el-breadcrumb>

      <!-- 搜索结果 -->
      <template v-if="q">
        <div class="pc-head">
          <h1 class="pc-title">
            {{ t('searchResults') }}
          </h1>
          <p class="pc-sub">
            {{ t('searchResultsFor') }} <strong>{{ q }}</strong> · {{ resultCount }}
          </p>
        </div>
        <div v-if="isGridView" class="pc-filterbar">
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
        <div v-if="pagedProducts.length" class="pc-grid">
          <ProductCard v-for="p in pagedProducts" :key="p.id" :product="p" />
        </div>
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

      <!-- 产品详情 -->
      <template v-else-if="showDetail">
        <ProductDetailPanel :product="selectedProduct" />
      </template>

      <!-- 树节点内容 -->
      <template v-else>
        <!-- 无产品节点：标题 + 描述 + 暂无产品（对齐原站空系列表现，不加装饰图） -->
        <div v-if="selectedNode && nodeProducts.length === 0" class="pc-empty-node">
          <div class="pc-head">
            <h1 class="pc-title">
              {{ nodeLabel(selectedNode) }}
            </h1>
            <p v-if="nodeDesc(selectedNode)" class="pc-sub">
              {{ nodeDesc(selectedNode) }}
            </p>
          </div>
          <p class="pc-empty">
            {{ t('noProductsInNode') }}
          </p>
        </div>

        <!-- 选中分组节点：复刻原站 overview（标题+英文名+描述+大图） -->
        <template v-else-if="selectedNode && selectedNode.type === 'group'">
          <div class="pc-head">
            <h1 class="pc-title">
              {{ nodeLabel(selectedNode) }}
            </h1>
            <p v-if="localeName" class="pc-sub">
              {{ localeName }}
            </p>
            <p v-if="nodeDesc(selectedNode)" class="pc-sub">
              {{ nodeDesc(selectedNode) }}
            </p>
          </div>
          <div class="pc-group-media">
            <img :src="groupImage" :alt="nodeLabel(selectedNode)" />
          </div>
        </template>

        <!-- 选中系列节点：右侧系列表格（固化剂等） -->
        <template v-else-if="selectedNode && selectedNode.type === 'series'">
          <div class="pc-head">
            <h1 class="pc-title">
              {{ nodeLabel(selectedNode) }}
            </h1>
            <p v-if="nodeDesc(selectedNode)" class="pc-sub">
              {{ nodeDesc(selectedNode) }}
            </p>
            <span v-if="nodeProducts.length" class="pc-count">{{ nodeProducts.length }}</span>
          </div>
          <ProductSeriesTable :products="nodeProducts" />
          <p class="pc-tip">
            {{ t('seriesTableTip') }}
          </p>
        </template>

        <!-- 选中分类根节点：筛选条 + 分页产品网格 -->
        <template v-else>
          <div v-if="selectedNode" class="pc-head">
            <h1 class="pc-title">
              {{ nodeLabel(selectedNode) }}
            </h1>
            <p v-if="nodeDesc(selectedNode)" class="pc-sub">
              {{ nodeDesc(selectedNode) }}
            </p>
            <span v-if="nodeProducts.length" class="pc-count">{{ nodeProducts.length }}</span>
          </div>

          <!-- 筛选条（复刻原站 ProductSearch / 子系列筛选） -->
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
            <el-select
              v-if="subSeriesOptions.length"
              v-model="subSeriesFilter"
              class="pc-subsel"
              size="large"
              :placeholder="t('filterAllSeries')"
              clearable
            >
              <el-option :label="t('filterAllSeries')" value="" />
              <el-option
                v-for="ss in subSeriesOptions"
                :key="ss"
                :label="tSubSeries(ss)"
                :value="ss"
              />
            </el-select>
            <el-button class="pc-reset" size="large" @click="resetFilter">
              {{ t('filterReset') }}
            </el-button>
          </div>

          <div v-if="pagedProducts.length" class="pc-grid">
            <ProductCard v-for="p in pagedProducts" :key="p.id" :product="p" />
          </div>
          <p v-else-if="selectedNode" class="pc-empty">
            {{ t('noProductsInNode') }}
          </p>

          <Pagination
            v-if="totalPages > 1"
            :page="page"
            :total="filteredProducts.length"
            :page-size="pageSize"
            @change="onPage"
          />
        </template>
      </template>
    </main>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import { Search, Menu } from '@element-plus/icons-vue';
import { t, locale, tSubSeries } from '../i18n';
import TreeNode from '../components/TreeNode.vue';
import ProductCard from '../components/ProductCard.vue';
import ProductDetailPanel from '../components/ProductDetailPanel.vue';
import ProductSeriesTable from '../components/ProductSeriesTable.vue';
import Pagination from '../components/Pagination.vue';
import { productImage } from '../utils/placeholder';
import {
  buildProductTree,
  collectProducts,
  findNodeById,
  findCategoryNode,
  findProductNodeByProductId,
  getNodePathIds,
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

// 树展开路径
const expandedIds = computed(() => {
  if (!activeId.value) return new Set();
  return getNodePathIds(roots.value, activeId.value);
});

// 深链与路由同步
function applyRouteState() {
  if (props.id) {
    const n = findProductNodeByProductId(roots.value, props.id);
    if (n) activeId.value = n.id;
  } else if (props.node && findNodeById(roots.value, props.node)) {
    activeId.value = props.node;
  } else if (props.cat) {
    const n = findCategoryNode(roots.value, props.cat);
    if (n) {
      // 对齐原站：进入分类页时默认选中第一个子分组/系列（而非分类根节点）
      const firstChild = n.children?.[0];
      activeId.value = firstChild ? firstChild.id : n.id;
    }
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

const localeName = computed(() => {
  const n = selectedNode.value;
  if (!n || n.type !== 'group') return '';
  const other = locale.value === 'en' ? n.label : n.labelEn;
  return other && other !== nodeLabel(n) ? other : '';
});

const groupImage = computed(() => productImage(selectedNode.value || { name: 'Product' }));

function nodeLabel(node) {
  if (!node) return '';
  return locale.value === 'en' ? node.labelEn || node.label : node.label;
}
function nodeDesc(node) {
  if (!node) return '';
  return locale.value === 'en'
    ? node.descriptionEn || node.description || ''
    : node.description || node.descriptionEn || '';
}

// 聚合选中节点下的产品
const nodeProducts = computed(() => {
  if (!selectedNode.value) return [];
  return collectProducts(selectedNode.value);
});

// 搜索结果集
const searchProducts = computed(() => {
  const s = q.value.toLowerCase();
  if (!s) return [];
  return props.products.filter((p) => {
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
});

// 当前基础产品集
const isGridView = computed(
  () => !showDetail.value && (!selectedNode.value || selectedNode.value.type !== 'series'),
);
const baseProducts = computed(() => (q.value ? searchProducts.value : nodeProducts.value));

// 子系列筛选选项（仅分类视图）
const subSeriesOptions = computed(() => {
  if (q.value || !selectedNode.value || selectedNode.value.type === 'series') return [];
  const set = new Set(nodeProducts.value.map((p) => p.sub_series).filter(Boolean));
  return [...set];
});

// 筛选 + 分页
const filterKw = ref('');
const subSeriesFilter = ref('');
const pageSize = 12;
const page = ref(1);

const filteredProducts = computed(() => {
  let list = baseProducts.value;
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
  if (subSeriesFilter.value) {
    list = list.filter((p) => p.sub_series === subSeriesFilter.value);
  }
  return list;
});

const totalPages = computed(() => Math.max(1, Math.ceil(filteredProducts.value.length / pageSize)));
const pagedProducts = computed(() => {
  const start = (page.value - 1) * pageSize;
  return filteredProducts.value.slice(start, start + pageSize);
});
const resultCount = computed(() => {
  const n = filteredProducts.value.length;
  return t('resultCount').replace('{n}', n);
});

// 筛选/节点变化时回到第 1 页
watch([filterKw, subSeriesFilter], () => {
  page.value = 1;
});
watch(selectedNode, () => {
  page.value = 1;
  filterKw.value = '';
  subSeriesFilter.value = '';
});
watch(q, () => {
  page.value = 1;
});

function resetFilter() {
  filterKw.value = '';
  subSeriesFilter.value = '';
  page.value = 1;
}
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

/* 左侧边栏 */
.pc-sidebar {
  position: sticky;
  top: calc(var(--header-h) + 20px);
  max-height: calc(100vh - var(--header-h) - 40px);
  overflow-y: auto;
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
.pc-sub:last-child {
  margin-bottom: 0;
}

/* 分组 overview 大图（复刻原站 HmMainCard） */
.pc-group-media {
  width: 100%;
  height: clamp(260px, 32vw, 520px);
  border-radius: var(--radius);
  overflow: hidden;
  background: var(--bg-soft);
  border: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
}
.pc-group-media img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.pc-count {
  position: absolute;
  top: 4px;
  right: 0;
  font-size: 13px;
  color: var(--text-light);
  background: var(--bg-soft);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 2px 12px;
}

/* 筛选条 */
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
    0 0 0 3px rgba(30, 111, 255, 0.14);
}
.pc-subsel {
  width: 220px;
}
.pc-reset {
  flex-shrink: 0;
}

/* 产品网格 */
.pc-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 20px;
}
@media (min-width: 1800px) {
  .pc-grid {
    grid-template-columns: repeat(5, 1fr);
  }
}
@media (min-width: 2200px) {
  .pc-grid {
    grid-template-columns: repeat(6, 1fr);
  }
}
@media (max-width: 1400px) {
  .pc-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}
@media (max-width: 1100px) {
  .pc-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

.pc-empty {
  text-align: center;
  color: var(--text-light);
  padding: 80px 0;
}
.pc-tip {
  font-size: 13px;
  color: var(--text-light);
  margin-top: 14px;
  text-align: center;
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
  .pc-grid {
    grid-template-columns: repeat(2, 1fr);
    gap: 14px;
  }
  .pc-title {
    font-size: 22px;
  }
  .pc-filterbar {
    gap: 10px;
  }
  .pc-subsel {
    width: 100%;
  }
}
@media (max-width: 480px) {
  .pc-grid {
    grid-template-columns: 1fr;
  }
}
</style>
