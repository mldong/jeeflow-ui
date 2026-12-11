/**
 * showHeader 开关：宿主已有页头（vben5 Page）时组件自带的标题行必须可隐藏，
 * 同时搜索框/工具按钮保留；默认 true 时标题照常渲染。
 */
import { describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { Component } from 'vue'
import { createJeeflowUi, JeeflowUiKey } from '../provider'
import { makeGoldenConfig, unpinGoldenClock } from './fixtures/render-fixtures'
import MyInstancePage from '../pages/MyInstancePage.vue'
import TodoPage from '../pages/TodoPage.vue'
import WorkbenchPage from '../pages/WorkbenchPage.vue'

async function render(comp: Component, props: Record<string, unknown> = {}) {
  const ctx = createJeeflowUi(makeGoldenConfig())
  const w = mount(comp, {
    props,
    global: {
      provide: { [JeeflowUiKey as unknown as string]: ctx } as never,
      stubs: { teleport: true },
    },
  })
  await flushPromises()
  await flushPromises()
  const html = w.html()
  w.unmount()
  unpinGoldenClock()
  return html
}

describe('showHeader 页头开关', () => {
  it('默认渲染标题行', async () => {
    expect(await render(TodoPage)).toContain('我的待办')
  })

  it('TodoPage：showHeader=false 隐藏标题、保留搜索框', async () => {
    const html = await render(TodoPage, { showHeader: false })
    expect(html).not.toContain('我的待办')
    expect(html).toContain('data-testid="jf-todo-search"')
    expect(html).toContain('jf-page-title--bare')
  })

  it('MyInstancePage：showHeader=false 隐藏标题、两个搜索框都在', async () => {
    const html = await render(MyInstancePage, { showHeader: false })
    expect(html).not.toContain('我发起的流程')
    expect(html).toContain('data-testid="jf-mine-search"')
    expect(html).toContain('data-testid="jf-mine-search-code"')
  })

  it('WorkbenchPage：无搜索/工具时整行页头一起隐藏', async () => {
    const html = await render(WorkbenchPage, { showHeader: false })
    expect(html).not.toContain('jf-page-title')
    expect(html).not.toContain('工作台')
  })
})
