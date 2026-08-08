<template>
  <div class="tree-node" :class="{ 'is-active': isActive }">
    <div class="tree-row" :style="rowStyle" @click="onClick">
      <el-tooltip
        :content="fullLabel"
        :disabled="!overflowed"
        placement="top"
        effect="light"
        :show-after="200"
      >
        <span ref="labelEl" class="tree-label">{{ fullLabel }}</span>
      </el-tooltip>
    </div>

    <!--
      原站 HmTreeItem 在 node.children.length > 0 时无条件渲染子层：
      没有开关、没有条件隐藏，左树恒定全展开。此处保持一致。
    -->
    <div v-if="hasChildren" class="tree-children">
      <TreeNode
        v-for="child in node.children"
        :key="child.id"
        :node="child"
        :active-id="activeId"
        :depth="depth + 1"
        @select="$emit('select', $event)"
      />
    </div>
  </div>
</template>

<script setup>
/**
 * 目录树节点（对齐原站 HmTreeItem）。
 *
 * 逐字铁律：标签直接渲染 node.label 原文，不做任何 JS 截断。
 * 原站 HmTree 虽然声明了 maxLabelLength 并往下传，但 HmTreeItem 渲染的是原始
 * 标签；超长只由 CSS overflow 处理，溢出时用 el-tooltip 悬浮全文。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { locale } from '../i18n';

const props = defineProps({
  // node 在下方直接解引用（props.node.id），缺失即崩，故为必填
  node: { type: Object, required: true },
  activeId: { type: String, default: '' },
  depth: { type: Number, default: 0 },
});
const emit = defineEmits(['select']);

const labelEl = ref(null);
const overflowed = ref(false);

const hasChildren = computed(() => !!(props.node.children && props.node.children.length));
const isActive = computed(() => props.activeId === props.node.id);

// 展示标签：中文态取 label，英文态取 labelEn（缺失回落中文），原文照出
const fullLabel = computed(() => {
  const n = props.node;
  return locale.value === 'en' ? n.labelEn || n.label : n.label;
});

// 缩进逐字对齐原站 HmTreeItem 的 .level-1..4 规则：12 / 32 / 52 / 72px（首级 12，每级 +20）。
// 原站 level 从 1 起，本组件 depth 从 0 起，故 level = depth + 1。
const rowStyle = computed(() => ({ paddingLeft: `${12 + props.depth * 20}px` }));

/** 测量标签是否溢出，决定是否启用 tooltip（对齐原站 scrollWidth > clientWidth 判据）。 */
function measure() {
  const el = labelEl.value;
  overflowed.value = !!el && el.scrollWidth > el.clientWidth;
}

onMounted(() => {
  measure();
  // 原站 HmTreeItem 同样监听 resize 重测：侧栏在响应式断点下会变宽窄，
  // 只在 mount 时测一次会让 tooltip 的启用状态失真。
  window.addEventListener('resize', measure);
});
onBeforeUnmount(() => {
  window.removeEventListener('resize', measure);
});
watch(fullLabel, () => {
  nextTick(measure);
});

function onClick() {
  emit('select', props.node);
}
</script>

<style scoped>
/*
  逐字对齐原站 HmTreeItem-Aw3BvtpX.css（scope data-v-ec49d167）：
    .node-content { height:32px; padding:0 8px; border-radius:4px; margin:1px 0 }
    .node-content:hover { background-color:#f5f7fa }
    .node-current      { background-color:#ecf5ff; color:#4facfe; font-weight:500 }
  选中 / hover 用原站十六进制原值，不套主题变量 —— 主题变量会随品牌色改动漂移。
  原站三个树 CSS 文件里 font-size 出现 0 次，字号一律继承（全局 #app 16px），
  这里绝不能硬编码字号。
*/
.tree-row {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  /* 左内边距由行内 paddingLeft 按层级覆盖，此处只提供右侧 8px */
  padding: 0 8px;
  border-radius: 4px;
  color: var(--text-2);
  cursor: pointer;
  transition: all 0.15s ease;
  margin: 1px 0;
}
.tree-row:hover {
  background: #f5f7fa;
}
.tree-node.is-active > .tree-row {
  background: #ecf5ff;
  color: #4facfe;
  font-weight: 500;
}

.tree-label {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/*
  原站 .children-wrap 只有 display:block!important + visibility:visible!important
  + height:auto!important（把折叠焊死），无边框、无额外缩进 —— 缩进完全来自每行
  自身的 padding-left。故此处是纯容器，不加任何样式。
*/
</style>
