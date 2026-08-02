<template>
  <div>
    <PageHead title="Banner 管理" subtitle="首页轮播图与跳转链接配置">
      <el-button type="primary" @click="openAdd">
        <el-icon><Plus /></el-icon>新增 Banner
      </el-button>
    </PageHead>

    <el-table :data="list" border class="list-tbl">
      <el-table-column prop="id" label="ID" width="60" />
      <el-table-column label="图片" width="130">
        <template #default="{ row }">
          <img
            v-if="row.image"
            :src="row.image"
            style="width: 110px; height: 50px; object-fit: cover"
          />
        </template>
      </el-table-column>
      <el-table-column prop="title" label="标题" />
      <el-table-column prop="subtitle" label="副标题" show-overflow-tooltip />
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
        <el-form-item label="标题">
          <el-input v-model="form.title" />
        </el-form-item>
        <el-form-item label="副标题">
          <el-input v-model="form.subtitle" />
        </el-form-item>
        <el-form-item label="图片">
          <el-input
            v-model="form.image"
            placeholder="图片URL或上传"
            style="width: 70%; margin-right: 8px"
          />
          <el-upload :auto-upload="false" :show-file-list="false" :on-change="onImg">
            <el-button size="small"> 上传 </el-button>
          </el-upload>
        </el-form-item>
        <el-form-item label="链接">
          <el-input v-model="form.link" />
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
import { get, post, put, del, uploadFile } from '../api/request';
import { ElMessage } from 'element-plus';
import PageHead from '../components/PageHead.vue';
import { Plus } from '@element-plus/icons-vue';

const list = ref([]);
const vis = ref(false);
const editing = ref(false);
const form = ref({});
const blank = () => ({ title: '', subtitle: '', image: '', link: '', sort: 0 });

async function load() {
  list.value = await get('/banners');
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
  form.value.image = await uploadFile(file.raw);
  ElMessage.success('上传成功');
}
async function save() {
  if (editing.value) await put('/banners/' + form.value.id, form.value);
  else await post('/banners', form.value);
  vis.value = false;
  ElMessage.success('已保存');
  load();
}
async function remove(r) {
  await del('/banners/' + r.id);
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
