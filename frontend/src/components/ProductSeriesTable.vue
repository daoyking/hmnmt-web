<template>
  <div v-if="products && products.length" class="pst">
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

const props = defineProps({
  products: { type: Array, default: () => [] },
});
const router = useRouter();

const specsOf = (p) => {
  try {
    return JSON.parse(p?.specs_json || '[]');
  } catch {
    return [];
  }
};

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

.pst-table-wrap {
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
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
.pst-table tbody tr {
  transition: background 0.15s ease;
  cursor: pointer;
}
.pst-table tbody tr:hover {
  background: rgba(30, 111, 255, 0.06);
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
