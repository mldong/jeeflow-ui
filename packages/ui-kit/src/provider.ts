/**
 * JeeflowUiProvider（@mldong/jeeflow-ui）
 *
 * Vue 宿主的统一注入入口——与后端门面的 3 个注入点前后端对称：
 *
 * ```
 * <JeeflowUiProvider :config="{
 *   baseUrl: '/api',
 *   getToken: () => store.token,
 *   getOperator: () => store.userId,
 *   hasPermission: (codes) => ...,
 *   permissionMode: 'open',
 *   adapters: { listUsers, getDict, upload },
 * }">
 *   <App />
 * </JeeflowUiProvider>
 * ```
 *
 * 提供：api（48 方法 / 47 action，口径见 api.ts 头注）/ can / adapters / registerForm / t（i18n 通道，见 src/i18n）。
 * config 与 api 都是只读的稳定壳引用：换配置请整体替换 :config 对象或调 update()，两侧写入当场抛 TypeError。
 * 要在请求层注入（测试替身 / header / body），走 JeeflowApiConfig 的 fetchImpl / onRequest，不要 patch 门面。
 * 未使用 Vue 的宿主可直接用 createJeeflowApi（api.ts）。
 */

import { defineComponent, inject, provide, shallowRef, watch } from 'vue'
import type { Component, PropType } from 'vue'
import { createJeeflowApi, resolvePermission } from './api'
import type { JeeflowApiConfig, JeeflowApi, JeeflowCan, JeeflowPermissionMode } from './api'
import { JeeflowUiKey, resolveAdapters } from './adapters'
import type { JeeflowHostAdapters } from './adapters'
import { createFormRegistry } from './form-registry'
import type { FormRegistry } from './form-registry'
import type { FieldPermValue, JfTranslate, SchemaColumn } from './helpers'
import { resolveJeeflowMessage } from './i18n'
import type { JeeflowI18nConfig, JeeflowI18nParams, JeeflowT, JeeflowTranslateFn } from './i18n'

export { JeeflowUiKey }
export type { JeeflowI18nConfig, JeeflowI18nParams, JeeflowT, JeeflowTranslateFn }

/**
 * 未注入 hasPermission 时 can() 的缺省策略——定义在 api.ts（门面配置即可声明），此处转出
 * 以保持 1.0.x 已有的 `import { JeeflowPermissionMode } from '@mldong/jeeflow-ui'` 路径不断。
 */
export type { JeeflowPermissionMode }

/** Provider / createJeeflowUi 收的配置＝门面配置（含 permissionMode）；保留独立名字供宿主标注 */
/**
 * 流程设计器二开扩展（透传给 mldong-flow-designer-dingtalk）。
 *
 * 宿主不 fork 设计器即可换掉属性面板/字段渲染：
 *  - `props.dndPanel`：节点面板；每一项可带 `form`（FDFormType，用 `FDFormItemType.render/slot`
 *    渲染宿主自己的下拉/选择器）或 `nodeClick`（打开宿主完整属性抽屉，参考 mldong-vben5-wf 的 TaskDrawer）。
 *  - `props.processForm` / `props.edgeForm`：流程级/连线级字段集，`formItems` 支持 render、slot、
 *    componentProps、show/omit/validate/cast 等钩子；**传入即替换设计器内置字段集**，只想加字段的宿主
 *    需把内置字段一并带上（内置 schema 见 flow-designer 源码 `plugins/schema.ts`）。
 *  - `props.control` / `initControl` / `initDndPanel` / `locale` / `messages` / `dagreOptions` 原样透传。
 */
export interface JeeflowDesignerExtension {
  props?: Record<string, any>
  /** @on-init：拿设计器 API（与实例 ref.getDesignerApi() 同一对象），宿主的自定义面板据此读写节点/边 */
  onInit?: (api: any) => void
  /** @on-render：设计器每次渲染完成（自定义面板可在此回填当前选中节点） */
  onRender?: () => void
}

/**
 * 内置 SchemaForm 的替换上下文。
 *
 * ui-kit 只负责给出流程里的原始字段定义、字段权限、字段前缀和场景；
 * 具体控件、布局、字典/上传取数全部由宿主渲染器决定。
 */
export interface JeeflowSchemaFormContext {
  /** start=发起 / approve=办理抽屉（含退回重提）/ detail=详情抽屉 */
  scene: 'start' | 'approve' | 'detail'
  /** 流程内嵌 __schema__，或 adapters.getSchema 按表名补回的元数据；无则为 null */
  schema: { layout?: string; columns: SchemaColumn[] } | null
  fieldLabels: Record<string, string>
  /** 1=只读 / 2=可编辑 / 3=隐藏（同时带裸字段名与 f_ 前缀键） */
  permissions: Record<string, FieldPermValue>
  readonly: boolean
  /** 只读明细模式：宿主可切成 descriptions/纯文本，而不是一排禁用输入框 */
  view: boolean
  /** f_（申请级）或 tf_（任务级） */
  fieldPrefix: string
  /** 流程名/任务表名，供宿主按表名二次取 schema；可能为空 */
  tableName?: string
  modelValue: Record<string, any>
  /** 抽屉自己的“表单为空”文案，宿主可选用 */
  emptyHint?: string
}

