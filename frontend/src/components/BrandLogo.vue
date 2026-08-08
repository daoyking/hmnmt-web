<template>
  <div class="brand-logo" :class="`variant-${variant}`" role="img" :aria-label="ariaLabel">
    <!--
      图形完全取自原站 site/hongmeng-logo-3.svg（鸿雁 + 分子翅膀 + H 字母）。
      原 svg 底部的「鸿萌新材料 / Innovation · Technology · Materials」两行文字未搬运，
      因为页头/页脚已有站点名，避免重复；此处仅保留图标 mark。
      viewBox 由原始 0 0 500 500 收紧到 mark 的实际包围盒，去掉文字留下的空白。
    -->
    <svg viewBox="72 98 306 222" class="brand-mark" aria-hidden="true">
      <defs>
        <linearGradient :id="birdGradId" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#00B4D8" />
          <stop offset="100%" stop-color="#1E6FD9" />
        </linearGradient>
        <linearGradient :id="moleculeGradId" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#1E6FD9" />
          <stop offset="100%" stop-color="#0D3A73" />
        </linearGradient>
      </defs>

      <!-- 鸿雁主体 -->
      <path
        d="M150,300 Q250,150 350,300"
        fill="none"
        :stroke="birdStroke"
        stroke-width="20"
        stroke-linecap="round"
      />

      <!-- 分子翅膀 -->
      <g transform="translate(200, 220)">
        <!-- 左侧翅膀分子结构 -->
        <circle cx="-50" cy="0" r="8" :fill="moleculeFill" />
        <circle cx="-80" cy="-30" r="8" :fill="moleculeFill" />
        <circle cx="-80" cy="30" r="8" :fill="moleculeFill" />
        <circle cx="-110" cy="0" r="8" :fill="moleculeFill" />

        <!-- 右侧翅膀分子结构 -->
        <circle cx="50" cy="0" r="8" :fill="moleculeFill" />
        <circle cx="80" cy="-30" r="8" :fill="moleculeFill" />
        <circle cx="80" cy="30" r="8" :fill="moleculeFill" />
        <circle cx="110" cy="0" r="8" :fill="moleculeFill" />

        <!-- 分子连接线 -->
        <line x1="-50" y1="0" x2="-80" y2="-30" :stroke="moleculeStroke" stroke-width="3" />
        <line x1="-50" y1="0" x2="-80" y2="30" :stroke="moleculeStroke" stroke-width="3" />
        <line x1="-80" y1="-30" x2="-110" y2="0" :stroke="moleculeStroke" stroke-width="3" />
        <line x1="-80" y1="30" x2="-110" y2="0" :stroke="moleculeStroke" stroke-width="3" />

        <line x1="50" y1="0" x2="80" y2="-30" :stroke="moleculeStroke" stroke-width="3" />
        <line x1="50" y1="0" x2="80" y2="30" :stroke="moleculeStroke" stroke-width="3" />
        <line x1="80" y1="-30" x2="110" y2="0" :stroke="moleculeStroke" stroke-width="3" />
        <line x1="80" y1="30" x2="110" y2="0" :stroke="moleculeStroke" stroke-width="3" />
      </g>

      <!-- 雁头 -->
      <circle cx="350" cy="280" r="15" :fill="birdFill" />

      <!-- H 字母标识 -->
      <text
        x="250"
        y="150"
        text-anchor="middle"
        :fill="moleculeFill"
        font-family="Arial, Helvetica, sans-serif"
        font-size="60"
        font-weight="bold"
      >
        H
      </text>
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

// 每个实例使用独立的渐变 id，避免同页多处引用时 defs 冲突
const uid = Math.random().toString(36).slice(2, 9);
const birdGradId = `hm-bird-${uid}`;
const moleculeGradId = `hm-molecule-${uid}`;

const birdStroke = computed(() => `url(#${birdGradId})`);
const birdFill = computed(() => `url(#${birdGradId})`);
const moleculeStroke = computed(() => `url(#${moleculeGradId})`);
const moleculeFill = computed(() => `url(#${moleculeGradId})`);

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
  opacity: 0.88;
}

/* 宽高比由 viewBox 决定（306:222），按高度自适应缩放 */
.brand-mark {
  width: auto;
  height: var(--mark-size, 40px);
  flex-shrink: 0;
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
