import { createApp } from 'vue';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import * as ElementPlusIconsVue from '@element-plus/icons-vue';
import App from './App.vue';
import router from './router';
import { theme } from './store/theme';
import 'element-plus/theme-chalk/dark/css-vars.css';
import './styles/global.css';
import './styles/home.css';

theme.load();
theme.applyMode();

const app = createApp(App);
for (const [key, comp] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, comp);
}
app.use(ElementPlus);
app.use(router);
app.mount('#app');
