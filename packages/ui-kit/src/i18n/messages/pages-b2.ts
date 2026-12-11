/**
 * zh-CN 文案分片：pages-b2（迁移批次 pages-b2 独占本文件，避免并行改同一张表）。
 * 键前缀按文件划分，见各批的任务单；值必须与被替换的硬编码串逐字相同。
 */
import { registerJeeflowBuiltinMessages } from '../builtin'

registerJeeflowBuiltinMessages('zh-CN', {
  // pages-b2: WorkbenchPage（工作台）
  'jf.workbench.title': '工作台',
  'jf.workbench.section.overview': '全局概览',
  'jf.workbench.section.todo': '最近待办',
  'jf.workbench.loading': '加载中...',
  'jf.workbench.statsError': '全局统计暂不可用：{error}',
  'jf.workbench.stats.unknownError': '未知错误',

  // 四端门面统计卡
  'jf.workbench.card.todo': '待办',
  'jf.workbench.card.done': '在办（已处理）',
  'jf.workbench.card.mine': '我发起的',
  'jf.workbench.card.cc': '抄送我的',

  // 全局概览数字卡（statsOverview）
  'jf.workbench.stat.total': '实例总数',
  'jf.workbench.stat.inProgress': '进行中',
  'jf.workbench.stat.completed': '已完成',
  'jf.workbench.stat.todayNew': '今日新增',
  'jf.workbench.stat.avgDuration': '平均办结时长',
  'jf.workbench.stat.rejectRate': '驳回率',
  'jf.workbench.stat.pending': '积压任务',
  'jf.workbench.stat.overdue': '逾期任务',

  // 概览三块面板
  'jf.workbench.panel.trend': '近 7 天趋势',
  'jf.workbench.panel.trendSeries': '发起 / 办结',
  'jf.workbench.legend.started': '发起',
  'jf.workbench.legend.finished': '办结',
  'jf.workbench.panel.topDefine': '流程 Top 5',
  'jf.workbench.panel.state': '状态分布',
  'jf.workbench.trend.barTitle': '{bucket}：发起 {started} / 办结 {finished}',
  'jf.workbench.trend.empty': '暂无趋势数据',
  'jf.workbench.instance.empty': '暂无实例数据',
  'jf.workbench.dist.rowTitle': '{label}：{count}',

  // 最近待办列表
  'jf.workbench.todo.viewAll': '查看全部 {count} 条 →',
  'jf.workbench.todo.empty': '暂无待办，喝口茶吧',
  'jf.workbench.col.process': '流程',
  'jf.workbench.col.task': '任务',
  'jf.workbench.col.time': '时间',
  'jf.workbench.col.action': '操作',
  'jf.workbench.row.execute': '办理',
  'jf.workbench.row.detail': '详情',

  // 本页自带状态字典：'40' 原文案是「强行终止」，与 helpers 的 jf.state.instance.terminate「已终止」不同字，勿并表
  'jf.workbench.state.10': '进行中',
  'jf.workbench.state.20': '已完成',
  'jf.workbench.state.30': '已撤回',
  'jf.workbench.state.40': '强行终止',
  'jf.workbench.state.45': '已拒绝',
  'jf.workbench.state.50': '挂起',

  // 平均办结时长单位
  'jf.workbench.duration.seconds': '{n} 秒',
  'jf.workbench.duration.minutes': '{n} 分钟',
  'jf.workbench.duration.hours': '{n} 小时',
  'jf.workbench.duration.days': '{n} 天',
})
