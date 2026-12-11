<template>
  <span
    class="jf-avatar"
    :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.max(11, Math.round(size * 0.38))}px`, background: tone.bg, color: tone.fg }"
    :title="name"
  >{{ initial }}</span>
</template>

<script setup lang="ts">
/** 姓名首字头像（OA 列表口径）：无头像资源时用姓氏 + 稳定配色，避免整列灰字 */
import { computed } from 'vue'

defineOptions({ name: 'JfAvatar' })

const props = withDefaults(defineProps<{
  name?: string
  size?: number
}>(), { name: '', size: 36 })

const TONES = [
  { bg: '#e8f1ff', fg: '#1677ff' },
  { bg: '#e9f9ef', fg: '#12a150' },
  { bg: '#fff3e6', fg: '#d46b08' },
  { bg: '#f3ecff', fg: '#7a3ff2' },
  { bg: '#ffecee', fg: '#d9363e' },
  { bg: '#e6f7f7', fg: '#08979c' },
]

const initial = computed(() => {
  const n = (props.name || '').trim()
  if (!n) return '?'
  return /^[a-z]/i.test(n) ? n.slice(0, 1).toUpperCase() : n.slice(0, 1)
})

const tone = computed(() => {
  let h = 0
  for (const ch of props.name || '') h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0
  return TONES[h % TONES.length]
})
</script>

<style scoped>
.jf-avatar {
  display: inline-flex; align-items: center; justify-content: center;
  flex-shrink: 0; border-radius: 50%; font-weight: 600; line-height: 1;
  user-select: none;
}
</style>
