<template>
  <div
    class="tree-node"
    :class="{
      'is-active': isActive,
      'is-open': isOpen,
      'is-placeholder': node.type === 'placeholder',
    }"
  >
    <div class="tree-row" :style="rowStyle" @click="onClick">
      <span v-if="hasChildren" class="tree-toggle" @click.stop="toggle">
        <el-icon><ArrowRight /></el-icon>
      </span>
      <span v-else class="tree-spacer" />
      <span class="tree-label">{{ nodeLabel }}</span>
      <span v-if="productCount" class="tree-badge">{{ productCount }}</span>
    </div>
    <div v-if="hasChildren && isOpen" class="tree-children">
      <TreeNode
        v-for="child in node.children"
        :key="child.id"
        :node="child"
        :active-id="activeId"
        :expanded-ids="expandedIds"
        :depth="depth + 1"
        @select="$emit('select', $event)"
      />
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { ArrowRight } from '@element-plus/icons-vue';
import { locale } from '../i18n';
import { walkTree } from '../data/productTree';

const props = defineProps({
  // node 在下方直接解引用（props.node.id），缺失即崩，故为必填
  node: { type: Object, required: true },
  activeId: { type: String, default: '' },
  expandedIds: { type: Set, default: () => new Set() },
  depth: { type: Number, default: 0 },
});
const emit = defineEmits(['select']);

const manualOpen = ref(props.expandedIds.has(props.node.id));
const hasChildren = computed(() => props.node.children && props.node.children.length > 0);
const isActive = computed(() => props.activeId === props.node.id);
const hasActiveDescendant = computed(() => {
  if (!props.activeId) return false;
  let found = false;
  const walk = (n) => {
    if (found) return;
    if (n.id === props.activeId) {
      found = true;
      return;
    }
    (n.children || []).forEach(walk);
  };
  walk(props.node);
  return found && props.node.id !== props.activeId;
});
// isOpen 完全由手动状态决定，激活路径变化时自动展开祖先（便于定位当前选中）
const isOpen = computed(() => manualOpen.value);
watch(
  () => props.activeId,
  () => {
    if (hasActiveDescendant.value) manualOpen.value = true;
  },
);

const nodeLabel = computed(() => {
  const n = props.node;
  return locale.value === 'en' ? n.labelEn || n.label : n.label;
});

const productCount = computed(() => {
  if (props.node.type === 'product') return props.node.resolvedProduct ? 1 : 0;
  let count = 0;
  walkTree(props.node, (n) => {
    if (n.type === 'product' && n.resolvedProduct) count++;
  });
  return count;
});

const rowStyle = computed(() => ({ paddingLeft: `${12 + props.depth * 14}px` }));

function toggle() {
  manualOpen.value = !manualOpen.value;
}
function onClick() {
  if (props.node.type === 'placeholder') return;
  emit('select', props.node);
  if (hasChildren.value && !isOpen.value) manualOpen.value = true;
}
</script>

<style scoped>
.tree-node {
  font-size: 14px;
}
.tree-row {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 38px;
  border-radius: 8px;
  color: var(--text-2);
  cursor: pointer;
  transition: all 0.15s ease;
  margin-bottom: 2px;
}
.tree-row:hover:not(.is-placeholder) {
  background: var(--bg-soft);
  color: var(--heading);
}
.tree-node.is-active > .tree-row {
  background: var(--brand-grad-soft);
  color: var(--primary);
  font-weight: 600;
}
.tree-node.is-placeholder > .tree-row {
  color: var(--text-light);
  cursor: default;
}

.tree-toggle {
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-light);
  transition: transform 0.2s;
}
.tree-node.is-open > .tree-row .tree-toggle {
  transform: rotate(90deg);
}
.tree-spacer {
  width: 18px;
}

.tree-label {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tree-badge {
  font-size: 11px;
  color: var(--text-light);
  background: var(--bg-soft);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 1px 7px;
}
.tree-node.is-active > .tree-row .tree-badge {
  background: rgba(30, 111, 255, 0.12);
  border-color: rgba(30, 111, 255, 0.25);
  color: var(--primary);
}

.tree-children {
  margin-left: 6px;
  padding-left: 6px;
  border-left: 1px dashed var(--border);
}
</style>
