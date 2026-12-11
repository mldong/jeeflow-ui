<template>
  <div class="jf-page jf-workbench" data-testid="jf-workbench-root">
    <div v-if="showHeader" class="jf-page-head">
      <div class="jf-page-head__titles">
        <span class="jf-page-head__icon"><JfIcon name="home" :size="18" /></span>
        <h2 class="jf-page-head__title">{{ tr('jf.workbench.title') }}</h2>
      </div>
    </div>

    <!-- 统计卡片（四端门面口径：分页 recordCount，无额外端点依赖） -->
    <div class="wb-cards">
      <button
        v-for="c in cards" :key="c.key" type="button"
        :data-testid="`jf-workbench-card-${c.key}`" class="wb-card" @click="emit('goto', c.key)"
      >
        <span class="wb-card__icon" :class="`wb-card__icon--${c.key}`"><JfIcon :name="c.icon" :size="20" /></span>
        <span class="wb-card__main">
          <span class="wb-card__num">{{ c.count == null ? '-' : c.count }}</span>
          <span class="wb-card__label">{{ tr(c.labelKey) }}</span>
        </span>
      </button>
    </div>

    <!-- 全局概览（issues/103 stats 三 action，全局口径） -->
    <h3 class="jf-section-title">{{ tr('jf.workbench.section.overview') }}</h3>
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
          <h4 class="wb-panel__title">
            {{ tr('jf.workbench.panel.trend') }}
            <span class="wb-legend">
              <i class="wb-legend__dot wb-legend__dot--s"></i>{{ tr('jf.workbench.legend.started') }}
              <i class="wb-legend__dot wb-legend__dot--f"></i>{{ tr('jf.workbench.legend.finished') }}
            </span>
          </h4>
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
          <h4 class="wb-panel__title">{{ tr('jf.workbench.panel.topDefine') }}</h4>
          <table v-if="topDefines.length" class="jf-table wb-table-sm">
            <tbody>
              <tr v-for="g in topDefines" :key="g.key">
                <td>{{ g.label || g.key }}</td>
                <td class="jf-num">{{ g.count }}</td>
                <td class="jf-muted jf-num">{{ g.avgDurationSeconds ? fmtDuration(g.avgDurationSeconds) : '-' }}</td>
              </tr>
            </tbody>
          </table>
          <div v-else class="jf-empty" data-testid="jf-workbench-topdefines-empty">{{ tr('jf.workbench.instance.empty') }}</div>
        </div>

        <!-- 状态分布（label 走状态字典映射） -->
        <div class="wb-panel">
          <h4 class="wb-panel__title">{{ tr('jf.workbench.panel.state') }}</h4>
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
    <div v-if="loading" class="jf-skeleton-list">
      <div v-for="n in 2" :key="n" class="jf-skeleton"></div>
    </div>
    <template v-else>
      <div v-if="recentRows.length" class="jf-rows" data-testid="jf-workbench-recent-table">
        <JfApprovalRow
          v-for="t in recentRows" :key="t.id" :data-testid="`jf-workbench-row-${t.id}`"
          :avatar="rowInitiator(t)" :title="rowTitle(t)"
          :status="t.displayName" status-type="info"
          :summary="rowSummary(t)"
          :meta="[rowInitiator(t), rowDept(t)]"
          :time="relTime(rowInstanceTime(t), tr)" :time-title="fmtTime(rowInstanceTime(t))"
          @open="openDetail(t.processInstanceId)"
        >
          <template #actions>
            <button class="jf-btn jf-btn--primary jf-btn--sm" :data-testid="`jf-workbench-row-execute-${t.id}`" @click="openApprove(t.id)">{{ tr('jf.workbench.row.execute') }}</button>
            <button class="jf-link-btn" :data-testid="`jf-workbench-row-detail-${t.id}`" @click="openDetail(t.processInstanceId)">{{ tr('jf.workbench.row.detail') }}</button>
          </template>
        </JfApprovalRow>
      </div>
      <div v-else class="jf-empty-box" data-testid="jf-workbench-recent-empty">
        <span class="jf-empty-box__icon"><JfIcon name="coffee" :size="22" /></span>
        <span>{{ tr('jf.workbench.todo.empty') }}</span>
      </div>
    </template>

    <!-- 办理/详情抽屉 -->
    <ApproveDrawer v-model:visible="approveVisible" :task-id="approveTaskId" @changed="reload" />
    <InstanceDetailDrawer v-model:visible="detailVisible" :instance-id="detailInstanceId" />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import JfIcon from '../ui/JfIcon.vue'
