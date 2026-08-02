<template>
  <div>
    <PageHead title="新闻动态" subtitle="企业新闻与行业资讯统一管理">
      <el-button type="primary" @click="openAdd">
        <el-icon><Plus /></el-icon>新增新闻
      </el-button>
    </PageHead>

    <el-table :data="list" border class="list-tbl">
      <el-table-column prop="id" label="ID" width="60" />
      <el-table-column label="封面" width="90">
        <template #default="{ row }">
          <img
            v-if="row.cover"
            :src="row.cover"
            style="width: 70px; height: 50px; object-fit: cover"
          />
        </template>
      </el-table-column>
      <el-table-column prop="title" label="标题" show-overflow-tooltip />
      <el-table-column prop="date" label="日期" width="120" />
      <el-table-column prop="category" label="分类" width="100" />
      <el-table-column label="操作" width="150">
        <template #default="{ row }">
          <el-button size="small" @click="openEdit(row)"> 编辑 </el-button>
          <el-button size="small" type="danger" @click="remove(row)"> 删除 </el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="vis" :title="editing ? '编辑' : '新增'" width="640px">
      <el-form :model="form" label-width="80px">
        <el-form-item label="标题">
          <el-input v-model="form.title" />
        </el-form-item>
        <el-form-item label="日期">
          <el-input v-model="form.date" placeholder="YYYY-MM-DD" />
        </el-form-item>
        <el-form-item label="分类">
          <el-input v-model="form.category" />
        </el-form-item>
        <el-form-item label="封面">
          <el-input
            v-model="form.cover"
            placeholder="URL或上传"
            style="width: 70%; margin-right: 8px"
          />
          <el-upload :auto-upload="false" :show-file-list="false" :on-change="onImg">
            <el-button size="small"> 上传 </el-button>
          </el-upload>
        </el-form-item>
        <el-form-item label="正文">
          <el-input v-model="form.content" type="textarea" :rows="6" />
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
import { get, post, put, del, uploadFile } from '../api/request';
import { ElMessage } from 'element-plus';
import PageHead from '../components/PageHead.vue';
import { Plus } from '@element-plus/icons-vue';

const list = ref([]);
const vis = ref(false);
const editing = ref(false);
const form = ref({});
const blank = () => ({ title: '', date: '', category: '', cover: '', content: '' });

async function load() {
  list.value = await get('/news');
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
async function onImg(file) {
  form.value.cover = await uploadFile(file.raw);
  ElMessage.success('上传成功');
}
async function save() {
  if (editing.value) await put('/news/' + form.value.id, form.value);
  else await post('/news', form.value);
  vis.value = false;
  ElMessage.success('已保存');
  load();
}
async function remove(r) {
  await del('/news/' + r.id);
  ElMessage.success('已删除');
  load();
}
onMounted(load);
</script>

<style scoped>
.list-tbl {
  margin-top: 16px;
}
</style>
