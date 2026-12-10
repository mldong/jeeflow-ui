<template>
  <div class="jf-page" data-testid="jf-done-root">
    <h2 class="jf-page-title">
      <JfIcon name="done" :size="18" /> 我的已办
      <input
        v-model="keyword"
        data-testid="jf-done-search" class="jf-input jf-page-search"
        placeholder="搜索流程名..."
        @keyup.enter="goSearch"
      />
    </h2>
    <div v-if="loading" class="jf-loading">加载中...</div>
    <template v-else>
      <table v-if="rows.length" class="jf-table" data-testid="jf-done-table">
        <thead><tr><th>流程</th><th>任务</th><th>标题</th><th>发起人</th><th>状态</th><th>完成时间</th><th>操作</th></tr></thead>
        <tbody>
          <tr v-for="t in rows" :key="t.id" :data-testid="`jf-done-row-${t.id}`">
            <td>{{ t.processDefineDisplayName || '-' }}</td>
            <td><strong>{{ t.displayName }}</strong></td>
            <td>{{ rowTitle(t) }}</td>
            <td class="jf-muted">{{ rowInitiator(t) }}</td>
            <td><JfBadge :type="taskStateBadgeType(t.taskState)">{{ taskStateLabel(t.taskState) }}</JfBadge></td>
            <td class="jf-muted">{{ fmtTime(t.finishTime || t.createTime, true) }}</td>
            <td>
              <div class="jf-btn-row">
                <button class="jf-btn jf-btn--ghost jf-btn--sm" :data-testid="`jf-done-row-task-${t.id}`" @click="openTask(t.id)">我的办理</button>
                <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="recalling === t.id" :data-testid="`jf-done-row-recall-${t.id}`" @click="doRecall(t.id)">撤回</button>
                <button class="jf-btn jf-btn--ghost jf-btn--sm" :data-testid="`jf-done-row-detail-${t.id}`" @click="openDetail(t.processInstanceId)">详情</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="jf-empty" data-testid="jf-done-empty">暂无已办</div>

      <div v-if="recordCount > pageSize" class="jf-pagination" data-testid="jf-done-pagination">
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum <= 1" data-testid="jf-done-page-prev" @click="go(pageNum - 1)">上一页</button>
        <span class="jf-muted">{{ pageNum }}/{{ totalPage }}（共 {{ recordCount }} 条）</span>
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum >= totalPage" data-testid="jf-done-page-next" @click="go(pageNum + 1)">下一页</button>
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
import { useJeeflowUi } from '../provider'
import { fmtTime, taskStateLabel, taskStateBadgeType, rowTitle, rowInitiator } from '../helpers'
import { toast } from '../toast'
import type { TaskRow } from '../types'

defineOptions({ name: 'JfDonePage' })

const { api } = useJeeflowUi()

const loading = ref(false)
const rows = ref<TaskRow[]>([])
const pageNum = ref(1)
const pageSize = 10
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
  if (!window.confirm('确定撤回这次已办？撤回后该节点会以新行回到我的待办，业务表单与业务数据不回滚。')) return
  recalling.value = id
  try {
    await api.processTask.recall(id)
    toast.success('已撤回，该节点回到我的待办')
    await reload()
  } catch (e) {
    toast.error((e as Error).message || '撤回失败')
  } finally {
    recalling.value = ''
  }
}

async function reload() {
  loading.value = true
  try {
    const r = await api.processTask.doneList({
      pageNum: pageNum.value, pageSize,
      ...(keyword.value.trim()
        ? { m_LIKE_processDefineDisplayName: keyword.value.trim() } : {}),
    })
    rows.value = r.rows
    recordCount.value = r.recordCount
    totalPage.value = r.totalPage
  } catch (e) {
    toast.error((e as Error).message || '加载已办列表失败')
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

function openDetail(instanceId: string) {
  detailInstanceId.value = instanceId
  detailVisible.value = true
}

onMounted(reload)
</script>

<style scoped>
.jf-page-search { width: 220px; margin-left: auto; font-weight: normal; }
</style>
