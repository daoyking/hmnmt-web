<template>
  <div class="page po-page">
    <div class="container">
      <header class="po-hero">
        <h1 class="po-title">
          {{ t('pageTitleProducts') }}
        </h1>
        <p class="po-sub">
          {{ t('productOverviewSub') }}
        </p>
      </header>

      <!-- 搜索结果态：?q= 时展示跨分类搜索结果 -->
      <section v-if="q" class="po-search">
        <div class="po-search-head">
          <h2>
            {{ t('searchResults') }} <strong>{{ q }}</strong>
          </h2>
          <router-link to="/products" class="po-back">
            {{ t('backToProducts') }}
          </router-link>
        </div>
        <div v-if="searchResults.length" class="po-grid">
          <ProductCard v-for="p in searchResults" :key="p.id" :product="p" />
        </div>
        <p v-else class="po-empty">
          {{ t('searchNoResult') }}
        </p>
      </section>

      <!-- 分类页签态：复刻原站 /products 的 el-tabs + 卡片网格 -->
      <el-tabs v-else v-model="activeSlug" class="po-tabs">
        <el-tab-pane v-for="c in categories" :key="c.slug" :name="c.slug">
          <template #label>
            <span class="po-tab-label">
              <span class="po-tab-zh">{{ c.label }}</span>
              <span class="po-tab-en">{{ c.en }}</span>
            </span>
          </template>
          <div class="po-tab-body">
            <div class="po-tab-head">
              <p v-if="locale === 'en' ? c.descEn : c.desc" class="po-tab-desc">
                {{ locale === 'en' ? c.descEn : c.desc }}
              </p>
              <div class="po-tab-actions">
                <span class="po-count">{{ c.products.length }} {{ t('models') }}</span>
                <el-button type="primary" @click="enterCat(c.slug)">
                  {{ t('enterCategory') }} <el-icon><ArrowRight /></el-icon>
                </el-button>
              </div>
            </div>
            <!-- 进入分类查看左树 + 详情（原站产品中心形态，此处仅作分类入口，不再堆叠卡片网格） -->
            <p class="po-enter-hint">
              {{ t('selectNodeHint') }}
            </p>
          </div>
        </el-tab-pane>
      </el-tabs>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowRight } from '@element-plus/icons-vue';
import { t, locale } from '../i18n';
import { visibleProducts, site, nodeContentBySlug } from '../store/site';
import { CATEGORY_ORDER, CATEGORY_SLUGS, CATEGORY_LABELS_EN } from '../data/productTree';
import { nodeDescription } from '../data/nodeContent';
import ProductCard from '../components/ProductCard.vue';

const route = useRoute();
const router = useRouter();

// 分类中文名 → 该分类根节点 path（用于取原站 i18n 分类描述，仅环氧稀释剂原站有正文）
const CATEGORY_ROOT_PATH = {
  功能性树脂: 'epoxyResin',
  催化剂与助剂: 'catalystsAndAdditives',
  胺类产品: 'aminoAcids',
  环氧稀释剂: 'epoxyDiluents',
  固化剂: 'curingAgent',
};

const q = computed(() => (route.query.q || '').toString().trim());
const searchResults = computed(() => (q.value ? site.searchProducts(q.value) : []));

const activeSlug = ref(CATEGORY_ORDER.length ? CATEGORY_SLUGS[CATEGORY_ORDER[0]] : '');

/**
 * 分类根节点描述：权威 node_contents 优先（epoxyResin / epoxyDiluents 原站有正文），
 * 命中行即为事实来源——该语言为 null 就是原站没有，返回空串不渲染，不回填本地文案；
 * 完全未命中该 slug 时才回退旧的本地 NODE_CONTENT 兜底。
 * @param {string} rootPath 分类根节点 path（= 原站 slug）
 * @param {'zh'|'en'} lang 目标语言
 * @returns {string} 描述文本（原样，不做任何 trim / replace）
 */
function rootDescription(rootPath, lang) {
  if (!rootPath) return '';
  const row = nodeContentBySlug(rootPath);
  if (row) return (lang === 'en' ? row.description_en : row.description) || '';
  return nodeDescription(rootPath, lang);
}

const categories = computed(() => {
  const all = visibleProducts();
  return CATEGORY_ORDER.map((cat) => {
    const rootPath = CATEGORY_ROOT_PATH[cat] || '';
    return {
      slug: CATEGORY_SLUGS[cat] || cat,
      label: cat,
      en: CATEGORY_LABELS_EN[cat] || cat,
      desc: rootDescription(rootPath, 'zh'),
      descEn: rootDescription(rootPath, 'en'),
      products: all.filter((p) => (p.category_zh || p.category) === cat),
    };
  });
});

function enterCat(slug) {
  router.push('/products/' + slug);
}
</script>

<style scoped>
.po-page {
  padding: 56px 0 80px;
  background: var(--bg);
  min-height: 60vh;
}
@media (max-width: 768px) {
  .po-page {
    padding: 36px 0 60px;
  }
}

.po-hero {
  margin-bottom: 28px;
}
.po-title {
  font-size: 34px;
  color: var(--heading);
  margin: 0 0 10px;
  padding-left: 14px;
  border-left: 4px solid var(--primary);
  text-shadow: 0 0 18px rgba(64, 158, 255, 0.16);
}
.po-sub {
  font-size: 15px;
  color: var(--text-2);
  margin: 0;
  line-height: 1.8;
  max-width: 70ch;
}

/* 搜索结果态 */
.po-search-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 22px;
  flex-wrap: wrap;
}
.po-search-head h2 {
  font-size: 22px;
  color: var(--heading);
  margin: 0;
}
.po-search-head h2 strong {
  color: var(--primary);
}
.po-back {
  font-size: 14px;
  color: var(--primary);
  font-weight: 600;
}

/* 页签 */
.po-tabs {
  --el-tabs-header-height: auto;
}
.po-tab-label {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.25;
  padding: 4px 2px;
}
.po-tab-zh {
  font-size: 15px;
  font-weight: 600;
  color: var(--heading);
}
.po-tab-en {
  font-size: 11px;
  color: var(--text-light);
}
:deep(.el-tabs__item.is-active) .po-tab-en {
  color: var(--primary);
}

.po-tab-body {
  padding: 24px 2px 4px;
}
.po-tab-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 22px;
  flex-wrap: wrap;
}
.po-tab-desc {
  font-size: 14px;
  color: var(--text-2);
  margin: 0;
  line-height: 1.7;
  max-width: 70ch;
}
.po-tab-actions {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-shrink: 0;
}
.po-count {
  font-size: 13px;
  color: var(--text-light);
  background: var(--bg-soft);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 3px 12px;
}

/* 产品网格（复刻原站卡片网格，响应式） */
.po-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 20px;
}
@media (min-width: 1800px) {
  .po-grid {
    grid-template-columns: repeat(5, 1fr);
  }
}
@media (min-width: 2200px) {
  .po-grid {
    grid-template-columns: repeat(6, 1fr);
  }
}
@media (max-width: 1400px) {
  .po-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}
@media (max-width: 1100px) {
  .po-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
@media (max-width: 480px) {
  .po-grid {
    grid-template-columns: 1fr;
  }
}

.po-empty {
  text-align: center;
  color: var(--text-light);
  padding: 60px 0;
}
.po-enter-hint {
  text-align: center;
  color: var(--text-light);
  font-size: 14px;
  padding: 40px 0 8px;
}
</style>
