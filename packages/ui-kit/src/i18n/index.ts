/**
 * src/i18n 出口。门面（src/index.ts）只从这里取**类型**，运行符号暂不导出——
 * 发布形态冒烟（scripts/smoke-published.mjs）钉的是现读符号面，新增运行时出口
 * 归 T3 首批键落地时一并拍板，不在铺通道这轮动它。
 */
export * from './types'
export { registerJeeflowBuiltinMessages, getJeeflowBuiltinMessages } from './builtin'
export type { JeeflowBuiltinTables } from './builtin'
export { resolveJeeflowMessage, interpolate } from './resolve'
