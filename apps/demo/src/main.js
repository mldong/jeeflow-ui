import { createApp } from 'vue'
import App from './App.vue'
import { createJeeflowUi, JeeflowUiKey } from '@mldong/jeeflow-ui'
import '@mldong/jeeflow-ui/dist/style.css'
import { EN_US } from './locales/en-US.js'

// ?locale= 优先，其次 localStorage；zh-CN 为内建兜底（T6）
function normalizeLocale(v) {
  if (!v) return ''
  const s = String(v).toLowerCase()
  if (s.startsWith('en')) return 'en-US'
  if (s.startsWith('zh')) return 'zh-CN'
  return ''
}
const initialLocale = normalizeLocale(new URLSearchParams(location.search).get('locale'))
  || normalizeLocale(localStorage.getItem('jeeflow_locale'))
  || 'zh-CN'

// 演示用户（与四后端同一套 8 个具名用户）
export const DEMO_USERS = [
  { userId: 'user1', realName: '张三', deptId: 'd12', deptName: '后端组', postName: '工程师' },
  { userId: 'userA', realName: '孙倩', deptId: 'd11', deptName: '前端组', postName: '工程师' },
  { userId: 'userB', realName: '周明', deptId: 'd12', deptName: '后端组', postName: '工程师' },
  { userId: 'userC', realName: '吴婷', deptId: 'd11', deptName: '前端组', postName: '工程师' },
  { userId: 'leader', realName: '李四', deptId: 'd1', deptName: '研发部', postName: '组长' },
  { userId: 'manager', realName: '王五', deptId: 'd1', deptName: '研发部', postName: '经理' },
  { userId: 'director', realName: '赵六', deptId: 'd1', deptName: '研发部', postName: '总监' },
  { userId: 'boss', realName: '钱七', deptId: 'd1', deptName: '研发部', postName: '总经理' },
]

// 演示部门树（树模式选人：左树右表）
const DEMO_DEPTS = [
  {
    id: 'd1',
    name: '研发部',
    children: [
      { id: 'd11', name: '前端组', parentId: 'd1' },
      { id: 'd12', name: '后端组', parentId: 'd1' },
    ],
  },
  { id: 'd2', name: '产品部', children: [] },
]

function deptWithChildren(id, tree = DEMO_DEPTS, acc = new Set()) {
  acc.add(id)
  const walk = (nodes) => {
    for (const n of nodes) {
      if (n.id === id) {
        const fill = (children) => {
          for (const c of children || []) { acc.add(c.id); fill(c.children) }
        }
        fill(n.children)
      }
      walk(n.children || [])
    }
  }
  walk(tree)
  return acc
}

const DEMO_ROLES = [
  { roleId: 'engineer', roleName: '工程师' },
  { roleId: 'leader', roleName: '组长' },
  { roleId: 'manager', roleName: '经理' },
  { roleId: 'director', roleName: '总监' },
]

const DEMO_DICTS = {
  wf_leave_type: [
    { value: 'annual', label: '年假' },
    { value: 'sick', label: '病假' },
    { value: 'personal', label: '事假' },
  ],
  wf_process_type: [
    { value: 'oa', label: 'OA' },
    { value: 'hr', label: '人事' },
    { value: 'finance', label: '财务' },
  ],
}

function filterByKw(list, keyword, keys) {
  const kw = (keyword || '').trim().toLowerCase()
  if (!kw) return list
  return list.filter((row) => keys.some((k) => String(row[k] || '').toLowerCase().includes(kw)))
}

// 创建流程中心上下文（非组件形式注入：注册表在注入前可用，iframe 壳同款用法）
const jeeflowUi = createJeeflowUi({
  // 懒求值：切换后端只改 localStorage，api 每次请求取最新（SPA 热切换，无需 reload）
  // 开发环境走 vite proxy（相对路径）；生产环境走 nginx proxy
  baseUrl: () => localStorage.getItem('jeeflow_backend') || import.meta.env.VITE_BACKEND_JAVA || '/java-api',
  // 缺省账号取 userA：user1 在八栈演示库的待办恒为 0，访客首屏点「我的待办」会以为引擎坏了。
  getOperator: () => localStorage.getItem('jeeflow_user') || 'userA',
  getToken: () => null,
  hasPermission: () => true, // demo 无权限体系：全放行（宿主接入时按 wf:{action} 权限码判断）
  // 整包译文字典：en-US 由 demo 自带，zh-CN 走包内建表；切语言用 ctx.setLocale（不重挂载）
  i18n: { locale: initialLocale, messages: { 'en-US': EN_US } },
  adapters: {
    listUsers: async (keyword) => filterByKw(DEMO_USERS, keyword, ['userId', 'realName']),
    // 树模式：左部门树 + 右分页用户表（形状对齐宿主 /sys/dept/tree + /sys/user/page）
    // 注入 listDepts 后 JfUserPicker 默认走树抽屉；去掉这两个适配器即回落平铺联想
    listDepts: async () => DEMO_DEPTS,
    pageUsers: async ({ keyword = '', deptIds = [], pageNum = 1, pageSize = 10 } = {}) => {
      const scope = new Set()
      for (const id of deptIds) deptWithChildren(id, DEMO_DEPTS, scope)
      const inScope = deptIds.length ? DEMO_USERS.filter((u) => scope.has(u.deptId)) : DEMO_USERS
      const matched = filterByKw(inScope, keyword, ['userId', 'realName'])
      const start = (pageNum - 1) * pageSize
      return {
        rows: matched.slice(start, start + pageSize),
        recordCount: matched.length,
        pageNum,
        pageSize,
      }
    },
    getUsersByIds: async (ids) => DEMO_USERS.filter((u) => ids.includes(u.userId)),
    listRoles: async (keyword) => filterByKw(DEMO_ROLES, keyword, ['roleId', 'roleName']),
    getDict: async (code) => DEMO_DICTS[code] || [],
    // demo 无真实存储：返回可识别的占位 path（宿主应上传后回真实 url）
    upload: async (file) => `demo://${file.name}`,
  },
})

// 业务表单注册（对齐 vben5-wf 自定义 .vue 方式：目录名即 formKey，组件 name 作别名一并注册）
//   forms/wf-form/*.vue = 申请级（发起 + 详情只读明细），三态通用
//   forms/tf-form/*.vue = 节点级（办理时填写），只应答 approve 场景，避免与"申请信息"重复渲染
const formModules = import.meta.glob('./forms/*/*.vue', { eager: true })
for (const [path, mod] of Object.entries(formModules)) {
  const m = path.match(/\/forms\/(wf-form|tf-form)\/([^/]+)\.vue$/)
  const comp = mod?.default
  if (!m || !comp) continue
  const opts = m[1] === 'tf-form' ? { scenes: ['approve'] } : undefined
  jeeflowUi.registerForm(m[2], comp, opts)
  if (comp.name && comp.name !== m[2]) jeeflowUi.registerForm(comp.name, comp, opts)
}

createApp(App)
  .provide(JeeflowUiKey, jeeflowUi)
  .mount('#app')
