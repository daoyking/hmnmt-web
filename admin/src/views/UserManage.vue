<template>
  <div>
    <PageHead
      title="用户管理"
      :subtitle="`网站表单提交（留言 / 样品申请），共 ${list.length} 条，未处理 ${pending} 条`"
    >
      <el-button @click="load">
        <el-icon><Refresh /></el-icon>刷新
      </el-button>
    </PageHead>

    <div class="stat-row">
      <div class="stat-card">
        <div class="s-num">
          {{ list.length }}
        </div>
        <div class="s-label">总提交</div>
      </div>
      <div class="stat-card warn">
        <div class="s-num">
          {{ pending }}
        </div>
        <div class="s-label">待处理</div>
      </div>
      <div class="stat-card ok">
        <div class="s-num">
          {{ handled }}
        </div>
        <div class="s-label">已处理</div>
      </div>
      <div class="stat-card">
        <div class="s-num">
          {{ sampleCount }}
        </div>
        <div class="s-label">样品申请</div>
      </div>
    </div>

    <el-card>
      <el-table :data="list" border stripe>
        <el-table-column prop="id" label="ID" width="64" />
        <el-table-column prop="name" label="姓名" width="110" />
        <el-table-column prop="company" label="公司" min-width="140" show-overflow-tooltip />
        <el-table-column prop="phone" label="电话" width="130" />
        <el-table-column prop="email" label="邮箱" min-width="150" show-overflow-tooltip />
        <el-table-column label="来源" width="110" align="center">
          <template #default="{ row }">
            <el-tag
              :type="row.source === 'sample' ? 'warning' : 'info'"
              effect="light"
              size="small"
            >
              {{ row.source === 'sample' ? '样品申请' : '网站留言' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="product" label="意向产品" min-width="130" show-overflow-tooltip />
        <el-table-column label="内容" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.content || row.note || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="row.status === 'done' ? 'success' : 'danger'" effect="dark" size="small">
              {{ row.status === 'done' ? '已处理' : '未处理' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="提交时间" width="170">
          <template #default="{ row }">
            {{ fmt(row.created_at) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="170" fixed="right">
          <template #default="{ row }">
            <el-button size="small" @click="openDetail(row)"> 查看 </el-button>
            <el-button size="small" type="success" plain @click="toggleStatus(row)">
              {{ row.status === 'done' ? '标未处理' : '标记处理' }}
            </el-button>
            <el-button size="small" type="danger" plain @click="remove(row)"> 删除 </el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-empty v-if="!list.length" description="暂无表单提交" />
    </el-card>

    <el-dialog v-model="detailVis" title="提交详情" width="560px" top="6vh">
      <el-descriptions v-if="cur" :column="1" border>
        <el-descriptions-item label="ID">
          {{ cur.id }}
        </el-descriptions-item>
        <el-descriptions-item label="来源">
          <el-tag :type="cur.source === 'sample' ? 'warning' : 'info'" effect="light" size="small">
            {{ cur.source === 'sample' ? '样品申请' : '网站留言' }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="姓名">
          {{ cur.name }}
        </el-descriptions-item>
        <el-descriptions-item label="公司">
          {{ cur.company || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="电话">
          {{ cur.phone || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="邮箱">
          {{ cur.email || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="意向产品">
          {{ cur.product || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="主题">
          {{ cur.subject || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="内容">
          {{ cur.content || cur.note || '—' }}
        </el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag :type="cur.status === 'done' ? 'success' : 'danger'" effect="dark" size="small">
            {{ cur.status === 'done' ? '已处理' : '未处理' }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="提交时间">
          {{ fmt(cur.created_at) }}
        </el-descriptions-item>
      </el-descriptions>
      <template #footer>
        <el-button @click="detailVis = false"> 关闭 </el-button>
        <el-button
          type="success"
          @click="
            toggleStatus(cur);
            detailVis = false;
          "
        >
          {{ cur && cur.status === 'done' ? '标为未处理' : '标记已处理' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { get, put, del } from '../api/request';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Refresh } from '@element-plus/icons-vue';
import PageHead from '../components/PageHead.vue';

const list = ref([]);
const detailVis = ref(false);
const cur = ref(null);

const pending = computed(() => list.value.filter((m) => m.status !== 'done').length);
const handled = computed(() => list.value.filter((m) => m.status === 'done').length);
const sampleCount = computed(() => list.value.filter((m) => m.source === 'sample').length);

async function load() {
  list.value = await get('/messages');
}
function fmt(s) {
  if (!s) return '—';
  try {
    return new Date(s).toLocaleString('zh-CN', { hour12: false });
  } catch {
    return s;
  }
}
function openDetail(r) {
  cur.value = r;
  detailVis.value = true;
}
async function toggleStatus(r) {
  const next = r.status === 'done' ? 'new' : 'done';
  await put('/messages/' + r.id, { status: next });
  ElMessage.success(next === 'done' ? '已标记为处理' : '已取消处理标记');
  load();
}
async function remove(r) {
  await ElMessageBox.confirm(`确认删除「${r.name}」的提交记录？`, '删除确认', { type: 'warning' });
  await del('/messages/' + r.id);
  ElMessage.success('已删除');
  load();
}
onMounted(load);
</script>

<style scoped>
.stat-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
  margin-bottom: 18px;
}
.stat-card {
  background: var(--hm-surface);
  border: 1px solid var(--hm-border);
  border-radius: var(--hm-radius);
  padding: 16px 18px;
  box-shadow: var(--hm-shadow);
}
.stat-card .s-num {
  font-size: 26px;
  font-weight: 800;
  color: var(--hm-text);
  line-height: 1.1;
}
.stat-card .s-label {
  margin-top: 4px;
  font-size: 13px;
  color: var(--hm-text-secondary);
}
.stat-card.warn .s-num {
  color: var(--hm-warning);
}
.stat-card.ok .s-num {
  color: var(--hm-success);
}
</style>
