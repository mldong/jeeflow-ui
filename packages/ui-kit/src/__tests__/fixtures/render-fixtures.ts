/**
 * 金样渲染夹具——只服务 zero-diff.spec.ts 与一次性重录脚本，不进 dist。
 *
 * 命题载体：这里的配置对象**不含 i18n 键**，即「未注入任何 i18n 的宿主」。
 * 挂载姿势对齐真实宿主（apps/demo/src/main.js、apps/embed/src/main.js）：
 * createJeeflowUi(cfg) + app.provide(JeeflowUiKey, ctx)，不走 JeeflowUiProvider 组件
 * （该组件在本仓零消费者，拿它挂金样等于验一条线上没人走的路）。
 *
 * 时间不确定性（Q-11）：所有 fixture 时间串一律写成**不带时区后缀的本地挂钟串**
 * （'2026-12-11 09:30:00'），new Date() 按本地时区解析、渲染又按本地时区取分量，
 * 两次抵消 ⇒ 跨 TZ 逐字相同。绝不用 `...Z` / `+08:00` 那类绝对时刻串。
 */
import { vi } from 'vitest'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { createJeeflowUi, JeeflowUiKey } from '../../provider'
import type { JeeflowUiProviderConfig } from '../../provider'
import type { JeeflowHostAdapters, JeeflowUserRow, JeeflowDictItem } from '../../adapters'
import type { Call } from '../harness'
import type {
  ApprovalRecordRow,
  AssigneeTextRow,
  CandidateRow,
  DefineDetail,
  DesignRow,
  HighLightData,
  InstanceDetail,
  InstanceRow,
  JumpableTaskRow,
  PageResult,
  StatsGroupRow,
  StatsOverview,
  StatsTrendRow,
  SurrogateRow,
  TaskDetail,
} from '../../types'
import ApplyListPage from '../../pages/ApplyListPage.vue'
import CcListPage from '../../pages/CcListPage.vue'
import DonePage from '../../pages/DonePage.vue'
import MyInstancePage from '../../pages/MyInstancePage.vue'
import ProcessDefinePage from '../../pages/ProcessDefinePage.vue'
import ProcessDesignPage from '../../pages/ProcessDesignPage.vue'
import SurrogatePage from '../../pages/SurrogatePage.vue'
import TodoPage from '../../pages/TodoPage.vue'
import WorkbenchPage from '../../pages/WorkbenchPage.vue'
import ApproveDrawer from '../../drawers/ApproveDrawer.vue'
import InstanceDetailDrawer from '../../drawers/InstanceDetailDrawer.vue'
import StartDrawer from '../../drawers/StartDrawer.vue'
import JfLayout from '../../layout/JfLayout.vue'
import JfApprovalRecord from '../../ui/JfApprovalRecord.vue'
import JfApprovalRow from '../../ui/JfApprovalRow.vue'
import JfAvatar from '../../ui/JfAvatar.vue'
import JfBadge from '../../ui/JfBadge.vue'
import JfDrawer from '../../ui/JfDrawer.vue'
import JfFlowViewer from '../../ui/JfFlowViewer.vue'
import JfIcon from '../../ui/JfIcon.vue'
import JfInitiateExtras from '../../ui/JfInitiateExtras.vue'
import JfSchemaForm from '../../ui/JfSchemaForm.vue'
import JfTabs from '../../ui/JfTabs.vue'
import JfUserPicker from '../../ui/JfUserPicker.vue'

/** 金样钉住的“现在”——WorkbenchPage.vue:172-173 的 new Date() 靠 vi.setSystemTime 归一 */
export const GOLDEN_NOW_ISO = '2026-12-11T00:00:00'

const T = {
  created: '2026-12-09 09:30:00',
  updated: '2026-12-10 14:05:00',
  finished: '2026-12-10 16:20:00',
  start: '2026-12-08 08:00:00',
  end: '2026-12-31 18:00:00',
} as const

/** 不加 `extends Record<string, unknown>`：types.ts 的行类型是 interface，没有索引签名，那样约束会当场拒收（api.ts 也是直接 PageResult<XxxRow>） */
const page = <T>(rows: T[]): PageResult<T> => ({
  pageNum: 1,
  pageSize: 10,
  recordCount: rows.length,
  totalPage: 1,
  rows,
})

