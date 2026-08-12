// admin/src/store/theme.js
// 明暗模式：light / dark / system（跟随系统），写入 html.dark 类，驱动 Element Plus 暗色主题
import { reactive, ref, watch } from 'vue';

const MODE_KEY = 'hmnmt-admin-mode';

const state = reactive({ mode: 'dark' });
const isDark = ref(true);

function load() {
  try {
    const m = localStorage.getItem(MODE_KEY);
    if (m === 'light' || m === 'dark' || m === 'system') state.mode = m;
  } catch (e) {
    /* ignore */
  }
}

const mql =
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

function apply() {
  const dark = state.mode === 'dark' || (state.mode === 'system' && mql && mql.matches);
  const root = document.documentElement;
  root.classList.toggle('dark', dark);
  root.dataset.theme = dark ? 'dark' : 'light';
  isDark.value = dark;
}

function setMode(m) {
  if (m !== 'light' && m !== 'dark' && m !== 'system') return;
  state.mode = m;
  try {
    localStorage.setItem(MODE_KEY, m);
  } catch (e) {
    /* ignore */
  }
  apply();
}

// 跟随系统变化时实时切换
if (mql) {
  const handler = () => {
    if (state.mode === 'system') apply();
  };
  if (mql.addEventListener) mql.addEventListener('change', handler);
  else if (mql.addListener) mql.addListener(handler);
}

watch(state, apply);

export const theme = { state, isDark, load, apply, setMode };
export const MODES = ['light', 'dark', 'system'];
export default theme;
