<template>
  <!--
    系列节点页表格。
    优先级 1（权威）：后端 series_tables 里原站给定的 columns / rows，按 seq 升序渲染。
                      一个 slug 可能挂多张表（hmEpoxyResin = 10 列×11 行 + 6 列×2 行）。
    优先级 2（兜底）：series_tables 没有该 slug 时，沿用旧的 specs_json 聚合逻辑，
                      避免其他分类页面白屏。兜底结果不是原站形态，仅为不丢内容。
    表头文本里含有原站的换行与缩进（如 "环氧当量\n        (g/eq)"），
    一律不 trim、不 replace，换行交给 CSS `white-space: pre-line` 处理。
  -->
  <div v-if="authoritativeTables.length" class="pst">
    <section v-for="tbl in authoritativeTables" :key="`${tbl.slug}-${tbl.seq}`" class="pst-section">
      <!-- 表标题：原站多数为 null，为 null 时不渲染标题元素 -->
      <h3 v-if="tbl.localizedTitle" class="pst-caption">
        {{ tbl.localizedTitle }}
      </h3>
      <div class="pst-table-wrap">
        <table class="pst-table pst-table-authoritative">
          <thead>
            <tr>
              <th v-for="(col, ci) in tbl.columns || []" :key="ci" class="pst-th-orig">
                {{ col }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, ri) in tbl.rows || []" :key="ri">
              <td v-for="(cell, ci) in row" :key="ci" class="pst-td-orig">
                {{ cell }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>

  <!-- 兜底：按 specs_json 聚合（非原站形态） -->
  <div v-else-if="products && products.length" class="pst">
    <div class="pst-table-wrap">
      <table class="pst-table">
        <thead>
          <tr>
            <th class="pst-model">
              {{ locale === 'en' ? 'Model' : '产品型号' }}
            </th>
            <th v-for="col in columns" :key="col">
              {{ tSpec(col) }}
            </th>
            <th v-if="hasApplication">{{ tSpec('应用') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in products" :key="p.id" class="pst-row" @click="goProduct(p)">
            <td class="pst-model">
              <strong>{{ pick(p, 'name', 'name_en') }}</strong>
              <span v-if="altName(p)" class="pst-model-en">{{ altName(p) }}</span>
            </td>
            <td v-for="col in columns" :key="col">
              <span v-if="getSpecValue(p, col)">{{ tSpecValue(getSpecValue(p, col)) }}</span>
              <span v-else class="pst-empty">—</span>
            </td>
            <td v-if="hasApplication" class="pst-app">
              <span v-if="getApplication(p)">{{ getApplication(p) }}</span>
              <span v-else class="pst-empty">—</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { pick, locale, tSpec, tSpecValue } from '../i18n';
import { categorySlug } from '../data/productTree';
import { seriesTablesBySlug } from '../store/site';

const props = defineProps({
  /** 兜底聚合用的产品列表（series_tables 命中时不使用） */
  products: { type: Array, default: () => [] },
  /** 原站节点 slug（= 产品树节点 path），用于取权威表格 */
  slug: { type: String, default: '' },
});
const router = useRouter();

// 权威表格：命中即完全接管渲染
const authoritativeTables = computed(() => seriesTablesBySlug(props.slug));

const specsOf = (p) => {
  try {
    return JSON.parse(p?.specs_json || '[]');
  } catch {
    return [];
  }
};

function applicationOf(p) {
  return locale.value === 'en'
    ? p?.application_en || p?.application || ''
    : p?.application || p?.application_en || '';
}

const hasApplication = computed(() => props.products.some((p) => applicationOf(p)));

// 聚合所有产品中出现的 spec label，按出现顺序排列（型号固定在最前）
const columns = computed(() => {
  const labels = [];
  const seen = new Set();
  props.products.forEach((p) => {
    specsOf(p).forEach((s) => {
      if (s.label && !seen.has(s.label)) {
        seen.add(s.label);
        labels.push(s.label);
      }
    });
  });
  return labels;
});

function getSpecValue(p, label) {
  const s = specsOf(p).find((x) => x.label === label);
  return s?.value || '';
}

function getApplication(p) {
  return applicationOf(p);
}

function altName(p) {
  const main = pick(p, 'name', 'name_en');
  const other = locale.value === 'en' ? p.name : p.name_en;
  return other && other !== main ? other : '';
}

function goProduct(p) {
  if (p?.id) {
    const slug = categorySlug(p.category_zh || p.category || '');
    router.push(`/products/${slug}/${p.id}`);
  }
}
</script>

<style scoped>
.pst {
  animation: fadeIn 0.35s ease;
}
@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.pst-section + .pst-section {
  margin-top: 24px;
}
.pst-caption {
  font-size: 16px;
  font-weight: 600;
  color: var(--heading);
  margin: 0 0 10px;
  white-space: pre-line;
}

.pst-table-wrap {
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
  overflow-x: auto;
  background: var(--surface);
}
.pst-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}
.pst-table th,
.pst-table td {
  padding: 14px 16px;
  text-align: left;
  border-bottom: 1px solid var(--border);
  vertical-align: top;
}
.pst-table thead th {
  background: var(--bg-soft);
  color: var(--heading);
  font-weight: 600;
  white-space: nowrap;
}
.pst-table tbody tr:last-child td {
  border-bottom: none;
}

/* 斑马纹：原站无斑马纹（CSS 无 nth-child 规则、el-table 无 stripe prop），
   按用户要求添加。偶数行用 --surface-2（浅色 #f1f5fb / 深色 #162036），与品牌色协调。 */
.pst-table tbody tr:nth-child(even) {
  background: var(--surface-2);
}

/* 权威表格：内容里含原站换行/缩进，交给 CSS 折行，绝不改数据 */
.pst-table-authoritative {
  table-layout: auto;
}
.pst-table-authoritative th.pst-th-orig {
  white-space: pre-line;
  word-break: break-word;
  border-right: 1px solid var(--border);
}
.pst-table-authoritative td.pst-td-orig {
  white-space: pre-line;
  word-break: break-word;
  color: var(--text);
  line-height: 1.7;
  border-right: 1px solid var(--border);
}
.pst-table-authoritative th.pst-th-orig:last-child,
.pst-table-authoritative td.pst-td-orig:last-child {
  border-right: none;
}

/* 兜底聚合表：保留行点击跳转 */
.pst-table tbody tr.pst-row {
  transition: background 0.15s ease;
  cursor: pointer;
}
.pst-table tbody tr.pst-row:hover {
  background: rgba(64, 158, 255, 0.06);
}

.pst-model {
  width: 160px;
  min-width: 140px;
}
.pst-model strong {
  display: block;
  color: var(--heading);
  font-weight: 700;
  font-size: 14px;
}
.pst-model-en {
  display: block;
  font-size: 12px;
  color: var(--text-light);
  margin-top: 4px;
  font-style: italic;
}
.pst-app {
  min-width: 180px;
  max-width: 320px;
  line-height: 1.5;
}
.pst-empty {
  color: var(--text-light);
}

@media (max-width: 900px) {
  .pst-table-wrap {
    overflow-x: auto;
  }
  .pst-table {
    min-width: 720px;
  }
}
</style>
