<template>
  <!--
    产品详情面板 —— 严格对齐原站 hmnmt.com 的产品详情模板。
    原站两套模板（已逐个核对 /tmp/orig_all 下的 hm128 / hm901 / hm90175 / dmp30 / hm622 chunk）：

    A. detail_component = 'HmTable'（6 个通用型环氧树脂）
       1) div.marginBot-16      产品简介段落        ← intro_json 首条（非段标题）
       2) el-descriptions       title 为硬编码型号   ← detail_title（HM126(E44) / HM90175 …）
       3) div.margin-16         技术指标标题        ← intro_json TechnicalSpecifications
          HmTable                                  ← table_json {columns, rows}
       4) div.margin-16         主要应用领域标题     ← intro_json MainApplicationFields
          HmCollapse                               ← collapse_json
       5) div.margin-16         包装规格文本         ← detail_packaging（自带「包装规格：」前缀）

    B. detail_component = 'HmDescriptions'（25 个胺类 / 稀释剂 / 助剂）
       1) p                     产品简介段落
       2) HmDescriptions        title = `${技术指标}:`（原站写死的模板字符串）
       3) HmCollapse × N        折叠面板，其中一组挂在「主要应用领域」标题下

    【铁律】所有取自后端的文案一律原样渲染：不 trim、不 replace、不 normalize。
    原站真的存在 "地坪漆: "（尾空格）、"氯含量\n        (%)"（换行 + 缩进）这类值。
    权威数据缺失（如 HM901 的 descriptions 全是 «UNPARSED» 占位符）时宁可不渲染，
    也绝不用本地旧文案回填冒充。
    原站详情页不含 3D 分子、分子结构图或任何分子可视化，本组件同样不含。
  -->
  <div v-if="product" ref="cardRef" class="pdp">
    <!-- 操作区（申请样品 / 询盘，本站功能扩展，不影响原站内容结构） -->
    <div class="pdp-actions">
      <el-button type="primary" @click="inquiryVisible = true">
        {{ t('openInquiry') }}
      </el-button>
      <el-button plain @click="$router.push('/sample')">
        {{ t('requestSample') }}
      </el-button>
      <el-button text :title="t('fullscreen')" @click="toggleFullscreen">
        <el-icon><FullScreen /></el-icon>
      </el-button>
    </div>

    <!-- 1) 产品简介 -->
    <div v-if="overview" class="pdp-intro">
      {{ overview }}
    </div>

    <!-- 2) 基本信息描述块：按原站 detail_component 分流 -->
    <template v-if="detailComponent === 'HmDescriptions'">
      <HmDescriptions
        v-if="descriptionsData.length"
        class="pdp-descriptions"
        :data="descriptionsData"
        :title="descriptionsTitle"
      />
    </template>
    <el-descriptions
      v-else-if="descriptionsData.length"
      class="pdp-descriptions"
      :title="descriptionsTitle"
      border
      :column="1"
      size="large"
    >
      <el-descriptions-item
        v-for="(f, i) in descriptionsData"
        :key="`${f.label}-${i}`"
        :label="f.label"
      >
        {{ f.content }}
      </el-descriptions-item>
    </el-descriptions>

    <!-- 3) 技术指标 -->
    <template v-if="specRows.length">
      <div class="pdp-block-title">
        {{ techTitle }}
      </div>
      <HmTable :table-data="specRows" :columns="specColumns" />
    </template>

    <!-- 4a) 权威折叠面板：第一组挂在「主要应用领域」标题下，其余组按原样平铺 -->
    <template v-if="collapseGroups.length">
      <div class="pdp-block">
        <div class="pdp-block-title">
          {{ appTitle }}
        </div>
        <div v-if="applicationIntro" class="pdp-block-intro">
          {{ applicationIntro }}
        </div>
        <HmCollapse :collapse-data="collapseGroups[0]" />
      </div>
      <div v-for="(grp, gi) in extraCollapseGroups" :key="`grp-${gi}`" class="pdp-block">
        <HmCollapse :collapse-data="grp" />
      </div>
    </template>

    <!-- 4b) 兜底：无权威折叠数据且非权威产品时，沿用由自由文本拆分出的应用 / 特性面板 -->
    <template v-else-if="!isAuthoritative">
      <div v-if="legacyApplicationCollapse.length || legacyApplicationIntro" class="pdp-block">
        <div class="pdp-block-title">
          {{ appTitle }}
        </div>
        <div v-if="legacyApplicationIntro" class="pdp-block-intro">
          {{ legacyApplicationIntro }}
        </div>
        <HmCollapse
          v-if="legacyApplicationCollapse.length"
          :collapse-data="legacyApplicationCollapse"
        />
      </div>
      <div v-if="legacyFeatureCollapse.length" class="pdp-block">
        <div class="pdp-block-title">
          {{ tSpec('主要特性') }}
        </div>
        <HmCollapse :collapse-data="legacyFeatureCollapse" />
      </div>
    </template>

    <!-- 5) 包装规格：权威值自带「包装规格：」前缀，原样输出，不再补标签 -->
    <div v-if="detailPackagingText" class="pdp-block pdp-block-pack">
      <div>{{ detailPackagingText }}</div>
    </div>
    <!-- 兜底包装块仅限非权威产品：权威产品缺 detail_packaging 时宁可留空，
         也绝不用旧 packaging 列（DMP-30 旧列甚至是「储存与操作」文本）臆造。 -->
    <div v-else-if="!isAuthoritative && legacyPackagingText" class="pdp-block pdp-block-pack">
      <div>
        <span class="pdp-pack-label">{{ tSpec('包装规格') }}：</span>{{ legacyPackagingText }}
      </div>
    </div>

    <ProductInquiryDialog v-model="inquiryVisible" :product="product" />
  </div>

  <div v-else class="pdp-empty">
    <h1>{{ t('productNotFound') }}</h1>
    <router-link to="/products" class="back"> ← {{ t('backToProducts') }} </router-link>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import { FullScreen } from '@element-plus/icons-vue';
