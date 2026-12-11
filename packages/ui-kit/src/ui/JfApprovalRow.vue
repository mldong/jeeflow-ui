<template>
  <div
    class="jf-arow"
    :class="{ 'jf-arow--active': active, 'jf-arow--clickable': clickable }"
    @click="clickable && emit('open')"
  >
    <JfAvatar class="jf-arow__avatar" :name="avatar" :size="40" />
    <div class="jf-arow__main">
      <div class="jf-arow__head">
        <span v-if="unread" class="jf-arow__unread" :title="unreadTitle || undefined"></span>
        <span class="jf-arow__title">{{ title }}</span>
        <slot name="status">
          <JfBadge v-if="status" :type="statusType">{{ status }}</JfBadge>
        </slot>
      </div>
      <div v-if="summary && summary !== '-'" class="jf-arow__summary">{{ summary }}</div>
      <div class="jf-arow__meta">
        <template v-for="(m, i) in shownMeta" :key="i">
          <span v-if="i" class="jf-arow__sep">·</span>
          <span class="jf-arow__meta-item">{{ m }}</span>
        </template>
        <span v-if="time" class="jf-arow__time" :title="timeTitle || time">{{ time }}</span>
        <span class="jf-arow__spacer"></span>
        <div class="jf-arow__actions" @click.stop>
          <slot name="actions" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/** 审批列表行：一张卡承载 标题/状态 + 摘要 + 元信息 + 时间 + 行内操作（对齐主流 OA 审批中心） */
import { computed } from 'vue'
import JfAvatar from './JfAvatar.vue'
import JfBadge from './JfBadge.vue'

defineOptions({ name: 'JfApprovalRow' })

const props = withDefaults(defineProps<{
  title: string
  summary?: string
  status?: string
  statusType?: 'doing' | 'done' | 'reject' | 'info'
  avatar?: string
  meta?: string[]
  time?: string
  timeTitle?: string
  active?: boolean
  unread?: boolean
  unreadTitle?: string
  clickable?: boolean
}>(), {
  summary: '',
  status: '',
  statusType: 'info',
  avatar: '',
  meta: () => [],
  time: '',
  timeTitle: '',
  active: false,
  unread: false,
  unreadTitle: '',
  clickable: true,
})

const emit = defineEmits<{ open: [] }>()

/** 元信息里 '-' 与空串不占位（后端缺字段很常见，别摆一排占位符） */
const shownMeta = computed(() => props.meta.filter((m) => m && m !== '-'))
</script>

<style scoped>
.jf-arow {
  display: flex; gap: 12px; padding: 14px 16px;
  background: var(--jf-bg, #fff);
  border: 1px solid var(--jf-border, #eef0f3);
  border-radius: 12px;
  transition: border-color .15s, box-shadow .15s, transform .15s;
}
.jf-arow--clickable { cursor: pointer; }
.jf-arow--clickable:hover {
  border-color: var(--jf-border-strong, #dbe3ef);
  box-shadow: var(--jf-shadow-md, 0 6px 18px rgba(16, 24, 40, .07));
}
.jf-arow--active { border-color: var(--jf-primary, #1677ff); box-shadow: 0 0 0 1px var(--jf-primary, #1677ff) inset; }
.jf-arow__avatar { margin-top: 2px; }
.jf-arow__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.jf-arow__head { display: flex; align-items: center; gap: 10px; min-width: 0; }
.jf-arow__unread {
  width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0;
  background: var(--jf-danger, #ff4d4f);
}
.jf-arow__title {
  font-size: 15px; font-weight: 600; color: var(--jf-text, #1f2937);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.jf-arow__summary {
  font-size: 13px; color: var(--jf-text-2, #667085); line-height: 1.5;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.jf-arow__meta {
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
  margin-top: 2px; font-size: 12px; color: var(--jf-muted, #98a2b3);
}
.jf-arow__sep { color: var(--jf-border-strong, #d0d5dd); }
.jf-arow__time { margin-left: 4px; color: var(--jf-muted, #98a2b3); white-space: nowrap; }
.jf-arow__spacer { flex: 1 1 8px; }
.jf-arow__actions { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
</style>
