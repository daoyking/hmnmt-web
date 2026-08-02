<template>
  <div class="product-card" role="link" tabindex="0" @click="goDetail" @keydown.enter="goDetail">
    <div class="product-image">
      <img :src="cardImage" :alt="pick(product, 'name', 'name_en')" @error="onImgErr" />
    </div>
    <div class="product-info">
      <h3>{{ pick(product, 'name', 'name_en') }}</h3>
      <p v-if="altName" class="card-name-en">
        {{ altName }}
      </p>
      <p class="description">
        {{ pick(product, 'description', 'description_en') || noDesc }}
      </p>
      <div v-if="tags.length" class="product-tags">
        <el-tag v-for="tg in tags" :key="tg" size="small" type="info">
          {{ tg }}
        </el-tag>
      </div>
      <div class="product-actions">
        <el-button type="primary" text size="small" @click.stop="goDetail">
          {{ viewLabel }}
        </el-button>
        <el-button text size="small" @click.stop="goSample">
          {{ sampleLabel }}
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { t, pick, locale } from '../i18n';
import { productImage } from '../utils/placeholder';
import { categorySlug } from '../data/productTree';

const props = defineProps({
  product: { type: Object, required: true },
});
const router = useRouter();

const noDesc = computed(() => t('noDescription'));
const viewLabel = computed(() => t('viewDetails'));
const sampleLabel = computed(() => t('requestSample'));

const tags = computed(() => {
  try {
    return JSON.parse(props.product.tags_json || '[]');
  } catch {
    return [];
  }
});

// 另一种语言的品名（主名随 locale 切换，副名展示另一语言，实现中英双显）
const altName = computed(() => {
  const p = props.product;
  const main = pick(p, 'name', 'name_en');
  const other = locale.value === 'en' ? p.name : p.name_en;
  return other && other !== main ? other : '';
});

function goDetail() {
  const slug = categorySlug(props.product.category_zh || props.product.category || '');
  router.push(`/products/${slug}/${props.product.id}`);
}
function goSample() {
  router.push('/sample');
}
const cardImage = computed(() => productImage(props.product));
function onImgErr(e) {
  e.target.src = productImage(props.product);
}
</script>

<style scoped>
.product-card {
  background: var(--surface);
  border-radius: var(--radius);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-sm);
  overflow: hidden;
  cursor: pointer;
  transition:
    transform 0.25s,
    box-shadow 0.25s,
    border-color 0.25s;
  display: flex;
  flex-direction: column;
}
.product-card:hover {
  transform: translateY(-6px);
  box-shadow:
    0 18px 40px rgba(30, 111, 255, 0.22),
    var(--glow-teal);
  border-color: rgba(30, 111, 255, 0.4);
}

.product-image {
  width: 100%;
  aspect-ratio: 4 / 3;
  background: var(--bg-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.product-image img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.3s;
}
.product-card:hover .product-image img {
  transform: scale(1.04);
}
.image-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: var(--text-light);
  font-size: 48px;
}

.product-info {
  padding: 18px;
  display: flex;
  flex-direction: column;
  flex: 1;
}
.product-info h3 {
  font-size: 16px;
  color: var(--heading);
  font-weight: 700;
  margin-bottom: 10px;
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.card-name-en {
  font-size: 12px;
  color: var(--text-light);
  font-style: italic;
  margin: -4px 0 12px;
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.product-info .description {
  font-size: 13px;
  color: var(--text-2);
  line-height: 1.7;
  margin-bottom: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  flex: 1;
}
.product-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
.product-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
  margin-top: auto;
}
</style>