// ── 流程 JSON 图（LogicFlow 模型）：带 __schema__ ⇒ 抽屉/SchemaForm 走真实渲染支路 ──
export const GOLDEN_GRAPH = {
  name: 'leave',
  displayName: '请假申请',
  type: 'business',
  nodes: [
    { id: 'n_start', type: 'snaker:start', x: 80, y: 160, properties: { name: 'start' }, text: { value: '开始' } },
    {
      id: 'n_dept',
      type: 'snaker:task',
      x: 260,
      y: 160,
      properties: { name: 'deptAudit', displayName: '部门审批', form: 'leaveForm', allowAddSign: true },
      text: { value: '部门审批' },
    },
    {
      id: 'n_hr',
      type: 'snaker:task',
      x: 440,
      y: 160,
      properties: { name: 'hrAudit', displayName: '人事备案', form: 'leaveForm' },
      text: { value: '人事备案' },
    },
    { id: 'n_end', type: 'snaker:end', x: 620, y: 160, properties: { name: 'end' }, text: { value: '结束' } },
  ],
  edges: [
    { id: 'e1', type: 'snaker:transition', sourceNodeId: 'n_start', targetNodeId: 'n_dept' },
    { id: 'e2', type: 'snaker:transition', sourceNodeId: 'n_dept', targetNodeId: 'n_hr' },
    { id: 'e3', type: 'snaker:transition', sourceNodeId: 'n_hr', targetNodeId: 'n_end' },
  ],
  __schema__: {
    ext: { layout: 'twoColumn' },
    columns: [
      { fieldName: 'reason', remark: '事由', component: 'Textarea', ext: { required: 1, span: 2 } },
      { fieldName: 'days', remark: '天数', component: 'Number', ext: { required: 1, placeholder: '请输入天数' } },
      {
        fieldName: 'kind',
        remark: '假别',
        component: 'Select',
        ext: { options: [{ label: '年假', value: 'annual' }, { label: '事假', value: 'personal' }] },
      },
      { fieldName: 'attach', remark: '附件', component: 'Upload', ext: {} },
    ],
  },
} as const

export const GOLDEN_HIGHLIGHT: HighLightData = {
  activeNodeNames: ['部门审批'],
  historyNodeNames: ['开始'],
  historyEdgeNames: ['start'],
  nodeProgress: {
    部门审批: { members: [{ id: 'u2', name: '李四', active: true }], type: 'PARALLEL' },
    开始: { members: [{ id: 'u1', name: '张三', done: true }] },
  },
}

const TASK_ROWS = [
  {
    id: 't1',
    processInstanceId: 'i1',
    taskName: 'deptAudit',
    displayName: '部门审批',
    taskState: 10,
    operator: 'u2',
    formKey: 'leaveForm',
    createTime: T.created,
    instanceCreateTime: '2026-12-09 09:10:00',
    processDefineDisplayName: '请假申请',
    instanceExt: {
      f_reason: '家中有事', f_days: 3, f_applyReason: '家中有事，需请假三天',
      u_realName: '张三', u_deptName: '研发部', u_postName: '工程师', autoGenTitle: '张三的请假申请',
    },
  },
  {
    id: 't2',
    processInstanceId: 'i2',
    taskName: 'hrAudit',
    displayName: '人事备案',
    taskState: 20,
    operator: 'u3',
    formKey: '',
    createTime: T.updated,
    instanceCreateTime: '2026-12-10 13:40:00',
    processDefineDisplayName: '出差申请',
    instanceExt: {},
  },
]

const INSTANCE_ROWS: InstanceRow[] = [
  {
    id: 'i1',
    processDefineId: 'd1',
    state: 10,
    businessNo: 'BV-2026-0001',
    operator: 'u1',
    ext: {
      f_reason: '家中有事', f_applyReason: '家中有事，需请假三天',
      u_realName: '张三', u_deptName: '研发部', u_postName: '工程师', autoGenTitle: '张三的请假申请',
    },
    displayName: '请假申请',
    processDefineDisplayName: '请假申请',
    createTime: T.created,
  },
  {
    id: 'i2',
    processDefineId: 'd2',
    state: 20,
    businessNo: 'BV-2026-0002',
    operator: 'u1',
    ext: {},
    displayName: '出差申请',
    processDefineDisplayName: '出差申请',
    createTime: T.updated,
  },
]

