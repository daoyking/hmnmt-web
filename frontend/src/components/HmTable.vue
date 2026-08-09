<template>
  <div class="hm-table-wrap">
    <table class="hm-table">
      <thead>
        <tr>
          <th v-for="col in columns" :key="col.prop" :style="colStyle(col)">
            {{ col.label }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, i) in tableData" :key="i">
          <td v-for="col in columns" :key="col.prop">
            {{ cellText(row, col.prop) }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup>
/**
 * HmTable —— 复刻原站 hmnmt.com 的 HmTable 组件。
 * 原站用法（见 hm126 chunk）：
 *   <HmTable :tableData="tableData" :columns="columns" />
 *   columns = [{ prop:'item', label:'项目' }, { prop:'unit', label:'单位' },
 *              { prop:'specification', label:'规格' }]
 * 纯展示表格，无排序、无分页、无选择列。
 */
defineProps({
  /** 表格行数据，每行是一个以 column.prop 为键的普通对象 */
  tableData: { type: Array, default: () => [] },
  /** 列定义：{ prop, label, width? } */
  columns: { type: Array, default: () => [] },
});

/**
 * 计算列宽样式。
 * @param {{width?: string|number}} col 列定义
 * @returns {object} 内联样式对象
 */
function colStyle(col) {
  if (!col || !col.width) return {};
  const w = typeof col.width === 'number' ? `${col.width}px` : col.width;
  return { width: w };
}

/**
 * 取单元格文本，空值统一显示为 `--`（与原站一致）。
 * @param {object} row 行数据
 * @param {string} prop 列键
 * @returns {string} 单元格文本
 */
function cellText(row, prop) {
  const v = row?.[prop];
  if (v === null || v === undefined || v === '') return '--';
  return String(v);
}
</script>

<style scoped>
.hm-table-wrap {
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
  overflow-x: auto;
}
.hm-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}
.hm-table th,
.hm-table td {
  padding: 12px 16px;
  text-align: left;
  vertical-align: top;
  border-bottom: 1px solid var(--border);
  border-right: 1px solid var(--border);
}
.hm-table th:last-child,
.hm-table td:last-child {
  border-right: none;
}
.hm-table th {
  background: var(--bg-soft);
  color: var(--heading);
  font-weight: 600;
  white-space: nowrap;
}
.hm-table td {
  color: var(--text);
  line-height: 1.7;
  word-break: break-word;
}
.hm-table tbody tr:last-child td {
  border-bottom: none;
}
/* 斑马纹：原站无斑马纹（CSS 无 nth-child 规则、el-table 无 stripe prop），
   按用户要求添加。偶数行用 --surface-2（浅色 #f1f5fb / 深色 #162036），与品牌色协调。 */
.hm-table tbody tr:nth-child(even) {
  background: var(--surface-2);
}
</style>
