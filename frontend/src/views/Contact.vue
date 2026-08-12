<!--
  联系我们（/contact）

  【原站核对结论】原站 hmnmt.com 是单页站，"联系我们" 不是独立路由，而是首页的
  <section class="contact-section" id="contactUs">（见 site/rendered_dom.html）。其结构为：
    .section-title  h2「联系我们」+ p「欢迎与我们联系，获取更多产品信息和技术支持」
    .contact-layout
      .contact-left   4 条 .info-item（.info-icon + .info-content > h4 + p）：
                      公司地址 / 联系电话 / 电子邮箱 / 上班时间
      .contact-right  留言表单
  原站该区块【没有】公司环境图，故本页移除 infoImg。

  本页与首页 #contact 共用 components/ContactSection.vue，两处结构 / 图标 / 文案完全一致，
  差异只有一处：本页额外渲染地图（showMap），首页不渲染，避免同站两处重复出现地图。
  hero 区为新站独有的页面头（原站无对应物），高度对齐同级内容页 About.vue 的 280px。
-->
<template>
  <div class="contact-root">
    <section class="contact-hero">
      <img class="ch-img" :src="heroImg" alt="" @error="onErr" />
      <div class="ch-veil" />
      <div class="ch-text">
        <h1 class="page-title light">{{ t('contact') }}</h1>
        <p class="ch-sub">{{ t('contactSub') }}</p>
      </div>
    </section>

    <div class="page">
      <ContactSection source="contact" :show-map="true" :map-embed="mapEmbed" />
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue';
import { t } from '../i18n';
import { site } from '../store/site';
import ContactSection from '../components/ContactSection.vue';
import { decorImage } from '../utils/placeholder';

const heroImg = '/assets/banner5-DDRc-Ztg.png';

// 与首页共用 store/site 的单次加载缓存：直接进 /contact（未经首页）时也能拿到 contact 段。
const data = site.state;
const mapEmbed = computed(() => data.contact?.map_embed || '');

function onErr(e) {
  e.target.src = decorImage('__fb__');
}

onMounted(() => {
  site.load().catch((e) => console.error('加载站点数据失败', e));
});
</script>

<style scoped>
.contact-root {
  padding-bottom: 48px;
}

/* hero：新站独有的页面头，高度与 About.vue 的 .about-hero 对齐（280px / 移动端 220px） */
.contact-hero {
  position: relative;
  height: 280px;
  overflow: hidden;
  display: flex;
  align-items: flex-end;
  background: linear-gradient(135deg, #0b1f3a, #0a2a4a);
}
.ch-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.ch-veil {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(11, 31, 58, 0.35), rgba(11, 31, 58, 0.85));
}
.ch-text {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 1000px;
  margin: 0 auto;
  padding: 0 20px 36px;
}
.ch-sub {
  color: #cfe0f0;
  font-size: 15px;
  margin: 10px 0 0;
  max-width: 640px;
  line-height: 1.7;
}

.page-title {
  font-size: 30px;
  color: var(--heading);
  border-bottom: 3px solid #4ea8de;
  display: inline-block;
  padding-bottom: 8px;
  margin: 0;
}
.page-title.light {
  color: #fff;
  border-color: #4ea8de;
}

.page {
  max-width: 1000px;
  margin: 0 auto;
  padding: 40px 20px;
}

@media (max-width: 980px) {
  .contact-hero {
    height: 220px;
  }
}
</style>
