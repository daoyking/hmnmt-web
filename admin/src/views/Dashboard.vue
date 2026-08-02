<template>
  <div class="dash">
    <PageHead title="数据概览" subtitle="站点内容总量与产品分布一目了然" />

    <el-row :gutter="16">
      <el-col v-for="c in cards" :key="c.key" :span="6">
        <div class="kpi" :style="{ '--c': c.color }">
          <div class="kpi-icon">
            <el-icon><component :is="c.icon" /></el-icon>
          </div>
          <div class="kpi-meta">
            <div class="kpi-num">
              {{ c.num }}
            </div>
            <div class="kpi-label">
              {{ c.label }}
            </div>
          </div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="16" class="row-equal" style="margin-top: 16px">
      <el-col :span="14">
        <el-card>
          <template #header> 产品分类分布 </template>
          <div v-if="dist.length" class="dist">
            <div class="dist-chart">
              <svg viewBox="0 0 160 160" class="donut">
                <circle
                  v-for="(seg, i) in donutSegments"
                  :key="i"
                  cx="80"
                  cy="80"
                  r="60"
                  fill="none"
                  :stroke="seg.color"
                  stroke-width="22"
                  :stroke-dasharray="`${seg.len} ${seg.gap}`"
                  :stroke-dashoffset="seg.offset"
                  transform="rotate(-90 80 80)"
                />
              </svg>
              <div class="donut-center">
                <div class="donut-total">
                  {{ raw.products.length }}
                </div>
                <div class="donut-label">产品</div>
              </div>
            </div>
            <div class="dist-legend">
              <div v-for="d in dist" :key="d.name" class="legend-item">
                <span class="legend-dot" :style="{ background: d.color }" />
                <span class="legend-name">{{ d.name }}</span>
                <span class="legend-val">{{ d.count }}</span>
                <span class="legend-pct">{{ d.pct }}%</span>
              </div>
            </div>
          </div>
          <el-empty v-else description="暂无产品数据" :image-size="80" />
        </el-card>
      </el-col>
      <el-col :span="10">
        <el-card class="info-card">
          <template #header> 站点信息 </template>
          <div class="info-grid">
            <div class="info-cell">
              <span>站点名称</span>
              <b>{{ info.site_name || '—' }}</b>
            </div>
            <div class="info-cell">
              <span>英文名称</span>
              <b>{{ info.site_name_en || '—' }}</b>
            </div>
            <div class="info-cell wide">
              <span>公司地址</span>
              <b>{{ info.address || '—' }}</b>
            </div>
            <div class="info-cell">
              <span>联系电话</span>
              <b>{{ info.phone || '—' }}</b>
            </div>
            <div class="info-cell wide">
              <span>版权信息</span>
              <b class="copy">{{ info.copyright || '—' }}</b>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 产品预览墙 -->
    <el-row :gutter="16" style="margin-top: 16px">
      <el-col :span="24">
        <el-card>
          <template #header>
            <div class="ch-head">
              <span>产品预览</span
              ><span class="ch-sub">共 {{ (raw.products || []).length }} 款 · 随机展示 12 款</span>
            </div>
          </template>
          <div class="preview-wall">
            <div v-for="p in previewProducts" :key="p.id" class="pw-item">
              <img :src="productImage(p)" :alt="p.name" @error="onErr" />
              <div class="pw-cap" :title="p.name">
                {{ p.name }}
              </div>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 最新新闻 + Banner 预览 -->
    <el-row :gutter="16" class="row-equal" style="margin-top: 16px">
      <el-col :span="12">
        <el-card>
          <template #header> 最新新闻 </template>
          <div v-if="(raw.news || []).length" class="news-mini">
            <div v-for="n in raw.news.slice(0, 4)" :key="n.id" class="nm-item">
              <img :src="newsCover(n)" :alt="n.title" @error="onErr" />
              <div class="nm-body">
                <div class="nm-title">
                  {{ n.title }}
                </div>
                <div class="nm-date">
                  {{ n.date || '' }}
                </div>
              </div>
            </div>
          </div>
          <el-empty v-else description="暂无新闻" :image-size="60" />
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card>
          <template #header> Banner 预览 </template>
          <div v-if="(raw.banners || []).length" class="banner-mini">
            <div v-for="b in raw.banners" :key="b.id" class="bm-item">
              <img :src="b.image" :alt="b.title" @error="onErr" />
              <div class="bm-cap">
                {{ b.title || 'Banner ' + b.id }}
              </div>
            </div>
          </div>
          <el-empty v-else description="暂无 Banner" :image-size="60" />
        </el-card>
      </el-col>
    </el-row>

    <!-- 快捷入口 -->
    <el-row :gutter="16" style="margin-top: 16px">
      <el-col :span="24">
        <el-card>
          <template #header> 快捷入口 </template>
          <div class="quick">
            <router-link to="/products" class="q-item">
              <el-icon><Goods /></el-icon> 产品管理
            </router-link>
            <router-link to="/news" class="q-item">
              <el-icon><Document /></el-icon> 新闻管理
            </router-link>
            <router-link to="/banners" class="q-item">
              <el-icon><Picture /></el-icon> Banner 管理
            </router-link>
            <router-link to="/pages" class="q-item">
              <el-icon><Notebook /></el-icon> 页面管理
            </router-link>
            <router-link to="/about" class="q-item">
              <el-icon><OfficeBuilding /></el-icon> 关于我们
            </router-link>
            <router-link to="/contact" class="q-item">
              <el-icon><Phone /></el-icon> 联系方式
            </router-link>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue';
