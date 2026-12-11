/**
 * helpers 的文案出口（T2b）：缺省走内建 zh-CN 表，与 1.1.0 的硬编码逐字相同；
 * 显式传 ctx.t 时整条链路可换语言。金样（zero-diff）另外守住渲染面不变。
 */
import { describe, expect, it } from 'vitest'
import {
  addSignHistoryLabel,
  aidantHistoryLabel,
  stateLabel,
  submitTypeLabel,
  taskStateLabel,
} from '../helpers'
import { createJeeflowUi } from '../provider'
import { makeConfig } from './harness'

describe('缺省译文（不传 tr）：内建表与旧硬编码逐字同', () => {
  it('实例/任务状态', () => {
    expect([10, 20, 30, 40, 45, 50, 99].map((v) => stateLabel(v))).toEqual([
      '进行中', '已完成', '已撤回', '已终止', '已拒绝', '挂起', '已废弃',
    ])
    expect([10, 20, 30, 40, 99].map((v) => taskStateLabel(v))).toEqual([
      '待办', '已完成', '已撤回', '已终止', '已废弃',
    ])
    expect(stateLabel(null)).toBe('-')
    expect(taskStateLabel(undefined)).toBe('-')
  })

  it('submitType：已知档译名，未知档回落原数字 / 空值回落 -', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 20].map((v) => submitTypeLabel(v))).toEqual([
      '发起申请', '同意', '拒绝', '退回上一步', '跳转', '重新提交', '退回发起人', '转办', '会签拒绝',
    ])
    expect(submitTypeLabel(8)).toBe('8')
    expect(submitTypeLabel(null)).toBe('-')
  })

  it('后加签 / 协办账本：轮次、分隔符、作废后缀与原模板逐字同', () => {
    expect(addSignHistoryLabel({ round: 2, toActors: ['u1', 'u2'] })).toBe('第2轮加签给u1、u2')
    // 无轮次时旧实现就是「加签」+「加签给…」两段拼接（既有行为，迁移只换存储位置不改输出）
    expect(addSignHistoryLabel({ toActors: 'u1,u2' })).toBe('加签加签给u1、u2')
    expect(addSignHistoryLabel({ round: 1, toActors: [] })).toBe('第1轮加签给-')
    expect(aidantHistoryLabel({ round: 1, toActors: ['a', 'b'] })).toBe('第1轮协办给a、b')
    expect(aidantHistoryLabel({ round: 3, toActors: ['a'], abandoned: true }))
      .toBe('第3轮协办给a，已作废（离开节点时未办结）')
    // 同上：无轮次时既有输出就是「协办」+「协办给…」两段拼接
    expect(aidantHistoryLabel({ toActors: ['a'] }, (id) => `名字${id}`)).toBe('协办协办给名字a')
  })
})

describe('传宿主 tr：同一调用点可整体换语言', () => {
  it('ctx.t 作为 tr 传入时，状态 / 账本文案全部读宿主译文', () => {
    const ctx = createJeeflowUi(makeConfig({
      i18n: {
        locale: 'en-US',
        messages: {
          'en-US': {
            'jf.state.instance.doing': 'In progress',
            'jf.list.sep': ', ',
            'jf.history.addSign.round': 'Round {round}',
            'jf.history.addSign.line': '{round} added {actors}',
            'jf.history.aidant.round': 'Round {round}',
            'jf.history.aidant.line': '{round} aided {actors}',
          },
        },
      },
    }))
    expect(stateLabel(10, ctx.t)).toBe('In progress')
    expect(addSignHistoryLabel({ round: 2, toActors: ['u1', 'u2'] }, ctx.t))
      .toBe('Round 2 added u1, u2')
    expect(aidantHistoryLabel({ round: 1, toActors: ['a', 'b'] }, undefined, ctx.t))
      .toBe('Round 1 aided a, b')
  })
})