/**
 * 宿主 SchemaForm 渲染器。
 *
 * 组件契约与内置 SchemaForm 相同：`v-model`（modelValue / update:modelValue）、
 * `validate()`（可返回 string|null 或 Promise<string|null>）。
 * `mapProps` 返回的 props 将整体替换默认透传（modelValue 仍由 v-model 注入）。
 */
export interface JeeflowSchemaFormRenderer {
  component: Component
  mapProps?: (ctx: JeeflowSchemaFormContext) => Record<string, any>
}

export interface JeeflowUiProviderConfig extends JeeflowApiConfig {
  /** 译文注入面（见 src/i18n）：不给＝全链未命中、t 返回键本身，渲染面与 1.1.0 逐字节同 */
  i18n?: JeeflowI18nConfig
  /** 流程设计器二开：自定义属性面板 / 自定义字段渲染 / 设计器事件钩子（见 JeeflowDesignerExtension） */
  designer?: JeeflowDesignerExtension
  /**
   * SchemaForm 渲染器二开：不传＝内置 JfSchemaForm；传入后发起/办理/详情的
   * schema 驱动表单改走宿主表单体系（如 vben5 的 useVbenForm）。
   */
  schemaForm?: JeeflowSchemaFormRenderer
}

export interface JeeflowUiContext {
  /** 只读门面壳引用：注入走 config 的 fetchImpl / onRequest，写 api 成员当场抛 TypeError（见 createStableApi） */
  readonly api: JeeflowApi
  can: JeeflowCan
  registerForm: FormRegistry['register']
  getForm: FormRegistry['get']
  /** 当前生效的配置（身份稳定壳，解构后仍跟随 update）。只读：换配置走 update() / 换 :config 对象 */
  readonly config: JeeflowUiProviderConfig
  /** 已解析（含顶层 listUsers 回退） */
  adapters: JeeflowHostAdapters
  /**
   * 译文解析（i18n 通道，回落链见 src/i18n/resolve.ts）。函数标识稳定：update() 前后同一引用，
   * locale/译文变更走内部 shallowRef ⇒ 模板里 t('x') 的渲染 effect 追踪到它，换语言就地更新、
   * 组件实例不重挂载（C5）。切换译文须换 config 对象（update / 换 :config），就地改 i18n 字段不触发。
   */
  t: JeeflowT
  /**
   * 只切语言：替换内部 i18n 配置的 locale 浅拷贝，api/adapters 身份不变（不重建门面、
   * 不清注册表）。下一次 update(config) 以 config.i18n 为准。
   */
  setLocale: (locale: string) => void
  /** 换配置就地刷新门面（注册表内容保留）；Provider 在 :config 被换成另一对象时调用 */
  update: (config: JeeflowUiProviderConfig) => void
}

/** markRaw() 的豁免标记（@vue/shared 的 def：configurable:true / enumerable:false）——两枚壳都放行并转发 */
function isRawMark(p: string | symbol, desc: Pick<PropertyDescriptor, 'configurable'>): boolean {
  return p === '__v_skip' && desc.configurable === true
}

/**
 * config 身份稳定壳：转发到"当前那份"配置。
 * 与 createStableApi 同理——组件 setup 里 `const { config } = useJeeflowUi()` 抓到的是引用，
 * update 后只换内部指向不会让已挂载组件手里的旧引用更新（ApproveDrawer 的转办就靠它取
 * getOperator）。get 的 receiver 显式传当前配置对象，只对**取值器**有意义：它保证宿主配置里的
 * `get baseUrl(){}` 以宿主对象为 this 求值。经壳调用配置里的**方法**时 this 是壳（Proxy 拿不到
 * 调用点那个 base reference 之外的东西），简写方法只是靠字段转发侥幸可用，类实例配置里的私有
 * 字段（#tok）当场抛 `Cannot read private member`——不支持类实例配置，Proxy 语义修不了这一点。
 * 描述符一律只报成可配置：给带 get 的描述符再补一枚 writable 是非法描述符，会让宿主配置一有取值器
 * 就把 Object.keys / spread / JSON.stringify / getOwnPropertyDescriptor 全部炸穿——报 writable
 * 保护不了 spread，它是唯一会打断 spread 的那一笔。
 * 写入、删除、属性定义由 set / deleteProperty / defineProperty 当场抛 TypeError——
 * 少一枚 defineProperty 陷阱，`Object.defineProperty(ctx.config, k, {configurable:false})` 就会
 * 静默落进空壳 target，之后 ownKeys / `in` 撞代理不变量，整个壳长期报废（且不随 update 自愈）。
 * preventExtensions 同样硬拒：冻结一旦落在 target 上，代理不变量要求 ownKeys 恰等于 target 快照，
 * 换配置后必然炸；要冻住配置，冻结宿主自己那份对象。
 * defineProperty 唯一放行的是 Vue markRaw() 写的 "__v_skip"（configurable:true）：那是非破坏性的
 * 响应式豁免标记，硬拒会让宿主连 markRaw(ctx.config) 都做不到；放行的是转发到内层配置，
 * 不碰壳的 target，故枚举不变量不受影响。
 */