const DEFINE_ROWS: DefineDetail[] = [
  { id: 'd1', name: 'leave', displayName: '请假申请', type: 'business', state: 1, version: 3, createTime: T.created, updateTime: T.updated, createUser: 'u1' },
  { id: 'd2', name: 'trip', displayName: '出差申请', type: 'business', state: 0, version: 1, createTime: T.created, createUser: 'u2' },
]

const DESIGN_ROWS: DesignRow[] = [
  { id: 'g1', name: 'leave', displayName: '请假申请', type: 'business', icon: 'doc', isDeployed: 1, remark: 'v3', createTime: T.created, updateTime: T.updated },
  { id: 'g2', name: 'trip', displayName: '出差申请', type: 'other', icon: '', isDeployed: 0, remark: '', createTime: T.created },
]

const SURROGATE_ROWS: SurrogateRow[] = [
  { id: 's1', processName: '请假申请', operator: 'u1', surrogate: 'u2', startTime: T.start, endTime: T.end, enabled: 1, createTime: T.created },
]

export const GOLDEN_RECORDS: ApprovalRecordRow[] = [
  {
    taskName: 'start',
    displayName: '发起申请',
    taskType: '0',
    taskState: 20,
    operator: 'u1',
    finishTime: T.created,
    ext: { submitType: 0, u_realName: '张三', tf_approvalComment: '同意，请部门跟进' },
  },
  {
    taskName: 'deptAudit',
    displayName: '部门审批',
    taskType: '0',
    taskState: 20,
    operator: 'u2',
    finishTime: T.finished,
    ext: {
      submitType: 2,
      u_realName: '李四',
      tf_approvalComment: '材料不齐，退回补充',
      tf_addSignHistory: [{ operator: 'u9', operatorName: '王五', time: T.finished, reason: '后加签核' }],
      tf_aidantHistory: [{ toActors: 'u2,u3', time: T.finished }],
    },
  },
  {
    taskName: 'hrAudit',
    displayName: '人事备案',
    taskType: '1',
    taskState: 99,
    operator: '',
    finishTime: null,
    ext: {},
  },
]

const ASSIGNEE_ROWS: AssigneeTextRow[] = [
  { value: 'u2', label: '李四（部门经理）' },
  { value: 'u3', label: '王五（人事）' },
]

const JUMP_NODES: JumpableTaskRow[] = [
  { label: '部门审批', value: 'deptAudit' },
  { label: '人事备案', value: 'hrAudit' },
]

const CANDIDATE_ROWS: CandidateRow[] = [
  { userId: 'u2', realName: '李四' },
  { userId: 'u3', realName: '王五' },
]

const TASK_DETAIL: TaskDetail = {
  ...TASK_ROWS[0],
  executable: true,
  jsonObject: GOLDEN_GRAPH as unknown as Record<string, any>,
  taskModel: { name: 'deptAudit', displayName: '部门审批', type: 'snaker:task' },
  ext: { f_reason: '家中有事', f_days: 3, tf_approvalComment: '' },
}

const INSTANCE_DETAIL: InstanceDetail = {
  id: 'i1',
  processDefineId: 'd1',
  state: 10,
  businessNo: 'BV-2026-0001',
  operator: 'u1',
  displayName: '请假申请',
  name: 'leave',
  version: 3,
  jsonObject: GOLDEN_GRAPH as unknown as Record<string, any>,
  variables: {},
  formData: { f_reason: '家中有事', f_days: 3 },
  tasks: [
    { ...TASK_ROWS[0], taskState: 20, finishTime: T.finished, ext: { submitType: 0, u_realName: '张三' } },
    { ...TASK_ROWS[1], taskState: 10, ext: { submitType: null, u_realName: '李四' } },
  ],
  activeTaskList: [{ ...TASK_ROWS[1], taskState: 10, ext: { u_realName: '李四' } }],
  createTime: T.created,
  createUser: 'u1',
}

const STATS_OVERVIEW: StatsOverview = {
  total: 128,
  inProgress: 21,
  completed: 96,
  rejected: 9,
  withdrawn: 2,
  suspended: 0,
  todayNew: 4,
  avgDurationSeconds: 9327,
  rejectRate: 0.086,
  pendingTaskCount: 33,
  overdueTaskCount: 5,
  countersignRate: 0.12,
  onTimeRate: 0.94,
}

