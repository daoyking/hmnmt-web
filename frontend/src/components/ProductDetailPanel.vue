<template>
  <div v-if="product" ref="cardRef" class="pdp">
    <!-- 头部：名称 + 操作按钮（复刻原站 HmMainCard） -->
    <div class="pdp-header">
      <div class="pdp-meta">
        <h1 class="pdp-name">
          {{ pick(product, 'name', 'name_en') }}
        </h1>
        <p v-if="localeName" class="pdp-name-en">
          {{ localeName }}
        </p>
      </div>
      <div class="pdp-actions">
        <el-button type="primary" size="large" @click="inquiryVisible = true">
          {{ t('openInquiry') }}
        </el-button>
        <el-button size="large" plain @click="$router.push('/sample')">
          {{ t('requestSample') }}
        </el-button>
        <el-button size="large" text :title="t('fullscreen')" @click="toggleFullscreen">
          <el-icon><FullScreen /></el-icon>
        </el-button>
      </div>
    </div>

    <!-- 基本信息：子系列 / 化学名 / 分子式 / CAS -->
    <el-descriptions v-if="basicFields.length" class="pdp-desc-block" :column="2" border>
      <el-descriptions-item v-for="f in basicFields" :key="f.label" :label="f.label">
        {{ f.value }}
      </el-descriptions-item>
    </el-descriptions>

    <!-- 产品图片 -->
    <div class="pdp-hero-media">
      <img :src="pdImage" :alt="pick(product, 'name', 'name_en')" @error="onImgErr" />
    </div>

    <!-- 产品概述 -->
    <section v-if="overview" class="pdp-section">
      <h3 class="pdp-sub-title">
        {{ t('tabOverview') }}
      </h3>
      <p class="pdp-desc">
        {{ overview }}
      </p>
    </section>

    <!-- 技术指标（复刻原站 HmTable） -->
    <section v-if="techSpecs.length" class="pdp-section">
      <h3 class="pdp-sub-title">
        {{ t('tabSpecs') }}
      </h3>
      <div class="pdp-table-wrap">
        <table class="pdp-table">
          <tbody>
            <tr v-for="(s, i) in techSpecs" :key="i">
              <th>{{ tSpec(s.label) }}</th>
              <td>{{ tSpecValue(s.value) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 主要特点 -->
    <section v-if="featuresText" class="pdp-section">
      <h3 class="pdp-sub-title">
        {{ t('tabFeatures') }}
      </h3>
      <p class="pdp-desc pdp-pre">
        {{ featuresText }}
      </p>
    </section>

    <!-- 应用领域 -->
    <section v-if="applicationText" class="pdp-section">
      <h3 class="pdp-sub-title">
        {{ t('tabApplication') }}
      </h3>
      <p class="pdp-desc pdp-pre">
        {{ applicationText }}
      </p>
    </section>

    <!-- 包装与储存 -->
    <section v-if="packagingText" class="pdp-section">
      <h3 class="pdp-sub-title">
        {{ t('tabPackaging') }}
      </h3>
      <p class="pdp-desc pdp-pre">
        {{ packagingText }}
      </p>
    </section>

    <!-- 产品询盘弹窗 -->
    <ProductInquiryDialog v-model="inquiryVisible" :product="product" />
  </div>
  <div v-else class="pdp-empty">
    <h1>{{ t('productNotFound') }}</h1>
    <router-link to="/products" class="back"> ← {{ t('backToProducts') }} </router-link>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import { FullScreen } from '@element-plus/icons-vue';
import { t, pick, tCat, tSpec, tSubSeries, tSpecValue, locale } from '../i18n';
import { productImage } from '../utils/placeholder';
import ProductInquiryDialog from './ProductInquiryDialog.vue';

const props = defineProps({
  product: { type: Object, default: null },
});
const inquiryVisible = ref(false);
const cardRef = ref(null);

function toggleFullscreen() {
  const el = cardRef.value;
  if (!el) return;
  if (document.fullscreenElement) {
    document.exitFullscreen?.();
  } else {
    el.requestFullscreen?.();
  }
}

const localeName = computed(() => {
  if (!props.product) return '';
  const other = locale.value === 'en' ? props.product.name : props.product.name_en;
  return other && other !== pick(props.product, 'name', 'name_en') ? other : '';
});

const basicFields = computed(() => {
  const p = props.product;
  if (!p) return [];
  const out = [];
  if (p.sub_series)
    out.push({
      label: locale.value === 'en' ? 'Sub-series' : '子系列',
      value: tSubSeries(p.sub_series),
    });
  if (p.chemical_name)
    out.push({ label: locale.value === 'en' ? 'Chemical Name' : '化学名', value: p.chemical_name });
  if (p.molecular_formula)
    out.push({
      label: locale.value === 'en' ? 'Molecular Formula' : '分子式',
      value: p.molecular_formula,
    });
  if (p.cas) out.push({ label: 'CAS', value: p.cas });
  return out;
});

const specs = computed(() => {
  try {
    return JSON.parse(props.product?.specs_json || '[]');
  } catch {
    return [];
  }
});

const FEATURE_LABELS = ['主要特性', '特性', '柔性链段', '低毒性', '低挥发性', '主要特点'];
const APPLICATION_LABELS = ['应用', '主要用途', '主要应用领域'];
const PACK_LABELS = ['包装与储存', '包装规格'];

const techSpecs = computed(() =>
  specs.value.filter(
    (s) =>
      !FEATURE_LABELS.includes(s.label) &&
      !APPLICATION_LABELS.includes(s.label) &&
      !PACK_LABELS.includes(s.label),
  ),
);

const applicationText = computed(() => pick(props.product, 'application', 'application_en').trim());
const packagingText = computed(() => pick(props.product, 'packaging', 'packaging_en').trim());
const featuresText = computed(() => pick(props.product, 'features', 'features_en').trim());

const overview = computed(() => {
  const raw = pick(props.product, 'description', 'description_en');
  if (raw && raw.trim()) return raw;
  return locale.value === 'en'
    ? `This product belongs to the ${tCat(props.product?.category)} series. See the technical specifications below for details.`
    : `本产品属于${tCat(props.product?.category)}类产品，详细技术指标见下方规格表。`;
});

const pdImage = computed(() => productImage(props.product));
function onImgErr(e) {
  e.target.src = productImage(props.product);
}
</script>

<style scoped>
.pdp-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 24px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--border);
}
.pdp-name {
  font-size: 30px;
  color: var(--heading);
  line-height: 1.25;
  margin: 0 0 8px;
  font-weight: 600;
}
.pdp-name-en {
  font-size: 14px;
  color: var(--text-light);
  margin: 0;
}