function createStableConfig(getConfig: () => JeeflowUiProviderConfig): JeeflowUiProviderConfig {
  const target = {} as JeeflowUiProviderConfig
  const reject = (op: string, p: string | symbol) => {
    throw new TypeError(`ctx.config 只读：${op} "${String(p)}" 无效，换配置请整体替换 :config 或调 update()`)
  }
  return new Proxy(target, {
    get: (_t, p) => Reflect.get(getConfig(), p, getConfig()),
    has: (_t, p) => p in getConfig(),
    ownKeys: () => Reflect.ownKeys(getConfig()),
    getOwnPropertyDescriptor: (_t, p) => {
      const d = Reflect.getOwnPropertyDescriptor(getConfig(), p)
      if (d) d.configurable = true
      return d
    },
    set: (_t, p) => reject('赋值', p),
    deleteProperty: (_t, p) => reject('删除', p),
    defineProperty: (_t, p, desc) => {
      if (isRawMark(p, desc)) return Reflect.defineProperty(getConfig(), p, desc)
      return reject('定义', p)
    },
    preventExtensions: () => reject('冻结', 'ctx.config'),
  })
}

/**
 * api 身份稳定壳：转发到"当前那份"门面实例。
 * 本包所有组件都在 setup 里 `const { api } = useJeeflowUi()`——重建 config 时若换掉
 * api 对象，已挂载组件会永远握着旧 config 绑定的那个，门面重建等于白做。
 * 读侧（get / has / ownKeys / getOwnPropertyDescriptor）全量转发，receiver 显式传门面本身；
 * 写侧（set / deleteProperty / defineProperty）与 config 壳同口径**当场硬拒**：转发写会造出一条
 * 静默丢数据的路——`api.processTask = 桩` 一路看着生效，直到 update() 重建门面才无声蒸发，
 * 比拒绝更难查。本包认可的注入缝是 JeeflowApiConfig 的 fetchImpl / onRequest（api.ts 里就按
 * 测试注入缝文档化），不是 monkey-patch 门面对象。
 * 描述符一律报成可配置（且只报这一项，理由见 createStableConfig 的非法描述符坑）：壳的 target 是
 * 空壳，报非可配置会撞 proxy 不变量让 ownKeys 当场抛穿。
 * 非可配置的 defineProperty 直接硬拒（且不落半边状态）——镜像进 target 就把不变量焊死在 target 上，
 * update 换门面后那个幽灵键再也摘不掉，整个壳的枚举随之长期报废；宿主想 freeze 门面 patch 请冻结自己那份。
 * preventExtensions / Object.freeze / Object.seal 同样硬拒（V8 按 ownKeys 前先跑 preventExtensions，
 * 所以冻结撞的是这枚陷阱）：转发给内层门面不可能两全——壳的描述符一律报 configurable:true，
 * 门面被冻后这本身就是不变量违规；把壳的 target 冻掉则 ownKeys 必须恰等于 target 快照，换门面即报废。
 * defineProperty 与 config 壳同样放行 markRaw 的 "__v_skip"（见 isRawMark）。
 */
function createStableApi(getApi: () => JeeflowApi): JeeflowApi {
  const reject = (op: string, p: string | symbol) => {
    throw new TypeError(
      `api 只读：${op} "${String(p)}" 无效。注入请走 config 的 fetchImpl / onRequest（见 JeeflowApiConfig），`
      + 'patch 门面对象会在 update() 重建门面后无声丢失，故当场拒绝',
    )
  }
  return new Proxy({} as JeeflowApi, {
    get: (_t, p) => Reflect.get(getApi(), p, getApi()),
    has: (_t, p) => p in getApi(),
    ownKeys: () => Reflect.ownKeys(getApi()),
    getOwnPropertyDescriptor: (_t, p) => {
      const d = Reflect.getOwnPropertyDescriptor(getApi(), p)
      if (d) d.configurable = true
      return d
    },
    set: (_t, p) => reject('赋值', p),
    deleteProperty: (_t, p) => reject('删除', p),
    defineProperty: (_t, p, desc) => {
      if (isRawMark(p, desc)) return Reflect.defineProperty(getApi(), p, desc)
      if (desc.configurable === false) {
        throw new TypeError(`api 稳定壳不接受 configurable:false 的属性定义（"${String(p)}"）：会绑死壳的枚举，请改宿主自己那份对象`)
      }
      return reject('定义', p)
    },
    preventExtensions: () => {
      throw new TypeError('api 稳定壳不接受 preventExtensions / Object.freeze：冻结会把壳的枚举焊死在门面快照上，update() 后即报废；要冻住 patch 请冻结宿主自己那份对象')
    },
  })
}

