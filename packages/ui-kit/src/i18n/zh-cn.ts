/**
 * 内建 zh-CN 文案（回落链第 4 环）。这里只放「组件/helpers 缺省必须能画出中文」的键：
 * 未注入 i18n 的宿主渲染结果与 1.1.0 逐字节相同，靠的就是这张表。
 * 新增键必须和它的第一个消费者同一提交进表；值与被替换的硬编码串逐字相同。
 */
import { registerJeeflowBuiltinMessages } from './builtin'

registerJeeflowBuiltinMessages('zh-CN', {
  // helpers.stateLabel / taskStateLabel
  'jf.state.instance.doing': '进行中',
  'jf.state.instance.done': '已完成',
  'jf.state.instance.withdraw': '已撤回',
  'jf.state.instance.terminate': '已终止',
  'jf.state.instance.reject': '已拒绝',
  'jf.state.instance.pending': '挂起',
  'jf.state.instance.abandon': '已废弃',
  'jf.state.task.todo': '待办',
  'jf.state.task.done': '已完成',
  'jf.state.task.abandon': '已废弃',
  'jf.state.task.withdraw': '已撤回',
  'jf.state.task.terminate': '已终止',

  // helpers.submitTypeLabel
  'jf.submitType.0': '发起申请',
  'jf.submitType.1': '同意',
  'jf.submitType.2': '拒绝',
  'jf.submitType.3': '退回上一步',
  'jf.submitType.4': '跳转',
  'jf.submitType.5': '重新提交',
  'jf.submitType.6': '退回发起人',
  'jf.submitType.7': '转办',
  'jf.submitType.20': '会签拒绝',

  // 列表分隔符（addSign / aidant 账本）
  'jf.list.sep': '、',
  // 列表通用工具条/搜索栏
  'jf.common.search': '搜索',
  'jf.common.reset': '重置',
  'jf.common.refresh': '刷新',
  'jf.common.total': '共 {n} 条',
  'jf.common.pageSize': '{n} 条/页',
  'jf.common.cancel': '取消',
  'jf.common.confirm': '确定',
  // 列表相对时间（helpers.relTime）
  'jf.time.justNow': '刚刚',
  'jf.time.minutesAgo': '{n} 分钟前',
  'jf.time.hoursAgo': '{n} 小时前',
  'jf.time.daysAgo': '{n} 天前',

  // 后加签账本
  'jf.history.addSign.round': '第{round}轮',
  'jf.history.addSign.any': '加签',
  'jf.history.addSign.line': '{round}加签给{actors}',

  // 动态协办账本
  'jf.history.aidant.round': '第{round}轮',
  'jf.history.aidant.any': '协办',
  'jf.history.aidant.line': '{round}协办给{actors}',
  'jf.history.aidant.lineAbandoned': '{round}协办给{actors}，已作废（离开节点时未办结）',
})
