<template>
  <div class="brand-logo" :class="`variant-${variant}`" role="img" :aria-label="ariaLabel">
    <svg viewBox="0 0 64 64" class="brand-mark" aria-hidden="true">
      <defs>
        <linearGradient :id="gradId" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" class="stop-start" />
          <stop offset="100%" class="stop-end" />
        </linearGradient>
      </defs>
      <path
        class="hex"
        d="M32 4L55.7 17.7V45.3L32 59L8.3 45.3V17.7L32 4Z"
        fill="none"
        :stroke="`url(#${gradId})`"
        stroke-width="4"
        stroke-linejoin="round"
      />
      <path
        class="h-shape"
        d="M19 22V42M45 22V42M19 32H45"
        fill="none"
        :stroke="`url(#${gradId})`"
        stroke-width="4.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
    <div class="brand-text">
      <div class="brand-title">
        {{ title }}
      </div>
      <div class="brand-sub">
        {{ subtitle }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  variant: { type: String, default: 'header' }, // header | footer | admin
});

const gradId = `logo-grad-${Math.random().toString(36).slice(2, 9)}`;

const title = computed(() =>
  props.variant === 'admin' ? '鸿萌新材料' : '湖北鸿萌新材料科技有限公司',
);
const subtitle = computed(() =>
  props.variant === 'admin' ? 'HONGMENG MATERIALS' : 'HUBEI HONGMENG NEW MATERIALS',
);
const ariaLabel = computed(() => `${title.value} · ${subtitle.value}`);
</script>

<style scoped>
.brand-logo {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
  transition: opacity 0.2s ease;
}
.brand-logo:hover {
  opacity: 0.92;
}

.brand-mark {
  width: var(--mark-size, 40px);
  height: var(--mark-size, 40px);
  flex-shrink: 0;
  filter: drop-shadow(0 0 0 transparent);
  transition:
    filter 0.3s ease,
    transform 0.3s ease;
}
.brand-logo:hover .brand-mark {
  filter: drop-shadow(0 0 10px rgba(30, 111, 255, 0.45));
  transform: scale(1.04);
}

.stop-start {
  stop-color: var(--logo-start, var(--primary, #1e6fff));
}
.stop-end {
  stop-color: var(--logo-end, var(--teal, #06b6d4));
}

.brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.18;
}
.brand-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--heading, #0a1422);
  letter-spacing: 0.2px;
  white-space: nowrap;
}
.brand-sub {
  font-size: 10px;
  font-weight: 600;
  color: var(--text-light, #8a98a8);
  letter-spacing: 0.7px;
  text-transform: uppercase;
  white-space: nowrap;
}

.variant-footer {
  --mark-size: 48px;
  gap: 14px;
}
.variant-footer .brand-title {
  font-size: 17px;
}
.variant-footer .brand-sub {
  font-size: 11px;
  letter-spacing: 0.9px;
}

.variant-admin {
  --mark-size: 34px;
  gap: 8px;
}
.variant-admin .brand-title {
  font-size: 14px;
  color: #fff;
}
.variant-admin .brand-sub {
  font-size: 9px;
  color: var(--hm-sidebar-sub, #5d6f8c);
  letter-spacing: 0.5px;
}

@media (max-width: 768px) {
  .brand-title {
    font-size: 13px;
  }
  .brand-sub {
    font-size: 9px;
    letter-spacing: 0.4px;
  }
  .variant-footer .brand-title {
    font-size: 15px;
  }
  .variant-footer .brand-sub {
    font-size: 10px;
  }
}
</style>