const STATS_TREND: StatsTrendRow[] = [
  { bucket: '2026-12-05', started: 3, finished: 2 },
  { bucket: '2026-12-06', started: 5, finished: 4 },
  { bucket: '2026-12-07', started: 2, finished: 6 },
  { bucket: '2026-12-08', started: 7, finished: 3 },
  { bucket: '2026-12-09', started: 4, finished: 5 },
  { bucket: '2026-12-10', started: 6, finished: 6 },
  { bucket: '2026-12-11', started: 1, finished: 0 },
]

const groupRows = (dimension: string): StatsGroupRow[] =>
  dimension === 'state'
    ? [
        { key: '10', label: '进行中', count: 21 },
        { key: '20', label: '已完成', count: 96 },
        { key: '40', label: '已终止', count: 9 },
      ]
    : [
        { key: 'd1', label: '请假申请', count: 61, avgDurationSeconds: 7200 },
        { key: 'd2', label: '出差申请', count: 40, avgDurationSeconds: 129600 },
        { key: 'd3', label: '用章申请', count: 17, avgDurationSeconds: 1800 },
      ]

/** action 后缀 → data。返回体一律 {code:0,msg:'ok',data}，与 api.ts flow() 的解包口径对齐 */
function fixtureData(action: string): unknown {
  switch (action) {
    case 'processTask/todoList': return page(TASK_ROWS)
    // 三路列表刻意给不同行数（2/3/2/1）：全给同一个数，工作台四张指标卡互换也能骗过金样
    case 'processTask/doneList': return page([
      { ...TASK_ROWS[0], id: 't1', taskState: 20, finishTime: T.finished },
      { ...TASK_ROWS[1], id: 't2', taskState: 20, finishTime: T.finished },
      { ...TASK_ROWS[1], id: 't3', displayName: '用章核准', taskState: 20, finishTime: T.finished },
    ])
    case 'processTask/detail': return TASK_DETAIL
    case 'processTask/candidatePage': return page(CANDIDATE_ROWS)
    case 'processTask/jumpAbleTaskNameList': return JUMP_NODES
    case 'processInstance/page': return page(INSTANCE_ROWS)
    case 'processInstance/ccList': return page([{ ...INSTANCE_ROWS[0], state: 30 }])
    case 'processInstance/detail': return INSTANCE_DETAIL
    case 'processInstance/highLight': return GOLDEN_HIGHLIGHT
    case 'processInstance/approvalRecord': return GOLDEN_RECORDS
    case 'processInstance/getAssigneeTextData': return ASSIGNEE_ROWS
    case 'processInstance/bizData': return { id: 'i1', formData: INSTANCE_DETAIL.formData }
    case 'processInstance/statsOverview': return STATS_OVERVIEW
    case 'processInstance/statsTrend': return STATS_TREND
    case 'processInstance/statsGroup': {
      return null
    }
    case 'processDefine/page': return page(DEFINE_ROWS)
    case 'processDefine/detail': return { ...DEFINE_ROWS[0], jsonObject: GOLDEN_GRAPH }
    case 'processDesign/page': return page(DESIGN_ROWS)
    case 'processDesign/detail': return { ...DESIGN_ROWS[0], jsonObject: GOLDEN_GRAPH }
    case 'processDesign/listByType':
      return {
        business: [
          { processDesignId: 'g1', processDefineId: 'd1', name: 'leave', displayName: '请假申请', icon: 'doc', remark: 'v3', processDefineState: 1, jsonObject: GOLDEN_GRAPH },
        ],
        other: [
          { processDesignId: 'g2', processDefineId: 'd2', name: 'trip', displayName: '出差申请', icon: '', remark: 'v1', processDefineState: 1, jsonObject: null },
        ],
      }
    case 'processSurrogate/page': return page(SURROGATE_ROWS)
    default: return null
  }
}

/**
 * 假 fetch：按 action 尾段路由到固定返回体，并把每发请求记进 calls。
 * statsGroup 按 dimension 分流（同一 action 两种形状，工作台的两张分布表都吃到）。
 */
