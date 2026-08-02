<template>
  <el-card>
    <template #header> 愿景 · 使命 · 核心定位 </template>
    <el-form :model="f" label-width="120px" style="max-width: 860px">
      <el-form-item label="企业愿景">
        <el-input v-model="f.vision" type="textarea" :rows="3" />
      </el-form-item>
      <el-form-item label="企业使命">
        <el-input v-model="f.mission" type="textarea" :rows="3" />
      </el-form-item>
      <el-form-item label="核心定位JSON">
        <el-input
          v-model="f.positioning_json"
          type="textarea"
          :rows="8"
          placeholder='[{"title":"技术定位","desc":"..."}]'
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

const f = ref({ positioning_json: '[]' });
async function load() {
  f.value = await get('/enterprise_info');
}
async function save() {
  await put('/enterprise_info', f.value);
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