import { get } from '../api/request';
import PageHead from '../components/PageHead.vue';
import {
  Picture,
  Goods,
  TrendCharts,
  Document,
  Notebook,
  OfficeBuilding,
  Phone,
} from '@element-plus/icons-vue';
import { productImage, decorImage, shuffle } from '../utils/placeholder';

const info = ref({});
const raw = ref({ products: [], banners: [], news: [], milestones: [] });

const cards = computed(() => [
  {
    key: 'b',
    label: 'Banner 轮播',
    num: (raw.value.banners || []).length,
    icon: Picture,
    color: '#1e6fff',
  },
  {
    key: 'p',
    label: '产品数量',
    num: (raw.value.products || []).length,
    icon: Goods,
    color: '#06b6d4',
  },
  {
    key: 'm',
    label: '企业发展',
    num: (raw.value.milestones || []).length,
    icon: TrendCharts,
    color: '#10b981',
  },
  {
    key: 'n',
    label: '新闻动态',
    num: (raw.value.news || []).length,
    icon: Document,
    color: '#f59e0b',
  },
]);

const CATEGORY_COLORS = {
  功能性树脂: '#1e6fff',
  环氧稀释剂: '#06b6d4',
  固化剂: '#10b981',
  胺类产品: '#f59e0b',
  催化剂与助剂: '#8b5cf6',
};
const dist = computed(() => {
  const map = {};
  for (const p of raw.value.products || []) {
    const k = p.category || '未分类';
    map[k] = (map[k] || 0) + 1;
  }
  const total = Math.max(1, raw.value.products?.length || 0);
  const arr = Object.entries(map)
    .map(([name, count]) => ({ name, count, color: CATEGORY_COLORS[name] || '#94a3b8' }))
    .sort((a, b) => b.count - a.count);
  return arr.map((a) => ({ ...a, pct: Math.round((a.count / total) * 100) }));
});

const CIRCUMFERENCE = 2 * Math.PI * 60;
const donutSegments = computed(() => {
  const segs = [];
  let offset = 0;
  for (const d of dist.value) {
    const len = (d.count / Math.max(1, raw.value.products?.length || 1)) * CIRCUMFERENCE;
    const gap = CIRCUMFERENCE - len;
    segs.push({ color: d.color, len, gap, offset });
    offset -= len;
  }
  return segs;
});

const previewProducts = computed(() => shuffle(raw.value.products || []).slice(0, 12));
function newsCover(n) {
  return n.cover || decorImage('news-' + (n.id || 'x'));
}
function onErr(e) {
  e.target.src = decorImage('__fb__');
}

onMounted(async () => {
  const d = await get('/site/full');
  raw.value = d;
  info.value = d.settings || {};
});
</script>

<style scoped>
.dash {
  position: relative;
}

/* 概览页模块等高：同一行的卡片拉伸到最高者高度 */
.row-equal {
  align-items: stretch;
}
.row-equal > .el-col {
  display: flex;
}
.row-equal :deep(.el-card) {
  height: 100%;
}
.row-equal :deep(.el-card__body) {
  flex: 1;
  display: flex;
  flex-direction: column;
}
/* 最新新闻：铺满卡片，条目沿高度均分 */
.row-equal .news-mini {
  flex: 1;
  justify-content: space-between;
}
/* Banner 预览：两张图沿高度均匀拉伸填满卡片（grid 行均分） */
.row-equal .banner-mini {
  flex: 1;
  grid-auto-rows: 1fr;
}
.row-equal .bm-item img {
  height: 100%;
}
.ch-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}
.ch-sub {
  font-size: 12px;
  color: var(--hm-text-secondary);
  font-weight: 400;
}

