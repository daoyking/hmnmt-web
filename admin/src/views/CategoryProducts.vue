<template>
  <div>
    <PageHead
      title="产品中心"
      :subtitle="`共 ${total} 个产品 · 当前：${category.key}（${category.en}）`"
    >
      <el-button type="primary" @click="openAdd">
        <el-icon><Plus /></el-icon>新增产品
      </el-button>
    </PageHead>

    <!-- 分类切换：单页内 tab 切换，不再依赖侧边栏分类导航 -->
    <div class="cat-tabs">
      <button
        v-for="c in CATEGORIES"
        :key="c.key"
        class="cat-tab"
        :class="{ active: activeKey === c.key }"
        @click="activeKey = c.key"
      >
        <span class="cat-tab-cn">{{ c.key }}</span>
        <span class="cat-tab-en">{{ c.en }}</span>
        <span class="cat-tab-count">{{ counts[c.key] || 0 }}</span>
      </button>
    </div>

    <template v-if="filtered.length">
      <div v-for="sec in sections" :key="sec.key" class="prod-section">
        <!-- 子系列分组标题（仅有子系列的分类展示，可折叠） -->
        <div v-if="sec.title" class="ss-head" @click="toggleGroup(sec.key)">
          <el-icon class="ss-caret" :class="{ collapsed: collapsed.has(sec.key) }">
            <ArrowRight />
          </el-icon>
          <span class="ss-title">{{ sec.title }}</span>
          <span class="ss-count">{{ sec.items.length }}</span>
        </div>

        <div v-show="!collapsed.has(sec.key)" class="prod-grid">
          <el-card v-for="p in sec.items" :key="p.id" class="prod-card" shadow="hover">
            <div class="pc-head">
              <div class="pc-title">
                <h3 class="pc-name">
                  {{ p.name }}
                </h3>
                <div v-if="p.name_en" class="pc-en">
                  {{ p.name_en }}
                </div>
              </div>
              <div class="pc-actions">
                <el-tag
                  v-if="showSubSeries && p.sub_series"
                  size="small"
                  type="info"
                  effect="plain"
                >
                  {{ p.sub_series }}
                </el-tag>
                <el-button size="small" @click="openEdit(p)">
                  <el-icon><Edit /></el-icon>编辑
                </el-button>
                <el-button size="small" type="danger" plain @click="remove(p)">
                  <el-icon><Delete /></el-icon>删除
                </el-button>
              </div>
            </div>

            <div class="pc-body">
              <img v-if="p.image" :src="p.image" class="pc-img" :alt="p.name" />
              <div class="pc-info">
                <!-- 基本信息：化学名 / 分子式 / CAS -->
                <div v-if="metaItems(p).length" class="pc-meta">
                  <span v-for="m in metaItems(p)" :key="m.k" class="pc-meta-item">
                    <b>{{ m.k }}</b
                    >{{ m.v }}
                  </span>
                </div>

                <!-- 技术指标：项目 / 单位 / 规格 -->
                <div v-if="specsOf(p).length" class="pc-specs">
                  <div class="pc-section-title">技术指标</div>
                  <table class="spec-table">
                    <thead>
                      <tr>
                        <th>项目</th>
                        <th v-if="hasUnit(p)">单位</th>
                        <th>规格</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(s, i) in specsOf(p)" :key="i">
                        <td>{{ s.label }}</td>
                        <td v-if="hasUnit(p)">
                          {{ s.unit || '—' }}
                        </td>
                        <td>{{ s.value }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <!-- 产品描述 -->
                <div v-if="p.description" class="pc-desc">
                  <div class="pc-section-title">产品描述</div>
                  <p :class="{ clamp: !expanded.has(p.id) }" class="pc-desc-text">
                    {{ p.description }}
                  </p>
                  <p
                    v-if="p.description_en"
                    class="pc-desc-en"
                    :class="{ clamp: !expanded.has(p.id) }"
                  >
                    {{ p.description_en }}
                  </p>
                  <el-link
                    v-if="(p.description || '').length > 60"
                    type="primary"
                    :underline="false"
                    class="pc-toggle"
                    @click="toggle(p.id)"
                  >
                    {{ expanded.has(p.id) ? '收起' : '展开' }}
                  </el-link>
                </div>

                <!-- 应用领域 -->
                <div v-if="p.application" class="pc-app">
                  <div class="pc-section-title">应用领域</div>
                  <p class="pc-app-text">
                    {{ p.application }}
                  </p>
                </div>

                <!-- 包装规格 -->
                <div v-if="p.packaging" class="pc-pack">
                  <div class="pc-section-title">包装规格</div>
                  <p class="pc-pack-text">
                    {{ p.packaging }}
                  </p>
                </div>
              </div>
            </div>
          </el-card>
        </div>
      </div>
    </template>

    <el-empty v-else description="该分类下暂无产品，点击右上角“新增产品”添加" />

    <!-- 新增 / 编辑 对话框 -->
    <el-dialog v-model="vis" :title="editing ? '编辑产品' : '新增产品'" width="820px" top="4vh">
      <el-form :model="form" label-width="96px">
        <el-row :gutter="14">
          <el-col :span="12">
            <el-form-item label="分类">
              <el-select v-model="form.category" class="w100">
                <el-option v-for="c in CATEGORIES" :key="c.key" :label="c.key" :value="c.key" />
              </el-select>
            </el-form-item>
          </el-col>
          <!-- 子系列：仅在该分类文档中存在二级分类时展示（如固化剂） -->
          <el-col v-if="formHasSubSeries" :span="12">
            <el-form-item label="子系列">
              <el-select
                v-model="form.sub_series"
                filterable
                allow-create
                default-first-option
                placeholder="如：酚醛胺固化剂"
                class="w100"
              >
                <el-option v-for="s in subSeriesOptions" :key="s" :label="s" :value="s" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="14">
          <el-col :span="12">
            <el-form-item label="名称">
              <el-input v-model="form.name" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="英文名">
              <el-input v-model="form.name_en" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="14">
          <el-col :span="8">
            <el-form-item label="化学名">
              <el-input v-model="form.chemical_name" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="分子式">
              <el-input v-model="form.molecular_formula" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="CAS 号">
              <el-input v-model="form.cas" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="14">
          <el-col :span="16">
            <el-form-item label="图片">
              <el-input
                v-model="form.image"
                placeholder="URL 或上传"
                style="width: 78%; margin-right: 8px"
              />
              <el-upload :auto-upload="false" :show-file-list="false" :on-change="onImg">
                <el-button size="small"> 上传 </el-button>
              </el-upload>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="排序">
              <el-input-number v-model="form.sort" :min="0" class="w100" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="标签">
          <el-input v-model="form.tags" placeholder="逗号分隔，如：耐高温,高强度" />
        </el-form-item>
        <el-form-item label="描述（中）">
          <el-input v-model="form.description" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="描述（英）">
          <el-input v-model="form.description_en" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="应用领域">
          <el-input
            v-model="form.application"
            type="textarea"
            :rows="3"
            placeholder="按文档填写主要应用领域"
          />
        </el-form-item>
        <el-form-item label="包装规格">
          <el-input v-model="form.packaging" placeholder="如：200kg/铁桶 或 1000kg/吨桶" />
        </el-form-item>

        <el-form-item label="规格表">
          <div class="specs-editor">
            <div v-for="(s, i) in form.specs" :key="i" class="spec-row">
              <el-input v-model="s.label" placeholder="项目，如：粘度" style="width: 32%" />
              <el-input v-model="s.unit" placeholder="单位" style="width: 18%" />
              <el-input v-model="s.value" placeholder="规格，如：12000-15000" style="flex: 1" />
              <el-button size="small" type="danger" plain @click="removeSpec(i)"> 移除 </el-button>
            </div>
            <el-button size="small" @click="addSpec">
              <el-icon><Plus /></el-icon>添加规格项
            </el-button>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="vis = false"> 取消 </el-button>
        <el-button type="primary" :loading="saving" @click="save"> 保存 </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { get, post, put, del, uploadFile } from '../api/request';
import { ElMessage } from 'element-plus';
import { Plus, Edit, Delete, ArrowRight } from '@element-plus/icons-vue';
import PageHead from '../components/PageHead.vue';
import { CATEGORIES, SUB_SERIES, hasSubSeries } from '../data/productCategories';

// ===== 自身加载产品数据（不再依赖 ProductsLayout 注入） =====
const products = ref([]);
const counts = ref({});
const total = computed(() => (products.value || []).length);

async function loadProducts() {
  const data = await get('/products');
  products.value = data || [];
  const c = {};
  for (const p of products.value) c[p.category] = (c[p.category] || 0) + 1;
  counts.value = c;
}
const reload = loadProducts;
onMounted(loadProducts);

// ===== 分类 tab 切换（单页内切换，不再用路由参数） =====
const activeKey = ref(CATEGORIES[0].key);
const category = computed(() => CATEGORIES.find((c) => c.key === activeKey.value) || CATEGORIES[0]);
const filtered = computed(() =>
  (products.value || []).filter((p) => p.category === activeKey.value),
);

// 当前分类是否有子系列（决定是否分组展示 + 是否显示子系列标签/字段）
const showSubSeries = computed(() => hasSubSeries(activeKey.value));
// 对话框内子系列字段跟随所选“分类”联动
const formHasSubSeries = computed(() => hasSubSeries(form.value.category));
const subSeriesOptions = computed(() => SUB_SERIES[form.value.category] || []);

// 折叠状态（默认全部展开；集合中存在的 key 表示已折叠）
const collapsed = ref(new Set());
function toggleGroup(k) {
  const s = new Set(collapsed.value);
  s.has(k) ? s.delete(k) : s.add(k);
  collapsed.value = s;
}

// 展示分区：有子系列→按文档顺序分组（额外值追加、未分组置底）；无子系列→单一平铺分区
const sections = computed(() => {
  const items = filtered.value;
  if (!showSubSeries.value) return [{ key: '__all__', title: null, items }];
  const order = SUB_SERIES[activeKey.value] || [];
  const map = new Map();
  order.forEach((s) => map.set(s, []));
  const ungrouped = [];
  items.forEach((p) => {
    const s = (p.sub_series || '').trim();
    if (!s) {
      ungrouped.push(p);
      return;
    }
    if (!map.has(s)) map.set(s, []);
    map.get(s).push(p);
  });
  const secs = [];
  for (const [title, arr] of map) if (arr.length) secs.push({ key: title, title, items: arr });
  if (ungrouped.length) secs.push({ key: '__ungrouped__', title: '未分组', items: ungrouped });
  return secs;
});

const expanded = ref(new Set());
function toggle(id) {
  const s = new Set(expanded.value);
  s.has(id) ? s.delete(id) : s.add(id);
  expanded.value = s;
}

function specsOf(p) {
  try {
    const a = JSON.parse(p.specs_json || '[]');
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
function hasUnit(p) {
  return specsOf(p).some((s) => s.unit && String(s.unit).trim());
}
function metaItems(p) {
  return [
    { k: '化学名', v: p.chemical_name },
    { k: '分子式', v: p.molecular_formula },
    { k: 'CAS', v: p.cas },
  ].filter((m) => m.v && String(m.v).trim());
}

// 切换分类时重置展开/折叠状态
watch(activeKey, () => {
  expanded.value = new Set();
  collapsed.value = new Set();
});

const vis = ref(false);
const editing = ref(false);
const saving = ref(false);
const form = ref({});
const blank = () => ({
  category: activeKey.value,
  sub_series: '',
  name: '',
  name_en: '',
  chemical_name: '',
  molecular_formula: '',
  cas: '',
  image: '',
  tags: '',
  sort: 0,
  description: '',
  description_en: '',
  application: '',
  packaging: '',
  specs: [],
});

function openAdd() {
  editing.value = false;
  form.value = blank();
  vis.value = true;
}
function openEdit(p) {
  editing.value = true;
  form.value = {
    ...p,
    tags: p.tags_json ? JSON.parse(p.tags_json).join(',') : '',
    application: p.application || '',
    packaging: p.packaging || '',
    specs: specsOf(p),
  };
  vis.value = true;
}
async function onImg(file) {
  form.value.image = await uploadFile(file.raw);
  ElMessage.success('上传成功');
}
function addSpec() {
  form.value.specs.push({ label: '', unit: '', value: '' });
}
function removeSpec(i) {
  form.value.specs.splice(i, 1);
}

async function save() {
  saving.value = true;
  try {
    const f = form.value;
    const data = {
      category: f.category,
      sub_series: f.sub_series || '',
      name: f.name,
      name_en: f.name_en || '',
      chemical_name: f.chemical_name || '',
      molecular_formula: f.molecular_formula || '',
      cas: f.cas || '',
      image: f.image || '',
      tags_json: JSON.stringify(
        (f.tags || '')
          .split(/[,，]/)
          .map((s) => s.trim())
          .filter(Boolean),
      ),
      sort: f.sort || 0,
      description: f.description || '',
      description_en: f.description_en || '',
      application: f.application || '',
      packaging: f.packaging || '',
      specs_json: JSON.stringify((f.specs || []).filter((s) => s.label && s.value)),
    };
    if (editing.value) await put('/products/' + f.id, data);
    else await post('/products', data);
    vis.value = false;
    ElMessage.success('已保存');
    reload && (await reload());
  } finally {
    saving.value = false;
  }
}
async function remove(p) {
  await del('/products/' + p.id);
  ElMessage.success('已删除');
  reload && (await reload());
}
</script>

<style scoped>
/* 分类 tab（横向，风格与后台一致） */
.cat-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 18px;
}
.cat-tab {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 14px;
  border-radius: 10px;
  cursor: pointer;
  background: var(--hm-surface);
  border: 1px solid var(--hm-border);
  color: var(--hm-text-regular);
  transition: all 0.18s ease;
  font: inherit;
}
.cat-tab:hover {
  background: var(--hm-surface-2);
  color: var(--hm-text);
}
.cat-tab.active {
  background: linear-gradient(135deg, rgba(30, 111, 255, 0.14), rgba(6, 182, 212, 0.1));
  border-color: rgba(34, 211, 238, 0.4);
  color: var(--hm-text);
  box-shadow: inset 3px 0 0 var(--hm-cyan);
}
.cat-tab-cn {
  font-size: 14px;
  font-weight: 600;
}
.cat-tab-en {
  font-size: 11px;
  color: var(--hm-text-secondary);
}
.cat-tab-count {
  font-size: 12px;
  font-weight: 700;
  color: var(--hm-text-secondary);
  background: var(--hm-surface-2);
  border-radius: 20px;
  padding: 1px 9px;
}
.cat-tab.active .cat-tab-count {
  color: var(--hm-cyan);
  background: rgba(6, 182, 212, 0.14);
}

.prod-section {
  margin-bottom: 18px;
}
.prod-section:last-child {
  margin-bottom: 0;
}
.ss-head {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  user-select: none;
  padding: 8px 12px;
  margin-bottom: 12px;
  border-radius: var(--hm-radius);
  background: var(--hm-surface-2);
  border: 1px solid var(--hm-border);
  transition:
    background 0.2s,
    border-color 0.2s;
}
.ss-head:hover {
  background: var(--hm-surface-3, var(--hm-surface-2));
  border-color: var(--primary, #1e6fff);
}
.ss-caret {
  color: var(--hm-text-secondary);
  transition: transform 0.2s;
  transform: rotate(90deg);
}
.ss-caret.collapsed {
  transform: rotate(0deg);
}
.ss-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--hm-text);
}
.ss-title::before {
  content: '';
  display: inline-block;
  width: 3px;
  height: 13px;
  background: var(--hm-brand-grad);
  border-radius: 2px;
  margin-right: 8px;
  vertical-align: -2px;
}
.ss-count {
  font-size: 12px;
  font-weight: 600;
  color: var(--hm-text-secondary);
  background: var(--hm-surface);
  border: 1px solid var(--hm-border);
  min-width: 20px;
  height: 20px;
  padding: 0 7px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.prod-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(420px, 1fr));
  gap: 16px;
}
.prod-card {
  border-radius: var(--hm-radius) !important;
}
.pc-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}
.pc-name {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--hm-text);
  line-height: 1.35;
}
.pc-en {
  font-size: 12px;
  color: var(--hm-text-secondary);
  margin-top: 2px;
}
.pc-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.pc-body {
  display: flex;
  gap: 14px;
}
.pc-img {
  width: 96px;
  height: 96px;
  object-fit: cover;
  border-radius: 10px;
  border: 1px solid var(--hm-border);
  flex-shrink: 0;
  background: var(--hm-surface-2);
}
.pc-info {
  flex: 1;
  min-width: 0;
}
.pc-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  margin-bottom: 10px;
}
.pc-meta-item {
  font-size: 12.5px;
  color: var(--hm-text-regular);
}
.pc-meta-item b {
  color: var(--hm-text-secondary);
  font-weight: 600;
  margin-right: 4px;
}
.pc-section-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--hm-text-secondary);
  letter-spacing: 0.5px;
  margin: 6px 0 6px;
}
.pc-section-title::before {
  content: '';
  display: inline-block;
  width: 3px;
  height: 12px;
  background: var(--hm-brand-grad);
  border-radius: 2px;
  margin-right: 6px;
  vertical-align: -1px;
}
.spec-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.spec-table th {
  text-align: left;
  color: var(--hm-text-secondary);
  font-weight: 600;
  background: var(--hm-surface-2);
  padding: 6px 10px;
  border: 1px solid var(--hm-border);
}
.spec-table td {
  padding: 6px 10px;
  border: 1px solid var(--hm-border);
  color: var(--hm-text);
}
.spec-table th:first-child,
.spec-table td:first-child {
  width: 38%;
}
.pc-desc {
  margin-top: 10px;
}
.pc-desc-text,
.pc-desc-en {
  font-size: 13px;
  color: var(--hm-text-regular);
  line-height: 1.7;
  margin: 0 0 4px;
  white-space: pre-wrap;
}
.pc-desc-en {
  color: var(--hm-text-secondary);
  font-size: 12px;
}
.clamp {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.pc-toggle {
  font-size: 12px;
}
.pc-app,
.pc-pack {
  margin-top: 10px;
}
.pc-app-text,
.pc-pack-text {
  font-size: 13px;
  color: var(--hm-text-regular);
  line-height: 1.7;
  margin: 0;
  white-space: pre-wrap;
}
.pc-pack-text {
  color: var(--hm-text-secondary);
}
.specs-editor {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.spec-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.w100 {
  width: 100%;
}
</style>
