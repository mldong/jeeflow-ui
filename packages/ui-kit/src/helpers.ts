/**
 * 展示辅助（@mldong/jeeflow-ui）：状态标签/时间格式化（规范 06 §2.9 枚举）
 */

import type { ReapplyTarget } from './types'
import { resolveJeeflowMessage } from './i18n'
import type { JeeflowI18nParams } from './i18n'

/** 宿主译文函数（传 ctx.t）；不传时走内建 zh-CN 表，未注入 i18n 的宿主渲染不变 */
export type JfTranslate = (key: string, params?: JeeflowI18nParams) => string
const builtinT: JfTranslate = (key, params) => resolveJeeflowMessage(key, params, undefined)

/** 实例状态 → 展示标签 */
/** 「节点:userId」处理人文本 → 姓名，并按节点合并同名项（同节点多人只出现一次节点名） */
export function formatAssigneeRows(
  rows: Array<{ value?: string; label?: string }>,
  names: Record<string, string>,
  sep: string,
): string {
  const grouped = new Map<string, string[]>()
  for (const row of rows) {
    const raw = row.label || row.value
    if (!raw) continue
    const name = row.value ? names[row.value] : ''
    let text = raw
    if (name) {
      const at = raw.lastIndexOf(':')
      if (at >= 0 && raw.slice(at + 1) === row.value) text = `${raw.slice(0, at + 1)}${name}`
      else if (raw === row.value) text = name
    }
    const at = text.lastIndexOf(':')
    const node = at >= 0 ? text.slice(0, at) : ''
    const person = at >= 0 ? text.slice(at + 1) : text
    const people = grouped.get(node) ?? []
    if (!people.includes(person)) people.push(person)
    grouped.set(node, people)
  }
  return [...grouped.entries()]
    .map(([node, people]) => node ? `${node}:${people.join(sep)}` : people.join(sep))
    .filter(Boolean)
    .join(sep)
}

export function stateLabel(s: number | string | null | undefined, tr: JfTranslate = builtinT): string {
  const v = String(s)
  if (v === '10' || v === 'DOING') return tr('jf.state.instance.doing')
  if (v === '20' || v === 'DONE' || v === 'FINISHED') return tr('jf.state.instance.done')
  if (v === '30' || v === 'WITHDRAW') return tr('jf.state.instance.withdraw')
  if (v === '40' || v === 'INTERRUPT') return tr('jf.state.instance.terminate')
  if (v === '45' || v === 'REJECT') return tr('jf.state.instance.reject')
  if (v === '50' || v === 'PENDING') return tr('jf.state.instance.pending')
  if (v === '99' || v === 'ABANDON') return tr('jf.state.instance.abandon')
  return s != null ? String(s) : '-'
}

/** 实例状态 → JfBadge type */
export function stateBadgeType(s: number | string | null | undefined): 'doing' | 'done' | 'reject' | 'info' {
  const v = String(s)
  if (v === '10' || v === 'DOING') return 'doing'
  if (v === '20' || v === 'DONE' || v === 'FINISHED') return 'done'
  if (v === '45' || v === 'REJECT' || v === '99') return 'reject'
  return 'info'
}

/** 任务状态 → 展示标签 */
export function taskStateLabel(s: number | string | null | undefined, tr: JfTranslate = builtinT): string {
  const v = String(s)
  if (v === '10' || v === 'DOING') return tr('jf.state.task.todo')
  if (v === '20' || v === 'FINISHED') return tr('jf.state.task.done')
  if (v === '99' || v === 'ABANDON') return tr('jf.state.task.abandon')
  if (v === '30' || v === 'WITHDRAW') return tr('jf.state.task.withdraw')
  if (v === '40' || v === 'INTERRUPT') return tr('jf.state.task.terminate')
  return s != null ? String(s) : '-'
}

/** 任务状态 → JfBadge type */
export function taskStateBadgeType(s: number | string | null | undefined): 'doing' | 'done' | 'reject' | 'info' {
  const v = String(s)
  if (v === '10' || v === 'DOING') return 'doing'
  if (v === '20' || v === 'FINISHED') return 'done'
  if (v === '99' || v === 'ABANDON') return 'reject'
  return 'info'
}