import { t, pick, tSpec, tSpecValue, locale } from '../i18n';
import { dropUnparsedItems, introValueBySuffix } from '../store/site';
import HmTable from './HmTable.vue';
import HmCollapse from './HmCollapse.vue';
import HmDescriptions from './HmDescriptions.vue';
import ProductInquiryDialog from './ProductInquiryDialog.vue';

const props = defineProps({
  product: { type: Object, default: null },
  /** 树节点标签（如「HM126 (E44)」），detail_title 缺失时兜底做描述块标题 */
  nodeLabel: { type: String, default: '' },
});

const inquiryVisible = ref(false);
const cardRef = ref(null);

/** 切换详情卡片全屏。 */
function toggleFullscreen() {
  const el = cardRef.value;
  if (!el) return;
  if (document.fullscreenElement) {
    document.exitFullscreen?.();
  } else {
    el.requestFullscreen?.();
  }
}

// ---------------------------------------------------------------------------
// 原站 intro 段（intro_json：[{ key, value }]，key 形如 xxx.TechnicalSpecifications）
// ---------------------------------------------------------------------------

/** intro_json 里属于「段落标题」的 key 后缀，取产品简介时需要排除。 */
const SECTION_SUFFIXES = new Set([
  'TechnicalSpecifications',
  'PerformanceCharacteristics',
  'MainApplicationFields',
  'PackagingSpecifications',
]);

const introList = computed(() => {
  const v = props.product?.intro;
  return Array.isArray(v) ? v : [];
});

/**
 * 取 intro 条目 key 的后缀（点号后的部分）。
 * @param {{key?: string}} item intro 条目
 * @returns {string} 后缀，取不到时为空串
 */
function introKeyTail(item) {
  const key = item && typeof item.key === 'string' ? item.key : '';
  return key.includes('.') ? key.slice(key.lastIndexOf('.') + 1) : key;
}

// ---------------------------------------------------------------------------
// 1) 顶部简介
// ---------------------------------------------------------------------------
// 权威优先：intro 里第一条既不是段标题、也不是「应用领域引导语」的条目。
// 缺失时回退产品 description（原样，不 trim —— 尾随空格也是原站的一部分）。
const overview = computed(() => {
  const hit = introList.value.find((it) => {
    const tail = introKeyTail(it);
    return !SECTION_SUFFIXES.has(tail) && !tail.endsWith('MainApplicationFieldsContent');
  });
  if (hit && typeof hit.value === 'string') return hit.value;
  return pick(props.product, 'description', 'description_en');
});

