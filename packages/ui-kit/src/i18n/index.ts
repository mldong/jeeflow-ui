/**
 * src/i18n 出口。门面（src/index.ts）只从这里取**类型**，运行符号暂不导出——
 * 发布形态冒烟（scripts/smoke-published.mjs）钉的是现读符号面，新增运行时出口
 * 归 T3 首批键落地时一并拍板，不在铺通道这轮动它。
 */
// 内建 zh-CN 表随模块加载登记：未注入 i18n 的宿主走 t 时靠它拿到与 1.1.0 相同的文案
import './zh-cn'
// Wave1 迁移分片（每个批次只改自己那一份，避免并行冲突）
import './messages/pages-a1'
import './messages/pages-a2'
import './messages/pages-b1'
import './messages/pages-b2'
import './messages/drawers-d1'
import './messages/drawers-d2'
import './messages/ui-core'

export * from './types'
export { registerJeeflowBuiltinMessages, getJeeflowBuiltinMessages } from './builtin'
export type { JeeflowBuiltinTables } from './builtin'
export { resolveJeeflowMessage, interpolate } from './resolve'
