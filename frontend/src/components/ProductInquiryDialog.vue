<template>
  <el-dialog
    v-model="visible"
    class="inquiry-dialog"
    :title="null"
    width="560px"
    top="8vh"
    append-to-body
    @closed="onClosed"
  >
    <div class="iq-panel">
      <div class="iq-head">
        <div class="iq-badge">
          {{ t('openInquiry') }}
        </div>
        <h3 class="iq-title">
          {{ t('inquiryTitle') }}
        </h3>
        <p class="iq-hint">
          {{ t('inquiryHint') }}
        </p>
        <div v-if="product" class="iq-product">
          <span class="iq-dot" />
          <div>
            <div class="iq-pname">
              {{ pick(product, 'name', 'name_en') }}
            </div>
            <div v-if="altName" class="iq-psub">
              {{ altName }}
            </div>
          </div>
        </div>
      </div>

      <el-form :model="f" label-position="top" class="iq-form" @submit.prevent="submit">
        <div class="iq-row">
          <el-form-item :label="t('inquiryName')" required>
            <el-input v-model="f.name" :placeholder="t('inquiryName')" />
          </el-form-item>
          <el-form-item :label="t('inquiryCompany')">
            <el-input v-model="f.company" :placeholder="t('inquiryCompany')" />
          </el-form-item>
        </div>
        <div class="iq-row">
          <el-form-item :label="t('inquiryPhone')" required>
            <el-input v-model="f.phone" :placeholder="t('inquiryPhone')" />
          </el-form-item>
          <el-form-item :label="t('inquiryEmail')">
            <el-input v-model="f.email" :placeholder="t('inquiryEmail')" />
          </el-form-item>
        </div>
        <div class="iq-row">
          <el-form-item :label="t('inquiryQty')" class="iq-grow">
            <el-input v-model="f.qty" :placeholder="t('inquiryQty')" />
          </el-form-item>
          <el-form-item :label="t('inquiryProduct')" class="iq-grow">
            <el-input v-model="f.product" :placeholder="t('inquiryProduct')" />
          </el-form-item>
        </div>
        <el-form-item :label="t('inquiryMessage')">
          <el-input
            v-model="f.message"
            type="textarea"
            :rows="3"
            :placeholder="t('inquiryMessage')"
          />
        </el-form-item>

        <el-button class="iq-submit" type="primary" size="large" :loading="loading" @click="submit">
          {{ t('inquirySubmit') }}
        </el-button>
      </el-form>
    </div>
  </el-dialog>
</template>

<script setup>
import { ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { t, pick, locale } from '../i18n';
import { postMessage } from '../api';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  product: { type: Object, default: null },
});
const emit = defineEmits(['update:modelValue']);

const visible = ref(props.modelValue);
const loading = ref(false);
const f = ref({ name: '', company: '', phone: '', email: '', qty: '', product: '', message: '' });

watch(
  () => props.modelValue,
  (v) => {
    visible.value = v;
  },
);
watch(visible, (v) => emit('update:modelValue', v));
watch(
  () => props.product,
  (p) => {
    if (p) f.value.product = pick(p, 'name', 'name_en');
  },
  { immediate: true },
);

function altName() {
  if (!props.product) return '';
  const other = locale.value === 'en' ? props.product.name : props.product.name_en;
  const main = pick(props.product, 'name', 'name_en');
  return other && other !== main ? other : '';
}

function onClosed() {
  f.value = {
    name: '',
    company: '',
    phone: '',
    email: '',
    qty: '',
    product: props.product ? pick(props.product, 'name', 'name_en') : '',
    message: '',
  };
}

async function submit() {
  if (!f.value.name || !f.value.phone || !f.value.product) {
    return ElMessage.warning(t('inquiryErr'));
  }
  loading.value = true;
  try {
    await postMessage({
      source: 'inquiry',
      name: f.value.name,
      company: f.value.company,
      phone: f.value.phone,
      email: f.value.email,
      qty: f.value.qty,
      product: f.value.product,
      message: f.value.message,
    });
    ElMessage.success(t('inquiryOk'));
    visible.value = false;
  } catch (e) {
    ElMessage.error(
      (e && e.response && e.response.data && e.response.data.error) || t('formNetErr'),
    );
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.inquiry-dialog.el-dialog {
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--surface);
  overflow: hidden;
  box-shadow: var(--shadow-lg);
}
.inquiry-dialog .el-dialog__header {
  display: none;
  padding: 0;
}
.inquiry-dialog .el-dialog__body {
  padding: 0;
}

.iq-panel {
  padding: 26px 28px 28px;
}
.iq-head {
  margin-bottom: 18px;
}
.iq-badge {
  display: inline-block;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.5px;
  color: var(--primary);
  text-transform: uppercase;
  padding: 4px 12px;
  border-radius: 20px;
  background: rgba(30, 111, 255, 0.1);
  margin-bottom: 10px;
}
.iq-title {
  font-size: 24px;
  color: var(--heading);
  margin: 0 0 6px;
}
.iq-hint {
  font-size: 13px;
  color: var(--text-2);
  margin: 0;
}
.iq-product {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 16px;
  padding: 12px 14px;
  background: var(--bg-soft);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}
.iq-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--brand-grad);
  flex: 0 0 auto;
  box-shadow: var(--glow);
}
.iq-pname {
  font-size: 15px;
  font-weight: 700;
  color: var(--heading);
  line-height: 1.3;
}
.iq-psub {
  font-size: 12px;
  color: var(--text-light);
  font-style: italic;
}

.iq-form {
  margin-top: 6px;
}
.iq-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.iq-row .iq-grow {
  grid-column: span 1;
}
.iq-form :deep(.el-form-item) {
  margin-bottom: 14px;
}
.iq-form :deep(.el-form-item__label) {
  font-size: 13px;
  color: var(--text-2);
  font-weight: 600;
  padding-bottom: 4px;
}
.iq-form :deep(.el-input__wrapper),
.iq-form :deep(.el-textarea__inner) {
  border-radius: var(--radius-sm);
  background: var(--bg-soft);
  box-shadow: inset 0 0 0 1px var(--border);
}
.iq-form :deep(.el-input__wrapper.is-focus),
.iq-form :deep(.el-textarea__inner:focus) {
  box-shadow:
    inset 0 0 0 1px var(--primary),
    0 0 0 3px rgba(30, 111, 255, 0.14);
}
.iq-submit {
  width: 100%;
  margin-top: 6px;
  border-radius: 30px;
  height: 48px;
  font-size: 16px;
  font-weight: 600;
  background: var(--brand-grad);
  border: none;
  box-shadow: var(--glow);
}
.iq-submit:hover {
  box-shadow: 0 14px 40px rgba(30, 111, 255, 0.5);
}

@media (max-width: 560px) {
  .iq-panel {
    padding: 20px 18px 22px;
  }
  .iq-row {
    grid-template-columns: 1fr;
    gap: 0;
  }
  .inquiry-dialog.el-dialog {
    width: 92vw !important;
  }
}
</style>
