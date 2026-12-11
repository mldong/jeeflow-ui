/**
 * 内建译文表容器（回落链第 4/5 环）。
 *
 * 本轮刻意留空：键只能和它的第一个消费者一起进表，现在塞键就是死代码
 * （T3/T4/T5 迁文案时逐分片 register）。本目录在棘轮与金样指纹的排除面内
 * （i18n-ratchet.spec.ts:40、render-fixtures.ts:592），译文资源只许住在这里。
 */

export interface JeeflowBuiltinTables {
  [locale: string]: { [key: string]: string }
}

const builtin: JeeflowBuiltinTables = {}

/** 登记/合并某语言的内建文案（同名键后写覆盖）。浅合并到 locale 级，不做深拷贝 */
export function registerJeeflowBuiltinMessages(locale: string, messages: Record<string, string>): void {
  const table = builtin[locale]
  if (table) Object.assign(table, messages)
  else builtin[locale] = { ...messages }
}

export function getJeeflowBuiltinMessages(locale: string): Record<string, string> | undefined {
  return builtin[locale]
}
