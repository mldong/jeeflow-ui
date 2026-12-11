<template>
  <div class="jf-flow-viewer" data-testid="jf-flowviewer-root" ref="container">
    <div v-if="!ready" class="jf-viewer-loading" data-testid="jf-flowviewer-loading">{{ tr('jf.flowViewer.loading') }}</div>
    <FlowDesigner
      v-if="ready && localGraphData"
      :value="localGraphData"
      mode="dingtalk"
      :viewer="true"
      :high-light="highLight ?? undefined"
      :theme="theme"
    />
    <div v-else-if="ready && !localGraphData" class="jf-viewer-empty" data-testid="jf-flowviewer-empty">{{ tr('jf.flowViewer.empty') }}</div>
    <!-- 高亮图例 -->
    <div v-if="hasHighLight" class="jf-viewer-legend" data-testid="jf-flowviewer-legend">
      <span class="lg"><i class="lg-dot lg-active"></i>进行中</span>
      <span class="lg"><i class="lg-dot lg-history"></i>已完成</span>
      <span class="lg"><i class="lg-dot lg-idle"></i>未激活</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import FlowDesigner from 'mldong-flow-designer-dingtalk'
import 'mldong-flow-designer-dingtalk/lib/style.css'
import { useJfTranslate } from '../provider'
import type { FlowGraph, HighLightData, AssigneeTextRow } from '../types'

defineOptions({ name: 'JfFlowViewer' })

// 图例那三枚文案不能换成插值：静态子树会被编译成 createStaticVNode 的 HTML 串（class 在前、data-v- 在后），
// 一旦动态化就改走 mountElement 路径（scopeId 先落、属性后 patch），属性顺序翻面即打断零差异金样。
const tr = useJfTranslate()

const props = withDefaults(defineProps<{
  graphData?: FlowGraph | Record<string, any> | null
  highLight?: HighLightData | Record<string, any> | null
  /**
   * 已废弃：引擎侧 value 是参与者用户 id，不得当节点定位键（spec 06-facade §4.6 / issues/155）。
   * 画布上的办理人一律来自 highLight.nodeProgress（按节点名索引渲染），本 prop 不再参与渲染，
   * 仅为公开包 API 兼容保留。
   */
  assigneeTextData?: AssigneeTextRow[] | null
  /** 容器高度（默认铺满父容器） */
  height?: string
  /** 主题色覆盖（默认蓝） */
  primaryColor?: string
}>(), { height: '100%', primaryColor: '#1677ff', assigneeTextData: () => [] })

const ready = ref(false)
const localGraphData = computed(() => props.graphData)
const hasHighLight = computed(() =>
  Boolean(props.highLight?.activeNodeNames?.length || props.highLight?.historyNodeNames?.length)
)

// 设计器主题只认字面色值（canvas 侧解析），故深浅画布底色在此成对维护；
// 跟随宿主 <html class="dark"> / data-theme="dark" 切换（vben5 同口径）
const dark = ref(false)
let themeObserver: MutationObserver | null = null

const theme = computed(() => ({
  primaryColor: props.primaryColor,
  edgePrimaryColor: props.primaryColor,
  activeColor: '#fa8c16',
  historyColor: '#52c41a',
  backgroundColor: dark.value ? '#12151b' : '#fafbfc',
}))

onMounted(() => {
  const read = () => document.documentElement.classList.contains('dark')
    || document.documentElement.dataset.theme === 'dark'
  dark.value = read()
  themeObserver = new MutationObserver(() => { dark.value = read() })
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] })
  setTimeout(() => (ready.value = true), 100)
})

onBeforeUnmount(() => themeObserver?.disconnect())
</script>

<style scoped>
.jf-flow-viewer {
  width: 100%;
  height: v-bind(height);
  min-height: 0;
  position: relative;
  display: flex;
  flex-direction: column;
}
.jf-flow-viewer :deep(.ding-designer) {
  flex: 1;
  min-height: 0;
  height: 100%;
}
.jf-viewer-loading, .jf-viewer-empty {
  position: absolute; inset: 0;
  display: flex; align-items: center; justify-content: center;
  color: var(--jf-text-muted, #999); font-size: 14px;
}
.jf-viewer-legend {
  display: flex; gap: 18px; justify-content: center;
  padding: 8px 0 2px; font-size: 13px; color: var(--jf-text-2, #666);
  flex-shrink: 0;
}
.lg { display: inline-flex; align-items: center; gap: 6px; }
.lg-dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
.lg-active { background: var(--jf-warn, #fa8c16); }
.lg-history { background: var(--jf-success, #52c41a); }
.lg-idle { background: var(--jf-timeline-dot, #d9d9d9); }
</style>
