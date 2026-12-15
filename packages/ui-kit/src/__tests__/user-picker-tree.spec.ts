/**
 * JfUserPicker 树模式证据腿：宿主注入 listDepts 才启用，未注入回落平铺联想；
 * 引擎候选场景（taskId + scene=candidate）强制平铺，避免部门树筛对引擎参数无效。
 */
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import UserPickerRaw from '../ui/JfUserPicker.vue'
import { JeeflowUiProvider } from '../provider'
import { makeConfig, recordingFetch } from './harness'
import type { JeeflowDeptRow, JeeflowHostAdapters, JeeflowPageUsersQuery, JeeflowUserRow } from '../adapters'

const UserPicker = UserPickerRaw as unknown as Parameters<typeof h>[0]

async function flush(times = 10) {
  for (let i = 0; i < times; i++) await new Promise((r) => setTimeout(r, 0))
}

const USERS: JeeflowUserRow[] = [
  { userId: 'u1', realName: '张三', deptId: 'd12', deptName: '后端组' },
  { userId: 'u2', realName: '孙倩', deptId: 'd11', deptName: '前端组' },
]
const DEPTS: JeeflowDeptRow[] = [
  { id: 'd1', name: '研发部', children: [{ id: 'd11', name: '前端组' }, { id: 'd12', name: '后端组' }] },
]

/** 模拟宿主：选中部门时含其子部门（生产宿主同样口径） */
function deptScope(ids: string[]): Set<string> {
  const out = new Set(ids)
  if (ids.includes('d1')) { out.add('d11'); out.add('d12') }
  return out
}

function treeAdapters(log: { dept: number; pages: JeeflowPageUsersQuery[] }): JeeflowHostAdapters {
  return {
    listDepts: async () => { log.dept += 1; return DEPTS },
    pageUsers: async (q) => {
      log.pages.push(q)
      const ids = q.deptIds ?? []
      const scope = ids.length
        ? USERS.filter((u) => deptScope(ids).has(String(u.deptId)))
        : USERS
      return { rows: scope, recordCount: scope.length, pageNum: 1, pageSize: 10 }
    },
  }
}

function mountPicker(config: ReturnType<typeof makeConfig>, props: Record<string, unknown>, attrs = '') {
  const Host = defineComponent({
    setup: () => () => h(UserPicker, props),
  })
  return mount(JeeflowUiProvider, {
    props: { config },
    slots: { default: () => h(Host) },
    attachTo: document.body,
  })
}

function q<T extends Element = HTMLElement>(sel: string): T {
  const el = document.body.querySelector(sel)
  if (!el) throw new Error(`找不到节点 ${sel}`)
  return el as T
}

