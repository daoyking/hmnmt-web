<template>
  <!-- 触发按钮：复刻原站 global-search 的「搜索 Ctrl+K」圆角按钮 -->
  <button
    class="gs-trigger"
    :title="t('searchModalTitle') + ' (' + t('searchShortcut') + ')'"
    @click="open"
  >
    <el-icon class="gs-ico">
      <Search />
    </el-icon>
    <span class="gs-label">{{ t('searchPlaceholder') }}</span>
    <kbd class="gs-kbd">{{ t('searchShortcut') }}</kbd>
  </button>

  <!-- 搜索弹窗：复刻原站 HmGlobalSearch（aria-label=搜索产品）-->
  <el-dialog
    v-model="visible"
    class="gs-dialog"
    :title="null"
    width="720px"
    top="12vh"
    append-to-body
    @open="onOpen"
    @closed="onClosed"
  >
    <div class="gs-panel">
      <div class="gs-head">
        <el-icon class="gs-head-ico">
          <Search />
        </el-icon>
        <h3>{{ t('searchModalTitle') }}</h3>
        <span class="gs-head-kbd">{{ t('searchShortcut') }}</span>
      </div>

      <el-input
        ref="inputRef"
        v-model="q"
        class="gs-input"
        size="large"
        :placeholder="t('searchModalPlaceholder')"
        clearable
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.enter.prevent="onEnter"
        @input="activeIndex = -1"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>

      <!-- 热门搜索（未输入时）-->
      <div v-if="!q.trim()" class="gs-hot">
        <div class="gs-hot-title">
          {{ t('hotSearch') }}
        </div>
        <div class="gs-chips">
          <button v-for="h in hotKeywords" :key="h" class="gs-chip" @click="q = h">
            {{ h }}
          </button>
        </div>
      </div>

      <!-- 结果列表 -->
      <div v-else class="gs-results">
        <div v-if="results.length" class="gs-list">
          <a
            v-for="(p, i) in results"
            :key="p.id"
            class="gs-item"
            :class="{ active: i === activeIndex }"
            @mouseenter="activeIndex = i"
            @click="goDetail(p)"
          >
            <div class="gs-thumb">
              <img
                :src="thumbSrc(p)"
                :alt="pick(p, 'name', 'name_en')"
                @error="(e) => (e.target.src = productImage(p))"
              />
            </div>
            <div class="gs-text">
              <div class="gs-name">{{ pick(p, 'name', 'name_en') }}</div>
              <div v-if="altName(p)" class="gs-name-en">{{ altName(p) }}</div>
              <div class="gs-cat">{{ p.category }}</div>
              <div v-if="pick(p, 'description', 'description_en')" class="gs-desc">
                {{ pick(p, 'description', 'description_en') }}
              </div>
            </div>
            <el-icon class="gs-arrow"><ArrowRight /></el-icon>
          </a>
        </div>
        <div v-else class="gs-empty">
          {{ t('searchNoResult') }}
        </div>
      </div>

      <!-- 底部：查看全部 -->
      <div v-if="q.trim() && results.length" class="gs-footer">
        <button class="gs-viewall" @click="goAll">
          {{ t('searchViewAll') }} ({{ totalCount }}) →
        </button>
      </div>
    </div>
  </el-dialog>
</template>

<script setup>
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { useRouter } from 'vue-router';
import { Search, ArrowRight } from '@element-plus/icons-vue';
import { t, pick, locale } from '../i18n';
import { site, HIDDEN_CATEGORIES } from '../store/site';
import { productImage } from '../utils/placeholder';
import { categorySlug } from '../data/productTree';

const router = useRouter();
const visible = ref(false);
const q = ref('');
const activeIndex = ref(-1);
const inputRef = ref(null);

const hotKeywords = ['功能性树脂', '催化剂与助剂', '胺类产品', '环氧稀释剂', '固化剂'];

// 复刻原站：跨 name/name_en/描述/分类/标签 实时搜索，并隐藏未展示分类
const rawResults = computed(() => {
  const s = q.value.trim();
  if (!s) return [];
  return site
    .searchProducts(s)
    .filter((p) => !HIDDEN_CATEGORIES.includes((p.category || '').trim()));
});
const totalCount = computed(() => rawResults.value.length);
const results = computed(() => rawResults.value.slice(0, 8));

function altName(p) {
  const a = locale.value === 'en' ? p.name : p.name_en;
  return a && a !== pick(p, 'name', 'name_en') ? a : '';
}

function open() {
  visible.value = true;
}
function onOpen() {
  q.value = '';
  activeIndex.value = -1;
  nextTick(() => inputRef.value && inputRef.value.focus());
}
function onClosed() {
  q.value = '';
  activeIndex.value = -1;
}

function move(delta) {
  if (!results.value.length) return;
  const n = results.value.length;
  activeIndex.value = (activeIndex.value + delta + n) % n;
}
function onEnter() {
  if (activeIndex.value >= 0 && results.value[activeIndex.value])
    goDetail(results.value[activeIndex.value]);
  else if (q.value.trim()) goAll();
}
function goDetail(p) {
  visible.value = false;
  const slug = categorySlug(p.category_zh || p.category || '');
  router.push(`/products/${slug}/${p.id}`);
}
function goAll() {
  const term = q.value.trim();
  visible.value = false;
  router.push({ path: '/products', query: { q: term } });
}
function thumbSrc(p) {
  return productImage(p);
}

// Ctrl/Cmd + K 全局唤起（复刻原站快捷键）
function onKey(e) {
  if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
    e.preventDefault();
    visible.value = !visible.value;
  }
}
onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));

defineExpose({ open });
</script>

<style scoped>
.gs-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 14px;
  border-radius: 20px;
  border: 1px solid var(--hm-border, rgba(120, 160, 220, 0.25));
  background: var(--glass-bg, rgba(255, 255, 255, 0.06));
  color: var(--text-2, #c9d6ec);
  font-size: 14px;
  cursor: pointer;
  transition: all 0.18s ease;
  white-space: nowrap;
}
.gs-trigger:hover {
  border-color: var(--hm-brand, #1e6fff);
  color: #fff;
  box-shadow:
    0 0 0 3px rgba(30, 111, 255, 0.18),
    0 6px 18px rgba(30, 111, 255, 0.25);
}
.gs-ico {
  font-size: 16px;
}
.gs-kbd {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 6px;
  border: 1px solid var(--hm-border, rgba(120, 160, 220, 0.25));
  color: var(--text-light, #8aa0c0);
  background: rgba(255, 255, 255, 0.04);
}
@media (max-width: 768px) {
  .gs-label {
    display: none;
  }
  .gs-kbd {
    display: none;
  }
  .gs-trigger {
    padding: 0 10px;
  }
}
</style>