.pdp-actions {
  display: flex;
  gap: 10px;
  flex-shrink: 0;
  align-items: center;
}

/* 基本信息描述块 */
.pdp-desc-block {
  margin-bottom: 24px;
}
.pdp-desc-block :deep(.el-descriptions__label) {
  width: 110px;
  color: var(--heading);
  font-weight: 600;
  background: var(--bg-soft);
}
.pdp-desc-block :deep(.el-descriptions__content) {
  color: var(--text);
  word-break: break-word;
}

.pdp-hero-media {
  width: 100%;
  height: clamp(260px, 32vw, 520px);
  border-radius: var(--radius);
  overflow: hidden;
  background: var(--bg-soft);
  border: 1px solid var(--border);
  margin-bottom: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.pdp-hero-media img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.pdp-section {
  margin-bottom: 26px;
}
.pdp-desc {
  font-size: 15px;
  color: var(--text);
  line-height: 1.85;
  margin: 0;
  white-space: pre-line;
  max-width: 92ch;
}
.pdp-pre {
  white-space: pre-line;
}

.pdp-sub-title {
  font-size: 17px;
  color: var(--heading);
  margin: 0 0 12px;
  padding-left: 10px;
  border-left: 3px solid var(--primary);
  font-weight: 600;
}

.pdp-table-wrap {
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
}
.pdp-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}
.pdp-table th,
.pdp-table td {
  padding: 13px 16px;
  text-align: left;
  vertical-align: top;
  border-bottom: 1px solid var(--border);
}
.pdp-table th {
  width: 28%;
  background: var(--bg-soft);
  color: var(--heading);
  font-weight: 600;
  white-space: nowrap;
}
.pdp-table td {
  color: var(--text);
  line-height: 1.7;
}
.pdp-table tr:last-child th,
.pdp-table tr:last-child td {
  border-bottom: none;
}

.pdp-empty {
  text-align: center;
  padding: 80px 0;
  color: var(--text-2);
}
.pdp-empty h1 {
  font-size: 24px;
  margin-bottom: 20px;
  color: var(--heading);
}
.pdp-empty .back {
  color: var(--primary);
  font-weight: 600;
}

@media (max-width: 768px) {
  .pdp-header {
    flex-direction: column;
    gap: 16px;
  }
  .pdp-actions {
    width: 100%;
    flex-wrap: wrap;
  }
  .pdp-name {
    font-size: 24px;
  }
  .pdp-desc-block :deep(.el-descriptions) {
    --el-descriptions-item-bordered-label-min-width: 90px;
  }
  .pdp-table th {
    width: 36%;
  }
}
</style>
