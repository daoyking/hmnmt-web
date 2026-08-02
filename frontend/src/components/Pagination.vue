<template>
  <div class="pc-pagination">
    <span v-if="total > 0" class="pc-pageinfo">{{ t('resultCount').replace('{n}', total) }}</span>
    <el-pagination
      :current-page="page"
      :page-size="pageSize"
      :total="total"
      layout="prev, pager, next"
      :prev-text="t('prevPage')"
      :next-text="t('nextPage')"
      background
      @current-change="(p) => emit('change', p)"
    />
  </div>
</template>

<script setup>
import { t } from '../i18n';

defineProps({
  page: { type: Number, default: 1 },
  total: { type: Number, default: 0 },
  pageSize: { type: Number, default: 12 },
});
const emit = defineEmits(['change']);
</script>

<style scoped>
.pc-pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  flex-wrap: wrap;
  margin-top: 32px;
}
.pc-pageinfo {
  font-size: 13px;
  color: var(--text-light);
}
.pc-pagination :deep(.el-pagination.is-background .el-pager li.is-active) {
  background: var(--brand-grad);
  color: #fff;
  border: none;
  box-shadow: var(--glow);
}
.pc-pagination :deep(.el-pagination.is-background .el-pager li:hover),
.pc-pagination :deep(.el-pagination.is-background .btn-prev:hover),
.pc-pagination :deep(.el-pagination.is-background .btn-next:hover) {
  color: var(--primary);
}
@media (max-width: 480px) {
  .pc-pagination {
    gap: 10px;
  }
}
</style>
