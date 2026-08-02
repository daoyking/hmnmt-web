<template>
  <div v-if="d && d.contact" class="contact-root">
    <section class="contact-hero">
      <img class="ch-img" :src="heroImg" alt="" @error="onErr" />
      <div class="ch-veil" />
      <div class="ch-text">
        <h1 class="page-title light">联系我们</h1>
      </div>
    </section>

    <div class="page contact-wrap">
      <el-card class="info">
        <div class="info-media">
          <img :src="infoImg" alt="公司环境" @error="onErr" />
        </div>
        <h3>联系方式</h3>
        <p>
          <el-icon><Location /></el-icon> {{ d.contact.address }}
        </p>
        <p v-if="d.contact.phone">
          <el-icon><Phone /></el-icon> {{ d.contact.phone }}
        </p>
        <p v-if="d.contact.email">
          <el-icon><Message /></el-icon> {{ d.contact.email }}
        </p>
        <p v-if="d.contact.wechat">
          <el-icon><ChatDotRound /></el-icon> 微信：{{ d.contact.wechat }}
        </p>
        <!-- eslint-disable vue/no-v-html -- 内容已经 sanitizeEmbedHtml() 标签/属性双白名单净化，见 utils/sanitize.js -->
        <div v-if="safeMapEmbed" class="map" v-html="safeMapEmbed" />
        <!-- eslint-enable vue/no-v-html -->
      </el-card>
      <el-card class="form">
        <h3>在线留言</h3>
        <el-form :model="f" label-width="80px">
          <el-form-item label="姓名">
            <el-input v-model="f.name" />
          </el-form-item>
          <el-form-item label="电话">
            <el-input v-model="f.phone" />
          </el-form-item>
          <el-form-item label="内容">
            <el-input v-model="f.content" type="textarea" :rows="4" />
          </el-form-item>
          <el-button type="primary" :loading="loading" @click="submit"> 提交留言 </el-button>
        </el-form>
      </el-card>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { getSiteFull, postMessage } from '../api';
import { ElMessage } from 'element-plus';
import { decorImage } from '../utils/placeholder';
import { sanitizeEmbedHtml } from '../utils/sanitize';

const d = ref(null);
const f = ref({});
const loading = ref(false);
const heroImg = '/assets/banner5-DDRc-Ztg.png';
const infoImg = '/assets/HMCorporateEnvironment1-CmO4czLo.jpeg';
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
  if (!f.value.name) return ElMessage.warning('请填写您的姓名');
  if (!f.value.content) return ElMessage.warning('请填写留言内容');
  loading.value = true;
  try {
    await postMessage({
      source: 'contact',
      name: f.value.name,
      phone: f.value.phone,
      email: '',
      content: f.value.content,
    });
    ElMessage.success('留言已提交，感谢您的关注');
    f.value = {};
  } catch (e) {
    ElMessage.error(
      (e && e.response && e.response.data && e.response.data.error) || '提交失败，请稍后重试',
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
.contact-hero {
  position: relative;
  height: 220px;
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
  background: linear-gradient(180deg, rgba(11, 31, 58, 0.3), rgba(11, 31, 58, 0.85));
}
.ch-text {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 1000px;
  margin: 0 auto;
  padding: 0 20px 30px;
}

.page {
  max-width: 1000px;
  margin: 0 auto;
  padding: 40px 20px;
}
.page-title {
  font-size: 30px;
  color: #0d3b66;
  border-bottom: 3px solid #4ea8de;
  display: inline-block;
  padding-bottom: 8px;
}
.page-title.light {
  color: #fff;
  border-color: #4ea8de;
}

.contact-wrap {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
  margin-top: 8px;
}
.info h3,
.form h3 {
  color: #0d3b66;
  margin-bottom: 16px;
}
.info p {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #444;
  line-height: 2.4;
  font-size: 15px;
}
.info .el-icon {
  color: #4ea8de;
}
.info-media {
  border-radius: 10px;
  overflow: hidden;
  height: 180px;
  margin-bottom: 16px;
  border: 1px solid #e3e9f2;
}
.info-media img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.map {
  margin-top: 16px;
}
@media (max-width: 760px) {
  .contact-wrap {
    grid-template-columns: 1fr;
  }
}
</style>
