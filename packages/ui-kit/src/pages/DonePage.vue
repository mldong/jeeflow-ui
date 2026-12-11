<template>
  <div class="jf-page" data-testid="jf-done-root">
    <h2 v-if="showHeader" class="jf-page-title"><JfIcon name="done" :size="18" /> {{ tr('jf.done.title') }}</h2>
    <div class="jf-searchbar" data-testid="jf-done-searchbar">
      <div class="jf-field">
        <label>{{ tr('jf.done.search.nodeLabel') }}</label>
        <input
          v-model="keyword"
          data-testid="jf-done-search" class="jf-input"
          :placeholder="tr('jf.done.searchPlaceholder')"
          @keyup.enter="goSearch"
        />
      </div>
      <button class="jf-btn jf-btn--primary jf-btn--sm" data-testid="jf-done-search-btn" @click="goSearch">{{ tr('jf.common.search') }}</button>
      <button class="jf-btn jf-btn--ghost jf-btn--sm" data-testid="jf-done-search-reset" @click="resetSearch">{{ tr('jf.common.reset') }}</button>
    </div>
    <div v-if="loading" class="jf-loading">{{ tr('jf.done.loading') }}</div>
    <template v-else>
      <div class="jf-tablebar">
        <span>{{ tr('jf.common.total', { n: recordCount }) }}</span>
        <button class="jf-btn jf-btn--ghost jf-btn--sm" data-testid="jf-done-refresh" @click="reload">{{ tr('jf.common.refresh') }}</button>
      </div>
      <table v-if="rows.length" class="jf-table" data-testid="jf-done-table">
        <thead>
          <tr><th>{{ tr('jf.done.col.title') }}</th><th>{{ tr('jf.done.col.summary') }}</th><th>{{ tr('jf.done.col.task') }}</th><th>{{ tr('jf.done.col.initiator') }}</th><th>{{ tr('jf.done.col.initiateTime') }}</th><th>{{ tr('jf.done.col.finishTime') }}</th><th>{{ tr('jf.done.col.dept') }}</th><th>{{ tr('jf.done.col.post') }}</th><th>{{ tr('jf.done.col.state') }}</th><th>{{ tr('jf.done.col.action') }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="t in rows" :key="t.id" :data-testid="`jf-done-row-${t.id}`">
            <td class="jf-cell-ellipsis" :title="rowTitle(t)">{{ rowTitle(t) }}</td>
            <td class="jf-muted">{{ rowSummary(t) }}</td>
            <td><strong>{{ t.displayName }}</strong></td>
            <td class="jf-muted">{{ rowInitiator(t) }}</td>
            <td class="jf-muted">{{ fmtTime(rowInstanceTime(t)) }}</td>
            <td class="jf-muted">{{ fmtTime(t.finishTime || t.createTime) }}</td>
            <td class="jf-muted">{{ rowDept(t) }}</td>
            <td class="jf-muted">{{ rowPost(t) }}</td>
            <td><JfBadge :type="taskStateBadgeType(t.taskState)">{{ taskStateLabel(t.taskState, tr) }}</JfBadge></td>
            <td>
              <div class="jf-link-row">
                <button class="jf-link-btn" :data-testid="`jf-done-row-task-${t.id}`" @click="openTask(t.id)">{{ tr('jf.done.myTask') }}</button>
                <button v-if="can(['wf:processTask:execute'])" class="jf-link-btn jf-link-btn--danger" :disabled="recalling === t.id" :data-testid="`jf-done-row-recall-${t.id}`" @click="doRecall(t.id)">{{ tr('jf.done.recall') }}</button>
                <button class="jf-link-btn" :data-testid="`jf-done-row-detail-${t.id}`" @click="openDetail(t.processInstanceId)">{{ tr('jf.done.detail') }}</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="jf-empty" data-testid="jf-done-empty">{{ tr('jf.done.empty') }}</div>

      <div v-if="recordCount > 0" class="jf-pagination" data-testid="jf-done-pagination">
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum <= 1" data-testid="jf-done-page-prev" @click="go(pageNum - 1)">{{ tr('jf.done.page.prev') }}</button>
        <span class="jf-muted">{{ pageNum }}/{{ totalPage }}{{ tr('jf.done.page.count', { n: recordCount }) }}</span>
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum >= totalPage" data-testid="jf-done-page-next" @click="go(pageNum + 1)">{{ tr('jf.done.page.next') }}</button>
        <select v-model.number="pageSize" class="jf-input jf-page-size" data-testid="jf-done-page-size" @change="go(1)">
          <option v-for="n in PAGE_SIZES" :key="n" :value="n">{{ tr('jf.common.pageSize', { n }) }}</option>
        </select>
      </div>
    </template>

    <!-- 详情抽屉（看轨迹） -->
    <InstanceDetailDrawer v-model:visible="detailVisible" :instance-id="detailInstanceId" />
    <!-- 我这次办理填过的表单与审批意见（对齐 vben5-wf：已办点开就是办理抽屉） -->
    <ApproveDrawer v-model:visible="taskVisible" :task-id="taskId" readonly />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import JfBadge from '../ui/JfBadge.vue'
import JfIcon from '../ui/JfIcon.vue'
import InstanceDetailDrawer from '../drawers/InstanceDetailDrawer.vue'
import ApproveDrawer from '../drawers/ApproveDrawer.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { fmtTime, taskStateLabel, taskStateBadgeType, rowTitle, rowSummary, rowInitiator, rowDept, rowPost, rowInstanceTime } from '../helpers'
import { toast } from '../toast'
import type { TaskRow } from '../types'

defineOptions({ name: 'JfDonePage' })

/** showHeader=false：宿主已有页头时隐藏组件自带的标题行，搜索栏保留 */
withDefaults(defineProps<{ showHeader?: boolean }>(), { showHeader: true })

const PAGE_SIZES = [10, 20, 50]

const { api, can } = useJeeflowUi()
const tr = useJfTranslate()

const loading = ref(false)
const rows = ref<TaskRow[]>([])
const pageNum = ref(1)
const pageSize = ref(10)
const recordCount = ref(0)
const totalPage = ref(0)
const keyword = ref('')

const detailVisible = ref(false)
const detailInstanceId = ref<string | null>(null)
const taskVisible = ref(false)
const taskId = ref<string | null>(null)

function openTask(id: string) {
  taskId.value = id
  taskVisible.value = true
}

// issues/246 已办撤回：收回自己刚办结的那一手（同节点新行复活重办）。
// 开关（节点 allowRecall）与窗口（下游整链未办结）都交引擎判——已办行不带节点属性，
// 前端不重算判据，只把引擎的逐字文案透出来（报错即零写入是引擎侧的契约）。
const recalling = ref('')

async function doRecall(id: string) {
  if (!window.confirm(tr('jf.done.recallConfirm'))) return
  recalling.value = id
  try {
    await api.processTask.recall(id)
    toast.success(tr('jf.done.recallSuccess'))
    await reload()
  } catch (e) {
    toast.error((e as Error).message || tr('jf.done.recallFail'))
  } finally {
    recalling.value = ''
  }
}

async function reload() {
  loading.value = true
  try {
    const r = await api.processTask.doneList({
      pageNum: pageNum.value, pageSize: pageSize.value,
      ...(keyword.value.trim()
        ? { m_t_LIKE_displayName: keyword.value.trim() } : {}),
    })
    rows.value = r.rows
    recordCount.value = r.recordCount
    totalPage.value = r.totalPage
  } catch (e) {
    toast.error((e as Error).message || tr('jf.done.loadFail'))
  } finally {
    loading.value = false
  }
}

function go(p: number) {
  pageNum.value = p
  reload()
}

function goSearch() {
  pageNum.value = 1
  reload()
}

function resetSearch() {
  keyword.value = ''
  goSearch()
}

function openDetail(instanceId: string) {
  detailInstanceId.value = instanceId
  detailVisible.value = true
}

onMounted(reload)

// C9：宿主可经 ref.refresh() 就地刷新，不再靠 :key 重挂载
defineExpose({ refresh: reload })
</script>
