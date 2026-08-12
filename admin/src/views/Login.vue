<template>
  <div class="login-wrap">
    <div class="bg-grid" />
    <div class="glow glow-1" />
    <div class="glow glow-2" />

    <div class="login-card">
      <div class="brand">
        <img class="brand-mark" :src="markSrc" alt="湖北鸿萌新材料科技有限公司" />
        <div>
          <h1>湖北鸿萌新材料科技有限公司</h1>
          <p>管理后台 · Admin Console</p>
        </div>
      </div>

      <el-form class="login-form" @submit.prevent>
        <el-form-item>
          <el-input v-model="username" placeholder="用户名" size="large" @keyup.enter="login">
            <template #prefix>
              <el-icon><User /></el-icon>
            </template>
          </el-input>
        </el-form-item>
        <el-form-item>
          <el-input
            v-model="password"
            type="password"
            placeholder="密码"
            size="large"
            show-password
            @keyup.enter="login"
          >
            <template #prefix>
              <el-icon><Lock /></el-icon>
            </template>
          </el-input>
        </el-form-item>
        <el-button
          type="primary"
          size="large"
          style="width: 100%"
          :loading="loading"
          @click="login"
        >
          登 录
        </el-button>
      </el-form>

      <p class="tip">默认账号：admin / admin123456（登录后请尽快修改密码）</p>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { post } from '../api/request';

const markSrc = import.meta.env.BASE_URL + 'logo/logo-icon-dark.svg';

const username = ref('');
const password = ref('');
const loading = ref(false);
const router = useRouter();

async function login() {
  if (!username.value || !password.value) return ElMessage.warning('请输入用户名和密码');
  loading.value = true;
  try {
    const data = await post('/auth/login', { username: username.value, password: password.value });
    localStorage.setItem('admin_token', data.token);
    localStorage.setItem('admin_user', JSON.stringify(data.user));
    ElMessage.success('登录成功');
    router.push('/');
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.login-wrap {
  position: relative;
  height: 100vh;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(1200px 600px at 70% -10%, #16335f 0%, #0a1424 45%, #070c16 100%);
}
.bg-grid {
  position: absolute;
  inset: 0;
  opacity: 0.35;
  background-image:
    linear-gradient(rgba(94, 160, 255, 0.1) 1px, transparent 1px),
    linear-gradient(90deg, rgba(94, 160, 255, 0.1) 1px, transparent 1px);
  background-size: 38px 38px;
  -webkit-mask-image: radial-gradient(circle at 50% 40%, #000 0%, transparent 75%);
  mask-image: radial-gradient(circle at 50% 40%, #000 0%, transparent 75%);
}
.glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(60px);
  opacity: 0.5;
}
.glow-1 {
  width: 420px;
  height: 420px;
  background: #1e6fff;
  top: -120px;
  left: -80px;
}
.glow-2 {
  width: 360px;
  height: 360px;
  background: #06b6d4;
  bottom: -120px;
  right: -60px;
}

.login-card {
  position: relative;
  z-index: 1;
  width: 380px;
  padding: 34px 32px 26px;
  background: rgba(18, 27, 46, 0.72);
  border: 1px solid rgba(120, 160, 220, 0.18);
  border-radius: 18px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(14px);
}
.brand {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 26px;
}
.brand-mark {
  width: 44px;
  height: 44px;
  object-fit: contain;
  border-radius: 10px;
  flex-shrink: 0;
}
.brand h1 {
  margin: 0;
  font-size: 20px;
  color: #fff;
  letter-spacing: 1px;
}
.brand p {
  margin: 3px 0 0;
  font-size: 12px;
  color: #9fb0c9;
  letter-spacing: 0.5px;
}
.login-form {
  margin-bottom: 6px;
}
.login-form :deep(.el-input__wrapper) {
  background: rgba(255, 255, 255, 0.06) !important;
  box-shadow: 0 0 0 1px rgba(120, 160, 220, 0.22) inset !important;
}
.login-form :deep(.el-input__wrapper.is-focus) {
  box-shadow:
    0 0 0 1px #22d3ee inset,
    0 0 0 3px rgba(34, 211, 238, 0.18) !important;
}
.login-form :deep(.el-input__inner) {
  color: #eaf1fb;
}
.login-form :deep(.el-input__inner::placeholder) {
  color: #6b7a90;
}
.tip {
  text-align: center;
  color: #6b7a90;
  font-size: 12px;
  margin: 16px 0 0;
}
</style>
