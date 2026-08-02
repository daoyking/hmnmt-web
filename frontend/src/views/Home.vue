<template>
  <div class="home">
    <!-- ===== Banner 轮播（工业科技风 Hero） ===== -->
    <section v-if="data.banners.length" class="home-banner">
      <div
        v-for="(b, i) in data.banners"
        :key="b.id"
        class="slide"
        :class="{ active: i === cur }"
        :style="{ backgroundImage: `url(${b.image})` }"
      >
        <div class="banner-veil" />
        <div class="banner-content">
          <span class="hero-badge">{{ t('heroBadge') }}</span>
          <h2>{{ pick(b, 'title', 'title_en') }}</h2>
          <p v-if="pick(b, 'subtitle', 'subtitle_en')">
            {{ pick(b, 'subtitle', 'subtitle_en') }}
          </p>
          <div class="hero-cta">
            <router-link v-if="b.link" :to="b.link" class="btn-glow">
              {{ t('learnMore') }}
            </router-link>
            <router-link v-else to="/products" class="btn-glow">
              {{ t('learnMore') }}
            </router-link>
            <router-link to="/sample" class="btn-glow ghost">
              {{ t('requestSample') }}
            </router-link>
          </div>
        </div>
      </div>
      <!-- 数据指标条 -->
      <div class="hero-stats glass">
        <div class="hs-item">
          <span class="hs-num">{{ stats.products }}+</span
          ><span class="hs-label">{{ t('statProducts') }}</span>
        </div>
        <div class="hs-item">
          <span class="hs-num">{{ stats.categories }}</span
          ><span class="hs-label">{{ t('statCategories') }}</span>
        </div>
        <div class="hs-item">
          <span class="hs-num">{{ stats.years }}</span
          ><span class="hs-label">{{ t('statYears') }}</span>
        </div>
        <div class="hs-item">
          <span class="hs-num">ISO</span><span class="hs-label">{{ t('statCert') }}</span>
        </div>
      </div>
      <button class="arrow prev" aria-label="上一张" @click="prev">‹</button>
      <button class="arrow next" aria-label="下一张" @click="next">›</button>
      <div class="dots">
        <button
          v-for="(b, i) in data.banners"
          :key="'d' + b.id"
          :class="{ active: i === cur }"
          :aria-label="'第' + (i + 1) + '张'"
          @click="go(i)"
        />
      </div>
    </section>

    <!-- ===== 公司简介 ===== -->
    <section id="about" class="section">
      <div class="container">
        <div class="section-title">
          <h2>{{ pick(data.about, 'intro_title', 'intro_title_en') || t('about') }}</h2>
          <p v-if="pick(data.about, 'intro_text', 'intro_text_en')">
            {{ pick(data.about, 'intro_text', 'intro_text_en') }}
          </p>
        </div>
        <div class="about-content">
          <div class="about-text">
            <h3>{{ t('aboutHeading') }}</h3>
            <p>{{ pick(data.about, 'about_text', 'about_text_en') }}</p>
          </div>
          <div class="about-image">
            <img :src="aboutImg" alt="公司环境" @error="onImgErr" />
          </div>
        </div>

        <div v-if="advantages.length" class="advantages">
          <div v-for="(a, i) in advantages" :key="i" class="advantage-item">
            <div class="advantage-icon">
              <img
                :src="
                  i % 2 === 0 ? '/assets/Trophy-Dm37YZlG.png' : '/assets/TrophyBase-j5ygAfqf.png'
                "
                alt=""
              />
            </div>
            <h4>{{ a.title }}</h4>
            <p>{{ a.desc }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- ===== 产品中心（按大类展示） ===== -->
    <section id="products" class="section alt">
      <div class="container">
        <div class="section-title">
          <h2>{{ t('products') }}</h2>
          <p>{{ t('productsSub') }}</p>
        </div>
        <div class="cat-showcase">
          <router-link
            v-for="c in categoryShowcase"
            :key="c.id"
            class="cat-show-card"
            :to="`/products/${categorySlug(c.name)}`"
          >
            <div class="csc-media">
              <img :src="c.product" :alt="c.name" @error="onImgErr" />
            </div>
            <div class="csc-body">
              <span class="csc-count">{{ c.count }} {{ t('models') }}</span>
              <h3 class="csc-name">
                {{ c.name }}
              </h3>
              <p class="csc-en">
                {{ c.nameEn }}
              </p>
              <p v-if="c.product" class="csc-rep">
                {{ pick(c.product, 'name', 'name_en') }}
              </p>
              <span class="csc-link">{{ t('viewAll') }} →</span>
            </div>
          </router-link>
        </div>
      </div>
    </section>

    <!-- ===== 企业发展 ===== -->
    <section id="development" class="section">
      <div class="container">
        <div class="section-title">
          <h2>{{ t('development') }}</h2>
          <p>{{ t('devSub') }}</p>
        </div>
        <div class="dev-grid">
          <div class="dev-block">
            <h3>{{ t('visionMission') }}</h3>
            <p v-if="data.enterprise?.vision">
              <strong>{{ t('visionLabel') }}</strong
              >{{ pick(data.enterprise, 'vision', 'vision_en') }}
            </p>
            <p v-if="data.enterprise?.mission">
              <strong>{{ t('missionLabel') }}</strong
              >{{ pick(data.enterprise, 'mission', 'mission_en') }}
            </p>
          </div>
          <div class="dev-block">
            <h3>{{ t('corePositioning') }}</h3>
            <p v-for="(p, i) in positioning" :key="i">
              <strong>{{ p.title }}：</strong>{{ p.desc }}
            </p>
          </div>
        </div>

        <div v-if="positioning.length" class="dev-positioning">
          <div v-for="(p, i) in positioning" :key="i" class="pos-item">
            <h4>{{ p.title }}</h4>
            <p>{{ p.desc }}</p>
          </div>
        </div>

        <div v-if="data.milestones.length" class="timeline">
          <div v-for="m in data.milestones" :key="m.id" class="timeline-item">
            <div class="year">
              {{ m.year }}
            </div>
            <div class="t-title">
              {{ pick(m, 'title', 'title_en') }}
            </div>
            <div class="t-desc">
              {{ pick(m, 'description', 'description_en') }}
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ===== 新闻动态 ===== -->
    <section id="news" class="section alt">
      <div class="container">
        <div class="section-title">
          <h2>{{ t('news') }}</h2>
          <p>{{ t('newsSub') }}</p>
        </div>
        <div class="news-grid">
          <div v-for="n in data.news" :key="n.id" class="news-card">
            <div class="n-img">
              <img :src="newsCover(n)" :alt="pick(n, 'title', 'title_en')" @error="onImgErr" />
            </div>
            <div class="n-body">
              <div class="n-meta">
                <span v-if="n.category" class="cat">{{ n.category }}</span>
                <span v-if="n.date">{{ n.date }}</span>
              </div>
              <h3>{{ pick(n, 'title', 'title_en') }}</h3>
              <p>{{ pick(n, 'content', 'content_en') }}</p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ===== 联系我们 ===== -->
    <section id="contact" class="section">
      <div class="container">
        <div class="section-title">
          <h2>{{ t('contact') }}</h2>
          <p>{{ t('contactSub') }}</p>
        </div>
        <div class="contact-layout">
          <div class="contact-left">
            <div v-if="data.contact?.address" class="info-item">
              <div class="info-icon">📍</div>
              <div class="info-content">
                <h4>{{ t('addressLabel') }}</h4>
                <p>{{ data.contact.address }}</p>
              </div>
            </div>
            <div v-if="data.contact?.phone" class="info-item">
              <div class="info-icon">📞</div>
              <div class="info-content">
                <h4>{{ t('phoneLabel') }}</h4>
                <p>{{ data.contact.phone }}</p>
              </div>
            </div>
            <div v-if="data.contact?.email" class="info-item">
              <div class="info-icon">✉️</div>
              <div class="info-content">
                <h4>{{ t('emailLabel') }}</h4>
                <p>{{ data.contact.email }}</p>
              </div>
            </div>
            <div v-if="data.contact?.wechat" class="info-item">
              <div class="info-icon">💬</div>
              <div class="info-content">
                <h4>{{ t('wechatLabel') }}</h4>
                <p>{{ data.contact.wechat }}</p>
              </div>
            </div>
          </div>

          <div class="contact-form">
            <h3>{{ t('contact') }}</h3>
            <div class="form-row">
              <div class="field">
                <label>{{ t('formName') }}</label>
                <input v-model="form.name" :placeholder="t('formName')" />
              </div>
              <div class="field">
                <label>{{ t('formPhone') }}</label>
                <input v-model="form.phone" :placeholder="t('formPhone')" />
              </div>
            </div>
            <div class="field">
              <label>{{ t('formEmail') }}</label>
              <input v-model="form.email" :placeholder="t('formEmail')" />
            </div>
            <div class="field">
              <label>{{ t('formContent') }}</label>
              <textarea v-model="form.content" :placeholder="t('formContent')" />
            </div>
            <button class="submit-btn" @click="submit">
              {{ t('submitBtn') }}
            </button>
            <div v-if="tip" class="form-tip" :class="tip.ok ? 'ok' : 'err'">
              {{ tip.message }}
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import { t, pick, locale } from '../i18n';
import { site, visibleProducts } from '../store/site';
import { buildProductTree, collectProducts, categorySlug } from '../data/productTree';
import { productImage, decorImage } from '../utils/placeholder';

const aboutImg = '/assets/HMCorporateEnvironment1-CmO4czLo.jpeg';
function newsCover(n) {
  return n.cover || decorImage('news-' + (n.id || 'x'));
}

const route = useRoute();
const data = site.state;

const stats = computed(() => {
  const ps = visibleProducts();
  return {
    products: ps.length,
    categories: new Set(ps.map((p) => p.category).filter(Boolean)).size,
    years: 12,
  };
});

// 首页产品区：每个大类展示一张代表产品卡片
const categoryShowcase = computed(() => {
  const roots = buildProductTree(visibleProducts());
  return roots.map((root) => {
    const products = collectProducts(root);
    const rep = products[0] || null;
    const isEn = locale.value === 'en';
    return {
      id: root.id,
      name: root.label,
      nameEn: root.labelEn || root.label,
      desc: isEn ? root.descriptionEn || '' : root.description || '',
      count: products.length,
      product: rep ? productImage(rep) : decorImage('cat-' + root.id),
    };
  });
});

const cur = ref(0);
let timer = null;
function startAuto() {
  stopAuto();
  if (data.banners.length > 1) timer = setInterval(() => next(), 5000);
}
function stopAuto() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
function next() {
  cur.value = (cur.value + 1) % data.banners.length;
}
function prev() {
  cur.value = (cur.value - 1 + data.banners.length) % data.banners.length;
}
function go(i) {
  cur.value = i;
}

const advantages = computed(() => {
  const src = locale.value === 'en' ? data.about?.advantages_en_json : data.about?.advantages_json;
  try {
    return JSON.parse(src || '[]');
  } catch {
    return [];
  }
});
const positioning = computed(() => {
  const src =
    locale.value === 'en'
      ? data.enterprise?.positioning_en_json
      : data.enterprise?.positioning_json;
  try {
    return JSON.parse(src || '[]');
  } catch {
    return [];
  }
});

function onImgErr(e) {
  e.target.src = decorImage('__fb__');
}

const form = reactive({ name: '', phone: '', email: '', content: '' });
const tip = ref(null);
async function submit() {
  tip.value = null;
  if (!form.name || !form.content) {
    tip.value = { ok: false, message: t('formErr') };
    return;
  }
  try {
    const r = await fetch('/api/contact/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form }),
    });
    const d = await r.json();
    if (r.ok) {
      tip.value = { ok: true, message: d.message || t('formOk') };
      form.name = form.phone = form.email = form.content = '';
    } else {
      tip.value = { ok: false, message: d.error || t('formErr') };
    }
  } catch (e) {
    tip.value = { ok: false, message: t('formNetErr') };
  }
}

function scrollToHash(hash) {
  const el = document.querySelector(hash);
  if (el) el.scrollIntoView({ behavior: 'smooth' });
}

onMounted(async () => {
  try {
    await site.load();
    startAuto();
    if (window.location.hash) setTimeout(() => scrollToHash(window.location.hash), 400);
  } catch (e) {
    console.error('加载站点数据失败', e);
  }
});
watch(
  () => route.fullPath,
  () => {
    if (route.hash) setTimeout(() => scrollToHash(route.hash), 400);
  },
);
onUnmounted(stopAuto);
</script>
