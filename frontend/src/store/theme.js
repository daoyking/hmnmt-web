// frontend/src/store/theme.js
// 全站主题（浅色 / 深色 / 跟随系统）状态管理
import { ref, computed, watch } from 'vue';

const STORAGE_KEY = 'hmnmt-theme';

function getSystemDark() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );
}

function resolveDark(mode) {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return getSystemDark();
}

function readSaved() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch (e) {
    /* ignore */
  }
  return 'system';
}

export const theme = ref(readSaved());
export const isDark = computed(() => resolveDark(theme.value));

function apply() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (resolveDark(theme.value)) {
    root.setAttribute('data-theme', 'dark');
  } else {
    root.setAttribute('data-theme', 'light');
  }
}

export function setTheme(mode) {
  theme.value = mode === 'light' || mode === 'dark' || mode === 'system' ? mode : 'system';
}

export function toggleTheme() {
  const next = resolveDark(theme.value) ? 'light' : 'dark';
  setTheme(next);
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, theme.value);
  } catch (e) {
    /* ignore */
  }
}

watch(theme, () => {
  apply();
  persist();
});

let mediaQuery = null;
export function listenSystem() {
  if (mediaQuery || typeof window === 'undefined' || !window.matchMedia) return;
  mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const handler = () => {
    if (theme.value === 'system') apply();
  };
  if (mediaQuery.addEventListener) {
    mediaQuery.addEventListener('change', handler);
  } else if (mediaQuery.addListener) {
    mediaQuery.addListener(handler);
  }
}

export function initTheme() {
  apply();
  listenSystem();
}

export default {
  theme,
  isDark,
  setTheme,
  toggleTheme,
  initTheme,
};
