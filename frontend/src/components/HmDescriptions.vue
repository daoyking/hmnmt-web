<template>
  <!--
    HmDescriptions —— 1:1 复刻原站 hmnmt.com 的 HmDescriptions 组件。
    原站源码见 /tmp/orig_all/HmDescriptions-BdFFHs_t.js（独立 chunk，802B，内部 empty css）。
    原站为 Element Plus el-descriptions 的薄封装，无自定义样式，DOM 结构如下：
      <el-descriptions :title :border :column :size>
        <el-descriptions-item v-for="item in data" :key="item.label" :label="item.label">
          {{ item.content }}
        </el-descriptions-item>
      </el-descriptions>
    注意：原站该组件自身无任何 class / 自定义 CSS（chunk 内 empty css），
    完全复用 Element Plus el-descriptions 默认样式；父级通过 :deep 注入主题样式。
    数据条目字段名为 label / content（区别于本站旧的 descriptionItems 用的 value）。
  -->
  <el-descriptions :title="title" :border="border" :column="column" :size="size">
    <el-descriptions-item v-for="item in data" :key="item.label" :label="item.label">
      {{ item.content }}
    </el-descriptions-item>
  </el-descriptions>
</template>

<script setup>
/**
 * HmDescriptions 组件 props（与原站 chunk 完全一致）：
 * @typedef {Object} DescItem
 * @property {string} label   左列标签（如「分子式」「分子量」「CAS 号」）
 * @property {string} content 右列内容（原样照抄，含下标/符号/标点，不做任何"美化"）
 */
defineProps({
  /** 描述条目数组：{ label, content } */
  data: { type: Array, default: () => [] },
  /** 标题（原站多为型号，如「HM126(E44)」） */
  title: { type: String, default: '' },
  /** 是否带边框（原站默认 true） */
  border: { type: Boolean, default: true },
  /** 列数（原站默认 1，即两列单列布局） */
  column: { type: Number, default: 1 },
  /** 尺寸（原站默认 'large'） */
  size: { type: String, default: 'large' },
});
</script>
