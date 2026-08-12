import { createApp } from 'vue';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import * as ElementPlusIconsVue from '@element-plus/icons-vue';
import App from './App.vue';
import router from './router';
import { initTheme } from './store/theme';
import './styles/global.css';
import './styles/home.css';

initTheme();

const app = createApp(App);
for (const [key, comp] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, comp);
}
app.use(ElementPlus);
app.use(router);
app.mount('#app');

// 移除首屏 loading 画面
const loadingEl = document.getElementById('app-loading');
if (loadingEl) {
  loadingEl.style.opacity = '0';
  setTimeout(() => loadingEl.remove(), 340);
}
