/**
 * 门禁夹具——只服务 src/__tests__，不进 dist（tsconfig.build.json 已排除）。
 */
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { JeeflowUiProvider, useJeeflowUi } from '../provider'
import type { JeeflowUiContext, JeeflowUiProviderConfig } from '../provider'
import type { JeeflowHostAdapters } from '../adapters'
import type { FormRegistry } from '../form-registry'
import type { JeeflowApi, JeeflowCan } from '../api'

export interface Call {
  url: string
  body: Record<string, unknown>
  headers: Record<string, string>
}

/** 假 fetch：记下每次实际打到的 action URL / body / header，绝不发真实网络请求 */
export function recordingFetch(calls: Call[], data: unknown = null): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>,
      headers: (init?.headers ?? {}) as Record<string, string>,
    })
    return { json: async () => ({ code: 0, msg: 'ok', data }) } as unknown as Response
  }) as typeof fetch
}

export function makeConfig(over: Partial<JeeflowUiProviderConfig> = {}): JeeflowUiProviderConfig {
  return { baseUrl: '/base-a', getOperator: () => 'u1', ...over }
}

/** 子组件 setup 里解构出来的引用——本包 17 个组件的真实用法 */
export type ChildRefs = {
  api: JeeflowApi
  can: JeeflowCan
  registerForm: FormRegistry['register']
  getForm: FormRegistry['get']
  adapters: JeeflowHostAdapters
  /** ApproveDrawer.vue:266 的真实用法就是连 config 一起解构，夹具必须能复现这一路 */
  config: JeeflowUiContext['config']
}

export function mountKit(config: JeeflowUiProviderConfig) {
  let injected!: JeeflowUiContext
  let refs!: ChildRefs
  const Probe = defineComponent({
    name: 'Probe',
    setup() {
      injected = useJeeflowUi()
      const { api, can, registerForm, getForm, adapters, config: cfg } = injected
      refs = { api, can, registerForm, getForm, adapters, config: cfg }
      return () => h('div')
    },
  })
  const w = mount(JeeflowUiProvider, {
    props: { config },
    slots: { default: () => h(Probe) },
  })
  return {
    /** 注入的上下文对象本身 */
    ctx: () => injected,
    /** 解构快照：挂载后不会再从 ctx 重读，换 config 必须靠身份稳定才能生效 */
    refs: () => refs,
    setConfig: async (next: JeeflowUiProviderConfig) => { await w.setProps({ config: next }) },
    unmount: () => w.unmount(),
  }
}

export const StubForm = defineComponent({ name: 'DemoForm', render: () => h('i') })
export const StubForm2 = defineComponent({ name: 'DemoForm2', render: () => h('b') })
