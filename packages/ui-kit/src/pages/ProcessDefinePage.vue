<template>
  <div class="jf-page jf-page--list" data-testid="jf-define-root">
    <h2 class="jf-page-title" :class="{ 'jf-page-title--bare': !showHeader }">
      <JfIcon v-if="showHeader" name="define" :size="18" /> {{ showHeader ? tr('jf.define.title') : '' }}
      <input
        v-model="keyword"
        data-testid="jf-define-search" class="jf-input jf-page-search"
        :placeholder="tr('jf.define.searchPlaceholder')"
        @keyup.enter="goSearch"
      />
    </h2>
    <div class="jf-list-body">
      <div v-if="loading" class="jf-loading">{{ tr('jf.define.loading') }}</div>
      <template v-else>
      <table v-if="rows.length" class="jf-table" data-testid="jf-define-table">
        <thead><tr><th>{{ tr('jf.define.colName') }}</th><th>{{ tr('jf.define.colDisplayName') }}</th><th>{{ tr('jf.define.colType') }}</th><th>{{ tr('jf.define.colVersion') }}</th><th>{{ tr('jf.define.colState') }}</th><th>{{ tr('jf.define.colUpdateTime') }}</th><th>{{ tr('jf.define.colActions') }}</th></tr></thead>
        <tbody>
          <tr v-for="d in rows" :key="d.id" :data-testid="`jf-define-row-${d.id}`">
            <td class="jf-muted">{{ d.name }}</td>
            <td><strong>{{ d.displayName }}</strong></td>
            <td class="jf-muted">{{ processTypeLabel(d.type) }}</td>
            <td class="jf-muted">v{{ d.version }}</td>
            <td><JfBadge :type="d.state === 1 ? 'done' : 'info'">{{ d.state === 1 ? tr('jf.define.stateEnabled') : tr('jf.define.stateDisabled') }}</JfBadge></td>
            <td class="jf-muted">{{ fmtTime(d.updateTime || d.createTime, true) }}</td>
            <td>
              <div class="jf-btn-row">
                <button class="jf-btn jf-btn--ghost jf-btn--sm" :data-testid="`jf-define-row-detail-${d.id}`" @click="openDetail(d)">{{ tr('jf.define.btnDetail') }}</button>
                <button
                  v-if="can(['wf:processDefine:upAndDown'])"
                  class="jf-btn jf-btn--ghost jf-btn--sm"
                  :data-testid="`jf-define-row-toggle-${d.id}`"
                  @click="toggle(d)"
                >{{ d.state === 1 ? tr('jf.define.stateDisabled') : tr('jf.define.stateEnabled') }}</button>
                <button
                  v-if="can(['wf:processDefine:remove'])"
                  class="jf-btn jf-btn--danger jf-btn--sm"
                  :data-testid="`jf-define-row-remove-${d.id}`"
                  @click="remove(d)"
                >{{ tr('jf.define.btnRemove') }}</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="jf-empty" data-testid="jf-define-empty">{{ tr('jf.define.empty') }}</div>

      </template>
    </div>

    <div v-if="!loading && recordCount > pageSize" class="jf-pagination" data-testid="jf-define-pagination">
      <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum <= 1" data-testid="jf-define-page-prev" @click="go(pageNum - 1)">{{ tr('jf.define.pagePrev') }}</button>
      <span class="jf-muted">{{ tr('jf.define.pageInfo', { pageNum, totalPage, recordCount }) }}</span>
      <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum >= totalPage" data-testid="jf-define-page-next" @click="go(pageNum + 1)">{{ tr('jf.define.pageNext') }}</button>
    </div>

    <!-- 定义详情：基本信息 + 流程图弹性铺满 -->
    <JfDrawer v-model:visible="detailVisible" :title="detail?.displayName || tr('jf.define.detailTitle')" width="820px" fill>
      <div v-if="detail" class="jf-detail-body">
        <div class="jf-define-meta">
          <div class="jf-define-meta-item"><span class="jf-muted">{{ tr('jf.define.colName') }}</span><strong>{{ detail.name }}</strong></div>
          <div class="jf-define-meta-item"><span class="jf-muted">{{ tr('jf.define.colDisplayName') }}</span><strong>{{ detail.displayName }}</strong></div>
          <div class="jf-define-meta-item"><span class="jf-muted">{{ tr('jf.define.colType') }}</span><span>{{ processTypeLabel(detail.type) || '-' }}</span></div>
          <div class="jf-define-meta-item"><span class="jf-muted">{{ tr('jf.define.colVersion') }}</span><span>v{{ detail.version }}</span></div>
          <div class="jf-define-meta-item">
            <span class="jf-muted">{{ tr('jf.define.colState') }}</span>
            <JfBadge :type="detail.state === 1 ? 'done' : 'info'">{{ detail.state === 1 ? tr('jf.define.stateEnabled') : tr('jf.define.stateDisabled') }}</JfBadge>
          </div>
          <div class="jf-define-meta-item"><span class="jf-muted">{{ tr('jf.define.metaCreate') }}</span><span>{{ fmtTime(detail.createTime, true) }}{{ detail.createUser ? tr('jf.define.createUserSuffix', { name: detail.createUser }) : '' }}</span></div>
          <div class="jf-define-meta-item"><span class="jf-muted">{{ tr('jf.define.metaUpdate') }}</span><span>{{ fmtTime(detail.updateTime || detail.createTime, true) }}</span></div>
        </div>
        <div v-if="detail.jsonObject" class="jf-detail-graph">
          <JfFlowViewer :graph-data="detail.jsonObject" />
        </div>
        <div v-else class="jf-empty" data-testid="jf-define-detail-empty-flow">{{ tr('jf.define.detailEmptyFlow') }}</div>
      </div>
    </JfDrawer>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import JfBadge from '../ui/JfBadge.vue'
