<template>
  <div class="jf-page" data-testid="jf-apply-root">
    <div v-if="showHeader" class="jf-page-head">
      <div class="jf-page-head__titles">
        <span class="jf-page-head__icon"><JfIcon name="apply" :size="18" /></span>
        <h2 class="jf-page-head__title">{{ tr('jf.apply.title') }}</h2>
      </div>
    </div>
    <!-- listByType 分组卡片 -->
    <div v-if="loading" class="jf-skeleton-list">
      <div v-for="n in 3" :key="n" class="jf-skeleton"></div>
    </div>
    <template v-else>
      <div v-for="(items, type) in groups" :key="type" class="jf-card-group">
        <h3 class="jf-group-title">{{ typeTitle(type) }} <span class="jf-group-count">{{ items.length }}</span></h3>
        <div class="jf-acard-grid">
          <button
            v-for="it in items" :key="it.processDesignId" type="button"
            :data-testid="`jf-apply-card-${it.processDesignId}`" class="jf-acard" @click="openStart(it)"
          >
            <span class="jf-acard__icon"><JfIcon :name="it.icon || 'doc'" :size="22" /></span>
            <span class="jf-acard__body">
              <span class="jf-acard__name">{{ it.displayName || it.name }}</span>
              <span v-if="cardDesc(it)" class="jf-acard__desc">{{ cardDesc(it) }}</span>
              <!-- 在办徽标：我发起的进行中实例数 + 当前处理人（getAssigneeTextData） -->
              <span v-if="badges[it.processDefineId ?? '']" class="jf-acard__badge">
                {{ tr('jf.apply.badge.doing', { n: badges[it.processDefineId ?? ''].count }) }}<template v-if="badges[it.processDefineId ?? ''].assignee"> · {{ badges[it.processDefineId ?? ''].assignee }}</template>
              </span>
            </span>
          </button>
        </div>
        <div v-if="!items.length" class="jf-empty" data-testid="jf-apply-group-empty">{{ tr('jf.apply.groupEmpty') }}</div>
      </div>
      <div v-if="!Object.keys(groups).length" class="jf-empty-box" data-testid="jf-apply-empty">
        <span class="jf-empty-box__icon"><JfIcon name="apply" :size="22" /></span>
        <span>{{ tr('jf.apply.empty') }}</span>
      </div>
    </template>

    <!-- 发起抽屉 -->
    <StartDrawer v-model:visible="startVisible" :define="startDefine" @started="onStarted" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import StartDrawer from '../drawers/StartDrawer.vue'
import JfIcon from '../ui/JfIcon.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { toast } from '../toast'
import type { ListByTypeItem } from '../types'

defineOptions({ name: 'JfApplyListPage' })

/** showHeader=false：宿主已有页头时隐藏组件自带的标题行 */
withDefaults(defineProps<{ showHeader?: boolean }>(), { showHeader: true })

const emit = defineEmits<{
  /** 发起成功后宿主跳转（默认建议"我发起的"） */
  goto: [key: string]
}>()

const { api } = useJeeflowUi()
const tr = useJfTranslate()

const loading = ref(false)
const groups = ref<Record<string, ListByTypeItem[]>>({})
/** processDefineId → 在办徽标（进行中实例数 + 当前处理人文本） */
const badges = ref<Record<string, { count: number; assignee: string }>>({})

const startVisible = ref(false)
const startDefine = ref<Record<string, any> | null>(null)

const TYPE_TITLES: Record<string, string> = {
  approval: 'jf.apply.type.approval',
  leave: 'jf.apply.type.leave',
  expense: 'jf.apply.type.expense',
  purchase: 'jf.apply.type.purchase',
  other: 'jf.apply.type.other',
  all: 'jf.apply.type.all',
}

function typeTitle(type: string): string {
  const key = TYPE_TITLES[type]
  if (key) return tr(key)
  return type || tr('jf.apply.type.uncategorized')
}

/** 卡片副标题：remark 是真业务说明才显示；回退分支塞的 `v3` 这类版本号不占位 */
function cardDesc(it: ListByTypeItem): string {
  const r = (it.remark || '').trim()
  return r && !/^v\d+$/i.test(r) ? r : ''
}

async function load() {
  loading.value = true
  try {
    try {
      // 优先：按类型分组（需后端注册扩展仓储）
      groups.value = await api.processDesign.listByType()
    } catch {
      groups.value = {}
    }
    // 过滤停用定义（processDefineState===0，对齐 E2E S10：停用流程不可发起）
    for (const type of Object.keys(groups.value)) {
      groups.value[type] = groups.value[type].filter((it) => it.processDefineState !== 0)
    }
    // 回退：无扩展仓储或 design 表无种子（纯引擎 demo 等）→ 流程定义平铺为"全部流程"一组
    const empty = Object.keys(groups.value).every((t) => !groups.value[t].length)
    if (empty) {
      const page = await api.processDefine.page({ pageNum: 1, pageSize: 100 })
      groups.value = {
        all: page.rows.filter((d) => d.state !== 0).map((d) => ({
          processDesignId: d.id,
          processDefineId: d.id,
          name: d.name,
          displayName: d.displayName,
          icon: 'doc',
          remark: `v${d.version}`,
          processDefineState: d.state,
          jsonObject: null,
        })),
      }
    }
    loadBadges()
  } finally {
    loading.value = false
  }
}

/** 在办徽标：我发起的进行中实例按定义聚合 + 首实例当前处理人 */
async function loadBadges() {
  try {
    const page = await api.processInstance.page({
      pageNum: 1, pageSize: 100, m_EQ_state: 10,
    })
    const byDefine = new Map<string, string[]>()
    for (const i of page.rows) {
      const key = String(i.processDefineId ?? '')
      if (!key) continue
      const arr = byDefine.get(key) ?? []
      arr.push(i.id)
      byDefine.set(key, arr)
    }
    const result: Record<string, { count: number; assignee: string }> = {}
    await Promise.all([...byDefine.entries()].map(async ([defId, instIds]) => {
      let assignee = ''
      try {
        const rows = await api.processInstance.getAssigneeTextData(instIds[0])
        assignee = (rows || []).map((r) => r.label || r.value).filter(Boolean).slice(0, 3).join(tr('jf.list.sep'))
      } catch { /* 单实例取人失败不影响徽标计数 */ }
      result[defId] = { count: instIds.length, assignee }
    }))
    badges.value = result
  } catch { /* 徽标为增值信息，失败静默 */ }
}

function openStart(item: ListByTypeItem) {
  if (!item.processDefineId) {
    toast.error(tr('jf.apply.unpublished'))
    return
  }
  startDefine.value = {
    processDefineId: item.processDefineId,
    name: item.name,
    displayName: item.displayName,
    jsonObject: item.jsonObject,
  }
  startVisible.value = true
}

function onStarted() {
  // 发起成功提示已在 StartDrawer（toast）；跳转"我发起的"查看进度
  emit('goto', 'mine')
}

onMounted(load)

// C9：宿主可经 ref.refresh() 就地刷新，不再靠 :key 重挂载
defineExpose({ refresh: load })
</script>
