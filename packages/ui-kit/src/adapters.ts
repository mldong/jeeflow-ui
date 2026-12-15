/**
 * 宿主适配器（@mldong/jeeflow-ui）
 *
 * 流程中心不绑宿主 REST（无 /sys/user/select）。选人 / 字典 / 上传
 * 一律由宿主注入函数；缺哪个 adapter，对应控件降级或隐藏。
 * 角色（listRoles）目前是**已声明未接线**：本包无调用点，注入与否都不影响渲染——
 * 设计器侧角色指派归后续轮，别把它当可用能力。
 *
 * 选人优先级（JfUserPicker）：
 *  1. scene=candidate/nextOperator 且有 taskId → 门面 processTask/candidatePage（平铺，不走部门树）
 *  2. 注入了 adapters.listDepts → 树模式抽屉：左部门树 + 右用户表；
 *     用户数据优先 adapters.pageUsers（带 deptIds/keyword/分页），否则回落 listUsers
 *  3. adapters.listUsers(keyword, ctx) 平铺联想
 *  4. 提示注入 listUsers
 *
 * 流程 JSON 里的 selectUserApi 只作为 ctx.apiHint 传给宿主，ui-kit 不直接 fetch。
 */

/** 与 JeeflowUiProvider / createJeeflowUi 共用，避免 SchemaForm ↔ provider 循环依赖 */
export const JeeflowUiKey = Symbol('jeeflow-ui')

/** 选人场景：办理候选走引擎；其余走宿主 listUsers */
export type JeeflowUserPickerScene =
  | 'candidate'
  | 'nextOperator'
  | 'addSign'
  | 'cc'
  | 'surrogate'
  | 'assignee'

export interface JeeflowUserRow {
  userId: string
  realName: string
  deptName?: string
  postName?: string
  [key: string]: unknown
}

export interface JeeflowRoleRow {
  roleId: string
  roleName: string
  [key: string]: unknown
}

export interface JeeflowDictItem {
  value: string
  label: string
  [key: string]: unknown
}

export interface JeeflowListUsersContext {
  scene: JeeflowUserPickerScene
  taskId?: string | null
  /** 流程 JSON selectUserApi，仅 hint */
  apiHint?: string
  /** 树模式选中的部门（含子部门由宿主决定）；平铺模式不传 */
  deptIds?: string[]
}

/** 部门树节点（宿主按自己的组织接口映射成这个形状即可） */
export interface JeeflowDeptRow {
  id: string
  name: string
  parentId?: string | null
  children?: JeeflowDeptRow[]
  [key: string]: unknown
}

/** 树模式用户查询（宿主 pageUsers 按此收参） */
export interface JeeflowPageUsersQuery {
  keyword?: string
  /** 选中的部门；空数组/不传表示全部部门 */
  deptIds?: string[]
  pageNum?: number
  pageSize?: number
  scene?: JeeflowUserPickerScene
  taskId?: string | null
  apiHint?: string
}

export interface JeeflowUserPage {
  rows: JeeflowUserRow[]
  recordCount: number
  pageNum?: number
  pageSize?: number
  totalPage?: number
}

/** 宿主数据模型元数据（流程未内嵌 __schema__ 时，按流程名回查字段标签/组件/字典） */
export interface JeeflowSchemaColumn {
  fieldName: string
  remark?: string
  component?: string
  ext?: Record<string, any>
  [key: string]: unknown
}

export interface JeeflowSchema {
  layout?: string
  columns: JeeflowSchemaColumn[]
}

export interface JeeflowHostAdapters {
  /** 无任务候选池时的选人（抄送/转办/委托/指定下一处理人/设计器指派） */
  listUsers?: (keyword: string, ctx: JeeflowListUsersContext) => Promise<JeeflowUserRow[]>
  /** 部门树；注入后 JfUserPicker 自动切到「部门树 + 用户表」抽屉（引擎候选场景仍走平铺） */
  listDepts?: () => Promise<JeeflowDeptRow[]>
  /** 树模式的用户分页；不传则回落 listUsers（宿主需自行处理 ctx.deptIds，分页由组件前端切） */
  pageUsers?: (query: JeeflowPageUsersQuery) => Promise<JeeflowUserPage>
  /** 已选 id → 姓名（chips 回显；不传则显示 userId） */
  getUsersByIds?: (ids: string[]) => Promise<JeeflowUserRow[]>
  /** 设计器按角色指派——**已声明未接线**（本包零调用点）；传与不传当前都无差异，勿依赖 */
  listRoles?: (keyword: string) => Promise<JeeflowRoleRow[]>
  /** SchemaForm ApiDict / 设计器字典；不传则 ApiDict 退化为空下拉 */
  getDict?: (code: string) => Promise<JeeflowDictItem[]>
  /** 按流程/表名取字段元数据；流程 JSON 没有 __schema__ 时用它补标签、组件与字典 */
  getSchema?: (tableName: string) => Promise<JeeflowSchema | null>
  /** 附件上传，返回可持久化 url/path；不传则只存文件名 */
  upload?: (file: File) => Promise<string>
}

/** 合并 adapters 与已废弃的顶层 listUsers（宿主仍可只传顶层 listUsers，不报硬错） */
export function resolveAdapters(config: {
  adapters?: JeeflowHostAdapters
  listUsers?: (keyword: string) => Promise<JeeflowUserRow[]>
}): JeeflowHostAdapters {
  const a = config.adapters || {}
  const legacy = config.listUsers
  return {
    ...a,
    // 显式 adapters.listUsers 优先；顶层 listUsers 只作回退（签名单参，ctx 不传）
    listUsers: a.listUsers
      || (legacy ? (kw, _ctx) => legacy(kw) : undefined),
  }
}
