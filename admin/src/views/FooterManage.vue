<template>
  <div>
    <div class="bar">
      <el-button type="primary" @click="openAdd"> 新增链接 </el-button>
    </div>
    <el-table :data="list" border>
      <el-table-column prop="id" label="ID" width="60" />
      <el-table-column prop="group_name" label="分组" width="120" />
      <el-table-column prop="title" label="标题" width="200" />
      <el-table-column prop="link" label="链接" show-overflow-tooltip />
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
        <el-form-item label="分组">
          <el-input v-model="form.group_name" placeholder="如：关于我们" />
        </el-form-item>
        <el-form-item label="标题">
          <el-input v-model="form.title" />
        </el-form-item>
        <el-form-item label="链接">
          <el-input v-model="form.link" placeholder="如：/about" />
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
const blank = () => ({ group_name: '', title: '', link: '', sort: 0 });

async function load() {
  list.value = await get('/footer_links');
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
  if (editing.value) await put('/footer_links/' + form.value.id, form.value);
  else await post('/footer_links', form.value);
  vis.value = false;
  ElMessage.success('已保存');
  load();
}
async function remove(r) {
  await del('/footer_links/' + r.id);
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