.kpi {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px;
  background: var(--hm-surface);
  border: 1px solid var(--hm-border);
  border-radius: var(--hm-radius);
  box-shadow: var(--hm-shadow);
  position: relative;
  overflow: hidden;
}
.kpi::after {
  content: '';
  position: absolute;
  right: -30px;
  top: -30px;
  width: 90px;
  height: 90px;
  border-radius: 50%;
  background: var(--c);
  opacity: 0.08;
}
.kpi-icon {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 22px;
  background: var(--c);
  box-shadow: 0 8px 18px rgba(30, 111, 255, 0.25);
}
.kpi-num {
  font-size: 28px;
  font-weight: 800;
  color: var(--hm-text);
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}
.kpi-label {
  font-size: 13px;
  color: var(--hm-text-secondary);
  margin-top: 2px;
}

/* 产品分类分布：环形图 + 图例 */
.dist {
  display: flex;
  align-items: center;
  gap: 28px;
}
.dist-chart {
  position: relative;
  width: 160px;
  height: 160px;
  flex-shrink: 0;
}
.donut {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}
.donut circle {
  transition: stroke-dasharray 0.6s ease;
}
.donut-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}
.donut-total {
  font-size: 30px;
  font-weight: 800;
  color: var(--hm-text);
  line-height: 1;
}
.donut-label {
  font-size: 12px;
  color: var(--hm-text-secondary);
  margin-top: 2px;
}
.dist-legend {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.legend-item {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
}
.legend-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}
.legend-name {
  flex: 1;
  color: var(--hm-text-regular);
}
.legend-val {
  font-weight: 700;
  color: var(--hm-text);
  min-width: 24px;
  text-align: right;
}
.legend-pct {
  font-size: 12px;
  color: var(--hm-text-secondary);
  min-width: 38px;
  text-align: right;
}

/* 站点信息：2 列网格卡片 */
.info-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}
.info-cell {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px;
  border-radius: 10px;
  background: var(--hm-surface-2);
  border: 1px solid var(--hm-border);
}
.info-cell.wide {
  grid-column: span 2;
}
.info-cell span {
  font-size: 12px;
  color: var(--hm-text-secondary);
}
.info-cell b {
  font-size: 14px;
  color: var(--hm-text);
  font-weight: 600;
  line-height: 1.4;
}
.info-cell .copy {
  font-size: 12px;
  font-weight: 500;
  color: var(--hm-text-regular);
}

/* 产品预览墙 */
.preview-wall {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 12px;
}
.pw-item {
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid var(--hm-border);
  background: var(--hm-surface-2);
}
.pw-item img {
  width: 100%;
  aspect-ratio: 1 / 1;
  object-fit: cover;
  display: block;
  transition: transform 0.3s;
}
.pw-item:hover img {
  transform: scale(1.05);
}
.pw-cap {
  padding: 6px 8px;
  font-size: 12px;
  color: var(--hm-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 新闻 / Banner 预览 */
.news-mini {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.nm-item {
  display: flex;
  gap: 12px;
  align-items: center;
}
.nm-item img {
  width: 64px;
  height: 48px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid var(--hm-border);
}
.nm-title {
  font-size: 14px;
  color: var(--hm-text);
  font-weight: 600;
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.nm-date {
  font-size: 12px;
  color: var(--hm-text-secondary);
  margin-top: 4px;
}
.nm-item {
  padding: 10px;
  border-radius: 10px;
  transition: background 0.18s;
  cursor: pointer;
}
.nm-item:hover {
  background: var(--hm-surface-2);
}
.banner-mini {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}
.bm-item {
  position: relative;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid var(--hm-border);
}
.bm-item img {
  width: 100%;
  height: 96px;
  object-fit: cover;
  display: block;
  transition: transform 0.4s;
}
.bm-item:hover img {
  transform: scale(1.05);
}
.bm-cap {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 6px 10px;
  font-size: 12px;
  color: #fff;
  background: linear-gradient(180deg, transparent, rgba(0, 0, 0, 0.7));
}

/* 快捷入口 */
.quick {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.q-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 16px;
  border-radius: 10px;
  border: 1px solid var(--hm-border);
  color: var(--hm-text);
  text-decoration: none;
  background: var(--hm-surface);
  font-size: 14px;
  transition: 0.18s;
}
.q-item:hover {
  border-color: var(--hm-brand, #1e6fff);
  color: #fff;
  background: rgba(30, 111, 255, 0.12);
}

@media (max-width: 1100px) {
  .preview-wall {
    grid-template-columns: repeat(4, 1fr);
  }
}
@media (max-width: 768px) {
  .preview-wall {
    grid-template-columns: repeat(3, 1fr);
  }
  .banner-mini {
    grid-template-columns: 1fr;
  }
}
</style>
