<template>
  <div class="jf-page jf-page--list" data-testid="jf-todo-root">
    <div class="jf-page-head">
      <div v-if="showHeader" class="jf-page-head__titles">
        <span class="jf-page-head__icon"><JfIcon name="todo" :size="18" /></span>
        <h2 class="jf-page-head__title">{{ tr('jf.todo.title') }}</h2>
        <span class="jf-page-head__count">{{ recordCount }}</span>
      </div>
      <div class="jf-searchbar" data-testid="jf-todo-searchbar">
        <div class="jf-search__field">
          <JfIcon name="search" :size="14" class="jf-search__icon" />
          <input
            v-model="keyword"
            data-testid="jf-todo-search" class="jf-input jf-search__input"
            :placeholder="tr('jf.todo.search.placeholder')"
            @keyup.enter="goSearch"
          />
        </div>
        <button class="jf-btn jf-btn--primary jf-btn--sm" data-testid="jf-todo-search-btn" @click="goSearch">{{ tr('jf.common.search') }}</button>
        <button class="jf-btn jf-btn--ghost jf-btn--sm" data-testid="jf-todo-search-reset" @click="resetSearch">{{ tr('jf.common.reset') }}</button>
        <button class="jf-icon-btn" data-testid="jf-todo-refresh" :title="tr('jf.common.refresh')" @click="reload"><JfIcon name="refresh" :size="15" /></button>
      </div>
    </div>

    <div class="jf-list-body">
      <div v-if="loading" class="jf-skeleton-list">
        <div v-for="n in 3" :key="n" class="jf-skeleton"></div>
      </div>
      <template v-else>
        <div v-if="rows.length" class="jf-rows" data-testid="jf-todo-table">
        <JfApprovalRow
          v-for="t in rows" :key="t.id" :data-testid="`jf-todo-row-${t.id}`"
          :avatar="rowInitiator(t)" :title="rowTitle(t)"
          :status="t.displayName" status-type="info"
          :summary="rowSummary(t)"
          :meta="[rowInitiator(t), rowDept(t)]"
          :time="relTime(rowInstanceTime(t), tr)" :time-title="fmtTime(rowInstanceTime(t))"
          :active="highlight === t.id"
          @open="openDetail(t.processInstanceId)"
        >
          <template #actions>
            <button v-if="can(['wf:processTask:execute'])" class="jf-btn jf-btn--primary jf-btn--sm" :data-testid="`jf-todo-row-execute-${t.id}`" @click="openApprove(t.id)">{{ tr('jf.todo.row.execute') }}</button>
            <button v-if="can(['wf:processTask:surrogate'])" class="jf-link-btn" :data-testid="`jf-todo-row-surrogate-${t.id}`" @click="openSurrogate(t.id)">{{ tr('jf.todo.row.surrogate') }}</button>
            <button v-if="can(['wf:processTask:transfer'])" class="jf-link-btn" :data-testid="`jf-todo-row-transfer-${t.id}`" @click="openTransfer(t.id)">{{ tr('jf.todo.row.transfer') }}</button>
            <button v-if="can(['wf:processTask:execute'])" class="jf-link-btn" :data-testid="`jf-todo-row-aidant-${t.id}`" @click="openAidant(t.id)">{{ tr('jf.todo.row.aidant') }}</button>
            <button class="jf-link-btn" :data-testid="`jf-todo-row-detail-${t.id}`" @click="openDetail(t.processInstanceId)">{{ tr('jf.todo.row.detail') }}</button>
          </template>
        </JfApprovalRow>
      </div>
        <div v-else class="jf-empty-box" data-testid="jf-todo-empty">
          <span class="jf-empty-box__icon"><JfIcon name="todo" :size="22" /></span>
          <span>{{ tr('jf.todo.empty') }}</span>
        </div>
      </template>
    </div>

    <!-- 分页 -->
    <div v-if="!loading && recordCount > 0" class="jf-pagination" data-testid="jf-todo-pagination">
      <span class="jf-pager__info">{{ tr('jf.todo.page.summary', { page: pageNum, total: totalPage, n: recordCount }) }}</span>
      <div class="jf-pager__nav">
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum <= 1" data-testid="jf-todo-page-prev" @click="go(pageNum - 1)">{{ tr('jf.todo.page.prev') }}</button>
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum >= totalPage" data-testid="jf-todo-page-next" @click="go(pageNum + 1)">{{ tr('jf.todo.page.next') }}</button>
        <select v-model.number="pageSize" class="jf-input jf-page-size" data-testid="jf-todo-page-size" @change="go(1)">
          <option v-for="n in PAGE_SIZES" :key="n" :value="n">{{ tr('jf.common.pageSize', { n }) }}</option>
        </select>
      </div>
    </div>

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
import JfApprovalRow from '../ui/JfApprovalRow.vue'
import ApproveDrawer from '../drawers/ApproveDrawer.vue'
import InstanceDetailDrawer from '../drawers/InstanceDetailDrawer.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { fmtTime, rowTitle, rowSummary, rowInitiator, rowDept, rowInstanceTime, relTime } from '../helpers'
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