import JfDrawer from '../ui/JfDrawer.vue'
import JfFlowViewer from '../ui/JfFlowViewer.vue'
import JfIcon from '../ui/JfIcon.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { fmtTime } from '../helpers'
import { toast } from '../toast'
import { confirmDialog } from '../confirm'
import { useProcessTypeLabels } from '../use-process-type'
import type { DefineRow, DefineDetail } from '../types'

defineOptions({ name: 'JfProcessDefinePage' })

/** showHeader=false：宿主已有页头时隐藏组件自带的标题行，搜索框保留 */
withDefaults(defineProps<{ showHeader?: boolean }>(), { showHeader: true })

const { api, can } = useJeeflowUi()
const tr = useJfTranslate()
const { loadProcessTypeLabels, processTypeLabel } = useProcessTypeLabels()

const loading = ref(false)
const rows = ref<DefineRow[]>([])
const pageNum = ref(1)
const pageSize = 10
const recordCount = ref(0)
const totalPage = ref(0)
const keyword = ref('')

const detailVisible = ref(false)
const detail = ref<DefineDetail | null>(null)

async function reload() {
  loading.value = true
  try {
    const r = await api.processDefine.page({
      pageNum: pageNum.value, pageSize, orderBy: 't.update_time desc',
      ...(keyword.value.trim() ? { m_LIKE_displayName: keyword.value.trim() } : {}),
    })
    rows.value = r.rows
    recordCount.value = r.recordCount
    totalPage.value = r.totalPage
  } catch (e) {
    toast.error(tr('jf.define.loadFailed', { message: (e as Error).message }))
  } finally {
    loading.value = false
  }
}

function goSearch() {
  pageNum.value = 1
  reload()
}

function go(p: number) {
  pageNum.value = p
  reload()
}

async function openDetail(d: DefineRow) {
  try {
    detail.value = await api.processDefine.detail(d.id)
    detailVisible.value = true
  } catch (e) {
    toast.error(tr('jf.define.openDetailFailed', { message: (e as Error).message }))
  }
}

async function toggle(d: DefineRow) {
  try {
    await api.processDefine.upAndDown(d.id, d.state === 1 ? 0 : 1)
    toast.success(d.state === 1 ? tr('jf.define.toastDisabled') : tr('jf.define.toastEnabled'))
    reload()
  } catch (e) {
    toast.error(tr('jf.define.operateFailed', { message: (e as Error).message }))
  }
}

async function remove(d: DefineRow) {
  const confirmed = await confirmDialog({
    title: tr('jf.define.btnRemove'),
    message: tr('jf.define.confirmRemove', { name: d.displayName }),
    okText: tr('jf.common.confirm'),
    cancelText: tr('jf.common.cancel'),
    danger: true,
  })
  if (!confirmed) return
  try {
    await api.processDefine.remove(d.id)
    toast.success(tr('jf.define.toastRemoved'))
    reload()
  } catch (e) {
    toast.error(tr('jf.define.removeFailed', { message: (e as Error).message }))
  }
}

onMounted(() => {
  loadProcessTypeLabels()
  reload()
})

// C9：宿主可经 ref.refresh() 就地刷新，不再靠 :key 重挂载
defineExpose({ refresh: reload })
</script>

<style scoped>
.jf-page-search { width: 220px; margin-left: auto; font-weight: normal; }
.jf-define-meta {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 10px 20px; padding: 14px 16px;
  background: var(--jf-canvas-bg, #fafbfc); border: 1px solid var(--jf-border, #f0f0f0); border-radius: 8px;
}
.jf-define-meta-item { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.jf-define-meta-item > .jf-muted { min-width: 42px; }
</style>
