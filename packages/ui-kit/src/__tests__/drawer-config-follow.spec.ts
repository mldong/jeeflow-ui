/**
 * BLOCKER 3 的证据腿：挂真实组件 ApproveDrawer（只读它，不改 .vue），钉住换 config 后
 * 转办这一发请求只有一个身份来源——fromActor 与自动注入的 operator 同为新人。
 */
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import ApproveDrawerRaw from '../drawers/ApproveDrawer.vue'
import { JeeflowUiProvider, useJeeflowUi } from '../provider'
import type { JeeflowUiContext, JeeflowUiProviderConfig } from '../provider'
import { makeConfig, recordingFetch } from './harness'
import type { Call } from './harness'

const ApproveDrawer = ApproveDrawerRaw as unknown as Parameters<typeof h>[0]

async function flush(times = 8) {
  for (let i = 0; i < times; i++) await new Promise((r) => setTimeout(r, 0))
}

describe('ApproveDrawer × 换 config（真实组件路径）', () => {
  it('组件内解构的 config 跟随新配置：转办的 fromActor 与注入的 operator 同源', async () => {
    const calls: Call[] = []
    let ctx!: JeeflowUiContext
    // detail 给最小可用载荷；实例侧几路给空集合，避免组件把 null 当渲染源
    const stubFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      calls.push({
        url,
        body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>,
        headers: (init?.headers ?? {}) as Record<string, string>,
      })
      const data = url.endsWith('/processTask/detail')
        ? { id: 't1', processInstanceId: 'i1', taskName: 'n', displayName: 'N', taskState: 10, executable: false }
        : url.endsWith('/approvalRecord') || url.endsWith('/getAssigneeTextData') || url.endsWith('/jumpAbleTaskNameList')
          ? []
          : url.endsWith('/highLight')
            ? { activityNodeIds: [], targetNodeIds: [], sourceRef: [], targetRef: [] }
            : url.endsWith('/bizData') || url.endsWith('/processInstance/detail')
              ? { id: 'i1', processDefineId: 'd1', state: 20, formData: {}, variables: {} }
              : null
      return { json: async () => ({ code: 0, msg: 'ok', data }) } as unknown as Response
    }) as typeof fetch

    const Host = defineComponent({
      setup() {
        ctx = useJeeflowUi()
        return () => h(ApproveDrawer, { visible: true, taskId: 't1' })
      },
    })

    const w = mount(JeeflowUiProvider, {
      props: { config: makeConfig({
        baseUrl: '/api-a', getOperator: () => 'u-A', fetchImpl: stubFetch,
      }) },
      slots: { default: () => h(Host) },
    })
    await flush()
    expect(calls.some((c) => c.url === '/api-a/wf/processTask/detail')).toBe(true)

    // cfgB 故意把 getOperator 写成简写方法（this 依赖宿主对象内部字段）——最难的形状
    const cfgB: JeeflowUiProviderConfig & { current: string } = Object.assign(
      makeConfig({ baseUrl: '/api-b', fetchImpl: stubFetch }),
      { current: 'emp-B', getOperator(this: { current: string }) { return this.current } },
    )
    await w.setProps({ config: cfgB })
    await flush()

    const before = calls.length
    // 走组件自己的 doTransfer（ApproveDrawer.vue:638 的 config.getOperator() 就在那一行）
    const vm = w.findComponent(ApproveDrawerRaw as never) as unknown as {
      vm: { transferTo: string[]; doTransfer: () => Promise<void> }
    }
    // 守卫：脚本若不再把 doTransfer 暴露到实例上（改内部实现 / 加 defineExpose），本证据腿必须红
    if (typeof vm.vm.doTransfer !== 'function') {
      throw new Error('ApproveDrawer 未暴露 doTransfer——真实调用路径的证据腿已失效，需改写本用例')
    }
    vm.vm.transferTo = ['to-1']
    await vm.vm.doTransfer()
    await flush()
    const transfer = calls.slice(before).find((c) => c.url.endsWith('/processTask/transfer'))!
    expect(transfer.url).toBe('/api-b/wf/processTask/transfer')
    expect(transfer.body.fromActor).toBe('emp-B')
    expect(transfer.body.operator).toBe('emp-B')
    w.unmount()
  })
})
