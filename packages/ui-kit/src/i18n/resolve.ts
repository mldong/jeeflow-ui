/**
 * 回落链求值（纯函数侧）——ctx.t 的实际实现住这里，provider.ts 只负责喂响应式的
 * "当前那份 i18n 配置"。命中即停：
 *
 *   translate → messages[locale] → messages[fallback] → builtin[locale] → builtin[fallback] → key
 *
 * 命中判据是 typeof === 'string'（空串也是有效译文）。translate 的返回值为最终文案，
 * 不再插值（params 已作为入参交给它）；messages / builtin 命中的模板走 `{name}` 插值，
 * 未提供的占位原样保留——漏传参数应显形为 `{name}` 而不是被吞成空串。
 */
import { getJeeflowBuiltinMessages } from './builtin'
import { JEEFLOW_I18N_DEFAULT_LOCALE } from './types'
import type { JeeflowI18nConfig, JeeflowI18nParams } from './types'

const PLACEHOLDER = /\{\s*([\w.-]+)\s*\}/g

export function interpolate(template: string, params?: JeeflowI18nParams): string {
  if (!params) return template
  return template.replace(PLACEHOLDER, (whole, name: string) => {
    const v = params[name]
    return v === null || v === undefined ? whole : String(v)
  })
}

/** getI18n 每次调用现读（响应式依赖由此建立）；返回 undefined ＝ 宿主未注入 i18n */
export function resolveJeeflowMessage(
  key: string,
  params: JeeflowI18nParams | undefined,
  i18n: JeeflowI18nConfig | undefined,
): string {
  const hit = i18n?.translate?.(key, params)
  if (typeof hit === 'string') return hit

  const locale = i18n?.locale ?? JEEFLOW_I18N_DEFAULT_LOCALE
  const fallback = i18n?.fallbackLocale ?? JEEFLOW_I18N_DEFAULT_LOCALE
  const tables = [
    i18n?.messages?.[locale],
    fallback === locale ? undefined : i18n?.messages?.[fallback],
    getJeeflowBuiltinMessages(locale),
    fallback === locale ? undefined : getJeeflowBuiltinMessages(fallback),
  ]
  for (const table of tables) {
    const tpl = table?.[key]
    if (typeof tpl === 'string') return interpolate(tpl, params)
  }
  return key
}