// ---------------------------------------------------------------------------
// 2) 描述块
// ---------------------------------------------------------------------------

// 详情模板分流：原站 25 个产品用 HmDescriptions，6 个用 HmTable。
// detail_component 缺失（旧数据 / 非权威产品）时缺省 HmTable，保持既有行为。
const detailComponent = computed(() => props.product?.detailComponent || 'HmTable');

// 是否为「权威产品」（后端已 1:1 提取详情模板）。
// 权威产品只允许渲染权威字段；缺失即不渲染，绝不回退旧列臆造本地文案。
const isAuthoritative = computed(() => !!props.product?.hasAuthoritativeDetail);

// 旧兜底条目：英文名 / 化学名 / 分子式 / CAS 号（仅在权威 descriptions 完全缺失时使用）
const legacyDescriptionItems = computed(() => {
  const p = props.product;
  if (!p) return [];
  const out = [];
  const zh = locale.value !== 'en';
  if (p.name_en) out.push({ label: zh ? '英文名' : 'English Name', content: p.name_en });
  if (p.chemical_name) {
    out.push({ label: zh ? '化学名' : 'Chemical Name', content: p.chemical_name });
  }
  if (p.molecular_formula) {
    out.push({ label: zh ? '分子式' : 'Molecular Formula', content: p.molecular_formula });
  }
  if (p.cas) out.push({ label: zh ? 'CAS 号' : 'CAS No.', content: p.cas });
  return out;
});

/**
 * 权威描述条目（[{label, content}]）。
 * 返回 null 表示该产品根本没有权威描述数据（此时才允许回退旧兜底）；
 * 返回空数组表示权威数据存在但内容是 «UNPARSED» 占位符（HM901），
 * 这种情况按「数据缺失」处理：不渲染，也绝不用旧文案冒充。
 */
const authoritativeDescriptions = computed(() => {
  const v = props.product?.descriptions;
  if (!Array.isArray(v)) return null;
  return dropUnparsedItems(v);
});

const descriptionsData = computed(() => {
  const auth = authoritativeDescriptions.value;
  if (auth) return auth;
  // 权威 HmDescriptions 产品缺失描述时宁可留空，绝不回退旧列臆造。
  // HmTable 型权威产品（原站确有英文名/化学名/分子式/CAS 四项）保留旧列兜底，
  // 与原站模板一致，不属于臆造。
  if (isAuthoritative.value && detailComponent.value !== 'HmTable') return [];
  return legacyDescriptionItems.value;
});

// 描述块标题：
//   HmDescriptions 分支 —— 原站写死 `${t('...TechnicalSpecifications')}:`（中文「技术指标:」）。
//     注意不能用 detail_title：该列对这批产品抓到的是首个折叠面板标题（如「1.环氧固化剂」），不可用。
//   HmTable 分支     —— 原站写死型号字符串，取 detail_title。
//     原站已知不一致：HM901-75 目录树标签是「HM901-75」，详情页标题是「HM90175」（title_note_json
//     里 verified 记录了这一点）。两处都照搬，不做统一。
const descriptionsTitle = computed(() => {
  if (detailComponent.value === 'HmDescriptions') return `${tSpec('技术指标')}:`;
  return props.product?.detailTitle || props.nodeLabel || pick(props.product, 'name', 'name_en');
});

// ---------------------------------------------------------------------------
// 3) 技术指标表
// ---------------------------------------------------------------------------

/** 权威表：table_json = { columns: ['项目','单位','规格'], rows: [[...], ...] } */
const authoritativeTable = computed(() => {
  const tbl = props.product?.table;
  if (!tbl || typeof tbl !== 'object') return null;
  const columns = Array.isArray(tbl.columns) ? tbl.columns : [];
  const rows = Array.isArray(tbl.rows) ? tbl.rows : [];
  if (!columns.length || !rows.length) return null;
  return { columns, rows };
});

