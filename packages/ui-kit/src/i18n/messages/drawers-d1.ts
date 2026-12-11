/**
 * zh-CN 文案分片：drawers-d1（迁移批次 drawers-d1 独占本文件，避免并行改同一张表）。
 * 键前缀按文件划分，见各批的任务单；值必须与被替换的硬编码串逐字相同。
 * 覆盖：drawers/ApproveDrawer.vue（键前缀 jf.approve.*）。
 * 值里不含首尾空白：原文换行缩进在模板编译期被 condense 成一个空格，该空格留在模板的字面量里，不进表。
 */
import { registerJeeflowBuiltinMessages } from '../builtin'

registerJeeflowBuiltinMessages('zh-CN', {
  // 通用件
  'jf.approve.loading': '加载中...',
  'jf.approve.cancel': '取消',
  'jf.approve.confirm': '确定',
  'jf.approve.tab.detail': '详情',
  'jf.approve.tab.flow': '流程图',
  'jf.approve.tab.record': '审批记录',

  // 标题与空态
  'jf.approve.title': '办理任务',
  'jf.approve.title.withName': '办理：{name}',
  'jf.approve.emptyTask': '任务不存在',
  'jf.approve.emptyFlow': '暂无流程图',

  // 详情·申请信息区
  'jf.approve.section.apply': '申请信息',
  'jf.approve.schemaEmptyHint': '该流程未配置表单字段，无可回显内容',
  'jf.approve.bizHint.unregistered': '未注册申请表单「{name}」，宿主 registerForm 后即可回显',
  'jf.approve.bizHint.noData': '该实例发起时未填写业务表单字段（无 f_* 数据）',
  'jf.approve.bizHint.noForm': '该流程未配置申请表单（节点属性 form 为空）',
  'jf.approve.formUnregistered': '未注册办理表单「{name}」，宿主 registerForm 后即可填写',

  // 办理动作
  'jf.approve.reapplyTarget': '重新提交后返回：',
  'jf.approve.btn.reapply': '重新提交',
  'jf.approve.btn.agree': '同意',
  'jf.approve.btn.reject': '拒绝',
  'jf.approve.btn.rollback': '退回上一步',
  'jf.approve.btn.rollbackOperator': '退回发起人',
  'jf.approve.btn.countersignDisagree': '会签拒绝',
  'jf.approve.btn.jump': '跳转',
  'jf.approve.btn.transfer': '转办',
  'jf.approve.btn.aidant': '协办',
  'jf.approve.btn.addCandidate': '加签',
  'jf.approve.btn.revokeCountersign': '撤回动态会签',
  'jf.approve.commentLabel': '审批意见',
  'jf.approve.commentPlaceholder': '请输入审批意见（可选）',

  // 动态会签（征询，issues/247）
  'jf.approve.countersignWaiting': '动态会签意见未收齐（已提交 {a}/{b}）， 办理动作已置灰；如需继续办理，请先撤回动态会签',
  'jf.approve.confirm.revoke': '撤回后未交意见的成员行会被清场（已交意见保留），确定撤回本轮动态会签吗？',
  'jf.approve.revoke.reason': '主办收回征询',
  'jf.approve.toast.revoked': '已撤回动态会签',
  'jf.approve.toast.revokeFail': '撤回失败',

  // 动态协办（issues/253）
  'jf.approve.aidantProgress': '协办中（已办结 {a}/{b}）',
  'jf.approve.aidantWaiting': '；已开启「等协办办结才允许办理」，办理动作已置灰',
  'jf.approve.aidantFree': '；协办行办结不驱动流程，你仍可随时办理拍板',
  'jf.approve.aidantTitle': '协办（派生协办任务）',
  'jf.approve.aidantAlert': '协办是把这活交给别人干：每人派生一条协办任务，协办行办结不驱动流程，你仍是主办、保留拍板权。 只想拉人一起办请用「加签」，想把待办整个交出去请用「转办」。',
  'jf.approve.aidantActorLabel': '协办人',
  'jf.approve.aidantActorPlaceholder': '搜索姓名/工号（可多选）',
  'jf.approve.aidantReasonLabel': '协办原因（可选）',
  'jf.approve.aidantReasonPlaceholder': '请输入协办原因',
  'jf.approve.aidantWaitLabel': '等协办办结才允许我办理',
  'jf.approve.aidantWaitHint': '缺省关：你可随时办理推进，未办结的协办行随离开节点清场；开启后协办未办结齐时你的办理动作置灰。',
  'jf.approve.toast.aidantDone': '已派生协办任务',
  'jf.approve.toast.aidantFail': '协办失败',

  // 跳转 / 加签 / 转办 子抽屉
  'jf.approve.jumpTitle': '跳转到节点',
  'jf.approve.jumpEmpty': '无可跳转节点',
  'jf.approve.addCandidateTitle': '加签（追加参与人）',
  'jf.approve.userLabel': '选择用户',
  'jf.approve.userPlaceholder': '搜索姓名/工号',
  'jf.approve.toast.addCandidateFail': '加签失败',
  'jf.approve.transferTitle': '转办（交给对方办理）',
  'jf.approve.transferAlert': '转办后这条待办从你的列表移除、由对方办理，你不再参与该任务；只想拉人一起办请用「加签」。',
  'jf.approve.transferToLabel': '转办给',
  'jf.approve.transferReasonLabel': '转办原因（可选）',
  'jf.approve.transferReasonPlaceholder': '请输入转办原因',
  'jf.approve.toast.transferred': '已转办',
  'jf.approve.toast.transferFail': '转办失败',

  // 办理结果
  'jf.approve.toast.done': '办理成功',
  'jf.approve.toast.doneFail': '办理失败',
})
