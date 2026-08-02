<template>
  <div>
    <div class="bar">
      <el-button type="primary" @click="openAdd"> 新增里程碑 </el-button>
    </div>
    <el-table :data="list" border>
      <el-table-column prop="id" label="ID" width="60" />
      <el-table-column prop="year" label="年份" width="90" />
      <el-table-column prop="title" label="标题" width="160" />
      <el-table-column prop="description" label="描述" show-overflow-tooltip />
      <el-table-column prop="sort" label="排序" width="60" />
      <el-table-column label="操作" width="150">
        <template #default="{ row }">
          <el-button size="small" @click="openEdit(row)"> 编辑 </el-button>
          <el-button size="small" type="danger" @click="remove(row)"> 删除 </el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-dialog v-model="vis" :title="editing ? '编辑' : '新增'">
      <el-form :model="form" label-width="80px">
        <el-form-item label="年份">
          <el-input v-model="form.year" />
        </el-form-item>
        <el-form-item label="标题">
          <el-input v-model="form.title" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="form.sort" />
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
const blank = () => ({ year: '', title: '', description: '', sort: 0 });

async function load() {
  list.value = await get('/milestones');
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
  if (editing.value) await put('/milestones/' + form.value.id, form.value);
  else await post('/milestones', form.value);
  vis.value = false;
  ElMessage.success('已保存');
  load();
}
async function remove(r) {
  await del('/milestones/' + r.id);
  ElMessage.success('已删除');
  load();
}
onMounted(load);
</script>

<style scoped>
.bar {
  margin-bottom: 12px;
}
</style>