const techTitle = computed(
  () => introValueBySuffix(introList.value, 'TechnicalSpecifications') || tSpec('技术指标'),
);

// HmTable 需要 [{prop,label}] + [{prop: value}]；权威表的列名原样照抄，不走词典翻译
// （中英各有一份 columns，已在 store 层按 locale 选好）。
const specColumns = computed(() => {
  const tbl = authoritativeTable.value;
  if (tbl) return tbl.columns.map((label, i) => ({ prop: `c${i}`, label }));
  return [
    { prop: 'item', label: tSpec('项目') },
    { prop: 'unit', label: tSpec('单位') },
    { prop: 'specification', label: tSpec('规格') },
  ];
});

const legacySpecs = computed(() => {
  try {
    const parsed = JSON.parse(props.product?.specs_json || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
});

// specs_json 里混入的非指标条目（特性 / 应用 / 包装）不进技术指标表
const NON_SPEC_LABELS = [
  '主要特性',
  '特性',
  '主要特点',
  '应用',
  '主要用途',
  '主要应用领域',
  '包装与储存',
  '包装规格',
];

const legacySpecRows = computed(() =>
  legacySpecs.value
    .filter((s) => s && s.label && !NON_SPEC_LABELS.includes(s.label))
    .map((s) => ({
      item: locale.value === 'en' ? s.label_en || tSpec(s.label) : s.label,
      unit: s.unit || '--',
      specification: locale.value === 'en' ? s.value_en || tSpecValue(s.value) : s.value,
    })),
);

const specRows = computed(() => {
  const tbl = authoritativeTable.value;
  if (tbl) {
    return tbl.rows.map((row) => {
      const obj = {};
      (Array.isArray(row) ? row : []).forEach((cell, i) => {
        obj[`c${i}`] = cell;
      });
      return obj;
    });
  }
  // 权威产品无权威表时绝不回退 specs_json 聚合表：
  // 原站 HmDescriptions 型产品以 HmDescriptions 列表呈现指标，并无独立指标表。
  if (isAuthoritative.value) return [];
  return legacySpecRows.value;
});

// ---------------------------------------------------------------------------
// 4) 折叠面板
// ---------------------------------------------------------------------------

const appTitle = computed(
  () => introValueBySuffix(introList.value, 'MainApplicationFields') || tSpec('主要应用领域'),
);

// 「主要应用领域」下的引导语（原站 key 形如 HM126MainApplicationFieldsContent）
const applicationIntro = computed(() => {
  const hit = introList.value.find((it) =>
    introKeyTail(it).endsWith('MainApplicationFieldsContent'),
  );
  return hit && typeof hit.value === 'string' ? hit.value : '';
});

// store 层已按「name 在组内重复」把扁平面板还原成多个 HmCollapse 实例
const collapseGroups = computed(() => {
  const g = props.product?.collapseGroups;
  return Array.isArray(g) ? g : [];
});
const extraCollapseGroups = computed(() => collapseGroups.value.slice(1));

/**
 * 把「1. 标题：正文」式的多行文本拆成折叠面板条目（仅在无权威 collapse 时使用）。
 * 拆不出结构时退化为单条（标题为空，仅正文），绝不臆造内容。
 * @param {string} text 原始文本
 * @param {string} prefix 生成的 name 前缀，避免多个折叠组 name 冲突
 * @returns {Array<{title:string,name:string,content:Array<{title:string,value:string}>}>} 面板条目
 */
function toCollapseItems(text, prefix) {
  const raw = (text || '').trim();
  if (!raw) return [];

  const lines = raw
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items = [];
  lines.forEach((line, idx) => {
    // 去掉「1.」「1、」「1)」这类前导编号
    const body = line.replace(/^\s*\d+\s*[.、)）]\s*/, '').trim();
    if (!body) return;
    // 「标题：正文」结构（中文冒号或英文冒号），标题需足够短才视为标题
    const m = body.match(/^([^：:]{1,24})[：:]\s*(.+)$/s);
    if (m) {
      items.push({
        title: m[1].trim(),
        name: `${prefix}-${idx}`,
        content: [{ title: '', value: m[2].trim() }],
      });
    } else {
      items.push({
        title: body.length > 32 ? `${body.slice(0, 32)}…` : body,
        name: `${prefix}-${idx}`,
        content: [{ title: '', value: body }],
      });
    }
  });
  return items;
}

const legacyApplicationText = computed(() =>
  pick(props.product, 'application', 'application_en').trim(),
);
const legacyFeaturesText = computed(() => pick(props.product, 'features', 'features_en').trim());

const legacyApplicationLines = computed(() =>
  legacyApplicationText.value
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter(Boolean),
);

const legacyApplicationIntro = computed(() => {
  const lines = legacyApplicationLines.value;
  if (!lines.length) return '';
  const first = lines[0];
  const numbered = /^\s*\d+\s*[.、)）]/.test(first);
  // 只有一行时整体作为概述；首行未编号且后面还有编号行时，首行为引导语
  if (lines.length === 1) return first;
  if (!numbered) return first;
  return '';
});

