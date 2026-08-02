<template>
  <div class="page products-page">
    <div class="container">
      <ProductCenter
        v-if="catName"
        :id="route.params.id || ''"
        :products="catProducts"
        :slug="slug"
        :cat="catName"
        :node="route.query.node || ''"
      />
      <div v-else class="pc-notfound">
        <h1>{{ t('pageTitleProducts') }}</h1>
        <p>{{ t('noProductsInNode') }}</p>
        <router-link to="/products" class="back">
          {{ t('backToProducts') }}
        </router-link>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { visibleProducts } from '../store/site';
import { SLUG_TO_CATEGORY } from '../data/productTree';
import { t } from '../i18n';
import ProductCenter from './ProductCenter.vue';

const route = useRoute();
const slug = computed(() => route.params.slug || '');
const catName = computed(() => SLUG_TO_CATEGORY[slug.value] || '');
const catProducts = computed(() => {
  const all = visibleProducts();
  if (!catName.value) return all;
  return all.filter((p) => (p.category_zh || p.category) === catName.value);
});
</script>

<style scoped>
.products-page {
  padding: 56px 0 80px;
  background: var(--bg);
  min-height: 60vh;
}
@media (max-width: 768px) {
  .products-page {
    padding: 36px 0 60px;
  }
}
.pc-notfound {
  text-align: center;
  padding: 80px 0;
  color: var(--text-2);
}
.pc-notfound h1 {
  font-size: 24px;
  margin-bottom: 16px;
  color: var(--heading);
}
.pc-notfound .back {
  color: var(--primary);
  font-weight: 600;
}
</style>
