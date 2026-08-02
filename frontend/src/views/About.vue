<template>
  <div v-if="d" class="about-root">
    <!-- Hero -->
    <section class="about-hero">
      <img class="ah-img" :src="heroImg" alt="" @error="onErr" />
      <div class="ah-veil" />
      <div class="ah-text">
        <h1 class="page-title light">
          {{ tAboutTitle }}
        </h1>
        <p class="ah-sub">
          {{ d.about?.intro_text || '高性能化工新材料 · 研发 · 生产 · 销售' }}
        </p>
      </div>
    </section>

    <div class="page">
      <!-- 公司简介 -->
      <section v-if="d.about" class="blk">
        <h2>{{ d.about.intro_title }}</h2>
        <div class="about-lead">
          <div class="lead-text">
            <p class="lead">
              {{ d.about.intro_text }}
            </p>
            <p class="muted">
              {{ d.about.about_text }}
            </p>
          </div>
          <div class="lead-media">
            <img :src="envImg" alt="公司环境" @error="onErr" />
          </div>
        </div>
        <div v-if="advantages.length" class="adv">
          <div v-for="a in advantages" :key="a.title" class="adv-item">
            <div class="adv-ico">
              <el-icon><Medal /></el-icon>
            </div>
            <h4>{{ a.title }}</h4>
            <p>{{ a.desc }}</p>
          </div>
        </div>
      </section>

      <!-- 企业实力画廊 -->
      <section class="blk gallery-blk">
        <h2>企业实力</h2>
        <div class="gallery">
          <div v-for="g in gallery" :key="g.title" class="g-item">
            <img :src="g.img" :alt="g.title" @error="onErr" />
            <div class="g-veil" />
            <div class="g-cap">
              {{ g.title }}
            </div>
          </div>
        </div>
      </section>

      <!-- 愿景与使命 -->
      <section v-if="d.enterprise" class="blk">
        <h2>愿景与使命</h2>
        <div class="vm">
          <div class="vm-card">
            <h4>愿景</h4>
            <p>{{ d.enterprise.vision }}</p>
          </div>
          <div class="vm-card">
            <h4>使命</h4>
            <p>{{ d.enterprise.mission }}</p>
          </div>
        </div>
        <h3 class="mt">核心定位</h3>
        <div class="adv">
          <div v-for="p in positioning" :key="p.title" class="adv-item">
            <div class="adv-ico">
              <el-icon><Compass /></el-icon>
            </div>
            <h4>{{ p.title }}</h4>
            <p>{{ p.desc }}</p>
          </div>
        </div>
      </section>

      <!-- 发展历程 -->
      <section v-if="d.milestones && d.milestones.length" class="blk">
        <h2>发展历程</h2>
        <el-timeline class="tl">
          <el-timeline-item
            v-for="m in d.milestones"
            :key="m.id"
            :timestamp="m.year"
            placement="top"
            type="primary"
          >
            <h4>{{ m.title }}</h4>
            <p class="muted">
              {{ m.description }}
            </p>
          </el-timeline-item>
        </el-timeline>
      </section>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue';
import { Medal, Compass } from '@element-plus/icons-vue';
import { getSiteFull } from '../api';
import { decorImage } from '../utils/placeholder';

const d = ref(null);
const advantages = computed(() => {
  try {
    return JSON.parse(d.value?.about?.advantages_json || '[]');
  } catch (e) {
    return [];
  }
});
const positioning = computed(() => {
  try {
    return JSON.parse(d.value?.enterprise?.positioning_json || '[]');
  } catch (e) {
    return [];
  }
});

const tAboutTitle = computed(() => d.value?.about?.intro_title || '关于我们');
const heroImg = '/assets/banner3-9jIOmYWh.jpeg';
const envImg = '/assets/HMCorporateEnvironment1-CmO4czLo.jpeg';
const gallery = [
  { title: '现代化生产基地', img: '/assets/HMCorporateEnvironment1-CmO4czLo.jpeg' },
  { title: '研发实验室', img: decorImage('about-lab') },
  { title: '品质检测中心', img: decorImage('about-qc') },
];
function onErr(e) {
  e.target.src = decorImage('__fb__');
}

onMounted(async () => {
  d.value = await getSiteFull();
});
</script>

<style scoped>
.about-root {
  padding-bottom: 40px;
}
.page {
  max-width: 1000px;
  margin: 0 auto;
  padding: 40px 20px;
}

.about-hero {
  position: relative;
  height: 280px;
  overflow: hidden;
  display: flex;
  align-items: flex-end;
  background: linear-gradient(135deg, #0b1f3a, #0a2a4a);
}
.ah-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.ah-veil {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(11, 31, 58, 0.35), rgba(11, 31, 58, 0.85));
}
.ah-text {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 1000px;
  margin: 0 auto;
  padding: 0 20px 36px;
}
.ah-sub {
  color: #cfe0f0;
  font-size: 15px;
  margin-top: 10px;
  max-width: 640px;
  line-height: 1.7;
}

.page-title {
  font-size: 30px;
  color: var(--heading);
  border-bottom: 3px solid #4ea8de;
  display: inline-block;
  padding-bottom: 8px;
  margin-bottom: 32px;
}
.page-title.light {
  color: #fff;
  border-color: #4ea8de;
}

.blk {
  margin-bottom: 48px;
}
.blk h2 {
  color: var(--heading);
  font-size: 22px;
  margin-bottom: 16px;
}
.blk h3 {
  color: var(--heading);
  font-size: 18px;
  margin: 24px 0 14px;
}
.lead {
  font-size: 17px;
  color: var(--text);
  margin-bottom: 12px;
}
.muted {
  color: var(--text-2);
  line-height: 1.9;
}

.about-lead {
  display: grid;
  grid-template-columns: 1.3fr 1fr;
  gap: 28px;
  align-items: stretch;
  margin-top: 4px;
}
.lead-media {
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--border);
  min-height: 220px;
}
.lead-media img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.adv {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 16px;
  margin-top: 18px;
}
.adv-item {
  background: var(--surface-2);
  padding: 18px;
  border-radius: 10px;
  border-left: 3px solid #4ea8de;
}
.adv-item h4 {
  color: var(--heading);
  margin-bottom: 6px;
}
.adv-item p {
  color: var(--text-2);
  font-size: 14px;
}
.adv-ico {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 18px;
  background: linear-gradient(135deg, #1e6fff, #06b6d4);
  margin-bottom: 10px;
  box-shadow: 0 8px 18px rgba(30, 111, 255, 0.25);
}

.gallery {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}
.g-item {
  position: relative;
  height: 180px;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--border);
}
.g-item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.4s;
}
.g-item:hover img {
  transform: scale(1.06);
}
.g-veil {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent 40%, rgba(11, 31, 58, 0.8));
}
.g-cap {
  position: absolute;
  left: 14px;
  bottom: 12px;
  color: #fff;
  font-weight: 700;
  font-size: 15px;
}

.vm {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  margin-top: 14px;
}
.vm-card {
  background: #0d3b66;
  color: #cfe0f0;
  padding: 22px;
  border-radius: 8px;
}
.vm-card h4 {
  color: #fff;
  margin-bottom: 10px;
}
.tl {
  margin-top: 16px;
}
.mt {
  margin-top: 32px;
}

@media (max-width: 760px) {
  .about-lead {
    grid-template-columns: 1fr;
  }
  .gallery {
    grid-template-columns: 1fr;
  }
  .vm {
    grid-template-columns: 1fr;
  }
  .about-hero {
    height: 220px;
  }
}
</style>
