<template>
  <div class="sample-root">
    <section class="sample-hero">
      <img class="sh-img" :src="heroImg" alt="" @error="onErr" />
      <div class="sh-veil" />
      <div class="sh-text">
        <h1 class="page-title light">申请样品</h1>
        <p>填写下方信息，我们将免费寄送样品并安排技术对接</p>
      </div>
    </section>

    <div class="page narrow sample-body">
      <el-card class="form-card">
        <el-form :model="f" label-width="90px" style="max-width: 520px">
          <el-form-item label="姓名">
            <el-input v-model="f.name" />
          </el-form-item>
          <el-form-item label="公司">
            <el-input v-model="f.company" />
          </el-form-item>
          <el-form-item label="电话">
            <el-input v-model="f.phone" />
          </el-form-item>
          <el-form-item label="邮箱">
            <el-input v-model="f.email" />
          </el-form-item>
          <el-form-item label="意向产品">
            <el-select v-model="f.product" placeholder="请选择产品" style="width: 100%">
              <el-option v-for="p in products" :key="p.id" :label="p.name" :value="p.name" />
            </el-select>
          </el-form-item>
          <el-form-item label="备注">
            <el-input v-model="f.note" type="textarea" :rows="3" />
          </el-form-item>
          <el-button type="primary" :loading="loading" @click="submit"> 提交申请 </el-button>
        </el-form>
      </el-card>

      <aside class="sample-aside">
        <div class="aside-media">
          <img :src="asideImg" alt="" @error="onErr" />
        </div>
        <h3>为什么申请样品</h3>
        <ul class="tips">
          <li>真实材料小样，验证与您工艺的适配性</li>
          <li>配套技术参数与 SDS 安全资料</li>
          <li>支持小批量试产与定制配方咨询</li>
        </ul>
        <div class="aside-stats">
          <div><b>12+</b><span>年行业经验</span></div>
          <div><b>78</b><span>在售产品</span></div>
          <div><b>ISO</b><span>体系认证</span></div>
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { getSiteFull, postMessage } from '../api';
import { ElMessage } from 'element-plus';
import { decorImage } from '../utils/placeholder';

const f = ref({});
const products = ref([]);
const loading = ref(false);
const heroImg = '/assets/banner4-CcPkjlQY.jpeg';
const asideImg = decorImage('sample-aside');
function onErr(e) {
  e.target.src = decorImage('__fb__');
}

onMounted(async () => {
  const d = await getSiteFull();
  products.value = d.products || [];
});
async function submit() {
  if (!f.value.name) return ElMessage.warning('请填写您的姓名');
  loading.value = true;
  try {
    await postMessage({
      source: 'sample',
      name: f.value.name,
      company: f.value.company,
      phone: f.value.phone,
      email: f.value.email,
      product: f.value.product,
      note: f.value.note,
    });
    ElMessage.success('申请已提交，我们会尽快与您联系');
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
.sample-root {
  padding-bottom: 48px;
}
.sample-hero {
  position: relative;
  height: 240px;
  overflow: hidden;
  display: flex;
  align-items: flex-end;
  background: linear-gradient(135deg, #0b1f3a, #0a2a4a);
}
.sh-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.sh-veil {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(11, 31, 58, 0.35), rgba(11, 31, 58, 0.85));
}
.sh-text {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 980px;
  margin: 0 auto;
  padding: 0 20px 32px;
}
.sh-text p {
  color: #cfe0f0;
  margin-top: 10px;
  font-size: 15px;
}

.page {
  max-width: 980px;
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

.sample-body {
  display: grid;
  grid-template-columns: 1.15fr 1fr;
  gap: 28px;
  align-items: start;
  margin-top: 8px;
}
.form-card {
  border-radius: 12px;
}
.sample-aside {
  background: var(--surface-2, #f4f7fb);
  border: 1px solid var(--border, #e3e9f2);
  border-radius: 12px;
  padding: 18px;
}
.aside-media {
  border-radius: 10px;
  overflow: hidden;
  height: 150px;
  margin-bottom: 14px;
  border: 1px solid var(--border, #e3e9f2);
}
.aside-media img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.sample-aside h3 {
  color: var(--heading, #0d3b66);
  margin-bottom: 12px;
}
.tips {
  list-style: none;
  padding: 0;
  margin: 0 0 16px;
}
.tips li {
  position: relative;
  padding-left: 22px;
  color: var(--text-2, #5a6b80);
  font-size: 14px;
  line-height: 2;
}
.tips li::before {
  content: '✓';
  position: absolute;
  left: 0;
  color: #409eff;
  font-weight: 700;
}
.aside-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  border-top: 1px dashed var(--border, #e3e9f2);
  padding-top: 14px;
}
.aside-stats div {
  text-align: center;
}
.aside-stats b {
  display: block;
  font-size: 22px;
  color: #409eff;
  font-weight: 800;
}
.aside-stats span {
  font-size: 12px;
  color: var(--text-2, #5a6b80);
}

@media (max-width: 760px) {
  .sample-body {
    grid-template-columns: 1fr;
  }
  .sample-hero {
    height: 200px;
  }
}
</style>
