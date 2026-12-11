/**
 * zh-CN 文案分片：drawers-d2（迁移批次 drawers-d2 独占本文件，避免并行改同一张表）。
 * 键前缀按文件划分，见各批的任务单；值必须与被替换的硬编码串逐字相同。
 * 覆盖：drawers/InstanceDetailDrawer.vue（jf.instance.*）、drawers/StartDrawer.vue（jf.start.*）。
 */
import { registerJeeflowBuiltinMessages } from '../builtin'

registerJeeflowBuiltinMessages('zh-CN', {
  // drawers/InstanceDetailDrawer.vue（meta 五枚的尾随空格是渲染面的一部分，勿裁）
  'jf.instance.loading': '加载中...',
  'jf.instance.meta.title': '流程标题: ',
  'jf.instance.meta.initiator': '发起人: ',
  'jf.instance.meta.serial': '流水号: ',
  'jf.instance.meta.time': '时间: ',
  'jf.instance.meta.assignee': '当前处理人: ',
  'jf.instance.progress.countersign': '（{type}会签）',
  'jf.instance.type.sequential': '串行',
  'jf.instance.type.parallel': '并行',
  'jf.instance.section.apply': '申请信息',
  'jf.instance.formEmpty': '该流程未配置表单字段，无可回显内容',
  'jf.instance.btn.withdraw': '撤回',
  'jf.instance.btn.cc': '抄送',
  'jf.instance.reapply.target': '重新提交后返回：{name}',
  'jf.instance.reapply.badge': '退回修改',
  'jf.instance.reapply.badgeOther': '待发起人修改',
  'jf.instance.reapply.editableHint': '该流程已退回修改：修改下方申请信息后点「重新提交」',
  'jf.instance.reapply.readonlyHint': '该流程已退回发起人修改，当前账号仅可查看',
  'jf.instance.btn.resubmit': '重新提交',
  'jf.instance.empty.flow': '暂无流程图',
  'jf.instance.empty.instance': '实例不存在',
  'jf.instance.cc.title': '手动抄送',
  'jf.instance.cc.label': '抄送人',
  'jf.instance.cc.placeholder': '搜索姓名/工号',
  'jf.instance.cc.cancel': '取消',
  'jf.instance.cc.confirm': '确定',
  'jf.instance.tab.detail': '详情',
  'jf.instance.tab.flow': '流程图',
  'jf.instance.tab.record': '审批记录',
  'jf.instance.title.fallback': '流程详情',
  'jf.instance.bizHint.unregistered': '未注册申请表单「{formKey}」，宿主 registerForm 后即可回显',
  'jf.instance.bizHint.emptyData': '该实例发起时未填写业务表单字段（无 f_* 数据）',
  'jf.instance.bizHint.noForm': '该流程未配置申请表单（节点属性 form 为空）',
  'jf.instance.confirm.withdraw': '确认撤回该流程？',
  'jf.instance.toast.withdrawn': '已撤回',
  'jf.instance.withdraw.failed': '撤回失败：{message}',
  'jf.instance.toast.resubmitted': '已重新提交',
  'jf.instance.resubmit.failed': '重新提交失败：{message}',
  'jf.instance.toast.ccSuccess': '抄送成功',
  'jf.instance.cc.failed': '抄送失败',

  // drawers/StartDrawer.vue
  'jf.start.loading': '加载中...',
  'jf.start.btn.cancel': '取消',
  'jf.start.btn.starting': '发起中...',
  'jf.start.btn.start': '发起',
  'jf.start.empty.flow': '暂无流程图',
  'jf.start.title': '发起：{name}',
  'jf.start.drawerTitle': '发起流程',
  'jf.start.tab.form': '表单',
  'jf.start.tab.flow': '流程图',
  'jf.start.error.noDefine': '缺少 processDefineId，无法发起',
  'jf.start.toast.started': '发起成功',
  'jf.start.toast.failed': '发起失败',
})
