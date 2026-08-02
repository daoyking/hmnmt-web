<template>
  <div>
    <div class="bar">
      <el-button type="primary" @click="openAdd"> 新增子页面 </el-button>
    </div>
    <el-table :data="list" border>
      <el-table-column prop="id" label="ID" width="60" />
      <el-table-column prop="page_key" label="页面标识" width="160" />
      <el-table-column prop="title" label="标题" width="200" />
      <el-table-column label="操作" width="150">
        <template #default="{ row }">
          <el-button size="small" @click="openEdit(row)"> 编辑 </el-button>
          <el-button size="small" type="danger" @click="remove(row)"> 删除 </el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-dialog v-model="vis" :title="editing ? '编辑' : '新增'">
      <el-form :model="form" label-width="90px">
        <el-form-item label="页面标识">
          <el-input v-model="form.page_key" placeholder="如：about" :disabled="editing" />
        </el-form-item>
        <el-form-item label="标题">
          <el-input v-model="form.title" />
        </el-form-item>
        <el-form-item label="区块JSON">
          <el-input v-model="form.blocks_json" type="textarea" :rows="8" placeholder="[]" />
          <span class="hint">区块内容，JSON 数组格式（后续可扩展富文本）</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="vis = false"> 取消 </el-button>
        <el-button type="primary" @click="save"> 保存 </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { get, post, put, del } from '../api/request';
import { ElMessage } from 'element-plus';

const list = ref([]);
const vis = ref(false);
const editing = ref(false);
const form = ref({});
const blank = () => ({ page_key: '', title: '', blocks_json: '[]' });

async function load() {
  list.value = await get('/pages');
}
function openAdd() {
  editing.value = false;
  form.value = blank();
  vis.value = true;
}
function openEdit(r) {
  editing.value = true;
  form.value = { ...r };
  vis.value = true;
}
async function save() {
  if (editing.value) await put('/pages/' + form.value.id, form.value);
  else await post('/pages', form.value);
  vis.value = false;
  ElMessage.success('已保存');
  load();
}
async function remove(r) {
  await del('/pages/' + r.id);
  ElMessage.success('已删除');
  load();
}
onMounted(load);
</script>

<style scoped>
.bar {
  margin-bottom: 12px;
}
.hint {
  color: #999;
  font-size: 12px;
  margin-left: 8px;
}
</style>
