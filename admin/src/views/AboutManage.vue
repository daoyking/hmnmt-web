<template>
  <el-card>
    <template #header> 公司简介（首页 & 关于我们） </template>
    <el-form :model="f" label-width="120px" style="max-width: 860px">
      <el-form-item label="首页标语">
        <el-input v-model="f.hero_slogan" />
      </el-form-item>
      <el-form-item label="首页副标语">
        <el-input v-model="f.hero_sub" />
      </el-form-item>
      <el-form-item label="简介标题">
        <el-input v-model="f.intro_title" />
      </el-form-item>
      <el-form-item label="简介摘要">
        <el-input v-model="f.intro_text" type="textarea" :rows="2" />
      </el-form-item>
      <el-form-item label="公司详情">
        <el-input v-model="f.about_text" type="textarea" :rows="6" />
      </el-form-item>
      <el-form-item label="优势卡片JSON">
        <el-input
          v-model="f.advantages_json"
          type="textarea"
          :rows="6"
          placeholder='[{"title":"技术领先","desc":"..."}]'
        />
        <span class="hint">数组格式，每项含 title / desc</span>
      </el-form-item>
      <el-button type="primary" @click="save"> 保存 </el-button>
    </el-form>
  </el-card>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { get, put } from '../api/request';
import { ElMessage } from 'element-plus';

const f = ref({ advantages_json: '[]' });
async function load() {
  f.value = await get('/about');
}
async function save() {
  await put('/about', f.value);
  ElMessage.success('已保存');
}
onMounted(load);
</script>

<style scoped>
.hint {
  color: #999;
  font-size: 12px;
  margin-left: 8px;
}
</style>
