<template>
  <el-card>
    <template #header> 站点设置 </template>
    <el-form :model="f" label-width="120px" style="max-width: 760px">
      <el-form-item label="站点名称">
        <el-input v-model="f.site_name" />
      </el-form-item>
      <el-form-item label="英文名称">
        <el-input v-model="f.site_name_en" />
      </el-form-item>
      <el-form-item label="Logo">
        <el-input v-model="f.logo" placeholder="图片URL" style="width: 60%; margin-right: 10px" />
        <el-upload :auto-upload="false" :show-file-list="false" :on-change="up('logo')">
          <el-button size="small"> 上传 </el-button>
        </el-upload>
      </el-form-item>
      <el-form-item label="备案号">
        <el-input v-model="f.icp" />
      </el-form-item>
      <el-form-item label="版权信息">
        <el-input v-model="f.copyright" />
      </el-form-item>
      <el-form-item label="SEO标题">
        <el-input v-model="f.seo_title" />
      </el-form-item>
      <el-form-item label="SEO关键词">
        <el-input v-model="f.seo_keywords" placeholder="逗号分隔" />
      </el-form-item>
      <el-form-item label="SEO描述">
        <el-input v-model="f.seo_description" type="textarea" :rows="2" />
      </el-form-item>
      <el-form-item label="电话">
        <el-input v-model="f.phone" />
      </el-form-item>
      <el-form-item label="邮箱">
        <el-input v-model="f.email" />
      </el-form-item>
      <el-form-item label="地址">
        <el-input v-model="f.address" />
      </el-form-item>
      <el-form-item label="社交链接JSON">
        <el-input
          v-model="f.social_json"
          type="textarea"
          :rows="3"
          placeholder='[{"name":"微信","url":""}]'
        />
      </el-form-item>
      <el-button type="primary" @click="save"> 保存设置 </el-button>
    </el-form>
  </el-card>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { get, put, uploadFile } from '../api/request';
import { ElMessage } from 'element-plus';

const f = ref({});
async function load() {
  f.value = await get('/settings');
}
function up(field) {
  return async (file) => {
    const url = await uploadFile(file.raw);
    f.value[field] = url;
    ElMessage.success('已上传');
  };
}
async function save() {
  await put('/settings', f.value);
  ElMessage.success('已保存');
}
onMounted(load);
</script>
