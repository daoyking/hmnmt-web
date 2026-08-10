<template>
  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div class="footer-col">
          <BrandLogo variant="footer" class="footer-logo" />
          <p class="company-desc">
            {{ t('footerDesc') }}
          </p>
          <div class="social">
            <a href="javascript:void(0)" title="微信" aria-label="微信">
              <svg viewBox="0 0 1024 1024" width="20" height="20" fill="currentColor">
                <path
                  d="M664 378c-9-1-18-1-27-1-128 0-232 92-232 206 0 58 27 110 71 147l-18 67 70-37c23 9 48 14 74 14 9 0 18 0 27-1-4-13-6-26-6-40 0-104 100-188 224-188 17 0 33 2 49 5C793 477 720 378 664 378zM540 473c-15 0-27-12-27-27s12-27 27-27 27 12 27 27-12 27-27 27zm137 0c-15 0-27-12-27-27s12-27 27-27 27 12 27 27-12 27-27 27zM352 227C352 110 453 16 574 16s222 94 222 211-101 211-222 211c-18 0-35-2-51-6l-61 32 16-58c-40-32-67-76-67-125zm94 100c-13 0-23-10-23-23s10-23 23-23 23 10 23 23-10 23-23 23zm133 0c-13 0-23-10-23-23s10-23 23-23 23 10 23 23-10 23-23 23z"
                />
              </svg>
            </a>
            <a href="javascript:void(0)" title="微博" aria-label="微博">
              <svg viewBox="0 0 1024 1024" width="20" height="20" fill="currentColor">
                <path
                  d="M457 559c-128 7-235 75-235 167 0 92 107 156 235 149 139-8 235-83 235-167 0-79-85-148-235-149zm-46 219c-44 4-82-20-86-55-4-35 28-68 72-72 44-4 82 20 86 55 4 35-28 68-72 72zm92-99c-12-3-19-15-16-27 3-12 16-19 27-16 12 3 19 15 16 27-3 12-15 19-27 16zm214-247c-6-1-11-6-10-12 6-32-7-64-36-83-29-19-67-21-97-5-6 3-13 0-16-6-3-6 0-13 6-16 44-22 98-18 138 11 39 28 57 73 49 117-1 6-7 10-13 10h-11zm108-54c-8-1-15-8-13-16 14-55-7-111-55-144-48-33-111-35-161-5-7 4-16 0-20-7-4-7-1-16 7-20 64-37 145-33 203 11 58 44 85 116 71 186-1 6-7 11-14 11h-5z"
                />
              </svg>
            </a>
          </div>
        </div>

        <div v-for="g in groupList" :key="g.name" class="footer-col">
          <h4>{{ tGroup(g.name) }}</h4>
          <a v-for="l in g.links" :key="l.title" :href="l.link">{{
            pick(l, 'title', 'title_en')
          }}</a>
        </div>
      </div>
    </div>

    <div class="footer-bottom">
      <div class="container">
        {{
          settings?.copyright ||
          '© ' + new Date().getFullYear() + ' 湖北鸿萌新材料科技有限公司 版权所有'
        }}
        <span v-if="settings?.icp"> · {{ settings.icp }}</span>
      </div>
    </div>
  </footer>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { t, pick, tGroup } from '../i18n';
import { HIDDEN_CATEGORIES } from '../store/site';
import BrandLogo from './BrandLogo.vue';

const settings = ref(null);
const footerLinks = ref([]);

// footer_links 表按原站页脚「产品分类」列忠实存了 7 个分类；其中化工中间体 / 化工试剂
// 在源数据中无产品，与产品列表一致地在展示层隐藏（数据层不删，见 store/site.js 的
// HIDDEN_CATEGORIES 与 visibleProducts()）。
const groupList = computed(() => {
  const map = {};
  for (const l of footerLinks.value) {
    if (HIDDEN_CATEGORIES.includes(l.title)) continue;
    if (!map[l.group_name]) map[l.group_name] = [];
    map[l.group_name].push(l);
  }
  return Object.entries(map).map(([name, links]) => ({ name, links }));
});

onMounted(async () => {
  try {
    const [s, f] = await Promise.all([fetch('/api/settings'), fetch('/api/footer_links')]);
    if (s.ok) {
      const d = await s.json();
      settings.value = d;
    }
    if (f.ok) footerLinks.value = await f.json();
  } catch (e) {
    /* ignore */
  }
});
</script>
