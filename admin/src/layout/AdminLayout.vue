<template>
  <el-container class="layout">
    <!-- 侧边栏 -->
    <aside class="aside">
      <div class="brand">
        <BrandLogo variant="admin" />
      </div>

      <el-menu :default-active="active" router class="nav" :default-openeds="[]">
        <div class="nav-section">数据概览</div>
        <el-menu-item index="/dashboard">
          <el-icon><DataLine /></el-icon><span>概览</span>
        </el-menu-item>

        <div class="nav-section">内容管理</div>
        <el-menu-item index="/products">
          <el-icon><Goods /></el-icon><span>产品中心</span>
        </el-menu-item>
        <el-menu-item index="/banners">
          <el-icon><Picture /></el-icon><span>Banner 管理</span>
        </el-menu-item>
        <el-menu-item index="/news">
          <el-icon><Document /></el-icon><span>新闻动态</span>
        </el-menu-item>
        <el-menu-item index="/milestones">
          <el-icon><TrendCharts /></el-icon><span>企业发展</span>
        </el-menu-item>
        <el-menu-item index="/pages">
          <el-icon><Files /></el-icon><span>子页面</span>
        </el-menu-item>

        <div class="nav-section">站点配置</div>
        <el-menu-item index="/settings">
          <el-icon><Setting /></el-icon><span>站点设置</span>
        </el-menu-item>
        <el-menu-item index="/about">
          <el-icon><InfoFilled /></el-icon><span>公司简介</span>
        </el-menu-item>
        <el-menu-item index="/enterprise">
          <el-icon><Aim /></el-icon><span>愿景使命</span>
        </el-menu-item>
        <el-menu-item index="/contact">
          <el-icon><Phone /></el-icon><span>联系我们</span>
        </el-menu-item>
        <el-menu-item index="/footer">
          <el-icon><Link /></el-icon><span>页脚链接</span>
        </el-menu-item>

        <div class="nav-section">运营数据</div>
        <el-menu-item index="/users">
          <el-icon><User /></el-icon><span>用户管理</span>
        </el-menu-item>
      </el-menu>
    </aside>

    <!-- 主区 -->
    <el-container class="main">
      <header class="topbar">
        <div class="crumb">
          <el-icon class="crumb-icon">
            <Menu />
          </el-icon>
          <span class="crumb-title">{{ title }}</span>
          <span class="crumb-sub">/ {{ subtitle }}</span>
        </div>
        <div class="topbar-right">
          <el-dropdown @command="onCmd">
            <span class="user">
              <span class="avatar">{{ initial }}</span>
              <span class="uname">{{ user?.display_name || user?.username || '管理员' }}</span>
              <el-icon><CaretBottom /></el-icon>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="pwd">
                  <el-icon><Key /></el-icon>修改密码
                </el-dropdown-item>
                <el-dropdown-item command="logout" divided>
                  <el-icon><SwitchButton /></el-icon>退出登录
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </header>

      <el-main class="content">
        <router-view />
      </el-main>
    </el-container>

    <el-dialog v-model="pwdVisible" title="修改密码" width="420px">
      <el-form :model="pwdForm" label-width="90px">
        <el-form-item label="原密码">
          <el-input v-model="pwdForm.old_password" type="password" show-password />
        </el-form-item>
        <el-form-item label="新密码">
          <el-input
            v-model="pwdForm.new_password"
            type="password"
            show-password
            placeholder="至少 6 位"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="pwdVisible = false"> 取消 </el-button>
        <el-button type="primary" :loading="pwdLoading" @click="submitPwd"> 确定 </el-button>
      </template>
    </el-dialog>

    <!-- 悬浮主题切换 -->
    <el-dropdown
      class="mode-fab-wrap"
      trigger="click"
      popper-class="mode-pop"
      @command="theme.setMode"
    >
      <button class="mode-fab" :class="theme.state.mode" :title="modeLabel(theme.state.mode)">
        <el-icon v-if="theme.state.mode === 'light'">
          <Sunny />
        </el-icon>
        <el-icon v-if="theme.state.mode === 'dark'">
          <Moon />
        </el-icon>
        <el-icon v-if="theme.state.mode === 'system'">
          <Monitor />
        </el-icon>
      </button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item
            v-for="m in MODES"
            :key="m"
            :command="m"
            :class="{ 'is-active': theme.state.mode === m }"
          >
            <el-icon v-if="m === 'light'">
              <Sunny />
            </el-icon>
            <el-icon v-if="m === 'dark'">
              <Moon />
            </el-icon>
            <el-icon v-if="m === 'system'">
              <Monitor />
            </el-icon>
            <span class="mode-pop-label">{{ modeLabel(m) }}</span>
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </el-container>
</template>

