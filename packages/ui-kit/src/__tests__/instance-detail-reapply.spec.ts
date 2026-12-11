/**
 * 详情抽屉的「退回修改」编辑权归属：
 *  - 退回待办属于当前操作人 → 可编辑 + 重新提交入口 + 退回横幅；
 *  - 退回待办属于别人（审批人打开详情）→ 只读纯文本 + 「待发起人修改」提示，不给提交按钮。
 */
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import DetailDrawerRaw from '../drawers/InstanceDetailDrawer.vue'
import { JeeflowUiProvider } from '../provider'
import { makeConfig } from './harness'

const DetailDrawer = DetailDrawerRaw as unknown as Parameters<typeof h>[0]

async function flush(times = 12) {
  for (let i = 0; i < times; i++) await new Promise((r) => setTimeout(r, 0))
}

function stubFetch(operatorOfApplyTask: string): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input)
    const data = url.endsWith('/processInstance/detail')
      ? {
          id: 'i1',
          processDefineId: 'd1',
          state: 10,
          displayName: '请假流程',
          createTime: '2026-12-11 10:00:00',
          variables: { autoGenTitle: '孙倩的请假流程', u_realName: '孙倩' },
          formData: { f_reason: '丧假', f_days: 3, f_leaveType: 'personal' },
          tasks: [],
          activeTaskList: [{
            id: 't1', processInstanceId: 'i1', taskName: 'apply', displayName: '发起申请',
            taskState: 10, operator: operatorOfApplyTask, ext: { isFirstTaskNode: true },
          }],
          jsonObject: { nodes: [], edges: [] },
        }
      : url.endsWith('/approvalRecord') || url.endsWith('/getAssigneeTextData')
        ? []
        : url.endsWith('/highLight')
          ? { activityNodeIds: [], targetNodeIds: [], sourceRef: [], targetRef: [] }
          : null
    return { json: async () => ({ code: 0, msg: 'ok', data }) } as unknown as Response
  }) as typeof fetch
}

function mountDetail(me: string, applyTaskOperator: string) {
  const Host = defineComponent({
    setup: () => () => h(DetailDrawer, { visible: true, instanceId: 'i1' }),
  })
  return mount(JeeflowUiProvider, {
    props: { config: makeConfig({ getOperator: () => me, fetchImpl: stubFetch(applyTaskOperator) }) },
    slots: { default: () => h(Host) },
    attachTo: document.body,
  })
}

afterEach(() => {
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

describe('实例详情：退回修改的编辑权归属', () => {
  it('退回待办是自己的：横幅提示可修改，表单可编辑，有重新提交入口', async () => {
    const w = mountDetail('userA', 'userA')
    await flush()
    const banner = document.querySelector('[data-testid="jf-detail-reapply-banner"]') as HTMLElement
    expect(banner).toBeTruthy()
    expect(banner.textContent).toContain('退回修改')
    expect(document.querySelector('[data-testid="jf-detail-reapply-panel"]')).not.toBeNull()
    expect(document.querySelectorAll('[data-testid^="jf-detail-btn-resubmit-"]').length).toBe(1)
    // 可编辑：出现输入控件，且不是纯文本视图
    expect(document.querySelector('[data-testid="jf-schemaform-view-reason"]')).toBeNull()
    expect(document.querySelectorAll('.jf-schema-form textarea, .jf-schema-form input').length).toBeGreaterThan(0)
    w.unmount()
  })

  it('退回待办属于别人：只读纯文本，提示仅可查看，不给重新提交', async () => {
    const w = mountDetail('userB', 'userA')
    await flush()
    const banner = document.querySelector('[data-testid="jf-detail-reapply-banner"]') as HTMLElement
    expect(banner).toBeTruthy()
    expect(banner.textContent).toContain('仅可查看')
    expect(document.querySelector('[data-testid="jf-detail-reapply-panel"]')).toBeNull()
    expect(document.querySelector('[data-testid^="jf-detail-btn-resubmit-"]')).toBeNull()
    // 只读：纯文本视图，无禁用输入框堆叠
    expect(document.querySelector('[data-testid="jf-schemaform-view-reason"]')?.textContent).toContain('丧假')
    expect(document.querySelectorAll('.jf-schema-form textarea, .jf-schema-form input').length).toBe(0)
    w.unmount()
  })
})
