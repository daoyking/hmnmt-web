<template>
  <header class="site-header">
    <div class="container header-inner">
      <router-link to="/" class="logo" @click="mobileOpen = false">
        <BrandLogo variant="header" />
      </router-link>

      <button class="nav-toggle" aria-label="菜单" @click="mobileOpen = !mobileOpen">☰</button>

      <ul class="nav-menu" :class="{ open: mobileOpen }">
        <li
          v-for="item in nav"
          :key="item.labelKey"
          :class="{ 'has-sub': item.sub, active: isActive(item) }"
        >
          <router-link v-if="!item.sub" :to="item.to" class="nav-link" @click="mobileOpen = false">
            {{ t(item.labelKey) }}
          </router-link>
          <template v-else>
            <span class="nav-link" @click="goHashOrRoute(item)">{{ t(item.labelKey) }}</span>
            <ul v-if="item.sub" class="nav-sub">
              <li v-for="s in item.sub" :key="s.label">
                <router-link :to="s.to" @click="mobileOpen = false">
                  {{ tCat(s.label) }}
                </router-link>
              </li>
            </ul>
          </template>
        </li>
      </ul>

      <div class="header-controls">
        <!-- 全局搜索（复刻原站 搜索 Ctrl+K 弹窗） -->
        <GlobalSearch />

        <!-- 语言切换 -->
        <button
          class="ctrl-btn lang-btn"
          :title="locale === 'en' ? 'Switch to 中文' : 'Switch to English'"
          @click="toggleLocale"
        >
          <span :class="{ on: locale === 'en' }">EN</span>
          <span class="sep">/</span>
          <span :class="{ on: locale === 'zh' }">中</span>
        </button>
      </div>
    </div>
  </header>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { t, tCat, locale, toggleLocale } from '../i18n';
import { site } from '../store/site';
import BrandLogo from './BrandLogo.vue';
import GlobalSearch from './GlobalSearch.vue';

const settings = ref(null);
const mobileOpen = ref(false);
const route = useRoute();
const router = useRouter();

const nav = [
  { labelKey: 'home', to: '/' },
  { labelKey: 'about', to: '/about' },
  { labelKey: 'development', to: '/#development' },
  {
    labelKey: 'products',
    to: '/products',
    sub: [
      { label: '功能性树脂', to: '/products/functionalResin' },
      { label: '催化剂与助剂', to: '/products/catalystsAndAdditives' },
      { label: '胺类产品', to: '/products/aminoAcids' },
      { label: '环氧稀释剂', to: '/products/epoxyDiluents' },
      { label: '固化剂', to: '/products/crossLinkingAgents' },
    ],
  },
  { labelKey: 'contact', to: '/contact' },
  { labelKey: 'sample', to: '/sample' },
];

function isActive(item) {
  if (item.sub) return false;
  if (item.to === '/') return route.path === '/';
  return route.path === item.to || route.path.startsWith(item.to + '/');
}

function goHashOrRoute(item) {
  mobileOpen.value = false;
  if (item.to.startsWith('/#')) {
    const hash = item.to.slice(1);
    if (route.path === '/') scrollToHash(hash);
    else router.push('/').then(() => setTimeout(() => scrollToHash(hash), 350));
  } else {
    router.push(item.to);
  }
}

function scrollToHash(hash) {
  const el = document.querySelector(hash);
  if (el) el.scrollIntoView({ behavior: 'smooth' });
}

onMounted(async () => {
  try {
    const r = await fetch('/api/settings');
    if (r.ok) {
      const d = await r.json();
      settings.value = d;
    }
  } catch (e) {
    /* ignore */
  }
  site.load();
});
</script>

<style scoped>
.site-header .nav-link {
  cursor: pointer;
}
@media (max-width: 768px) {
  .nav-menu {
    display: none;
  }
  .nav-menu.open {
    display: flex;
    flex-direction: column;
    position: absolute;
    top: var(--header-h);
    left: 0;
    right: 0;
    background: var(--surface);
    box-shadow: var(--shadow-md);
    padding: 8px 0;
  }
  .nav-menu.open > li > .nav-link,
  .nav-menu.open > li > a {
    height: auto;
    padding: 12px 20px;
  }
  .nav-menu.open .nav-sub {
    position: static;
    opacity: 1;
    visibility: visible;
    transform: none;
    box-shadow: none;
    padding-left: 20px;
  }
}
</style>
