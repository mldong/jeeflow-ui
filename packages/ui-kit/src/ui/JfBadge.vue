<template>
  <span :class="['jf-badge', `jf-badge--${type}`]"><i class="jf-badge__dot" aria-hidden="true"></i><slot>{{ text }}</slot></span>
</template>

<script setup lang="ts">
defineOptions({ name: 'JfBadge' })

withDefaults(defineProps<{
  text?: string | number
  type?: 'doing' | 'done' | 'reject' | 'info'
}>(), { type: 'info' })
</script>

<style scoped>
.jf-badge {
  display: inline-flex; align-items: center; gap: 5px; padding: 1px 9px;
  border-radius: 999px; font-size: 12px; line-height: 18px; white-space: nowrap; font-weight: 500;
}
.jf-badge__dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; flex-shrink: 0; }
.jf-badge--doing { background: var(--jf-warn-soft, #fff7e6); color: var(--jf-warn-text, #d46b08); }
.jf-badge--done { background: var(--jf-success-soft, #ecfdf3); color: var(--jf-success-text, #12a150); }
.jf-badge--reject { background: var(--jf-danger-soft, #fff1f0); color: var(--jf-danger-text, #cf1322); }
.jf-badge--info { background: var(--jf-info-soft, #f0f5ff); color: var(--jf-info-text, #2f54eb); }
</style>
