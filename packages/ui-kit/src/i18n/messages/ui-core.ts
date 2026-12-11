/**
 * zh-CN 文案分片：ui-core（迁移批次 ui-core 独占本文件，避免并行改同一张表）。
 * 键前缀按文件划分，见各批的任务单；值必须与被替换的硬编码串逐字相同。
 * 覆盖：layout/JfLayout.vue（品牌名 residual 不入表）、ui/JfApprovalRecord.vue、
 * ui/JfFlowViewer.vue、ui/JfInitiateExtras.vue、ui/JfSchemaForm.vue、ui/JfUserPicker.vue。
 */
import { registerJeeflowBuiltinMessages } from '../builtin'

registerJeeflowBuiltinMessages('zh-CN', {
  // ui/JfApprovalRecord.vue
  'jf.approvalRecord.empty': '暂无审批记录',
  'jf.approvalRecord.col.node': '节点',
  'jf.approvalRecord.col.operator': '处理人',
  'jf.approvalRecord.col.action': '操作',
  'jf.approvalRecord.col.comment': '意见',
  'jf.approvalRecord.col.time': '时间',
  'jf.approvalRecord.abandonedAidant': '协办（未办结，离开节点时已作废）',

  // ui/JfFlowViewer.vue（图例三枚「进行中／已完成／未激活」留硬编码，理由见该文件 tr 声明处的注）
  'jf.flowViewer.loading': '加载设计器...',
  'jf.flowViewer.empty': '无流程图数据',

  // ui/JfInitiateExtras.vue
  'jf.initiateExtras.nextOperatorLabel': '指定下一节点处理人',
  'jf.initiateExtras.nextOperatorPlaceholder': '搜索并选择处理人',
  'jf.initiateExtras.addSignLabel': '加签给下一位',
  'jf.initiateExtras.addSignPlaceholder': '搜索并选择加签人（可多选）',
  'jf.initiateExtras.ccLabel': '抄送给',
  'jf.initiateExtras.ccPlaceholder': '搜索并选择抄送人',
  'jf.initiateExtras.reasonLabel': '申请理由',
  'jf.initiateExtras.reasonPlaceholder': '请输入申请理由',
  'jf.initiateExtras.attachmentLabel': '附件',

  // ui/JfSchemaForm.vue
  'jf.schemaForm.emptyHint': '未配置表单字段，可直接发起',
  'jf.schemaForm.placeholder': '请输入{name}',
  'jf.schemaForm.required': '请填写{name}',

  // ui/JfUserPicker.vue
  'jf.userPicker.placeholder': '输入姓名/工号搜索',
  'jf.userPicker.searching': '搜索中...',
  'jf.userPicker.noMatch': '无匹配用户',
  'jf.userPicker.noUserSource': '无用户源：请在 provider.adapters 注入 listUsers',
  'jf.userPicker.searchFail': '用户搜索失败',
  // 树模式（listDepts）抽屉
  'jf.userPicker.select': '选择人员',
  'jf.userPicker.title': '选择人员',
  'jf.userPicker.deptSearch': '搜索部门',
  'jf.userPicker.allDepts': '全部部门',
  'jf.userPicker.deptEmpty': '暂无部门',
  'jf.userPicker.loading': '加载中...',
  'jf.userPicker.selected': '已选 {n} 人',
  'jf.userPicker.col.name': '姓名',
  'jf.userPicker.col.dept': '部门',
  'jf.userPicker.col.post': '岗位',
  'jf.userPicker.prev': '上一页',
  'jf.userPicker.next': '下一页',
  'jf.userPicker.page': '第 {page}/{total} 页',
})