/**
 * registry 可由外部传入并在多次 update 间复用——这是"换 config 不丢宿主业务表单"的前提。
 * 不传则自建（非组件宿主的既有单例用法不变）。
 */
export function createJeeflowUi(
  config: JeeflowUiProviderConfig,
  registry: FormRegistry = createFormRegistry(),
): JeeflowUiContext {
  let current = config
  // fetchImpl 在 createJeeflowApi 内是建实例时取一次的，故 config 换对象必须重建门面
  let inner = createJeeflowApi(current)
  const api = createStableApi(() => inner.api)
  // config 同 api / adapters 的理由：它也是解构出来的引用，只换指向不换身份
  const stableConfig = createStableConfig(() => current)
  // 同 api 的理由：adapters 也是解构出来的引用，只换内容不换身份
  const adapters: JeeflowHostAdapters = resolveAdapters(current)
  // i18n 走 shallowRef：t 在渲染期读 .value ⇒ 换 config 触发已挂载组件重渲染而不重挂载；
  // shallow 不代理宿主译文表内部（messages 深层被 reactive 包裹会慢且改变对象身份）
  const i18nRef = shallowRef<JeeflowI18nConfig | undefined>(current.i18n)
  const t: JeeflowT = (key, params) => resolveJeeflowMessage(key, params, i18nRef.value)

  // 切语言不复用 update()：update 会重建门面并 delete+assign 清空 adapters（provider.ts:173-180
  // 的既有语义），切文案不该有这种副作用。只换 i18n 的浅拷贝即可让 shallowRef 触发重渲染。
  function setLocale(locale: string) {
    const base = i18nRef.value
    if (base?.locale === locale) return
    i18nRef.value = base ? { ...base, locale } : { locale }
  }

  function update(next: JeeflowUiProviderConfig) {
    if (!next || next === current) return
    current = next
    inner = createJeeflowApi(current)
    const resolved = resolveAdapters(current)
    for (const key of Object.keys(adapters)) delete adapters[key as keyof JeeflowHostAdapters]
    Object.assign(adapters, resolved)
    i18nRef.value = next.i18n
  }

  return {
    api,
    // 与门面层 can 共用 resolvePermission，两条路语义不可能再漂开
    can: (codes: string[]) => resolvePermission(current, codes),
    registerForm: registry.register.bind(registry),
    getForm: registry.get.bind(registry),
    adapters,
    t,
    setLocale,
    update,
    get config() { return stableConfig },
  }
}

export function useJeeflowUi(): JeeflowUiContext {
  const ctx = inject<JeeflowUiContext>(JeeflowUiKey)
  if (!ctx) {
    throw new Error('useJeeflowUi 必须在 <JeeflowUiProvider> 内使用（或先调用 createJeeflowUi）')
  }
  return ctx
}

/**
 * 组件里取译文函数的统一入口：有 Provider 用宿主 ctx.t，没有 Provider 时回落内建 zh-CN 表
 * （纯展示组件可脱离 Provider 单用）。返回值与 ctx.t 同一引用、同样响应式。
 */
export function useJfTranslate(): JfTranslate {
  const ctx = inject<JeeflowUiContext | null>(JeeflowUiKey, null)
  return ctx?.t ?? ((key, params) => resolveJeeflowMessage(key, params, undefined))
}

export const JeeflowUiProvider = defineComponent({
  name: 'JeeflowUiProvider',
  props: {
    config: { type: Object as PropType<JeeflowUiProviderConfig>, required: true },
  },
  setup(props, { slots }) {
    // 注册表随 Provider 实例唯一：换 config 只重建 api/adapters，宿主注册的业务表单不丢
    const ctx = createJeeflowUi(props.config)
    // :config 被整体换成另一对象时同步刷新；原地改字段（如函数式 baseUrl 的返回值）由门面按次求值，无需重建
    watch(() => props.config, (next) => { if (next) ctx.update(next) }, { flush: 'sync' })
    provide(JeeflowUiKey, ctx)
    return () => slots.default?.()
  },
})

export type { JeeflowApiConfig }
