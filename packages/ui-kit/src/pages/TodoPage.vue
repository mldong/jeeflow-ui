<template>
  <div class="jf-page" data-testid="jf-todo-root">
    <h2 class="jf-page-title" :class="{ 'jf-page-title--bare': !showHeader }">
      <JfIcon v-if="showHeader" name="todo" :size="18" /> {{ showHeader ? tr('jf.todo.title') : '' }}
      <input
        v-model="keyword"
        data-testid="jf-todo-search" class="jf-input jf-page-search"
        :placeholder="tr('jf.todo.search.placeholder')"
        @keyup.enter="goSearch"
      />
    </h2>
    <div v-if="loading" class="jf-loading">{{ tr('jf.todo.loading') }}</div>
    <template v-else>
      <table v-if="rows.length" class="jf-table" data-testid="jf-todo-table">
        <thead>
          <tr><th>{{ tr('jf.todo.col.process') }}</th><th>{{ tr('jf.todo.col.task') }}</th><th>{{ tr('jf.todo.col.title') }}</th><th>{{ tr('jf.todo.col.initiator') }}</th><th>{{ tr('jf.todo.col.dept') }}</th><th>{{ tr('jf.todo.col.post') }}</th><th>{{ tr('jf.todo.col.form') }}</th><th>{{ tr('jf.todo.col.time') }}</th><th>{{ tr('jf.todo.col.actions') }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="t in rows" :key="t.id" :data-testid="`jf-todo-row-${t.id}`" :class="{ 'jf-row-flash': highlight === t.id }">
            <td>{{ t.processDefineDisplayName || '-' }}</td>
            <td><strong>{{ t.displayName }}</strong></td>
            <td>{{ rowTitle(t) }}</td>
            <td class="jf-muted">{{ rowInitiator(t) }}</td>
            <td class="jf-muted">{{ rowDept(t) }}</td>
            <td class="jf-muted">{{ rowPost(t) }}</td>
            <td class="jf-muted" :data-testid="`jf-todo-cell-form-${t.id}`">{{ formLabel(t.formKey) }}</td>
            <td class="jf-muted">{{ fmtTime(rowInstanceTime(t), true) }}</td>
            <td>
              <div class="jf-btn-row">
                <button v-if="can(['wf:processTask:execute'])" class="jf-btn jf-btn--primary jf-btn--sm" :data-testid="`jf-todo-row-execute-${t.id}`" @click="openApprove(t.id)">{{ tr('jf.todo.row.execute') }}</button>
                <button class="jf-btn jf-btn--ghost jf-btn--sm" :data-testid="`jf-todo-row-detail-${t.id}`" @click="openDetail(t.processInstanceId)">{{ tr('jf.todo.row.detail') }}</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="jf-empty" data-testid="jf-todo-empty">{{ tr('jf.todo.empty') }}</div>

      <!-- 分页 -->
      <div v-if="recordCount > pageSize" class="jf-pagination" data-testid="jf-todo-pagination">
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum <= 1" data-testid="jf-todo-page-prev" @click="go(pageNum - 1)">{{ tr('jf.todo.page.prev') }}</button>
        <span class="jf-muted">{{ tr('jf.todo.page.summary', { page: pageNum, total: totalPage, n: recordCount }) }}</span>
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum >= totalPage" data-testid="jf-todo-page-next" @click="go(pageNum + 1)">{{ tr('jf.todo.page.next') }}</button>
      </div>
    </template>

    <!-- 办理抽屉 -->
    <ApproveDrawer v-model:visible="approveVisible" :task-id="approveTaskId" @changed="reload" />
    <!-- 详情抽屉 -->
    <InstanceDetailDrawer v-model:visible="detailVisible" :instance-id="detailInstanceId" @changed="reload" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import JfIcon from '../ui/JfIcon.vue'
import ApproveDrawer from '../drawers/ApproveDrawer.vue'
import InstanceDetailDrawer from '../drawers/InstanceDetailDrawer.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { fmtTime, rowTitle, rowInitiator, rowDept, rowPost, rowInstanceTime } from '../helpers'
import { toast } from '../toast'
import type { TaskRow } from '../types'

defineOptions({ name: 'JfTodoPage' })

/** showHeader=false：宿主（如 vben5 Page）已有页头时隐藏组件自带的标题行，搜索框保留 */
withDefaults(defineProps<{ showHeader?: boolean }>(), { showHeader: true })

const { api, getForm, can } = useJeeflowUi()
const tr = useJfTranslate()

/** 表单列：宿主注册过的才只显 formKey，未注册要标出来——否则满列裸 key，看不出能不能办理 */
function formLabel(k?: string | null): string {
  if (!k) return '-'
  return getForm(k) ? k : tr('jf.todo.form.unregistered', { k })
}

const loading = ref(false)
const rows = ref<TaskRow[]>([])
const pageNum = ref(1)
const pageSize = 10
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
      pageNum: pageNum.value, pageSize,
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

function openApprove(taskId: string) {
  approveTaskId.value = taskId
  approveVisible.value = true
}

function openDetail(instanceId: string) {
  detailInstanceId.value = instanceId
  detailVisible.value = true
}

onMounted(reload)

// C9：宿主可经 ref.refresh() 就地刷新，不再靠 :key 重挂载
defineExpose({ refresh: reload })
</script>

<style scoped>
.jf-page-search { width: 220px; margin-left: auto; font-weight: normal; }
</style>