import JfApprovalRow from '../ui/JfApprovalRow.vue'
import ApproveDrawer from '../drawers/ApproveDrawer.vue'
import InstanceDetailDrawer from '../drawers/InstanceDetailDrawer.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { fmtTime, rowTitle, rowSummary, rowInitiator, rowDept, rowInstanceTime, relTime } from '../helpers'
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
  { key: 'todo', labelKey: 'jf.workbench.card.todo', icon: 'todo', count: null as number | null },
  { key: 'done', labelKey: 'jf.workbench.card.done', icon: 'done', count: null as number | null },
  { key: 'mine', labelKey: 'jf.workbench.card.mine', icon: 'mine', count: null as number | null },
  { key: 'cc', labelKey: 'jf.workbench.card.cc', icon: 'cc', count: null as number | null },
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
/* 4 列定宽网格：KPI 卡与全局概览对齐，避免第二行只落 3 张、右侧留大空档 */
.wb-cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 8px; }
@media (max-width: 1100px) { .wb-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.wb-card {
  display: flex; align-items: center; gap: 14px; width: 100%; text-align: left;
  background: var(--jf-bg, #fff); border: 1px solid var(--jf-border, #eef0f3);
  border-radius: 12px; padding: 16px; cursor: pointer;
  font: inherit; color: inherit; transition: border-color .15s, box-shadow .15s, transform .15s;
}
.wb-card:hover { box-shadow: var(--jf-shadow-card-hover, 0 8px 20px rgba(16, 24, 40, .08)); border-color: var(--jf-primary, #1677ff); transform: translateY(-1px); }
.wb-card__icon {
  width: 42px; height: 42px; border-radius: 12px; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  background: var(--jf-primary-soft, #e8f1ff); color: var(--jf-primary, #1677ff);
}
.wb-card__icon--todo { background: var(--jf-warn-soft, #fff7e6); color: var(--jf-warn-text, #d46b08); }
.wb-card__icon--done { background: var(--jf-success-soft, #ecfdf3); color: var(--jf-success-text, #12a150); }
.wb-card__icon--cc { background: var(--jf-violet-soft, #f3ecff); color: var(--jf-violet-text, #7a3ff2); }
.wb-card__main { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.wb-card__num { font-size: 24px; font-weight: 700; color: var(--jf-text, #1f2937); line-height: 1.2; }
.wb-card__label { font-size: 13px; color: var(--jf-text-2, #4b5563); }
.wb-card--plain { display: block; cursor: default; padding: 14px 16px; }
.wb-card--plain .wb-card__num { color: var(--jf-primary, #1677ff); font-size: 22px; }
.wb-card--plain .wb-card__label { margin-top: 4px; color: var(--jf-text-2, #666); }
.jf-section-title { display: flex; align-items: center; gap: 12px; }

/* 全局概览 */
.wb-cards--stats { margin-bottom: 12px; }
.wb-card--plain { cursor: default; }
.wb-card--plain:hover { border-color: var(--jf-border, #f0f0f0); box-shadow: none; }
.wb-card__num--warn { color: var(--jf-warn, #fa8c16); }
.wb-stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px; margin-bottom: 16px; }
.wb-panel {
  background: var(--jf-bg, #fff); border: 1px solid var(--jf-border, #f0f0f0);
  border-radius: 10px; padding: 12px 14px;
}
.wb-panel__title { display: flex; align-items: center; gap: 10px; margin: 0 0 10px; font-size: 13px; font-weight: 600; }
.wb-legend { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 400; color: var(--jf-muted, #98a2b3); }
.wb-legend__dot { width: 7px; height: 7px; border-radius: 2px; display: inline-block; }
.wb-legend__dot--s { background: var(--jf-primary, #1677ff); }
.wb-legend__dot--f { background: var(--jf-success, #52c41a); margin-left: 6px; }
.wb-table-sm td { padding: 4px 6px; }
.jf-num { text-align: right; font-variant-numeric: tabular-nums; }
/* 趋势双序列柱状（纯 CSS） */
.wb-trend { display: flex; align-items: flex-end; gap: 6px; height: 120px; }
.wb-trend__col { flex: 1; display: flex; flex-direction: column; align-items: center; height: 100%; }
.wb-trend__bars { flex: 1; display: flex; align-items: flex-end; gap: 2px; width: 100%; justify-content: center; }
.wb-trend__bar { width: 9px; border-radius: 2px 2px 0 0; min-height: 2px; }
.wb-trend__bar--s { background: var(--jf-primary, #1677ff); }
.wb-trend__bar--f { background: var(--jf-success, #52c41a); }
.wb-trend__label { font-size: 11px; color: var(--jf-text-muted, #999); margin-top: 4px; }
/* 状态分布横向条 */
.wb-dist { display: flex; flex-direction: column; gap: 8px; }
.wb-dist__row { display: grid; grid-template-columns: 70px 1fr 40px; align-items: center; gap: 8px; font-size: 13px; }
.wb-dist__label { color: var(--jf-text-2, #555); }
.wb-dist__track { background: var(--jf-hover, #f5f5f5); border-radius: 4px; height: 12px; overflow: hidden; }
.wb-dist__bar { display: block; height: 100%; background: var(--jf-primary, #1677ff); border-radius: 4px; }
.wb-dist__num { text-align: right; font-variant-numeric: tabular-nums; }
</style>
