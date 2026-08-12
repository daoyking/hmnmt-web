<!--
  ContactSection —— 首页 #contact 与 /contact 独立页共用的「联系我们」区块。

  【原站权威结构】site/rendered_dom.html 的 <section class="contact-section" id="contactUs">：
    .contact-layout
      .contact-left   4 条 .info-item（.info-icon + .info-content > h4 + p），顺序与图标逐条对齐：
                      公司地址 Location / 联系电话 Phone / 电子邮箱 Message / 上班时间 Clock
                      （4 个 el-icon 的 SVG path 与原站一致，故直接复用 element-plus 同名图标）
      .contact-right  留言表单：提交 / 重置

  【数据来源】地址 / 电话 / 邮箱来自 DB（/api/site/full 的 contact 段，由 store/site 统一加载）；
  上班时间是原站写死在页面上的展示文案，不走接口，硬编码在 i18n（zh「周一至周五 8:30-17:30」，
  en「Monday to Friday, 8:30-17:30」，两者均逐字取自原站 zh-CN / en-US 词典）。

  ✱【UX 偏离·刻意为之】4 条 info-item 始终渲染，字段为空时值位显示 '-'，不用 v-if 摘卡片
  —— 保持布局稳定不抖动。旧实现用 v-if，DB 里 phone/email 为空时整块塌成 1 张卡，
  与原站 4 卡布局不符，这正是本次要修的问题。

  ✱【UX 偏离】原站表单为 5 个字段（姓名/电话/邮箱/公司/留言），本组件按派单要求保留 4 个
  （无「公司」），沿用现有 .field 风格而非 el-form。详见交付说明中的遗留项。
-->
<template>
  <div class="contact-layout">
    <div class="contact-left">
      <div v-for="item in infoItems" :key="item.key" class="info-item">
        <div class="info-icon">
          <el-icon>
            <component :is="item.icon" />
          </el-icon>
        </div>
        <div class="info-content">
          <h4>{{ item.label }}</h4>
          <p>{{ item.value }}</p>
        </div>
      </div>

      <!-- eslint-disable vue/no-v-html -- 内容已经 sanitizeEmbedHtml() 标签/属性双白名单净化，见 utils/sanitize.js -->
      <div v-if="showMap && safeMapEmbed" class="map" v-html="safeMapEmbed" />
      <!-- eslint-enable vue/no-v-html -->
    </div>

    <div class="contact-right">
      <div class="contact-form">
        <h3>{{ t('contact') }}</h3>
        <div class="form-row">
          <div class="field">
            <label :for="id('name')">{{ t('formName') }}</label>
            <input :id="id('name')" v-model="form.name" :placeholder="t('formName')" />
          </div>
          <div class="field">
            <label :for="id('phone')">{{ t('formPhone') }}</label>
            <input :id="id('phone')" v-model="form.phone" :placeholder="t('formPhone')" />
          </div>
        </div>
        <div class="field">
          <label :for="id('email')">{{ t('formEmail') }}</label>
          <input :id="id('email')" v-model="form.email" :placeholder="t('formEmail')" />
        </div>
        <div class="field">
          <label :for="id('content')">{{ t('formContent') }}</label>
          <textarea :id="id('content')" v-model="form.content" :placeholder="t('formContent')" />
        </div>
        <div class="form-actions">
          <button class="submit-btn" :disabled="loading" @click="submit">
            {{ t('submitBtn') }}
          </button>
          <button class="reset-btn" :disabled="loading" @click="reset">
            {{ t('resetBtn') }}
          </button>
        </div>
        <div v-if="tip" class="form-tip" :class="tip.ok ? 'ok' : 'err'">
          {{ tip.message }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { Clock, Location, Message, Phone } from '@element-plus/icons-vue';
import { t } from '../i18n';
import { site } from '../store/site';
import { postMessage } from '../api';
import { sanitizeEmbedHtml } from '../utils/sanitize';

const props = defineProps({
  // 是否展示地图：/contact 独立页展示，首页传 false 避免两处重复出现地图
  showMap: { type: Boolean, default: false },
  // 地图嵌入代码（后台管理员填写，按不可信输入处理后再渲染）
  mapEmbed: { type: String, default: '' },
  // 留言来源标记，随表单一起提交
  source: { type: String, default: 'contact' },
});

const data = site.state;

// 空值兜底：保持 4 条卡片布局稳定，不因缺字段塌陷
const EMPTY = '-';
function valueOf(v) {
  return v == null || String(v).trim() === '' ? EMPTY : v;
}

// 4 条信息：前 3 条来自 DB，第 4 条「上班时间」是原站写死的展示文案（i18n 硬编码）
const infoItems = computed(() => [
  {
    key: 'address',
    icon: Location,
    label: t('addressLabel'),
    value: valueOf(data.contact?.address),
  },
  { key: 'phone', icon: Phone, label: t('phoneLabel'), value: valueOf(data.contact?.phone) },
  { key: 'email', icon: Message, label: t('emailLabel'), value: valueOf(data.contact?.email) },
  {
    key: 'workingHours',
    icon: Clock,
    label: t('workingHoursLabel'),
    value: t('workingHours'),
  },
]);

const safeMapEmbed = computed(() => sanitizeEmbedHtml(props.mapEmbed));

// 同一页面可能出现多个实例，label/for 需要唯一 id
const id = (field) => `cf-${props.source}-${field}`;

const form = reactive({ name: '', phone: '', email: '', content: '' });
const loading = ref(false);
const tip = ref(null);

function reset() {
  form.name = form.phone = form.email = form.content = '';
  tip.value = null;
}

async function submit() {
  tip.value = null;
  if (!form.name || !form.content) {
    tip.value = { ok: false, message: t('formErr') };
    return;
  }
  loading.value = true;
  try {
    const r = await postMessage({
      source: props.source,
      name: form.name,
      phone: form.phone,
      email: form.email,
      content: form.content,
    });
    reset();
    tip.value = { ok: true, message: (r && r.message) || t('formOk') };
  } catch (e) {
    tip.value = {
      ok: false,
      message: (e && e.response && e.response.data && e.response.data.error) || t('formNetErr'),
    };
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
/* .contact-layout / .contact-left / .info-item / .contact-form / .field / .submit-btn /
   .form-tip 全部来自 styles/home.css（main.js 全局引入），首页与 /contact 共用同一套样式，
   此处只补组件自有的少量样式。 */
.map {
  margin-top: 20px;
}
.form-actions {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  align-items: center;
}
.reset-btn {
  padding: 13px 26px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text-2);
  font-size: 16px;
  font-weight: 600;
  margin-top: 6px;
  transition:
    border-color 0.2s,
    color 0.2s;
}
.reset-btn:hover {
  border-color: var(--primary);
  color: var(--primary);
}
.submit-btn:disabled,
.reset-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
