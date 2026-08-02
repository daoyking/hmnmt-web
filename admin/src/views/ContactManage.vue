<template>
  <el-card>
    <template #header> 联系我们 </template>
    <el-form :model="f" label-width="120px" style="max-width: 760px">
      <el-form-item label="公司地址">
        <el-input v-model="f.address" type="textarea" :rows="2" />
      </el-form-item>
      <el-form-item label="联系电话">
        <el-input v-model="f.phone" />
      </el-form-item>
      <el-form-item label="邮箱">
        <el-input v-model="f.email" />
      </el-form-item>
      <el-form-item label="微信">
        <el-input v-model="f.wechat" />
      </el-form-item>
      <el-form-item label="地图嵌入代码">
        <el-input
          v-model="f.map_embed"
          type="textarea"
          :rows="3"
          placeholder="可选：嵌入地图 iframe 代码"
        />
      </el-form-item>
      <el-button type="primary" @click="save"> 保存 </el-button>
    </el-form>
  </el-card>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { get, put } from '../api/request';
import { ElMessage } from 'element-plus';

const f = ref({});
async function load() {
  f.value = await get('/contact');
}
async function save() {
  await put('/contact', f.value);
  ElMessage.success('已保存');
}
onMounted(load);
</script>
