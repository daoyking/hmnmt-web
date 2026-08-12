<template>
  <div class="brand-logo" :class="`variant-${variant}`" role="img" :aria-label="ariaLabel">
    <!--
      图标与文字已合成在 PNG 中：浅色底用 logo-light，深色底用 logo-dark。
      使用浏览器原生响应：img 父容器根据 data-theme 自动切换两套图片。
      admin 变体固定使用深色图标（适配后台深色侧边栏）。
    -->
    <template v-if="variant === 'admin'">
      <img class="brand-mark" src="/logo/logo-icon-light.svg" alt="" width="120" height="120" />
    </template>
    <template v-else>
      <img
        class="brand-lockup"
        :src="isDark ? '/logo/logo-dark.svg' : '/logo/logo-light.svg'"
        alt=""
        width="540"
        height="88"
      />
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { isDark } from '../store/theme';

defineProps({
  variant: { type: String, default: 'header' }, // header | footer | admin
});

const ariaLabel = computed(
  () => '湖北鸿萌新材料科技有限公司 · Hubei Harmony New Material Technology Co., Ltd.',
);
</script>

<style scoped>
.brand-logo {
  display: inline-flex;
  align-items: center;
  text-decoration: none;
  transition: opacity 0.2s ease;
}
.brand-logo:hover {
  opacity: 0.88;
}

/* header 默认高度 40px */
.brand-logo.variant-header .brand-lockup,
.brand-logo.variant-header .brand-mark {
  height: var(--brand-header-h, 40px);
  width: auto;
  flex-shrink: 0;
}

/* footer 默认高度 48px */
.brand-logo.variant-footer .brand-lockup,
.brand-logo.variant-footer .brand-mark {
  height: var(--brand-footer-h, 48px);
  width: auto;
  flex-shrink: 0;
}

/* admin 固定 34px 图标 */
.brand-logo.variant-admin .brand-mark {
  height: 34px;
  width: auto;
  flex-shrink: 0;
}

@media (max-width: 768px) {
  .brand-logo.variant-header .brand-lockup,
  .brand-logo.variant-header .brand-mark {
    height: 34px;
  }
}

@media (max-width: 480px) {
  .brand-logo.variant-header .brand-lockup,
  .brand-logo.variant-header .brand-mark {
    height: 30px;
  }
}
</style>