export function makeFixtureFetch(calls: Call[] = []): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
    calls.push({ url, body, headers: (init?.headers ?? {}) as Record<string, string> })
    const action = url.replace(/^.*\/wf\//, '')
    const data = action === 'processInstance/statsGroup'
      ? groupRows(String(body.dimension ?? 'define'))
      : fixtureData(action)
    return { json: async () => ({ code: 0, msg: 'ok', data }) } as unknown as Response
  }) as typeof fetch
}

const USERS: JeeflowUserRow[] = [
  { userId: 'u1', realName: '张三', deptName: '办公室' },
  { userId: 'u2', realName: '李四', deptName: '部门经理' },
  { userId: 'u3', realName: '王五', deptName: '人事' },
]

const DICTS: Record<string, JeeflowDictItem[]> = {
  leave_kind: [{ value: 'annual', label: '年假' }, { value: 'personal', label: '事假' }],
}

function adaptersStub(): JeeflowHostAdapters {
  return {
    listUsers: async (keyword: string) =>
      USERS.filter((u) => !keyword || u.realName.includes(keyword) || u.userId.includes(keyword)),
    getUsersByIds: async (ids: string[]) => USERS.filter((u) => ids.includes(u.userId)),
    getDict: async (code: string) => DICTS[code] ?? [],
    upload: async (file: File) => `/upload/${file.name}`,
  }
}

/**
 * 金样宿主配置：刻意**不含 i18n 键**（零差异命题的载体），也刻意不传 hasPermission
 * ——缺省 permissionMode='open' 让全部闸控件可见，金样覆盖面最大，i18n 迁移时一处文案改动都跑不掉。
 */
export function makeGoldenConfig(): JeeflowUiProviderConfig {
  return {
    baseUrl: '/golden-base',
    getOperator: () => 'u1',
    getToken: () => 'tk-golden',
    fetchImpl: makeFixtureFetch(),
    adapters: adaptersStub(),
  }
}


export interface GoldenTarget {
  /** 稳定 id＝源文件相对路径去掉 .vue；同时是 golden/<id>.html 的文件名 */
  id: string
  /** 对应源文件（manifest 记它，重录/排查时一眼定位） */
  source: string
  component: unknown
  props?: Record<string, unknown>
  slots?: Record<string, unknown>
}

const MENU_PAGE = defineComponent({
  name: 'GoldenMenuPage',
  render: () => h('div', { 'data-testid': 'jf-golden-menu-slot' }, 'slot'),
})