/** 时间格式化：yyyy-MM-dd HH:mm:ss 或宽松（非法时间原样返回） */
export function fmtTime(t: string | null | undefined, short = false): string {
  if (!t) return ''
  const d = new Date(t)
  if (isNaN(d.getTime())) return t
  if (short) {
    return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
  }
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

/**
 * 列表相对时间（OA 列表口径：刚刚 / N 分钟前 / N 小时前 / N 天前）。
 * 7 天以上回落到日期（yyyy-MM-dd），避免"第 38 天前"这种没人读的文案；非法时间原样返回。
 */
export function relTime(t: string | null | undefined, tr: JfTranslate = builtinT): string {
  if (!t) return ''
  const d = new Date(t)
  if (isNaN(d.getTime())) return t
  const diff = Date.now() - d.getTime()
  if (diff < 0) return fmtTime(t, true)
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return tr('jf.time.justNow')
  if (minutes < 60) return tr('jf.time.minutesAgo', { n: minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return tr('jf.time.hoursAgo', { n: hours })
  const days = Math.floor(hours / 24)
  if (days < 7) return tr('jf.time.daysAgo', { n: days })
  return fmtTime(t, false).slice(0, 10)
}

/** 是否任务节点（snaker:task / task） */
function isTaskType(type: unknown): boolean {
  return type === 'snaker:task' || type === 'task'
}

/** 流程 JSON 图中 start 的下一个任务节点（对齐 vben5 getFirstTaskNode） */
export function firstTaskNode(graph: any): any | null {
  const nodes: any[] = graph?.nodes || []
  const edges: any[] = graph?.edges || []
  const start = nodes.find((n) => n?.type === 'snaker:start' || n?.type === 'start')
  if (start) {
    const edge = edges.find((e) => e.sourceNodeId === start.id)
    if (edge) {
      const target = nodes.find((n) => n.id === edge.targetNodeId && isTaskType(n?.type))
      if (target) return target
    }
  }
  return nodes.find((n) => isTaskType(n?.type)) || null
}

/** 按 taskName / 节点 id 定位任务节点 */
export function findTaskNode(graph: any, taskName?: string | null): any | null {
  if (!taskName) return null
  const nodes: any[] = graph?.nodes || []
  return nodes.find((n) =>
    isTaskType(n?.type) && (n.id === taskName || n.properties?.name === taskName || n.text?.value === taskName),
  ) || null
}

/** 流程 JSON 图中首个任务节点的 formKey（发起表单定位） */
export function firstTaskFormKey(graph: any): string {
  const n = firstTaskNode(graph)
  if (n?.properties?.form) return n.properties.form
  for (const node of graph?.nodes || []) {
    if (isTaskType(node?.type) && node?.properties?.form) return node.properties.form
  }
  const url = graph?.instanceUrl
  if (typeof url === 'string' && url && !url.includes('/')) return url
  return ''
}

/** 流程 JSON 图中任务节点列表（发起页 groupByType 需要） */
export function taskNodes(graph: any): Array<{ id: string; displayName: string; form?: string }> {
  const out: Array<{ id: string; displayName: string; form?: string }> = []
  for (const n of graph?.nodes || []) {
    if (isTaskType(n?.type)) {
      out.push({ id: n.id, displayName: n.text?.value || n.id, form: n.properties?.form })
    }
  }
  return out
}

/** 字段权限：1 只读 / 2 可编 / 3 隐藏 */
export const FieldPerm = { READ_ONLY: 1, EDIT: 2, HIDDEN: 3 } as const
export type FieldPermValue = (typeof FieldPerm)[keyof typeof FieldPerm]

function truthyFlag(v: unknown): boolean {
  return v === 1 || v === true || v === '1'
}

/** 解析 __schema__：优先 vben5 columns，兼容旧 fields */
export interface SchemaColumn {
  fieldName: string
  remark: string
  component: string
  ext?: {
    span?: number
    required?: number | boolean | string
    placeholder?: string
    options?: Array<{ label: string; value: string | number }>
    [key: string]: unknown
  }
}

export interface ParsedSchema {
  layout?: string
  columns: SchemaColumn[]
}

export function parseSchema(graph: any): ParsedSchema | null {
  const raw = graph?.__schema__
  if (!raw || typeof raw !== 'object') return null
  const layout = raw.ext?.layout
  if (Array.isArray(raw.columns) && raw.columns.length) {
    return {
      layout,
      columns: raw.columns.map((c: any) => ({
        fieldName: String(c.fieldName || c.fieldCamelName || '').replace(/^f_/, ''),
        remark: c.remark || c.label || c.fieldName || '',
        component: c.component || 'Input',
        ext: c.ext || {},
      })).filter((c: SchemaColumn) => c.fieldName),
    }
  }
  if (Array.isArray(raw.fields) && raw.fields.length) {
    return {
      layout,
      columns: raw.fields.map((f: any) => ({
        fieldName: String(f.key || f.fieldName || '').replace(/^f_/, ''),
        remark: f.label || f.remark || f.key || '',
        component: f.component || 'Input',
        ext: f.ext || {},
      })).filter((c: SchemaColumn) => c.fieldName),
    }
  }
  return null
}

/** 从 schema 提取 fieldLabels（兼容旧 SchemaForm fieldLabels 用法） */
export function schemaFieldLabels(graph: any, prefix = 'f_'): Record<string, string> {
  const parsed = parseSchema(graph)
  if (!parsed) return {}
  const labels: Record<string, string> = {}
  for (const c of parsed.columns) {
    labels[`${prefix}${c.fieldName}`] = c.remark || c.fieldName
    labels[c.fieldName] = c.remark || c.fieldName
  }
  return labels
}

/**
 * 解析节点字段权限。enableFieldPerm 未开则一律可编。
 * 键优先 PERMISSION_f_{name}，再 PERMISSION_{name}（集成规范双格式）。
 */
export function resolveFieldPerm(graph: any, taskNode: any, fieldName: string): FieldPermValue {
  if (!truthyFlag(graph?.enableFieldPerm)) return FieldPerm.EDIT
  const field = taskNode?.properties?.field || taskNode?.ext || {}
  const bare = String(fieldName).replace(/^f_/, '').replace(/^tf_/, '')
  for (const k of [`PERMISSION_f_${bare}`, `PERMISSION_${bare}`, `PERMISSION_tf_${bare}`]) {
    const v = Number(field[k])
    if (v === 1 || v === 2 || v === 3) return v as FieldPermValue
  }
  return FieldPerm.EDIT
}

/** 列 → fieldName 权限表（同时写入裸名与 f_ 前缀，方便 SchemaForm 查找） */
export function buildPermissionMap(graph: any, taskNode: any, columns?: SchemaColumn[]): Record<string, FieldPermValue> {
  const map: Record<string, FieldPermValue> = {}
  const cols = columns ?? parseSchema(graph)?.columns ?? []
  for (const c of cols) {
    const perm = resolveFieldPerm(graph, taskNode, c.fieldName)
    map[c.fieldName] = perm
    map[`f_${c.fieldName}`] = perm
  }
  return map
}

export type ActionBtnKey =
  | 'AGREE'
  | 'REJECT'
  | 'ROLLBACK'
  | 'ROLLBACK_TO_OPERATOR'
  | 'JUMP'
  | 'COUNTERSIGN_DISAGREE'
  | 'ADD_CANDIDATE'
  | 'SURROGATE'

export function isCountersign(performType: unknown): boolean {
  return performType === 1 || performType === '1' || performType === 'COUNTERSIGN' || performType === 'ALL'
}

/** 有 actionBtns 用配置；否则按会签/普通给默认集 */
export function resolveActionBtns(taskNode: any, performType?: unknown): ActionBtnKey[] {
  const configured = taskNode?.properties?.actionBtns
  if (Array.isArray(configured) && configured.length) {
    return configured.filter((k: unknown) => typeof k === 'string') as ActionBtnKey[]
  }
  if (isCountersign(performType ?? taskNode?.properties?.performType)) {
    return ['AGREE', 'COUNTERSIGN_DISAGREE', 'ADD_CANDIDATE']
  }
  return ['AGREE', 'REJECT', 'ROLLBACK', 'ROLLBACK_TO_OPERATOR', 'JUMP']
}

/** submitType → 展示标签（键在内建表；未知档回落原始数字） */
export function submitTypeLabel(n: number | string | null | undefined, tr: JfTranslate = builtinT): string {
  const key = `jf.submitType.${String(n)}`
  const label = tr(key)
  return label !== key ? label : (n != null ? String(n) : '-')
}

/** jsonObject 上的发起附加项开关 */
export function initiateExtraFlags(graph: any): {
  selectUser: boolean
  cc: boolean
  reason: boolean
  attachment: boolean
  any: boolean
} {
  const selectUser = truthyFlag(graph?.selectUserOnInitiate)
  const cc = truthyFlag(graph?.enableCcActors)
  const reason = truthyFlag(graph?.enableApplyReason)
  const attachment = truthyFlag(graph?.enableAttachment)
  return { selectUser, cc, reason, attachment, any: selectUser || cc || reason || attachment }
}

/** 变量对象里的 f_* / tf_* 切片 */
function onlyPrefixed(vars: Record<string, any> | null | undefined, prefix: string): Record<string, any> {
  const out: Record<string, any> = {}
  for (const [k, v] of Object.entries(vars || {})) {
    if (k.startsWith(prefix)) out[k] = v
  }
  return out
}

function objOrEmpty(v: unknown): Record<string, any> {
  return v && typeof v === 'object' ? (v as Record<string, any>) : {}
}

/** 实例级表单源：processInstance/detail 的 formData（引擎已切好的 f_* 集） */
export function pickInstanceFormData(source: any): Record<string, any> {
  return objOrEmpty(source?.formData)
}

/** 任务级表单源：任务行与 processTask/detail 的 taskFormData（tf_* 集） */
export function pickTaskFormData(source: any): Record<string, any> {
  return objOrEmpty(source?.taskFormData)
}

/** 任务变量对象：服务端把 variable JSON 解析成的 ext（任务级为空时引擎回退实例级） */
export function pickExt(source: any): Record<string, any> {
  return objOrEmpty(source?.ext)
}

/** 实例变量对象：任务行上的 instanceExt */
export function pickInstanceExt(source: any): Record<string, any> {
  return objOrEmpty(source?.instanceExt)
}

/**
 * 节点是否开了「后加签（可重复）」：直接读流程定义 JSON 里该任务节点的 `properties.allowAddSign`
 * （规范 02 §4.3；办理抽屉本就载着 graph，无需后端再投影一枚布尔）。
 * 节点定位不到 ⇒ 一律按"没开"处理，界面与改动前逐字一致。
 */
export function nodeAllowsAddSign(graph: any, taskName?: string | null): boolean {
  const allow = findTaskNode(graph, taskName)?.properties?.allowAddSign
  return allow === true || allow === 1 || allow === '1' || allow === 'true'
}

/**
 * 后加签账本（规范 06 §2.7 `tf_addSignHistory`）：任务变量上的追加式 List<Map>，
 * 每项 `{round, fromActor, toActors, time, operator}`。取数位与 `submitType` 同族——
 * 审批记录行的变量出口是 `ext`，不是任务表单切片 `taskFormData`。
 * 形态宽松解析（字符串 JSON、缺键、toActors 为逗号串都收），解析失败返回空数组＝不渲染。
 */
export function addSignHistoryOf(source: any): Array<Record<string, any>> {
  const raw = pickExt(source).tf_addSignHistory ?? source?.tf_addSignHistory
  let list: unknown = raw
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (!Array.isArray(list)) return []
  return list.filter((item: any) => item && typeof item === 'object')
}

/** 账本一行的展示文案：`第 N 轮加签给 X、Y`（键与插值在内建表） */
export function addSignHistoryLabel(entry: Record<string, any>, tr: JfTranslate = builtinT): string {
  const sep = tr('jf.list.sep')
  const toActors = Array.isArray(entry.toActors)
    ? entry.toActors.join(sep)
    : String(entry.toActors ?? '').split(',').filter(Boolean).join(sep)
  const round = entry.round != null
    ? tr('jf.history.addSign.round', { round: entry.round })
    : tr('jf.history.addSign.any')
  return tr('jf.history.addSign.line', { round, actors: toActors || '-' })
}

/**
 * 动态协办账本（规范 06 §2.7 `tf_aidantHistory`，issues/253）：落**主办行**变量的追加式 List<Map>，
 * 每项 `{round, fromActor, toActors, reason, time, operator}`。形状与取数位照 `tf_addSignHistory` 那族
 * （审批记录行的变量出口是 `ext`，不是任务表单切片 `taskFormData`）；宽松解析同族，失败返回空数组＝不渲染。
 * 协办不是审批意见 ⇒ 不占 `tf_approvalComment`，只在附加信息行出证。
 */
export function aidantHistoryOf(source: any): Array<Record<string, any>> {
  const raw = pickExt(source).tf_aidantHistory ?? source?.tf_aidantHistory
  let list: unknown = raw
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (!Array.isArray(list)) return []
  return list.filter((item: any) => item && typeof item === 'object')
}

/** 协办账本一行的展示文案：`第 N 轮协办给 X、Y`（与 addSignHistoryLabel 同族写死）；
 *  清场那条（`abandoned:true`）动作相反，同形渲染会读成"主办协办了两次"（与 vben aidantLine 同判据），
 *  但被作废的仍是那一轮那几个人 ⇒ `toActors` 照旧带出来，谁被清场要看得见。
 *  `toActors` 引擎按审计真相存用户 ID，姓名由宿主传 `nameOf` 在展示层折，不传则原样出 ID。 */
export function aidantHistoryLabel(
  entry: Record<string, any>,
  nameOf?: (id: string) => string,
  tr: JfTranslate = builtinT,
): string {
  const abandoned = entry.abandoned === true || String(entry.abandoned) === 'true'
  const round = entry.round != null
    ? tr('jf.history.aidant.round', { round: entry.round })
    : tr('jf.history.aidant.any')
  const raw = Array.isArray(entry.toActors)
    ? entry.toActors
    : String(entry.toActors ?? '').split(',').filter(Boolean)
  const actors = raw.map((id: any) => (nameOf ? nameOf(String(id)) : String(id))).join(tr('jf.list.sep'))
  return abandoned
    ? tr('jf.history.aidant.lineAbandoned', { round, actors: actors || '-' })
    : tr('jf.history.aidant.line', { round, actors: actors || '-' })
}

/**
 * 转办留痕展示层 enrichment（issues/115/253 配套展示缺陷）：引擎按审计真相存 actor ID，
 * 末跳可读文案 tf_approvalComment 里嵌的是雪花 ID；姓名只在展示层解析（宿主 getUsersByIds），
 * 解析不到原样保留 ID，不吞信息。雪花形如 19 位数字，日期/时间/轮次等短数字串不会命中。
 */
const ACTOR_ID_TOKEN = /\d{15,20}/g

/** 收集文案里的雪花 ID token（去重），供宿主 adapters.getUsersByIds 批量解析 */
export function actorIdTokens(text: string): string[] {
  return Array.from(new Set(text.match(ACTOR_ID_TOKEN) ?? []))
}

/** 展示层把文案里的雪花 ID token 折成姓名；nameOf 解析不到时返回原 token（不吞信息） */
export function resolveActorIdTokens(text: string, nameOf: (id: string) => string): string {
  return text.replace(ACTOR_ID_TOKEN, (t) => nameOf(t))
}

/** 流程图节点的显示名（找不到节点时回落节点编码） */
export function nodeDisplayName(graph: any, node: string): string {
  if (!node) return ''
  const found = (graph?.nodes || []).find((n: any) =>
    n?.id === node || n?.properties?.name === node)
  const text = found?.text?.value || found?.properties?.displayName || found?.properties?.name
  return String(text || node)
}

/** 投影形态归一：字符串＝节点编码；对象取 node/sourceNode 等编码 + displayName 等显示名 */
function reapplyTargetFromProjection(raw: any, graph: any): ReapplyTarget | null {
  if (typeof raw === 'string') {
    const node = raw.trim()
    return node ? { node, displayName: nodeDisplayName(graph, node) } : null
  }
  if (!raw || typeof raw !== 'object') return null
  const node = String(raw.node ?? raw.sourceNode ?? raw.source_node ?? raw.nodeName
    ?? raw.node_name ?? raw.name ?? raw.code ?? '').trim()
  if (!node) return null
  const display = String(raw.displayName ?? raw.display_name ?? raw.nodeDisplayName
    ?? raw.label ?? raw.title ?? '').trim()
  const sid = raw.sourceTaskId ?? raw.source_task_id ?? raw.taskId
  return {
    node,
    displayName: display || nodeDisplayName(graph, node),
    sourceTaskId: sid != null && sid !== '' ? String(sid) : undefined,
  }
}

/**
 * 「退回修改、重提直返」的返回目标。任务行/任务详情都适用：
 *  1. 只读投影 `reapplyTarget`（任务行或 ext 上，字段形态宽松）；
 *  2. 引擎控制键 `ext._reapplyContext`（mode=RETURN_TO_SOURCE，键 `sourceNode`/`sourceTaskId`）。
 * 两条都不命中 ⇒ null（＝普通重新提交，沿用申请节点出边）。
 */
export function pickReapplyTarget(source: any, graph?: any): ReapplyTarget | null {
  if (!source) return null
  const ext = pickExt(source)
  for (const cand of [source.reapplyTarget, ext.reapplyTarget]) {
    const t = reapplyTargetFromProjection(cand, graph)
    if (t) return t
  }
  const ctx = ext._reapplyContext ?? source._reapplyContext
  if (!ctx || typeof ctx !== 'object') return null
  const mode = String(ctx.mode ?? '').trim()
  if (mode && mode !== 'RETURN_TO_SOURCE') return null
  return reapplyTargetFromProjection(
    { sourceNode: ctx.sourceNode ?? ctx.source_node, sourceTaskId: ctx.sourceTaskId ?? ctx.source_task_id },
    graph,
  )
}

/**
 * 直返重提不得携带"下一节点处理人"覆写：服务端本就忽略，契约要求不发。
 * 一并清掉 `tf_isAssignNextNodeOperator`（勾选标记）与实例表单里的 `f_nextNodeOperator`。
 */
export function stripNextOperatorKeys(form: Record<string, unknown>): Record<string, unknown> {
  for (const k of Object.keys(form)) {
    if (/nextnodeoperator$/i.test(k)) delete form[k]
  }
  return form
}

/**
 * 从实例/任务响应里抽 f_* 业务表单数据。取数顺序对齐 vben5-wf 消费口径：
 * formData（实例 detail 的 f_* 切片）→ instanceExt（任务行上的实例变量）。
 *
 * 刻意不读 variable / instanceVariable 原串，也不读 variables 全集：前者八栈出口类型不统一
 * （java/rust/moon/csharp 出 JSON 串，go/python/node/php 出对象），后者在 moon 栈键名被 camel 化；
 * 服务端已统一解析为 ext，前端再解析等于把类型漂移引进来。issues/124 §7 已裁定门面出口只留
 * ext/instanceExt，variables 将随引擎侧收口一并下线。
 */
export function extractBizFormData(source: any): Record<string, any> {
  if (!source) return {}
  for (const cand of [pickInstanceFormData(source), pickInstanceExt(source)]) {
    const picked = onlyPrefixed(cand, 'f_')
    if (Object.keys(picked).length) return picked
  }
  return {}
}

/** 从任务响应抽审批人填过的 tf_*（办理表单回显源） */
export function extractTaskFormData(source: any): Record<string, any> {
  if (!source) return {}
  for (const cand of [pickTaskFormData(source), pickExt(source)]) {
    const picked = onlyPrefixed(cand, 'tf_')
    if (Object.keys(picked).length) return picked
  }
  return {}
}

/** 列表行取变量：任务行是 instanceExt→ext，实例行是 ext（detail 场景不走本函数，见 issues/124 §7） */
function rowVarSources(row: any): Record<string, any>[] {
  return [pickInstanceExt(row), pickExt(row)]
}

/**
 * 列表行流程标题（vben5-wf 口径：列读 ext.autoGenTitle / ext.f_title，
 * 任务行上的实例变量叫 instanceExt）。取不到再回落流程定义显示名。
 */
/** 自动生成标题常带 `-2026-12-09 11:14:18` 尾巴；列表展示剥掉时间戳，悬停原值不再重复给出 */
export function stripTimeSuffix(s: string): string {
  const out = s.replace(/\s*[-—–]?\s*\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\s*$/, '').trim()
  return out || s
}

export function rowTitle(row: any): string {
  for (const src of rowVarSources(row)) {
    const t = src.autoGenTitle || src.f_title
    if (t) return stripTimeSuffix(String(t))
  }
  return String(row?.displayName || row?.processDefineDisplayName || '-')
}

/** 列表行摘要（vben5-wf 口径：f_applyReason → f_title → f_remark；只有回落 autoGenTitle 时给 '-'，避免与标题列重复） */
export function rowSummary(row: any): string {
  for (const src of rowVarSources(row)) {
    const s = src.f_applyReason || src.f_title || src.f_remark
    if (s) return String(s)
  }
  return '-'
}

/** 列表行发起人姓名（instanceExt.u_realName / ext.u_realName），取不到回落工号 */
export function rowInitiator(row: any): string {
  for (const src of rowVarSources(row)) {
    if (src.u_realName) return String(src.u_realName)
  }
  return String(row?.operator || '-')
}

/** 列表行发起人部门（instanceExt.u_deptName / ext.u_deptName） */
export function rowDept(row: any): string {
  for (const src of rowVarSources(row)) {
    if (src.u_deptName) return String(src.u_deptName)
  }
  return '-'
}

/** 列表行发起人岗位（instanceExt.u_postName / ext.u_postName） */
export function rowPost(row: any): string {
  for (const src of rowVarSources(row)) {
    if (src.u_postName) return String(src.u_postName)
  }
  return '-'
}

/** 列表行发起时间：任务行带 instanceCreateTime，缺省回落该行 createTime */
export function rowInstanceTime(row: any): string | null {
  return row?.instanceCreateTime || row?.createTime || null
}

export type FormSource = 'registered' | 'schema' | 'data' | 'unregistered' | 'none'

/**
 * 表单区渲染来源判定——避免"没数据就整段静默消失"：
 * registered 命中宿主注册组件 / schema 流程带 __schema__ / data 仅有 f_* 数据（内置表单按数据键回退）/
 * unregistered 有 formKey 但宿主没注册（必须给可读提示）/ none 流程压根没配表单。
 */
export function resolveFormSource(opts: {
  formKey?: string | null
  registered?: unknown
  schema?: unknown
  dataCount?: number
}): FormSource {
  if (opts.registered) return 'registered'
  if (opts.schema) return 'schema'
  if ((opts.dataCount ?? 0) > 0) return 'data'
  if (isBuiltinSchemaFormKey(opts.formKey || '')) return 'schema'
  return opts.formKey ? 'unregistered' : 'none'
}

/** SchemaWfForm / SchemaTfForm 是 vben5 元数据表单占位名，走内置 SchemaForm */
export function isBuiltinSchemaFormKey(formKey: string | null | undefined): boolean {
  return formKey === 'SchemaWfForm' || formKey === 'SchemaTfForm'
}
