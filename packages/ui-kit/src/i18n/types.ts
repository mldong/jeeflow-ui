/**
 * i18n 配置面（@mldong/jeeflow-ui）——宿主注入译文的唯一入口类型。
 *
 * 解析器住在 context（provider.ts 的 ctx.t），本目录只提供：配置形状、
 * 内建译文表容器、回落链求值。未注入 i18n 的宿主走同一求值路径，
 * 全链未命中即返回键本身——渲染面逐字节不变的根据（见 zero-diff.spec.ts）。
 */

/** 插值参数：值一律 String() 后替换进 `{name}` 占位 */
export interface JeeflowI18nParams {
  [name: string]: string | number | boolean | null | undefined
}

/**
 * 宿主译文提供器。返回 string 即最终文案（**不再做插值**，params 已交给你）；
 * 返回 undefined / 非字符串表示"我不管这个键"，继续走回落链。
 * 整包委托：直接把宿主的 $t 传进来即可（`translate: (k, p) => i18n.global.t(k, p)`）。
 */
export type JeeflowTranslateFn = (key: string, params?: JeeflowI18nParams) => string | undefined

export interface JeeflowI18nConfig {
  /** 当前语言，如 'zh-CN' / 'en-US'；切换须整体替换 i18n 对象（经 update / 换 :config），
   *  就地改本对象的 locale 不会触发已挂载组件重渲染 */
  locale: string
  /** 缺省语言（默认 'zh-CN'，即本包内建文案的语言） */
  fallbackLocale?: string
  /** 宿主译文表：locale → key → 文案；模板里的 `{name}` 占位按 params 插值 */
  messages?: Record<string, Record<string, string>>
  /** 宿主自带解析器（优先级最高，见 JeeflowTranslateFn） */
  translate?: JeeflowTranslateFn
}

/** ctx.t 的签名：回落链 translate → messages[locale] → messages[fallback] → builtin[locale] → builtin[fallback] → key */
export type JeeflowT = (key: string, params?: JeeflowI18nParams) => string

/** 本包内建文案的语言——fallbackLocale 与"宿主未声明 locale"时的缺省 */
export const JEEFLOW_I18N_DEFAULT_LOCALE = 'zh-CN'