// 金样覆盖面：src/**/*.vue 恰好 22 件（下标顺序即录盘顺序）
export const GOLDEN_TARGETS: GoldenTarget[] = [
  { id: 'pages__ApplyListPage', source: 'src/pages/ApplyListPage.vue', component: ApplyListPage },
  { id: 'pages__CcListPage', source: 'src/pages/CcListPage.vue', component: CcListPage },
  { id: 'pages__DonePage', source: 'src/pages/DonePage.vue', component: DonePage },
  { id: 'pages__MyInstancePage', source: 'src/pages/MyInstancePage.vue', component: MyInstancePage },
  { id: 'pages__ProcessDefinePage', source: 'src/pages/ProcessDefinePage.vue', component: ProcessDefinePage },
  { id: 'pages__ProcessDesignPage', source: 'src/pages/ProcessDesignPage.vue', component: ProcessDesignPage },
  { id: 'pages__SurrogatePage', source: 'src/pages/SurrogatePage.vue', component: SurrogatePage },
  { id: 'pages__TodoPage', source: 'src/pages/TodoPage.vue', component: TodoPage },
  { id: 'pages__WorkbenchPage', source: 'src/pages/WorkbenchPage.vue', component: WorkbenchPage },
  {
    id: 'drawers__ApproveDrawer',
    source: 'src/drawers/ApproveDrawer.vue',
    component: ApproveDrawer,
    props: { visible: true, taskId: 't1', width: '660px' },
  },
  {
    id: 'drawers__InstanceDetailDrawer',
    source: 'src/drawers/InstanceDetailDrawer.vue',
    component: InstanceDetailDrawer,
    props: { visible: true, instanceId: 'i1', width: '860px' },
  },
  {
    id: 'drawers__StartDrawer',
    source: 'src/drawers/StartDrawer.vue',
    component: StartDrawer,
    props: {
      visible: true,
      title: '发起申请',
      width: '760px',
      define: { id: 'd1', processDefineId: 'd1', jsonObject: GOLDEN_GRAPH },
    },
  },
  {
    id: 'layout__JfLayout',
    source: 'src/layout/JfLayout.vue',
    component: JfLayout,
    props: {
      title: '流程中心',
      defaultKey: 'todo',
      menus: [
        { key: 'todo', title: '我的待办', icon: 'todo' },
        { key: 'apply', title: '发起申请', icon: 'apply', component: MENU_PAGE },
        { key: 'ext', title: '外部页', icon: 'home', url: 'https://example.com/x' },
      ],
    },
  },
  { id: 'ui__JfApprovalRecord', source: 'src/ui/JfApprovalRecord.vue', component: JfApprovalRecord, props: { records: GOLDEN_RECORDS } },
  {
    id: 'ui__JfApprovalRow',
    source: 'src/ui/JfApprovalRow.vue',
    component: JfApprovalRow,
    props: {
      title: '张三的请假申请',
      summary: '家中有事，需请假三天',
      status: '部门审批',
      statusType: 'info',
      avatar: '张三',
      meta: ['请假申请', '张三', '研发部'],
      time: '2 天前',
      timeTitle: '2026-12-09 09:30:00',
      unread: true,
      unreadTitle: '未读',
    },
    slots: {
      actions: () => h('button', { class: 'jf-btn jf-btn--primary jf-btn--sm' }, '办理'),
    },
  },
  { id: 'ui__JfAvatar', source: 'src/ui/JfAvatar.vue', component: JfAvatar, props: { name: '张三', size: 40 } },
  { id: 'ui__JfBadge', source: 'src/ui/JfBadge.vue', component: JfBadge, props: { text: '进行中', type: 'doing' } },
  {
    id: 'ui__JfDrawer',
    source: 'src/ui/JfDrawer.vue',
    component: JfDrawer,
    props: { visible: true, title: '办理抽屉', width: '620px', fill: true },
    slots: {
      default: () => h('p', { 'data-testid': 'jf-golden-drawer-body' }, '抽屉内文'),
      'header-extra': () => h('span', '附加'),
    },
  },
  {
    id: 'ui__JfFlowViewer',
    source: 'src/ui/JfFlowViewer.vue',
    component: JfFlowViewer,
    props: { graphData: GOLDEN_GRAPH, highLight: GOLDEN_HIGHLIGHT, height: '420px' },
  },
  { id: 'ui__JfIcon', source: 'src/ui/JfIcon.vue', component: JfIcon, props: { name: 'todo', size: 20 } },
  {
    id: 'ui__JfInitiateExtras',
    source: 'src/ui/JfInitiateExtras.vue',
    component: JfInitiateExtras,
    props: {
      graph: GOLDEN_GRAPH,
      taskId: 't1',
      addSignAllowed: true,
      addSignChecked: true,
      addSignOperators: ['u2'],
      ccActors: ['u3'],
      nextOperators: [],
      applyReason: '请尽快处理',
      attachment: '/upload/voucher.png',
    },
  },
  {
    id: 'ui__JfSchemaForm',
    source: 'src/ui/JfSchemaForm.vue',
    component: JfSchemaForm,
    props: {
      modelValue: { reason: '家中有事', days: 3 },
      schema: (GOLDEN_GRAPH as unknown as { __schema__: unknown }).__schema__,
      fieldLabels: { reason: '事由', days: '天数', kind: '假别', attach: '附件' },
      permissions: {},
      fieldPrefix: 'f_',
    },
  },
  {
    id: 'ui__JfTabs',
    source: 'src/ui/JfTabs.vue',
    component: JfTabs,
    props: { modelValue: 'todo', tabs: [{ key: 'todo', label: '待办' }, { key: 'done', label: '已办' }] },
  },
  {
    id: 'ui__JfUserPicker',
    source: 'src/ui/JfUserPicker.vue',
    component: JfUserPicker,
    props: { modelValue: ['u2', 'u3'], scene: 'cc', placeholder: '搜索姓名/工号' },
  },
]

