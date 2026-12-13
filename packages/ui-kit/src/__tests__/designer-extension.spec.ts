/**
 * 设计器二开管道：provider 的 designer.props 必须原样落到 mldong-flow-designer 上，
 * designer.onInit 必须拿到设计器 API（宿主自定义属性面板/字段渲染的入口）。
 */
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import FlowDesigner from 'mldong-flow-designer-dingtalk'
import DesignPageRaw from '../pages/ProcessDesignPage.vue'
import { JeeflowUiProvider } from '../provider'
import { makeConfig } from './harness'

const DesignPage = DesignPageRaw as unknown as Parameters<typeof h>[0]

async function flush(times = 20) {
  for (let i = 0; i < times; i++) await new Promise((r) => setTimeout(r, 0))
}

const stubFetch = (async (input: RequestInfo | URL) => {
  const url = String(input)
  const data = url.endsWith('/processDesign/page')
    ? {
        rows: [{ id: 'd1', name: 'flow-a', displayName: '流程A', type: 'approval', isDeployed: 0 }],
        recordCount: 1, pageNum: 1, totalPage: 1,
      }
    : url.endsWith('/processDesign/detail')
      ? { id: 'd1', jsonObject: { name: 'flow-a', displayName: '流程A', type: 'approval', nodes: [], edges: [] } }
      : null
  return { json: async () => ({ code: 0, msg: 'ok', data }) } as unknown as Response
}) as typeof fetch

describe('流程设计器二开扩展', () => {
  it('designer.props 透传到设计器；onInit 拿到设计器 API', async () => {
    const processForm = {
      formItems: [
        { name: 'name', label: '编码', component: 'Input' },
        { name: 'assignmentHandler', label: '参与人处理类', component: 'Select', componentProps: { options: [{ label: '默认', value: 'default' }] } },
      ],
    }
    const onInit = vi.fn()
    const Host = defineComponent({
      setup: () => () => h(DesignPage, { hostDesignerPanels: true }),
    })
    const w = mount(JeeflowUiProvider, {
      props: {
        config: makeConfig({
          fetchImpl: stubFetch,
          designer: { props: { processForm, dagreOptions: { rankdir: 'LR' } }, onInit },
        }),
      },
      slots: { default: () => h(Host) },
      attachTo: document.body,
    })
    await flush()

    const designBtn = document.querySelector('[data-testid="jf-design-row-design-d1"]') as HTMLElement
    expect(designBtn).toBeTruthy()
    designBtn.click()
    await flush(30)

    const designer = w.findComponent(FlowDesigner as never) as unknown as VueWrapper<any>
    expect(designer.exists(), '设计态没有挂上 FlowDesigner').toBe(true)
    expect(designer.props('mode')).toBe('dingtalk')
    expect(designer.props('dndPanel')).toEqual([
      { type: 'snaker:task', nodeClick: expect.any(Function) },
    ])
    expect(typeof designer.props('blankContextmenu')).toBe('function')
    expect(designer.props('processForm')).toEqual(processForm)
    expect(designer.props('dagreOptions')).toEqual({ rankdir: 'LR' })
    expect(onInit).toHaveBeenCalled()
    w.unmount()
  })

  it('未声明 hostDesignerPanels 时沿用设计器内置属性面板', async () => {
    const Host = defineComponent({
      setup: () => () => h(DesignPage),
    })
    const w = mount(JeeflowUiProvider, {
      props: {
        config: makeConfig({ fetchImpl: stubFetch }),
      },
      slots: { default: () => h(Host) },
      attachTo: document.body,
    })
    await flush()

    const designBtn = document.querySelector('[data-testid="jf-design-row-design-d1"]') as HTMLElement
    designBtn.click()
    await flush(30)

    const designer = w.findComponent(FlowDesigner as never) as unknown as VueWrapper<any>
    expect(designer.exists(), '设计态没有挂上 FlowDesigner').toBe(true)
    expect(designer.props('dndPanel')).toBeUndefined()
    expect(designer.props('blankContextmenu')).toBeUndefined()
    w.unmount()
  })
})
