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
.jf-badge--doing { background: #fff7e6; color: #d46b08; }
.jf-badge--done { background: #ecfdf3; color: #12a150; }
.jf-badge--reject { background: #fff1f0; color: #cf1322; }
.jf-badge--info { background: #f0f5ff; color: #2f54eb; }
</style>
