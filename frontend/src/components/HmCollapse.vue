<template>
  <el-collapse v-model="active" class="hm-collapse">
    <el-collapse-item
      v-for="item in collapseData"
      :key="item.name"
      :title="item.title"
      :name="item.name"
    >
      <div v-for="(block, i) in item.content || []" :key="i" class="hm-collapse-block">
        <div v-if="block.title" class="hm-collapse-block-title">
          {{ block.title }}
        </div>
        <div class="hm-collapse-block-value">
          {{ block.value }}
        </div>
      </div>
    </el-collapse-item>
  </el-collapse>
</template>

<script setup>
/**
 * HmCollapse —— 复刻原站 hmnmt.com 的 HmCollapse 组件。
 * 原站用法（见 hm126 chunk）：
 *   <HmCollapse :collapseData="collapseData" />
 *   collapseData = [{
 *     title: '地坪涂料', name: '1',
 *     content: [ { title: '', value: '正文…' },
 *                { title: '优势', value: '优势正文…' } ]
 *   }]
 */
import { ref, watch } from 'vue';

const props = defineProps({
  /** 折叠面板数据：{ title, name, content: [{ title, value }] } */
  collapseData: { type: Array, default: () => [] },
});

// 默认展开全部折叠项
// ⚠️ 偏离提示：原站首屏默认只展开第一项。用户显式要求「全部展开」= UX 覆盖，
//    与原站首屏行为不同。按用户要求实现。
const active = ref([]);

watch(
  () => props.collapseData,
  (list) => {
    active.value = list && list.length ? list.map((item) => item.name) : [];
  },
  { immediate: true, deep: false },
);
</script>

<style scoped>
.hm-collapse {
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}
.hm-collapse :deep(.el-collapse-item__header) {
  font-size: 15px;
  font-weight: 600;
  color: var(--heading);
  line-height: 1.5;
  height: auto;
  padding: 14px 0;
}
.hm-collapse :deep(.el-collapse-item__content) {
  padding-bottom: 16px;
  color: var(--text);
  font-size: 14px;
  line-height: 1.85;
}
.hm-collapse-block + .hm-collapse-block {
  margin-top: 10px;
}
.hm-collapse-block-title {
  font-weight: 600;
  color: var(--heading);
  margin-bottom: 4px;
}
.hm-collapse-block-value {
  white-space: pre-line;
  word-break: break-word;
}
</style>
