<template>
  <div class="brand-logo" role="img" :aria-label="ariaLabel">
    <!-- 图标与文字已合成在 PNG 中：浅色模式用 logo-icon-light，深色模式用 logo-icon-dark -->
    <img class="brand-mark" :src="logoSrc" alt="" width="100" height="100" />
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { theme } from '../store/theme';

// theme.isDark 为 ref，需经 computed 后在模板中自动解包
const isDark = computed(() => theme.isDark.value);

// admin 部署在后端 /admin 子路径下，Vite base 为 /admin/
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
// 矢量 SVG：任意像素密度下都清晰
const logoSrc = computed(() => {
  return `${base}/logo/${isDark.value ? 'logo-icon-dark.svg' : 'logo-icon-light.svg'}`;
});

const ariaLabel = '湖北鸿萌新材料科技有限公司 · Hubei Harmony New Material Technology Co., Ltd.';
</script>

<style scoped>
.brand-logo {
  display: inline-flex;
  align-items: center;
  text-decoration: none;
  transition: opacity 0.2s ease;
}
.brand-logo:hover {
  opacity: 0.92;
}
.brand-mark {
  width: var(--mark-size, 34px);
  height: auto;
  flex-shrink: 0;
}
</style>
