<!--
  联系我们（/contact）

  【原站核对结论】原站 hmnmt.com 是单页站，"联系我们" 不是独立路由，而是首页的
  <section class="contact-section" id="contactUs">（见 site/rendered_dom.html）。其结构为：
    .section-title  h2「联系我们」+ p「欢迎与我们联系，获取更多产品信息和技术支持」
    .contact-layout
    .contact-left   4 条 .info-item（.info-icon + .info-content > h4 + p）：
                    公司地址 / 联系电话 / 电子邮箱 / 微信号
                    （原站第 4 项为「上班时间」；本站 contact 表含 wechat 字段、无 working_hours）
      .contact-right  留言表单：姓名* / 电话* / 邮箱* / 公司 / 留言* + [提交][重置]
  原站该区块【没有】公司环境图，故本页移除 infoImg。

  本页因此复用与首页同一套 .contact-layout / .contact-left / .contact-form / .field
  样式（frontend/src/styles/home.css，全局引入），与首页联系区块保持像素级一致，
  不再使用 el-card / el-form 包装。hero 区为新站独有的页面头（原站无对应物），
  高度对齐同级内容页 About.vue 的 280px。
-->
<template>
  <div v-if="d && d.contact" class="contact-root">
    <section class="contact-hero">
      <img class="ch-img" :src="heroImg" alt="" @error="onErr" />
      <div class="ch-veil" />
      <div class="ch-text">
        <h1 class="page-title light">{{ t('contact') }}</h1>
        <p class="ch-sub">{{ t('contactSub') }}</p>
      </div>
    </section>

    <div class="page">
      <div class="contact-layout">
        <div class="contact-left">
          <div v-if="d.contact.address" class="info-item">
            <div class="info-icon">
              <el-icon><Location /></el-icon>
            </div>
            <div class="info-content">
              <h4>{{ t('addressLabel') }}</h4>
              <p>{{ d.contact.address }}</p>
            </div>
          </div>
          <div v-if="d.contact.phone" class="info-item">
            <div class="info-icon">
              <el-icon><Phone /></el-icon>
            </div>
            <div class="info-content">
              <h4>{{ t('phoneLabel') }}</h4>
              <p>{{ d.contact.phone }}</p>
            </div>
          </div>
          <div v-if="d.contact.email" class="info-item">
            <div class="info-icon">
              <el-icon><Message /></el-icon>
            </div>
            <div class="info-content">
              <h4>{{ t('emailLabel') }}</h4>
              <p>{{ d.contact.email }}</p>
            </div>
          </div>
          <div v-if="d.contact.wechat" class="info-item">
            <div class="info-icon">
              <el-icon><ChatDotRound /></el-icon>
            </div>
            <div class="info-content">
              <h4>{{ t('wechatLabel') }}</h4>
              <p>{{ d.contact.wechat }}</p>
            </div>
          </div>
          <!-- eslint-disable vue/no-v-html -- 内容已经 sanitizeEmbedHtml() 标签/属性双白名单净化，见 utils/sanitize.js -->
          <div v-if="safeMapEmbed" class="map" v-html="safeMapEmbed" />
          <!-- eslint-enable vue/no-v-html -->
        </div>

        <div class="contact-form">
          <h3>{{ t('contact') }}</h3>
          <div class="form-row">
            <div class="field">
              <label for="cf-name">{{ t('formName') }}</label>
              <input id="cf-name" v-model="f.name" :placeholder="t('formName')" />
            </div>
            <div class="field">
              <label for="cf-phone">{{ t('formPhone') }}</label>
              <input id="cf-phone" v-model="f.phone" :placeholder="t('formPhone')" />
            </div>
          </div>
          <div class="field">
            <label for="cf-email">{{ t('formEmail') }}</label>
            <input id="cf-email" v-model="f.email" :placeholder="t('formEmail')" />
          </div>
          <div class="field">
            <label for="cf-content">{{ t('formContent') }}</label>
            <textarea id="cf-content" v-model="f.content" :placeholder="t('formContent')" />
          </div>
          <button class="submit-btn" :disabled="loading" @click="submit">
            {{ t('submitBtn') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { getSiteFull, postMessage } from '../api';
import { ElMessage } from 'element-plus';
import { t } from '../i18n';
import { decorImage } from '../utils/placeholder';
import { sanitizeEmbedHtml } from '../utils/sanitize';

const d = ref(null);
const f = reactive({ name: '', phone: '', email: '', content: '' });
const loading = ref(false);
const heroImg = '/assets/banner5-DDRc-Ztg.png';

function onErr(e) {
  e.target.src = decorImage('__fb__');
}

// 地图嵌入代码由后台管理员填写，按不可信输入处理后再渲染
const safeMapEmbed = computed(() =>
  sanitizeEmbedHtml(d.value && d.value.contact && d.value.contact.map_embed),
);

onMounted(async () => {
  d.value = await getSiteFull();
});

async function submit() {
  if (!f.name || !f.content) return ElMessage.warning(t('formErr'));
  loading.value = true;
  try {
    await postMessage({
      source: 'contact',
      name: f.name,
      phone: f.phone,
      email: f.email,
      content: f.content,
    });
    ElMessage.success(t('formOk'));
    f.name = f.phone = f.email = f.content = '';
  } catch (e) {
    ElMessage.error(
      (e && e.response && e.response.data && e.response.data.error) || t('formNetErr'),
    );
  } finally {
    loading.value = false;
  }
}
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

/* .contact-layout / .contact-left / .contact-form / .field / .submit-btn
   全部来自 styles/home.css（main.js 全局引入），与首页联系区块共用同一套样式。 */
.map {
  margin-top: 20px;
}
.submit-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

@media (max-width: 980px) {
  .contact-hero {
    height: 220px;
  }
}
</style>