const legacyApplicationCollapse = computed(() => {
  const lines = legacyApplicationLines.value;
  if (lines.length <= 1) return [];
  const body = legacyApplicationIntro.value ? lines.slice(1) : lines;
  return toCollapseItems(body.join('\n'), 'app');
});

const legacyFeatureCollapse = computed(() => toCollapseItems(legacyFeaturesText.value, 'feat'));

// ---------------------------------------------------------------------------
// 5) 包装规格
// ---------------------------------------------------------------------------
// 权威值（detail_packaging）自身已包含「包装规格：」前缀，必须原样输出。
// 缺失时才用旧的 packaging 列 + 本地标签，保持既有行为。
const detailPackagingText = computed(() => {
  const v = props.product?.detailPackaging;
  return typeof v === 'string' ? v : '';
});
const legacyPackagingText = computed(() => pick(props.product, 'packaging', 'packaging_en'));
</script>

<style scoped>
.pdp {
  padding-bottom: 8px;
}

.pdp-actions {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: flex-end;
  margin-bottom: 16px;
}

/* 1) 顶部简介：对应原站 .marginBot-16 */
.pdp-intro {
  font-size: 15px;
  color: var(--text);
  line-height: 1.85;
  margin-bottom: 16px;
  white-space: pre-line;
}

/* 2) 描述块 */
.pdp-descriptions :deep(.el-descriptions__title) {
  font-size: 20px;
  font-weight: 600;
  color: var(--heading);
}
.pdp-descriptions :deep(.el-descriptions__label) {
  width: 140px;
  color: var(--heading);
  font-weight: 600;
  background: var(--bg-soft);
}
.pdp-descriptions :deep(.el-descriptions__content) {
  color: var(--text);
  word-break: break-word;
  white-space: pre-line;
}

/* 3)(4)(5) 段落标题：对应原站 .margin-16 / .margin-8 */
.pdp-block-title {
  font-size: 17px;
  font-weight: 600;
  color: var(--heading);
  margin: 24px 0 12px;
  padding-left: 10px;
  border-left: 3px solid var(--primary);
  white-space: pre-line;
}
.pdp-block {
  margin-top: 8px;
}
.pdp-block-intro {
  margin: 8px 0 12px;
  font-size: 14px;
  color: var(--text);
  line-height: 1.85;
  white-space: pre-line;
}
.pdp-block-pack {
  margin-top: 24px;
  font-size: 14px;
  color: var(--text);
  line-height: 1.85;
  white-space: pre-line;
}
.pdp-pack-label {
  font-weight: 600;
  color: var(--heading);
}

.pdp-empty {
  text-align: center;
  padding: 80px 0;
  color: var(--text-2);
}
.pdp-empty h1 {
  font-size: 24px;
  margin-bottom: 20px;
  color: var(--heading);
}
.pdp-empty .back {
  color: var(--primary);
  font-weight: 600;
}

@media (max-width: 768px) {
  .pdp-actions {
    justify-content: flex-start;
    flex-wrap: wrap;
  }
  .pdp-descriptions :deep(.el-descriptions) {
    --el-descriptions-item-bordered-label-min-width: 90px;
  }
}
</style>
