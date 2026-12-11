<template>
  <div class="jf-page" data-testid="jf-todo-root">
    <h2 v-if="showHeader" class="jf-page-title"><JfIcon name="todo" :size="18" /> {{ tr('jf.todo.title') }}</h2>
    <div class="jf-searchbar" data-testid="jf-todo-searchbar">
      <div class="jf-field">
        <label>{{ tr('jf.todo.search.nodeLabel') }}</label>
        <input
          v-model="keyword"
          data-testid="jf-todo-search" class="jf-input"
          :placeholder="tr('jf.todo.search.placeholder')"
          @keyup.enter="goSearch"
        />
      </div>
      <button class="jf-btn jf-btn--primary jf-btn--sm" data-testid="jf-todo-search-btn" @click="goSearch">{{ tr('jf.common.search') }}</button>
      <button class="jf-btn jf-btn--ghost jf-btn--sm" data-testid="jf-todo-search-reset" @click="resetSearch">{{ tr('jf.common.reset') }}</button>
    </div>
    <div v-if="loading" class="jf-loading">{{ tr('jf.todo.loading') }}</div>
    <template v-else>
      <div class="jf-tablebar">
        <span>{{ tr('jf.common.total', { n: recordCount }) }}</span>
        <button class="jf-btn jf-btn--ghost jf-btn--sm" data-testid="jf-todo-refresh" @click="reload">{{ tr('jf.common.refresh') }}</button>
      </div>
      <table v-if="rows.length" class="jf-table" data-testid="jf-todo-table">
        <thead>
          <tr><th>{{ tr('jf.todo.col.title') }}</th><th>{{ tr('jf.todo.col.summary') }}</th><th>{{ tr('jf.todo.col.task') }}</th><th>{{ tr('jf.todo.col.initiator') }}</th><th>{{ tr('jf.todo.col.time') }}</th><th>{{ tr('jf.todo.col.dept') }}</th><th>{{ tr('jf.todo.col.post') }}</th><th>{{ tr('jf.todo.col.actions') }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="t in rows" :key="t.id" :data-testid="`jf-todo-row-${t.id}`" :class="{ 'jf-row-flash': highlight === t.id }">
            <td class="jf-cell-ellipsis" :title="rowTitle(t)">{{ rowTitle(t) }}</td>
            <td class="jf-muted">{{ rowSummary(t) }}</td>
            <td><strong>{{ t.displayName }}</strong></td>
            <td class="jf-muted">{{ rowInitiator(t) }}</td>
            <td class="jf-muted">{{ fmtTime(rowInstanceTime(t)) }}</td>
            <td class="jf-muted">{{ rowDept(t) }}</td>
            <td class="jf-muted">{{ rowPost(t) }}</td>
            <td>
              <div class="jf-link-row">
                <button v-if="can(['wf:processTask:execute'])" class="jf-link-btn" :data-testid="`jf-todo-row-execute-${t.id}`" @click="openApprove(t.id)">{{ tr('jf.todo.row.execute') }}</button>
                <button v-if="can(['wf:processTask:surrogate'])" class="jf-link-btn" :data-testid="`jf-todo-row-surrogate-${t.id}`" @click="openSurrogate(t.id)">{{ tr('jf.todo.row.surrogate') }}</button>
                <button v-if="can(['wf:processTask:transfer'])" class="jf-link-btn" :data-testid="`jf-todo-row-transfer-${t.id}`" @click="openTransfer(t.id)">{{ tr('jf.todo.row.transfer') }}</button>
                <button v-if="can(['wf:processTask:execute'])" class="jf-link-btn" :data-testid="`jf-todo-row-aidant-${t.id}`" @click="openAidant(t.id)">{{ tr('jf.todo.row.aidant') }}</button>
                <button class="jf-link-btn" :data-testid="`jf-todo-row-detail-${t.id}`" @click="openDetail(t.processInstanceId)">{{ tr('jf.todo.row.detail') }}</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="jf-empty" data-testid="jf-todo-empty">{{ tr('jf.todo.empty') }}</div>

      <!-- 分页 -->
      <div v-if="recordCount > 0" class="jf-pagination" data-testid="jf-todo-pagination">
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum <= 1" data-testid="jf-todo-page-prev" @click="go(pageNum - 1)">{{ tr('jf.todo.page.prev') }}</button>
        <span class="jf-muted">{{ tr('jf.todo.page.summary', { page: pageNum, total: totalPage, n: recordCount }) }}</span>
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum >= totalPage" data-testid="jf-todo-page-next" @click="go(pageNum + 1)">{{ tr('jf.todo.page.next') }}</button>
        <select v-model.number="pageSize" class="jf-input jf-page-size" data-testid="jf-todo-page-size" @change="go(1)">
          <option v-for="n in PAGE_SIZES" :key="n" :value="n">{{ tr('jf.common.pageSize', { n }) }}</option>
        </select>
      </div>
    </template>

    <!-- 办理抽屉 -->
    <ApproveDrawer v-model:visible="approveVisible" :task-id="approveTaskId" @changed="reload" />
    <!-- 详情抽屉 -->
    <InstanceDetailDrawer v-model:visible="detailVisible" :instance-id="detailInstanceId" @changed="reload" />

    <!-- 委托：把任务交给他人代处理（processTask/surrogate） -->
    <JfDrawer :visible="surrogateVisible" :title="tr('jf.task.surrogate.title')" width="460px" @update:visible="surrogateVisible = $event">
      <div class="jf-alert" style="margin-bottom:8px">{{ tr('jf.task.surrogate.hint') }}</div>
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.task.surrogate.label') }}</label>
        <JfUserPicker v-model="surrogateActors" :placeholder="tr('jf.task.user.placeholder')" />
      </div>
      <div class="jf-drawer-actions">
        <button class="jf-btn jf-btn--ghost" data-testid="jf-task-surrogate-cancel" @click="surrogateVisible = false">{{ tr('jf.common.cancel') }}</button>
        <button class="jf-btn jf-btn--primary" :disabled="surrogateSaving || !surrogateActors.length" data-testid="jf-task-surrogate-confirm" @click="doSurrogate">{{ tr('jf.common.confirm') }}</button>
      </div>
    </JfDrawer>

    <!-- 转办：摘自己换对方，同一任务不新建（processTask/transfer） -->
    <JfDrawer :visible="transferVisible" :title="tr('jf.task.transfer.title')" width="460px" @update:visible="transferVisible = $event">
      <div class="jf-alert" style="margin-bottom:8px">{{ tr('jf.task.transfer.hint') }}</div>
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.task.transfer.label') }}</label>
        <JfUserPicker v-model="transferTo" single :placeholder="tr('jf.task.user.placeholder')" />
      </div>
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.task.transfer.reason') }}</label>
        <textarea v-model="transferReason" class="jf-input" rows="3" :placeholder="tr('jf.task.transfer.reasonPlaceholder')"></textarea>
      </div>
      <div class="jf-drawer-actions">
        <button class="jf-btn jf-btn--ghost" data-testid="jf-task-transfer-cancel" @click="transferVisible = false">{{ tr('jf.common.cancel') }}</button>
        <button class="jf-btn jf-btn--primary" :disabled="transferSaving || transferTo.length !== 1" data-testid="jf-task-transfer-confirm" @click="doTransfer">{{ tr('jf.common.confirm') }}</button>
      </div>
    </JfDrawer>

    <!-- 协办：派生协办子行，主办保留拍板权（processTask/aidant） -->
    <JfDrawer :visible="aidantVisible" :title="tr('jf.task.aidant.title')" width="460px" @update:visible="aidantVisible = $event">
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.task.aidant.actors') }}</label>
        <JfUserPicker v-model="aidantActors" :placeholder="tr('jf.task.user.placeholder')" />
      </div>
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.task.aidant.reason') }}</label>
        <textarea v-model="aidantReason" class="jf-input" rows="2" :placeholder="tr('jf.task.aidant.reasonPlaceholder')"></textarea>
      </div>
      <label class="jf-check"><input v-model="aidantWait" type="checkbox" /> {{ tr('jf.task.aidant.wait') }}</label>
      <div class="jf-drawer-actions">
        <button class="jf-btn jf-btn--ghost" data-testid="jf-task-aidant-cancel" @click="aidantVisible = false">{{ tr('jf.common.cancel') }}</button>
        <button class="jf-btn jf-btn--primary" :disabled="aidantSaving || !aidantActors.length" data-testid="jf-task-aidant-confirm" @click="doAidant">{{ tr('jf.common.confirm') }}</button>
      </div>
    </JfDrawer>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import JfIcon from '../ui/JfIcon.vue'
import JfDrawer from '../ui/JfDrawer.vue'
import JfUserPicker from '../ui/JfUserPicker.vue'
import ApproveDrawer from '../drawers/ApproveDrawer.vue'
import InstanceDetailDrawer from '../drawers/InstanceDetailDrawer.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { fmtTime, rowTitle, rowSummary, rowInitiator, rowDept, rowPost, rowInstanceTime } from '../helpers'
import { toast } from '../toast'
import type { TaskRow } from '../types'

defineOptions({ name: 'JfTodoPage' })

/** showHeader=false：宿主（如 vben5 Page）已有页头时隐藏组件自带的标题行，搜索栏保留 */
withDefaults(defineProps<{ showHeader?: boolean }>(), { showHeader: true })

const PAGE_SIZES = [10, 20, 50]

const { api, can, config } = useJeeflowUi()
const tr = useJfTranslate()

const loading = ref(false)
const rows = ref<TaskRow[]>([])
const pageNum = ref(1)
const pageSize = ref(10)
const recordCount = ref(0)
const totalPage = ref(0)
const highlight = ref<string | null>(null)
const keyword = ref('')

const approveVisible = ref(false)
const approveTaskId = ref<string | null>(null)
const detailVisible = ref(false)
const detailInstanceId = ref<string | null>(null)

async function reload() {
  loading.value = true
  try {
    const r = await api.processTask.todoList({
      pageNum: pageNum.value, pageSize: pageSize.value,
      ...(keyword.value.trim()
        ? { m_t_LIKE_displayName: keyword.value.trim() } : {}),
    })
    rows.value = r.rows
    recordCount.value = r.recordCount
    totalPage.value = r.totalPage
  } catch (e) {
    toast.error((e as Error).message || tr('jf.todo.error.load'))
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

function openApprove(taskId: string) {
  approveTaskId.value = taskId
  approveVisible.value = true
}

function openDetail(instanceId: string) {
  detailInstanceId.value = instanceId
  detailVisible.value = true
}

// ── 行内任务动作：委托 / 转办 / 协办（对齐 vben5-wf 待办的链接式操作）──
const surrogateVisible = ref(false)
const surrogateTaskId = ref<string | null>(null)
const surrogateActors = ref<string[]>([])
const surrogateSaving = ref(false)

const transferVisible = ref(false)
const transferTaskId = ref<string | null>(null)
const transferTo = ref<string[]>([])
const transferReason = ref('')
const transferSaving = ref(false)

const aidantVisible = ref(false)
const aidantTaskId = ref<string | null>(null)
const aidantActors = ref<string[]>([])
const aidantReason = ref('')
const aidantWait = ref(false)
const aidantSaving = ref(false)

function openSurrogate(taskId: string) {
  surrogateTaskId.value = taskId
  surrogateActors.value = []
  surrogateVisible.value = true
}

function openTransfer(taskId: string) {
  transferTaskId.value = taskId
  transferTo.value = []
  transferReason.value = ''
  transferVisible.value = true
}

function openAidant(taskId: string) {
  aidantTaskId.value = taskId
  aidantActors.value = []
  aidantReason.value = ''
  aidantWait.value = false
  aidantVisible.value = true
}

async function doSurrogate() {
  if (!surrogateTaskId.value || !surrogateActors.value.length) return
  surrogateSaving.value = true
  try {
    await api.processTask.surrogate(surrogateTaskId.value, surrogateActors.value)
    toast.success(tr('jf.task.surrogate.success'))
    surrogateVisible.value = false
    reload()
  } catch (e) {
    toast.error(tr('jf.task.error', { msg: (e as Error).message }))
  } finally {
    surrogateSaving.value = false
  }
}

async function doTransfer() {
  if (!transferTaskId.value || transferTo.value.length !== 1) return
  const fromActor = config.getOperator?.() || ''
  transferSaving.value = true
  try {
    await api.processTask.transfer(transferTaskId.value, fromActor, transferTo.value[0], transferReason.value || undefined)
    toast.success(tr('jf.task.transfer.success'))
    transferVisible.value = false
    reload()
  } catch (e) {
    toast.error(tr('jf.task.error', { msg: (e as Error).message }))
  } finally {
    transferSaving.value = false
  }
}

async function doAidant() {
  if (!aidantTaskId.value || !aidantActors.value.length) return
  aidantSaving.value = true
  try {
    await api.processTask.aidant(aidantTaskId.value, aidantActors.value, aidantReason.value || undefined, aidantWait.value)
    toast.success(tr('jf.task.aidant.success'))
    aidantVisible.value = false
    reload()
  } catch (e) {
    toast.error(tr('jf.task.error', { msg: (e as Error).message }))
  } finally {
    aidantSaving.value = false
  }
}

onMounted(reload)

// C9：宿主可经 ref.refresh() 就地刷新，不再靠 :key 重挂载
defineExpose({ refresh: reload })
</script>
