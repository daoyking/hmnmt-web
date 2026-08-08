<template>
  <header class="nav">
    <div class="inner">
      <div class="brand">
        <img v-if="site.logo" :src="site.logo" class="logo" alt="logo" />
        <span class="name">{{ site.site_name || '鸿萌新材料' }}</span>
      </div>
      <nav class="menu">
        <router-link to="/"> 首页 </router-link>
        <router-link to="/about"> 关于我们 </router-link>
        <router-link to="/products"> 产品中心 </router-link>
        <router-link to="/sample"> 申请样品 </router-link>
        <router-link to="/contact"> 联系我们 </router-link>
      </nav>
    </div>
  </header>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { getSiteFull } from '../api';

const site = ref({});
onMounted(async () => {
  const d = await getSiteFull();
  site.value = d.settings || {};
});
</script>

<style scoped>
.nav {
  background: #0d3b66;
  position: sticky;
  top: 0;
  z-index: 100;
}
.inner {
  max-width: var(--container, 100%);
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  height: 64px;
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #fff;
}
.logo {
  width: 36px;
  height: 36px;
  border-radius: 6px;
  background: #fff;
}
.name {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 1px;
}
.menu {
  display: flex;
  gap: 28px;
}
.menu a {
  color: #cfe0f0;
  text-decoration: none;
  font-size: 15px;
  padding: 6px 0;
  transition: color 0.2s;
}
.menu a:hover,
.menu a.router-link-active {
  color: #fff;
  border-bottom: 2px solid #4ea8de;
}
</style>