<script setup>
import { useRoute, useRouter } from 'vue-router';
import { computed, ref } from 'vue';
import { ElMessage } from 'element-plus';
import BrandLogo from '../components/BrandLogo.vue';

import {
  Sunny,
  Moon,
  Monitor,
  CaretBottom,
  Key,
  SwitchButton,
  Menu,
  User,
} from '@element-plus/icons-vue';
import { post } from '../api/request';
import { theme, MODES } from '../store/theme';

function modeLabel(m) {
  return m === 'light' ? '浅色' : m === 'dark' ? '深色' : '跟随系统';
}

const route = useRoute();
const router = useRouter();
const active = computed(() => (route.path.startsWith('/products') ? '/products' : route.path));
const title = computed(() => route.meta.title || '管理后台');
const subtitle = computed(() => route.meta.sub || 'Admin Console');
const rawUser = localStorage.getItem('admin_user');
const user = ref(rawUser ? JSON.parse(rawUser) : null);
const initial = computed(() =>
  (user.value?.display_name || user.value?.username || '管').slice(0, 1).toUpperCase(),
);

function logout() {
  localStorage.removeItem('admin_token');
  localStorage.removeItem('admin_user');
  router.push('/login');
}
function onCmd(c) {
  if (c === 'logout') logout();
  else if (c === 'pwd') openPwd();
}

const pwdVisible = ref(false);
const pwdLoading = ref(false);
const pwdForm = ref({ old_password: '', new_password: '' });
function openPwd() {
  pwdForm.value = { old_password: '', new_password: '' };
  pwdVisible.value = true;
}
async function submitPwd() {
  if (!pwdForm.value.old_password || !pwdForm.value.new_password)
    return ElMessage.warning('请填写完整');
  if (pwdForm.value.new_password.length < 6) return ElMessage.warning('新密码至少 6 位');
  pwdLoading.value = true;
  try {
    await post('/auth/change-password', pwdForm.value);
    ElMessage.success('密码修改成功，请重新登录');
    pwdVisible.value = false;
    setTimeout(logout, 600);
  } finally {
    pwdLoading.value = false;
  }
}
</script>

<style scoped>
.layout {
  height: 100vh;
  background: var(--hm-bg);
}

/* 侧边栏 */
.aside {
  width: var(--hm-sidebar-w);
  flex-shrink: 0;
  background: var(--hm-sidebar-bg);
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--hm-border);
}
.brand {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  padding: 18px 18px 16px;
  border-bottom: 1px solid var(--hm-border);
}

