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

// 色值走 CSS token（style.css），深色主题由 html.dark 统一覆盖，无需 JS 感知主题
const TONES = [1, 2, 3, 4, 5, 6].map((n) => ({
  bg: `var(--jf-avatar-${n}-bg)`,
  fg: `var(--jf-avatar-${n}-fg)`,
}))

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
