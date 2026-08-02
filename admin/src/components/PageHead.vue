<template>
  <div class="page-head">
    <div>
      <h2 class="ph-title">
        {{ title }}
      </h2>
      <p v-if="subtitle" class="ph-sub">
        {{ subtitle }}
      </p>
    </div>
    <div class="ph-actions">
      <slot />
    </div>
  </div>
</template>

<script setup>
defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
});
</script>
