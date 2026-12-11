<template>
  <div class="jf-page jf-workbench" data-testid="jf-workbench-root">
    <h2 v-if="showHeader" class="jf-page-title"><JfIcon name="home" :size="18" /> {{ tr('jf.workbench.title') }}</h2>

    <!-- 统计卡片（四端门面口径：分页 recordCount，无额外端点依赖） -->
    <div class="wb-cards">
      <div v-for="c in cards" :key="c.key" :data-testid="`jf-workbench-card-${c.key}`" class="wb-card" @click="emit('goto', c.key)">
        <div class="wb-card__num">{{ c.count == null ? '-' : c.count }}</div>
        <div class="wb-card__label">{{ tr(c.labelKey) }}</div>
      </div>
    </div>

    <!-- 全局概览（issues/103 stats 三 action，全局口径） -->
    <h3 class="jf-section-title">{{ tr('jf.workbench.section.overview') }} <span class="jf-muted wb-stats-src">stats/overview · trend · group</span></h3>
    <div v-if="statsErr" class="jf-empty" data-testid="jf-workbench-stats-error">{{ tr('jf.workbench.statsError', { error: statsErr }) }}</div>
    <template v-else-if="ov">
      <div class="wb-cards wb-cards--stats">
        <div class="wb-card wb-card--plain"><div class="wb-card__num">{{ ov.total }}</div><div class="wb-card__label">{{ tr('jf.workbench.stat.total') }}</div></div>
        <div class="wb-card wb-card--plain"><div class="wb-card__num">{{ ov.inProgress }}</div><div class="wb-card__label">{{ tr('jf.workbench.stat.inProgress') }}</div></div>
        <div class="wb-card wb-card--plain"><div class="wb-card__num">{{ ov.completed }}</div><div class="wb-card__label">{{ tr('jf.workbench.stat.completed') }}</div></div>
        <div class="wb-card wb-card--plain"><div class="wb-card__num">{{ ov.todayNew }}</div><div class="wb-card__label">{{ tr('jf.workbench.stat.todayNew') }}</div></div>
        <div class="wb-card wb-card--plain"><div class="wb-card__num">{{ fmtDuration(ov.avgDurationSeconds) }}</div><div class="wb-card__label">{{ tr('jf.workbench.stat.avgDuration') }}</div></div>
        <div class="wb-card wb-card--plain"><div class="wb-card__num">{{ fmtRate(ov.rejectRate) }}</div><div class="wb-card__label">{{ tr('jf.workbench.stat.rejectRate') }}</div></div>
        <div class="wb-card wb-card--plain"><div class="wb-card__num">{{ ov.pendingTaskCount }}</div><div class="wb-card__label">{{ tr('jf.workbench.stat.pending') }}</div></div>
        <div v-if="ov.overdueTaskCount > 0" class="wb-card wb-card--plain">
          <div class="wb-card__num wb-card__num--warn">{{ ov.overdueTaskCount }}</div><div class="wb-card__label">{{ tr('jf.workbench.stat.overdue') }}</div>
        </div>
      </div>

      <div class="wb-stats-grid">
        <!-- 近 7 天发起/办结趋势（day 粒度，连续桶补 0） -->
        <div class="wb-panel">
          <h4 class="wb-panel__title">{{ tr('jf.workbench.panel.trend') }} <span class="jf-muted">{{ tr('jf.workbench.panel.trendSeries') }}</span></h4>
          <div v-if="trend.length" class="wb-trend">
            <div v-for="t in trend" :key="t.bucket" class="wb-trend__col" :title="tr('jf.workbench.trend.barTitle', { bucket: t.bucket, started: t.started, finished: t.finished })">
              <div class="wb-trend__bars">
                <div class="wb-trend__bar wb-trend__bar--s" :style="{ height: barH(t.started) }"></div>
                <div class="wb-trend__bar wb-trend__bar--f" :style="{ height: barH(t.finished) }"></div>
              </div>
              <div class="wb-trend__label">{{ t.bucket.slice(5) }}</div>
            </div>
          </div>
          <div v-else class="jf-empty" data-testid="jf-workbench-trend-empty">{{ tr('jf.workbench.trend.empty') }}</div>
        </div>

        <!-- 流程 Top 5（含平均时长） -->
        <div class="wb-panel">
          <h4 class="wb-panel__title">{{ tr('jf.workbench.panel.topDefine') }} <span class="jf-muted">group/define</span></h4>
          <table v-if="topDefines.length" class="jf-table wb-table-sm">
            <tbody>
              <tr v-for="g in topDefines" :key="g.key">
                <td>{{ g.label || g.key }}</td>
                <td class="jf-num">{{ g.count }}</td>
                <td class="jf-muted jf-num">{{ g.avgDurationSeconds != null ? fmtDuration(g.avgDurationSeconds) : '-' }}</td>
              </tr>
            </tbody>
          </table>
          <div v-else class="jf-empty" data-testid="jf-workbench-topdefines-empty">{{ tr('jf.workbench.instance.empty') }}</div>
        </div>

        <!-- 状态分布（label 走状态字典映射） -->
        <div class="wb-panel">
          <h4 class="wb-panel__title">{{ tr('jf.workbench.panel.state') }} <span class="jf-muted">group/state</span></h4>
          <div v-if="stateDist.length" class="wb-dist">
            <div v-for="g in stateDist" :key="g.key" class="wb-dist__row" :title="tr('jf.workbench.dist.rowTitle', { label: stateLabel(g.key), count: g.count })">
              <span class="wb-dist__label">{{ stateLabel(g.key) }}</span>
              <span class="wb-dist__track"><span class="wb-dist__bar" :style="{ width: distPct(g.count) }"></span></span>
              <span class="wb-dist__num">{{ g.count }}</span>
            </div>
          </div>
          <div v-else class="jf-empty" data-testid="jf-workbench-statedist-empty">{{ tr('jf.workbench.instance.empty') }}</div>
        </div>
      </div>
    </template>

    <!-- 最近待办 -->
    <h3 class="jf-section-title">
      {{ ` ${tr('jf.workbench.section.todo')}` }}
      <button v-if="todoTotal > recentRows.length" class="jf-btn jf-btn--ghost jf-btn--sm" data-testid="jf-workbench-btn-view-all" @click="emit('goto', 'todo')">
        {{ ` ${tr('jf.workbench.todo.viewAll', { count: todoTotal })} ` }}
      </button>
    </h3>
    <div v-if="loading" class="jf-loading">{{ tr('jf.workbench.loading') }}</div>
    <template v-else>
      <table v-if="recentRows.length" class="jf-table" data-testid="jf-workbench-recent-table">
        <thead>
          <tr><th>{{ tr('jf.workbench.col.process') }}</th><th>{{ tr('jf.workbench.col.task') }}</th><th>{{ tr('jf.workbench.col.time') }}</th><th>{{ tr('jf.workbench.col.action') }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="t in recentRows" :key="t.id" :data-testid="`jf-workbench-row-${t.id}`">
            <td>{{ t.processDefineDisplayName || '-' }}</td>
            <td><strong>{{ t.displayName }}</strong></td>
            <td class="jf-muted">{{ fmtTime(t.createTime, true) }}</td>
            <td>
              <div class="jf-btn-row">
                <button class="jf-btn jf-btn--primary jf-btn--sm" :data-testid="`jf-workbench-row-execute-${t.id}`" @click="openApprove(t.id)">{{ tr('jf.workbench.row.execute') }}</button>
                <button class="jf-btn jf-btn--ghost jf-btn--sm" :data-testid="`jf-workbench-row-detail-${t.id}`" @click="openDetail(t.processInstanceId)">{{ tr('jf.workbench.row.detail') }}</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="jf-empty" data-testid="jf-workbench-recent-empty">{{ tr('jf.workbench.todo.empty') }} <JfIcon name="coffee" :size="14" /></div>
    </template>

    <!-- 办理/详情抽屉 -->
    <ApproveDrawer v-model:visible="approveVisible" :task-id="approveTaskId" @changed="reload" />
    <InstanceDetailDrawer v-model:visible="detailVisible" :instance-id="detailInstanceId" />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import JfIcon from '../ui/JfIcon.vue'
import ApproveDrawer from '../drawers/ApproveDrawer.vue'
import InstanceDetailDrawer from '../drawers/InstanceDetailDrawer.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { fmtTime } from '../helpers'
import type { TaskRow, StatsOverview, StatsTrendRow, StatsGroupRow } from '../types'

defineOptions({ name: 'JfWorkbenchPage' })

/** showHeader=false：宿主已有页头时隐藏组件自带的标题行 */
withDefaults(defineProps<{ showHeader?: boolean }>(), { showHeader: true })

const emit = defineEmits<{
  /** 卡片点击 → 宿主切换菜单（todo/done/mine/cc） */
  goto: [key: string]
}>()

const { api } = useJeeflowUi()
const tr = useJfTranslate()

const loading = ref(false)
const recentRows = ref<TaskRow[]>([])
const todoTotal = ref(0)

const cards = reactive([
  { key: 'todo', labelKey: 'jf.workbench.card.todo', count: null as number | null },
  { key: 'done', labelKey: 'jf.workbench.card.done', count: null as number | null },
  { key: 'mine', labelKey: 'jf.workbench.card.mine', count: null as number | null },
  { key: 'cc', labelKey: 'jf.workbench.card.cc', count: null as number | null },
])

// ── 全局统计（issues/103；个人视角数字仍走上方 recordCount 卡）──
const ov = ref<StatsOverview | null>(null)
const trend = ref<StatsTrendRow[]>([])
const topDefines = ref<StatsGroupRow[]>([])
const stateDist = ref<StatsGroupRow[]>([])
const statsErr = ref('')
/** 实例状态字典（spec 07 wf_process_instance_state；group/state 的 label 可空，前端兜底） */
const STATE_LABEL_KEYS: Record<string, string> = {
  '10': 'jf.workbench.state.10', '20': 'jf.workbench.state.20', '30': 'jf.workbench.state.30',
  '40': 'jf.workbench.state.40', '45': 'jf.workbench.state.45', '50': 'jf.workbench.state.50',
}
const stateLabel = (key: string) => {
  const labelKey = STATE_LABEL_KEYS[key]
  return labelKey ? tr(labelKey) : key
}

function fmtDuration(seconds?: number | null): string {
  if (seconds == null) return '-'
  if (seconds < 60) return tr('jf.workbench.duration.seconds', { n: seconds })
  if (seconds < 3600) return tr('jf.workbench.duration.minutes', { n: Math.round(seconds / 60) })
  if (seconds < 86400) return tr('jf.workbench.duration.hours', { n: (seconds / 3600).toFixed(1) })
  return tr('jf.workbench.duration.days', { n: (seconds / 86400).toFixed(1) })
}
const fmtRate = (r?: number | null) => (r == null ? '-' : `${(r * 100).toFixed(1)}%`)
const trendMax = () => Math.max(1, ...trend.value.map(t => Math.max(t.started, t.finished)))
const barH = (n: number) => `${Math.round((n / trendMax()) * 100)}%`
const distMax = () => Math.max(1, ...stateDist.value.map(g => g.count))
const distPct = (n: number) => `${Math.round((n / distMax()) * 100)}%`

/** 近 7 天窗口（本地时区，yyyy-MM-dd HH:mm:ss） */
function last7Days(): { start: string; end: string } {
  const fmtD = (d: Date) => {
    const p = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  }
  const end = new Date()
  const start = new Date(); start.setDate(end.getDate() - 6)
  return { start: `${fmtD(start)} 00:00:00`, end: `${fmtD(end)} 23:59:59` }
}

const approveVisible = ref(false)
const approveTaskId = ref<string | null>(null)
const detailVisible = ref(false)
const detailInstanceId = ref<string | null>(null)

async function reload() {
  loading.value = true
  try {
    const win = last7Days()
    // 八路并行 + 单路失败不拖垮整体（allSettled）；后四路为 stats 全局口径（issues/103）
    const [todo, done, mine, cc, overview, statsTrend, defines, states] = await Promise.allSettled([
      api.processTask.todoList({ pageNum: 1, pageSize: 5 }),
      api.processTask.doneList({ pageNum: 1, pageSize: 1 }),
      api.processInstance.page({ pageNum: 1, pageSize: 1 }),
      api.processInstance.ccList({ pageNum: 1, pageSize: 1 }),
      api.processInstance.statsOverview(),
      api.processInstance.statsTrend({ ...win, granularity: 'day' }),
      api.processInstance.statsGroup({ dimension: 'define', limit: 5 }),
      api.processInstance.statsGroup({ dimension: 'state' }),
    ])
    if (todo.status === 'fulfilled') {
      recentRows.value = todo.value.rows
      todoTotal.value = todo.value.recordCount
      cards[0].count = todo.value.recordCount
    }
    if (done.status === 'fulfilled') cards[1].count = done.value.recordCount
    if (mine.status === 'fulfilled') cards[2].count = mine.value.recordCount
    if (cc.status === 'fulfilled') cards[3].count = cc.value.recordCount
    if (overview.status === 'fulfilled') ov.value = overview.value
    if (statsTrend.status === 'fulfilled') trend.value = statsTrend.value
    if (defines.status === 'fulfilled') topDefines.value = defines.value
    if (states.status === 'fulfilled') stateDist.value = states.value
    // stats 四路全失败才报错（部分失败静默降级，引擎未实现时不阻塞工作台）
    const statsFailures = [overview, statsTrend, defines, states].filter(r => r.status === 'rejected')
    if (statsFailures.length === 4) {
      statsErr.value = statsFailures[0].status === 'rejected' ? (statsFailures[0] as PromiseRejectedResult).reason?.message : tr('jf.workbench.stats.unknownError')
    } else {
      statsErr.value = ''
    }
  } finally {
    loading.value = false
  }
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
.wb-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 12px; margin-bottom: 8px; }
.wb-card {
  background: var(--jf-bg, #fff); border: 1px solid var(--jf-border, #f0f0f0);
  border-radius: 10px; padding: 16px; cursor: pointer; transition: all .15s;
}
.wb-card:hover { box-shadow: 0 4px 14px rgba(0, 0, 0, .08); border-color: var(--jf-primary, #1677ff); }
.wb-card__num { font-size: 26px; font-weight: 700; color: var(--jf-primary, #1677ff); }
.wb-card__label { font-size: 13px; color: #666; margin-top: 4px; }
.jf-section-title { display: flex; align-items: center; gap: 12px; }

/* 全局概览 */
.wb-stats-src { font-size: 12px; font-weight: 400; }
.wb-cards--stats { margin-bottom: 12px; }
.wb-card--plain { cursor: default; }
.wb-card--plain:hover { border-color: var(--jf-border, #f0f0f0); box-shadow: none; }
.wb-card__num--warn { color: #fa8c16; }
.wb-stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px; margin-bottom: 16px; }
.wb-panel {
  background: var(--jf-bg, #fff); border: 1px solid var(--jf-border, #f0f0f0);
  border-radius: 10px; padding: 12px 14px;
}
.wb-panel__title { margin: 0 0 10px; font-size: 13px; font-weight: 600; }
.wb-panel__title .jf-muted { font-weight: 400; font-size: 12px; }
.wb-table-sm td { padding: 4px 6px; }
.jf-num { text-align: right; font-variant-numeric: tabular-nums; }
/* 趋势双序列柱状（纯 CSS） */
.wb-trend { display: flex; align-items: flex-end; gap: 6px; height: 120px; }
.wb-trend__col { flex: 1; display: flex; flex-direction: column; align-items: center; height: 100%; }
.wb-trend__bars { flex: 1; display: flex; align-items: flex-end; gap: 2px; width: 100%; justify-content: center; }
.wb-trend__bar { width: 9px; border-radius: 2px 2px 0 0; min-height: 2px; }
.wb-trend__bar--s { background: var(--jf-primary, #1677ff); }
.wb-trend__bar--f { background: #52c41a; }
.wb-trend__label { font-size: 11px; color: #999; margin-top: 4px; }
/* 状态分布横向条 */
.wb-dist { display: flex; flex-direction: column; gap: 8px; }
.wb-dist__row { display: grid; grid-template-columns: 70px 1fr 40px; align-items: center; gap: 8px; font-size: 13px; }
.wb-dist__label { color: #555; }
.wb-dist__track { background: #f5f5f5; border-radius: 4px; height: 12px; overflow: hidden; }
.wb-dist__bar { display: block; height: 100%; background: var(--jf-primary, #1677ff); border-radius: 4px; }
.wb-dist__num { text-align: right; font-variant-numeric: tabular-nums; }
</style>