// JfDrawer 走 Teleport 挂 body：用例之间必须清场，否则上一轮的抽屉节点会被 querySelector 先命中
afterEach(() => {
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

describe('JfUserPicker 树模式', () => {
  it('注入 listDepts 后：触发器打开抽屉，按部门筛选走 pageUsers(deptIds)，确认回写 modelValue', async () => {
    const log = { dept: 0, pages: [] as JeeflowPageUsersQuery[] }
    const w = mountPicker(
      makeConfig({ adapters: treeAdapters(log) }),
      { modelValue: [] },
    )
    await flush()

    // 树模式：触发器在，平铺输入框不在
    expect(document.body.querySelector('[data-testid="jf-userpicker-trigger"]')).not.toBeNull()
    expect(document.body.querySelector('[data-testid="jf-userpicker-input"]')).toBeNull()

    q('[data-testid="jf-userpicker-trigger"]').click()
    await flush()
    expect(log.dept).toBe(1)
    expect(log.pages[0]).toMatchObject({ deptIds: [], pageNum: 1, pageSize: 10 })
    expect(document.body.querySelectorAll('.jup-table tbody tr').length).toBe(2)

    // 点部门树节点 → 带 deptIds 重新取数
    const deptNode = [...document.body.querySelectorAll('.jup-dept')].find((el) => el.textContent?.includes('研发部'))
    expect(deptNode).toBeTruthy()
    ;(deptNode as HTMLElement).click()
    await flush()
    expect(log.pages.at(-1)).toMatchObject({ deptIds: ['d1'], pageNum: 1 })

    // 勾一行再确认 → emit update:modelValue / change
    const row = document.body.querySelector('.jup-table tbody tr') as HTMLElement
    expect(row).toBeTruthy()
    row.click()
    q('[data-testid="jf-userpicker-confirm"]').click()
    await flush()

    const picker = w.findComponent(UserPickerRaw as never) as unknown as VueWrapper<any>
    expect(picker.emitted('update:modelValue')?.at(-1)).toEqual([['u1']])
    expect(picker.emitted('change')?.at(-1)).toEqual([['u1']])
    // 确认后抽屉关闭（JfDrawer 的关闭动画是 260ms 定时器，需等它落地再断言）
    await new Promise((r) => setTimeout(r, 320))
    expect(document.body.querySelector('.jup-table')).toBeNull()
    w.unmount()
  })

  it('无 listDepts：回落平铺联想，不走树抽屉', async () => {
    let listUsersCalls = 0
    const w = mountPicker(
      makeConfig({
        adapters: {
          listUsers: async () => { listUsersCalls += 1; return USERS },
        },
      }),
      { modelValue: [] },
    )
    await flush()
    expect(document.body.querySelector('[data-testid="jf-userpicker-trigger"]')).toBeNull()
    const input = q<HTMLInputElement>('[data-testid="jf-userpicker-input"]')
    input.dispatchEvent(new Event('focus'))
    await flush()
    expect(listUsersCalls).toBeGreaterThan(0)
    expect(document.body.querySelector('.jup-pop .jup-item')).not.toBeNull()
    w.unmount()
  })

  it('引擎候选场景（taskId + candidate）即便注入 listDepts 也强制平铺', async () => {
    const log = { dept: 0, pages: [] as JeeflowPageUsersQuery[] }
    const w = mountPicker(
      makeConfig({
        adapters: treeAdapters(log),
        fetchImpl: (async () => ({ json: async () => ({ code: 0, msg: 'ok', data: { rows: [], recordCount: 0 } }) }) as unknown as Response) as typeof fetch,
      }),
      { modelValue: [], taskId: 't1', scene: 'candidate' },
    )
    await flush()
    expect(document.body.querySelector('[data-testid="jf-userpicker-input"]')).not.toBeNull()
    expect(document.body.querySelector('[data-testid="jf-userpicker-trigger"]')).toBeNull()
    expect(log.dept).toBe(0)
    w.unmount()
  })

  it('办理时 scene=nextOperator + taskId 走 candidatePage：发 keywords、真分页可翻页', async () => {
    const calls: Parameters<typeof recordingFetch>[0] = []
    const rows = Array.from({ length: 10 }, (_, i) => ({
      id: `u${i + 1}`, userId: `u${i + 1}`, realName: `用户${i + 1}`,
    }))
    const w = mountPicker(
      makeConfig({
        adapters: treeAdapters({ dept: 0, pages: [] }),
        fetchImpl: recordingFetch(calls, { pageNum: 1, pageSize: 10, recordCount: 13, totalPage: 2, rows }),
      }),
      { modelValue: [], taskId: 't1', scene: 'nextOperator' },
    )
    await flush()
    expect(document.body.querySelector('[data-testid="jf-userpicker-trigger"]')).toBeNull()
    const input = q<HTMLInputElement>('[data-testid="jf-userpicker-input"]')
    input.dispatchEvent(new Event('focus'))
    await flush()
    expect(calls[0].url).toContain('/wf/processTask/candidatePage')
    expect(calls[0].body).toMatchObject({ processTaskId: 't1', pageNum: 1, pageSize: 10 })
    expect(calls[0].body).not.toHaveProperty('m_LIKE_realName')

    input.value = '张'
    input.dispatchEvent(new Event('input'))
    await new Promise((r) => setTimeout(r, 350))
    await flush()
    expect(calls.at(-1)!.body).toMatchObject({ keywords: '张', pageNum: 1, pageSize: 10 })
    expect(calls.at(-1)!.body).not.toHaveProperty('m_LIKE_realName')

    q('[data-testid="jf-userpicker-flat-next"]').click()
    await flush()
    expect(calls.at(-1)!.body).toMatchObject({ keywords: '张', pageNum: 2, pageSize: 10 })
    w.unmount()
  })

  it('加签/后加签 scene=addSign 即便带 taskId 也走宿主全量搜索，不打 candidatePage', async () => {
    const calls: Parameters<typeof recordingFetch>[0] = []
    const scenes: string[] = []
    const w = mountPicker(
      makeConfig({
        adapters: {
          listUsers: async (_kw, ctx) => { scenes.push(ctx.scene); return USERS },
        },
        fetchImpl: recordingFetch(calls),
      }),
      { modelValue: [], taskId: 't1', scene: 'addSign' },
    )
    await flush()
    const input = q<HTMLInputElement>('[data-testid="jf-userpicker-input"]')
    input.dispatchEvent(new Event('focus'))
    await flush()
    expect(calls).toHaveLength(0)
    expect(scenes).toEqual(['addSign'])
    w.unmount()
  })

  it('未提供 pageUsers：回落 listUsers(deptIds) 并客户端分页', async () => {
    const seen: Array<string[]> = []
    const w = mountPicker(
      makeConfig({
        adapters: {
          listDepts: async () => DEPTS,
          listUsers: async (_kw, ctx) => { seen.push(ctx?.deptIds ?? []); return USERS },
        },
      }),
      { modelValue: [] },
    )
    await flush()
    q('[data-testid="jf-userpicker-trigger"]').click()
    await flush()
    const deptNode = [...document.body.querySelectorAll('.jup-dept')].find((el) => el.textContent?.includes('研发部')) as HTMLElement
    deptNode.click()
    await flush()
    expect(seen.at(-1)).toEqual(['d1'])
    expect(document.body.querySelectorAll('.jup-table tbody tr').length).toBe(2)
    w.unmount()
  })
})