/**
 * 让 onMounted 的多级 await 链跑完（页面普遍是「先列表、再逐行补详情」的串接），
 * 并显式越过 JfFlowViewer.vue:60 的 `setTimeout(ready, 100)`。
 *
 * 这一步不能省：只靠 N 个 0ms 宏任务的话，金样会随机器快慢在「加载态」与「设计器已挂载」
 * 之间漂——封的就不再是同一棵树。220ms 既稳过 100ms ready，又够不到 300ms 选人防抖、
 * 260ms 抽屉关闭、3s toast 自隐这些只有交互才会走到的定时器。
 */
export async function flushRenders(times = 24): Promise<void> {
  await new Promise((r) => setTimeout(r, 220))
  for (let i = 0; i < times; i++) await new Promise((r) => setTimeout(r, 0))
}

/**
 * 钉住金样的“现在”（Q-11）：只 fake Date，保留真 setTimeout / requestAnimationFrame——
 * JfDrawer 的 rAF 开场动画、JfFlowViewer 的 100ms ready、JfUserPicker 的 300ms 防抖都靠真定时器，
 * 全量 fake 会把它们一律冻在初始态，金样录到的就不是宿主实际看到的 DOM 了。
 * 钉表用不带 Z 的本地串 ⇒ getFullYear/Month/Date 在任何 TZ 下都读回 2026-12-11。
 */
export function pinGoldenClock(): void {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(GOLDEN_NOW_ISO))
}

export function unpinGoldenClock(): void {
  vi.useRealTimers()
}

/** 金样封版口径：sha256 摘要 + 源树指纹都用这一份实现，录制脚本与 zero-diff 断言不可能各算一套 */
export function sha256(buf: string | Buffer): string {
  return createHash('sha256').update(buf).digest('hex')
}

/**
 * 22 件 .vue 的内容指纹（相对路径 + 各自 sha256 拼起来再摘要）。
 * 金样的真正锚点是**源树**而不是 commit：provider.ts / api.ts 一类的类型面改动不该退金样，
 * 但任何 .vue 挪了哪怕一个字符，这个指纹必然变——封版即与源树焊死。
 * 排除 __tests__（门禁自身）与 i18n（后续批次的文案资源目录，本就该随译文变）。
 *
 * 换行归一是必须的，不是宽容：本仓 core.autocrlf=true 且无 .gitattributes（实测），
 * `git checkout -- <file>` 会把 LF 文件就地换成 CRLF——git status 干净，裸字节 sha256 却变了。
 * 实测反证：改一处文案再 checkout 还原，22 枚 html 全部逐字节回到金样，唯独这道指纹报了假红。
 * 故摘要先按 git 的口径归一成 LF，让这道闸只对**内容**敏感，不对本机 checkout 姿势敏感。
 */
export function goldenVueTree(srcRootRaw: string): { vueCount: number; digest: string; files: string[] } {
  const srcRoot = srcRootRaw.replace(/[/]+$/, '')
  const walk = (dir: string): string[] =>
    readdirSync(dir)
      .flatMap((n) => {
        const full = `${dir}/${n}`
        if (statSync(full).isDirectory()) return n === '__tests__' || n === 'i18n' ? [] : walk(full)
        return n.endsWith('.vue') ? [full] : []
      })
      .sort()
  const files = walk(srcRoot).map((f) => f.slice(srcRoot.length + 1).split('\\').join('/'))
  const body = files
    .map((rel) => `${rel}\n${sha256(readFileSync(`${srcRoot}/${rel}`, 'utf8').replace(/\r\n/g, '\n'))}\n`)
    .join('')
  return { vueCount: files.length, digest: sha256(body), files }
}

/**
 * 按真实宿主姿势挂一件组件并返回 wrapper.html() 原样串。
 * teleport 走 VTU 内置桩就地渲染——否则 JfDrawer 及其三个抽屉的产物全落在 document.body，
 * wrapper.html() 只剩注释占位符，金样等于没录。
 */
export async function renderGoldenHtml(t: GoldenTarget): Promise<string> {
  pinGoldenClock()
  const ctx = createJeeflowUi(makeGoldenConfig())
  const w = mount(t.component as Parameters<typeof mount>[0], {
    props: t.props as never,
    slots: t.slots as never,
    global: {
      provide: { [JeeflowUiKey as unknown as string]: ctx } as never,
      stubs: { teleport: true },
    },
  })
  await flushRenders()
  const html = w.html()
  w.unmount()
  return html
}
