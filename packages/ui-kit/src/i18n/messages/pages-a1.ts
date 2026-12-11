/**
 * zh-CN 文案分片：pages-a1（迁移批次 pages-a1 独占本文件，避免并行改同一张表）。
 * 键前缀按文件划分，见各批的任务单；值必须与被替换的硬编码串逐字相同。
 * 覆盖：pages/ApplyListPage.vue、pages/CcListPage.vue、pages/DonePage.vue。
 */
import { registerJeeflowBuiltinMessages } from '../builtin'

registerJeeflowBuiltinMessages('zh-CN', {
  // pages/ApplyListPage.vue
  'jf.apply.title': '发起申请',
  'jf.apply.loading': '加载中...',
  'jf.apply.badge.doing': '{n} 条在办',
  'jf.apply.groupEmpty': '该类型暂无流程',
  'jf.apply.empty': '暂无可用流程',
  'jf.apply.type.approval': '审批类',
  'jf.apply.type.leave': '请假类',
  'jf.apply.type.expense': '报销类',
  'jf.apply.type.purchase': '采购类',
  'jf.apply.type.other': '其他',
  'jf.apply.type.all': '全部流程',
  'jf.apply.type.uncategorized': '未分类',
  'jf.apply.unpublished': '该流程尚未发布（processDefineId 为空），无法发起',

  // pages/CcListPage.vue
  'jf.cc.title': '我的抄送',
  'jf.cc.searchPlaceholder': '搜索流程名...',
  'jf.cc.loading': '加载中...',
  'jf.cc.col.process': '流程',
  'jf.cc.col.title': '标题',
  'jf.cc.col.instanceState': '实例状态',
  'jf.cc.col.readState': '阅读状态',
  'jf.cc.col.initiator': '发起人',
  'jf.cc.col.time': '时间',
  'jf.cc.col.action': '操作',
  'jf.cc.read': '已读',
  'jf.cc.unread': '未读',
  'jf.cc.detail': '详情',
  'jf.cc.ccOthers': '抄送他人',
  'jf.cc.empty': '暂无抄送',
  'jf.cc.page.prev': '上一页',
  'jf.cc.page.count': '（共 {n} 条）',
  'jf.cc.page.next': '下一页',
  'jf.cc.drawerTitle': '手动抄送',
  'jf.cc.userLabel': '抄送人',
  'jf.cc.userPlaceholder': '搜索姓名/工号',
  'jf.cc.cancel': '取消',
  'jf.cc.confirm': '确定',
  'jf.cc.loadFail': '加载抄送列表失败',
  'jf.cc.success': '抄送成功',
  'jf.cc.fail': '抄送失败',

  // pages/DonePage.vue
  'jf.done.title': '我的已办',
  'jf.done.searchPlaceholder': '搜索流程名...',
  'jf.done.loading': '加载中...',
  'jf.done.col.process': '流程',
  'jf.done.col.task': '任务',
  'jf.done.col.title': '标题',
  'jf.done.col.initiator': '发起人',
  'jf.done.col.state': '状态',
  'jf.done.col.finishTime': '完成时间',
  'jf.done.col.action': '操作',
  'jf.done.myTask': '我的办理',
  'jf.done.recall': '撤回',
  'jf.done.detail': '详情',
  'jf.done.empty': '暂无已办',
  'jf.done.page.prev': '上一页',
  'jf.done.page.count': '（共 {n} 条）',
  'jf.done.page.next': '下一页',
  'jf.done.recallConfirm': '确定撤回这次已办？撤回后该节点会以新行回到我的待办，业务表单与业务数据不回滚。',
  'jf.done.recallSuccess': '已撤回，该节点回到我的待办',
  'jf.done.recallFail': '撤回失败',
  'jf.done.loadFail': '加载已办列表失败',
})