.nav {
  background: transparent !important;
  border-right: none !important;
  padding: 10px 0;
  flex: 1;
}
.nav-section {
  color: var(--hm-sidebar-sub);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 1.5px;
  padding: 14px 22px 6px;
  text-transform: uppercase;
}
.nav :deep(.el-menu-item) {
  height: 44px;
  margin: 3px 12px;
  border-radius: 8px;
  color: var(--hm-sidebar-text);
  transition: all 0.18s ease;
}
.nav :deep(.el-menu-item .el-icon) {
  color: inherit;
}
.nav :deep(.el-menu-item:hover) {
  color: var(--hm-brand-strong);
  background: rgba(30, 111, 255, 0.08);
}
.nav :deep(.el-menu-item.is-active) {
  color: var(--hm-brand-strong);
  background: linear-gradient(90deg, rgba(30, 111, 255, 0.12), rgba(6, 182, 212, 0.04));
  box-shadow: inset 3px 0 0 var(--hm-brand);
}
.nav :deep(.el-menu-item.is-active .el-icon) {
  color: var(--hm-brand);
}
/* 深色模式：白字 + 科技蓝辉光 */
:global([data-theme='dark']) .nav :deep(.el-menu-item:hover) {
  color: #fff;
  background: rgba(255, 255, 255, 0.06);
}
:global([data-theme='dark']) .nav :deep(.el-menu-item.is-active) {
  color: #fff;
  background: linear-gradient(90deg, rgba(34, 211, 238, 0.22), rgba(30, 111, 255, 0.06));
  box-shadow: inset 3px 0 0 var(--hm-cyan);
}
:global([data-theme='dark']) .nav :deep(.el-menu-item.is-active .el-icon) {
  color: var(--hm-cyan);
}

/* 顶栏 */
.main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.topbar {
  height: var(--hm-header-h);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 22px;
  background: var(--hm-surface);
  border-bottom: 1px solid var(--hm-border);
}
.crumb {
  display: flex;
  align-items: center;
  gap: 8px;
}
.crumb-icon {
  color: var(--hm-text-secondary);
}
.crumb-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--hm-text);
}
.crumb-sub {
  font-size: 13px;
  color: var(--hm-text-secondary);
}
.topbar-right {
  display: flex;
  align-items: center;
  gap: 16px;
}

/* 悬浮主题切换 */
.mode-fab-wrap {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 2000;
}
.mode-fab {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  color: #fff;
  background: var(--hm-brand-grad);
  border: 1px solid rgba(255, 255, 255, 0.18);
  box-shadow:
    0 10px 26px rgba(30, 111, 255, 0.42),
    0 0 0 1px rgba(255, 255, 255, 0.04) inset;
  transition:
    transform 0.25s cubic-bezier(0.16, 1, 0.3, 1),
    box-shadow 0.25s;
  backdrop-filter: blur(6px);
}
.mode-fab:hover {
  background: linear-gradient(135deg, #3b86ff 0%, #1ec8e6 100%);
  transform: translateY(-3px) scale(1.06);
  box-shadow: 0 16px 34px rgba(30, 111, 255, 0.55);
}
.mode-fab:active {
  transform: translateY(-1px) scale(0.98);
}
.mode-fab:focus-visible {
  outline: 2px solid var(--hm-brand);
  outline-offset: 3px;
}
.mode-fab.is-light,
.mode-fab.light {
  /* reserved */
}

.mode-pop .el-dropdown-menu {
  padding: 6px;
  min-width: 168px;
}
.mode-pop .el-dropdown-menu__item {
  display: flex;
  align-items: center;
  gap: 10px;
  border-radius: 8px;
}
.mode-pop .el-dropdown-menu__item .el-icon {
  font-size: 16px;
  color: var(--hm-text-secondary);
}
.mode-pop .mode-pop-label {
  font-size: 13px;
}
.mode-pop .el-dropdown-menu__item.is-active {
  color: var(--hm-cyan);
  background: rgba(34, 211, 238, 0.12);
}
.mode-pop .el-dropdown-menu__item.is-active .el-icon {
  color: var(--hm-cyan);
}

.user {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  outline: none;
}
.avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--hm-brand-grad);
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 14px;
}
.uname {
  color: var(--hm-text);
  font-size: 14px;
}
.user .el-icon {
  color: var(--hm-text-secondary);
  font-size: 12px;
}

.content {
  background: var(--hm-bg);
  padding: 22px;
}
</style>
