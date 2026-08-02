// frontend/src/store/theme.js
// 自定义主题：预设配色 + 取色器，覆盖 CSS 变量；localStorage 持久化
import { reactive, watch } from 'vue';

const STORAGE_KEY = 'hmnmt-theme';
const MODE_KEY = 'hmnmt-mode';

export const PRESETS = [
  { id: 'blue', name: '工业蓝', primary: '#1e6fff', teal: '#06b6d4', gold: '#ffd166' },
  { id: 'emerald', name: '翡翠绿', primary: '#059669', teal: '#10b981', gold: '#fbbf24' },
  { id: 'amber', name: '赤金橙', primary: '#ea580c', teal: '#f59e0b', gold: '#fcd34d' },
  { id: 'violet', name: '品紫', primary: '#7c3aed', teal: '#8b5cf6', gold: '#c4b5fd' },
  { id: 'rose', name: '魅红', primary: '#e11d48', teal: '#f43f5e', gold: '#fb7185' },
];

const state = reactive({ presetId: 'blue', custom: null, mode: 'system' });

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (s.presetId) state.presetId = s.presetId;
    if (s.custom) state.custom = s.custom;
  } catch (e) {
    /* ignore */
  }
  try {
    const m = localStorage.getItem(MODE_KEY);
    if (m === 'light' || m === 'dark' || m === 'system') state.mode = m;
  } catch (e) {
    /* ignore */
  }
}

function save() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ presetId: state.presetId, custom: state.custom }),
    );
  } catch (e) {}
}
function saveMode() {
  try {
    localStorage.setItem(MODE_KEY, state.mode);
  } catch (e) {}
}

// 明暗模式：light / dark / system（跟随系统）
const mql =
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;
let systemBound = false;
function ensureSystemListener() {
  if (!mql || systemBound) return;
  const handler = () => {
    if (state.mode === 'system') applyMode();
  };
  if (mql.addEventListener) mql.addEventListener('change', handler);
  else if (mql.addListener) mql.addListener(handler);
  systemBound = true;
}
function applyMode() {
  const dark = state.mode === 'dark' || (state.mode === 'system' && mql && mql.matches);
  const root = document.documentElement;
  root.classList.toggle('dark', dark);
  root.dataset.theme = dark ? 'dark' : 'light';
  apply();
  ensureSystemListener();
}
function setMode(m) {
  if (m !== 'light' && m !== 'dark' && m !== 'system') return;
  state.mode = m;
  saveMode();
  applyMode();
}

function hexToRgb(hex) {
  let h = String(hex).replace('#', '');
  if (h.length === 3)
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function rgbToHex(r, g, b) {
  const c = (v) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}
// percent > 0 提亮（趋向白），< 0 压暗（趋向黑）
function shade(hex, percent) {
  const { r, g, b } = hexToRgb(hex);
  const t = percent < 0 ? 0 : 255;
  const p = Math.abs(percent);
  return rgbToHex(r + (t - r) * p, g + (t - g) * p, b + (t - b) * p);
}

function apply() {
  const root = document.documentElement;
  const src = state.custom
    ? { primary: state.custom, teal: shade(state.custom, 0.12), gold: shade(state.custom, 0.42) }
    : PRESETS.find((p) => p.id === state.presetId) || PRESETS[0];
  root.style.setProperty('--primary', src.primary);
  root.style.setProperty('--primary-dark', shade(src.primary, -0.18));
  root.style.setProperty('--primary-light', shade(src.primary, 0.16));
  root.style.setProperty('--teal', src.teal);
  root.style.setProperty('--gold', src.gold);
}

function setPreset(id) {
  state.custom = null;
  state.presetId = id;
  save();
  applyMode();
}
function setCustom(hex) {
  state.custom = hex;
  save();
  applyMode();
}
function reset() {
  state.custom = null;
  state.presetId = 'blue';
  save();
  applyMode();
}

watch(state, applyMode);

export const theme = {
  state,
  PRESETS,
  load,
  save,
  apply,
  applyMode,
  setMode,
  setPreset,
  setCustom,
  reset,
};
export const MODES = ['light', 'dark', 'system'];
export default theme;
