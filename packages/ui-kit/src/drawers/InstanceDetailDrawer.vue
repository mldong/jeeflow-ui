<template>
  <JfDrawer :visible="visible" :title="title" :width="width" fill @update:visible="emit('update:visible', $event)">
    <template #header-extra>
      <JfBadge v-if="reSubmitable" type="doing">{{ tr('jf.instance.reapply.badge') }}</JfBadge>
      <JfBadge v-else-if="returnedToOther" type="info">{{ tr('jf.instance.reapply.badgeOther') }}</JfBadge>
    </template>
    <div v-if="loading" class="jf-loading">{{ tr('jf.instance.loading') }}</div>
    <div v-else-if="data" class="jf-detail-body">
      <JfTabs v-model="activeKey" :tabs="tabs" data-testid="jf-detail-root">
        <div v-show="activeKey === 'detail'">
          <div class="jf-detail-meta">
            <span>{{ tr('jf.instance.meta.title') }}<strong>{{ instanceTitle }}</strong></span>
            <span>{{ tr('jf.instance.meta.initiator') }}<strong>{{ initiatorName }}</strong></span>
            <span v-if="data.businessNo">{{ tr('jf.instance.meta.serial') }}<strong>{{ data.businessNo }}</strong></span>
            <span>{{ tr('jf.instance.meta.time') }}<strong>{{ fmtTime(data.createTime) }}</strong></span>
            <span v-if="assigneeText">{{ tr('jf.instance.meta.assignee') }}<strong>{{ assigneeText }}</strong></span>
          </div>

          <!-- 实例级次要操作放头部右侧，避免夹在表单中段、下方留大片空白 -->
          <div class="jf-detail-actions" data-testid="jf-detail-actions">
            <button
              v-if="can(['wf:processInstance:withdraw']) && data.state === 10 && activeTaskList.length"
              class="jf-btn jf-btn--ghost jf-btn--sm"
              :disabled="acting"
              data-testid="jf-detail-btn-withdraw"
              @click="withdraw"
            >{{ tr('jf.instance.btn.withdraw') }}</button>
            <button
              v-if="can(['wf:processInstance:createCCInstance'])"
              class="jf-btn jf-btn--ghost jf-btn--sm"
              data-testid="jf-detail-btn-cc" @click="ccVisible = true"
            >{{ tr('jf.instance.btn.cc') }}</button>
          </div>

          <div v-if="progressNodes.length" class="jf-progress-panel" data-testid="jf-detail-progress-panel">
            <div v-for="p in progressNodes" :key="p.node" class="jf-progress-block">
              <div class="jf-progress-title">
                {{ p.displayName }}
                <span v-if="p.type" class="jf-muted">{{ tr('jf.instance.progress.countersign', { type: p.type === 'SEQUENTIAL' ? tr('jf.instance.type.sequential') : p.type === 'PARALLEL' ? tr('jf.instance.type.parallel') : p.type }) }}</span>
              </div>
              <div class="jf-progress-members">
                <span
                  v-for="m in p.members"
                  :key="m.id"
                  class="jf-progress-member"
                  :class="{ 'jf-progress-member--done': m.done, 'jf-progress-member--active': m.active }"
                  :title="m.done ? tr('jf.state.task.done') : m.active ? tr('jf.state.task.todo') : undefined"
                >
                  {{ m.name || m.id }}{{ m.done ? ' ✓' : '' }}
                </span>
              </div>
            </div>
          </div>

          <!-- 退回态说明：可修改 or 仅可查看，避免"表单怎么是能编辑的"疑问 -->
          <div
            v-if="applyTasks.length"
            class="jf-reapply-hint"
            :class="{ 'jf-reapply-hint--readonly': returnedToOther }"
            data-testid="jf-detail-reapply-banner"
          >{{ reSubmitable ? tr('jf.instance.reapply.editableHint') : tr('jf.instance.reapply.readonlyHint') }}</div>
          <h3 class="jf-section-title">{{ tr('jf.instance.section.apply') }}</h3>
          <component
            v-if="bizSource === 'registered' && !bizDataEmpty"
            :is="registeredForm"
            ref="bizFormRef"
            v-model="bizFormData"
            :view="!reSubmitable"
          />
          <component
            v-else-if="bizSource === 'schema' || bizSource === 'data'"
            :is="schemaRenderer.component"
            ref="bizFormRef"
            v-model="bizFormData"
            v-bind="detailSchemaAttrs"
          />
          <div v-else class="jf-muted jf-form-hint" data-testid="jf-detail-hint-biz">{{ bizHint }}</div>

          <!-- 申请待办：并行分支可能退回出多条，每条各自一个返回目标、各自提交（提交选中的那条任务 id） -->
          <div v-if="myApplyTasks.length" class="jf-reapply-panel" data-testid="jf-detail-reapply-panel">
            <div v-for="t in myApplyTasks" :key="t.id" class="jf-reapply-row" :data-testid="`jf-detail-reapply-row-${t.id}`">
              <div class="jf-reapply-row-info">
                <span class="jf-reapply-row-node">{{ t.displayName || t.taskName }}</span>
                <span v-if="targetOf(t)" class="jf-reapply-row-target">
                  {{ tr('jf.instance.reapply.target', { name: targetOf(t)!.displayName }) }}
                </span>
              </div>
              <button
                class="jf-btn jf-btn--primary"
                :disabled="acting"
                :data-testid="`jf-detail-btn-resubmit-${t.id}`"
              @click="reSubmit(t)"
              >{{ tr('jf.instance.btn.resubmit') }}</button>
            </div>
          </div>
        </div>

        <div v-show="activeKey === 'flow'">
          <div v-if="data.jsonObject" class="jf-pane-flow">
            <JfFlowViewer
              :graph-data="data.jsonObject"
              :high-light="highLight"
              :assignee-text-data="assigneeRows"
              height="100%"
            />
          </div>
          <div v-else class="jf-empty" data-testid="jf-detail-empty-flow">{{ tr('jf.instance.empty.flow') }}</div>
        </div>

        <div v-show="activeKey === 'record'">
          <JfApprovalRecord :records="records" />
        </div>
      </JfTabs>
    </div>
    <div v-else class="jf-empty" data-testid="jf-detail-empty-instance">{{ tr('jf.instance.empty.instance') }}</div>

    <JfDrawer v-model:visible="ccVisible" :title="tr('jf.instance.cc.title')" width="480px">
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.instance.cc.label') }}</label>
        <JfUserPicker v-model="ccIds" scene="cc" :placeholder="tr('jf.instance.cc.placeholder')" />
      </div>
      <div class="jf-drawer-actions">
        <button class="jf-btn jf-btn--ghost" data-testid="jf-detail-btn-cc-cancel" @click="ccVisible = false">{{ tr('jf.instance.cc.cancel') }}</button>
        <button class="jf-btn jf-btn--primary" :disabled="ccSaving || !ccIds.length" data-testid="jf-detail-btn-cc-confirm" @click="doCc">{{ tr('jf.instance.cc.confirm') }}</button>
      </div>
    </JfDrawer>
  </JfDrawer>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import JfDrawer from '../ui/JfDrawer.vue'
import JfBadge from '../ui/JfBadge.vue'
import JfTabs from '../ui/JfTabs.vue'
import JfFlowViewer from '../ui/JfFlowViewer.vue'
import JfUserPicker from '../ui/JfUserPicker.vue'
import JfApprovalRecord from '../ui/JfApprovalRecord.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { resolveSchemaForm, schemaFormAttrs } from '../schema-form-renderer'
import {
  fmtTime, stateLabel, stripTimeSuffix, parseSchema, buildPermissionMap, firstTaskNode,
  formatAssigneeRows, schemaFieldLabels, extractBizFormData, firstTaskFormKey, isBuiltinSchemaFormKey,
  resolveFormSource, pickExt, pickInstanceExt, pickReapplyTarget, stripNextOperatorKeys,
  type FormSource,
} from '../helpers'
import { toast } from '../toast'
import { confirmDialog } from '../confirm'
import { useRemoteSchema } from '../use-remote-schema'
import { SubmitType } from '../types'
import type { InstanceDetail, HighLightData, ApprovalRecordRow, AssigneeTextRow, NodeProgress, TaskRow, ReapplyTarget } from '../types'

defineOptions({ name: 'JfInstanceDetailDrawer' })

const props = withDefaults(defineProps<{
  visible: boolean
  instanceId: string | null
  width?: string
}>(), { width: '60%' })

const emit = defineEmits<{
  'update:visible': [v: boolean]
  changed: []
}>()

const { api, can, getForm, config } = useJeeflowUi()
const tr = useJfTranslate()
const { remoteSchema, loadRemoteSchema } = useRemoteSchema()

const loading = ref(false)
const acting = ref(false)
const data = ref<InstanceDetail | null>(null)
const records = ref<ApprovalRecordRow[]>([])
const highLight = ref<HighLightData | null>(null)
const assigneeRows = ref<AssigneeTextRow[]>([])
const bizFormData = ref<Record<string, any>>({})
const bizFormRef = ref<any>(null)
const activeKey = ref('detail')

const ccVisible = ref(false)
const ccIds = ref<string[]>([])
const ccSaving = ref(false)

const tabs = [
  { key: 'detail', label: tr('jf.instance.tab.detail') },
  { key: 'flow', label: tr('jf.instance.tab.flow') },
  { key: 'record', label: tr('jf.instance.tab.record') },
]

const title = computed(() => {
  if (!data.value) return tr('jf.instance.title.fallback')
  return `${data.value.displayName || tr('jf.instance.title.fallback')} · ${stateLabel(data.value.state, tr)}`
})

const activeTaskList = computed(() => data.value?.activeTaskList ?? [])
/**
 * 申请待办（退回发起人修改的那几条）：并行分支各自退回时会同时存在多条，**不能只认第一条**——
 * 每条提交都必须带自己那条任务的 id（服务端按任务上的 `_reapplyContext` 决定回哪）。
 */
const applyTasks = computed<TaskRow[]>(() =>
  activeTaskList.value.filter((t) => Boolean(t.ext?.isFirstTaskNode)))
/** 这些申请待办里真正派给当前操作人的：只有本人才能编辑/重新提交（审批人打开详情仍是只读） */
const myApplyTasks = computed<TaskRow[]>(() => {
  const me = config.getOperator?.()
  if (!me) return []
  return applyTasks.value.filter((t) =>
    t.operator === me || Boolean(t.taskActorIdList?.includes(me)))
})
const reSubmitable = computed(() => myApplyTasks.value.length > 0)
/** 已退回发起人修改、但不属于当前操作人：只读并给出原因 */
const returnedToOther = computed(() => applyTasks.value.length > 0 && !reSubmitable.value)
const graph = computed(() => data.value?.jsonObject || null)
const parsedSchema = computed(() => parseSchema(graph.value))
const effectiveSchema = computed(() => parsedSchema.value || remoteSchema.value)
/**
 * 实例变量：ext 优先（引擎按 issues/124 §7 给 detail 补上后即以此为准），variables 只是过渡兜底——
 * 现网八栈 detail 都还没有 ext，而 formData 只切 f_*，标题 autoGenTitle 与发起人 u_realName 只在
 * variables 里，所以此刻直接删兜底会让八栈头部同时变空。引擎落地后删掉最后一项即收口。
 */
const instVars = computed<Record<string, any>>(() => {
  const d = data.value as any
  for (const cand of [pickExt(d), pickInstanceExt(d), d?.variables]) {
    if (cand && typeof cand === 'object' && Object.keys(cand).length) return cand
  }
  return {}
})
const instanceTitle = computed(() =>
  stripTimeSuffix(String(instVars.value.autoGenTitle || instVars.value.f_title || data.value?.displayName || '-')))
const initiatorName = computed(() =>
  String(instVars.value.u_realName || data.value?.operator || '-'))
const applyFormKey = computed(() => firstTaskFormKey(graph.value))
/** 表单分发（对齐 vben5-wf）：formKey 命中宿主注册组件优先渲染，未命中回落内置 SchemaForm */
const registeredForm = computed(() => {
  const key = applyFormKey.value
  if (!key || isBuiltinSchemaFormKey(key)) return null
  return getForm(key, 'detail')
})
const bizSource = computed<FormSource>(() =>
  resolveFormSource({
    formKey: applyFormKey.value,
    registered: registeredForm.value,
    schema: effectiveSchema.value,
    dataCount: Object.keys(bizFormData.value).length,
  }))
/** 命中注册组件但实例压根没有 f_* 数据（且不是重填态）：铺一串 "-" 仍会被读成"没回显"，改给一行说明 */
const bizDataEmpty = computed(() => !Object.keys(bizFormData.value).length && !reSubmitable.value)
const bizHint = computed(() => {
  if (bizSource.value === 'unregistered') return tr('jf.instance.bizHint.unregistered', { formKey: applyFormKey.value })
  if (bizDataEmpty.value) return tr('jf.instance.bizHint.emptyData')
  return tr('jf.instance.bizHint.noForm')
})
const permMap = computed(() =>
  buildPermissionMap(graph.value, firstTaskNode(graph.value), effectiveSchema.value?.columns))
const bizLabels = computed(() => schemaFieldLabels(graph.value))
const schemaRenderer = computed(() => resolveSchemaForm(config))
const detailSchemaAttrs = computed(() =>
  schemaFormAttrs(schemaRenderer.value, {
    scene: 'detail',
    schema: effectiveSchema.value,
    fieldLabels: bizLabels.value,
    permissions: permMap.value,
    readonly: !reSubmitable.value,
    view: !reSubmitable.value,
    fieldPrefix: 'f_',
    tableName: (data.value as any)?.name || graph.value?.name,
    modelValue: bizFormData.value,
    emptyHint: tr('jf.instance.formEmpty'),
  }),
)

/** 某条申请待办的重提返回目标（直返才有；普通重提回落申请节点出边 ⇒ null） */
function targetOf(t: TaskRow): ReapplyTarget | null {
  return pickReapplyTarget(t, graph.value)
}

/** 引擎文本数据给的是「节点:userId」，用进度成员里的姓名把 userId 换成人名 */
const memberNames = computed<Record<string, string>>(() => {
  const out: Record<string, string> = {}
  for (const p of Object.values(highLight.value?.nodeProgress || {})) {
    for (const m of p?.members || []) if (m.id && m.name) out[m.id] = m.name
  }
  return out
})
const assigneeText = computed(() =>
  formatAssigneeRows(assigneeRows.value, memberNames.value, tr('jf.list.sep')))

const progressNodes = computed(() => {
  const np = highLight.value?.nodeProgress
  if (!np || !data.value) return []
  const out: Array<{ node: string; displayName: string; type?: string; members: NodeProgress['members'] }> = []
  for (const [node, p] of Object.entries(np)) {
    if (!p?.members?.length) continue
    if (!p.members.some((m) => m.active) && p.members.every((m) => m.done)) continue
    const task = data.value.jsonObject?.nodes?.find?.((n: any) => n.id === node)
    out.push({
      node,
      displayName: task?.text?.value || node,
      type: p.type,
      members: p.members,
    })
  }
  return out
})

watch(() => [props.visible, props.instanceId] as const, async ([v, id]) => {
  if (!v || !id) return
  loading.value = true
  data.value = null
  records.value = []
  highLight.value = null
  assigneeRows.value = []
  bizFormData.value = {}
  activeKey.value = 'detail'
  try {
    await reload()
  } finally {
    loading.value = false
  }
}, { immediate: true })

async function reload() {
  if (!props.instanceId) return
  const [d, rec, hl] = await Promise.all([
    api.processInstance.detail(props.instanceId),
    api.processInstance.approvalRecord(props.instanceId),
    api.processInstance.highLight(props.instanceId),
  ])
  data.value = d
  records.value = rec
  highLight.value = hl
  bizFormData.value = extractBizFormData(d)
  if (!parsedSchema.value) await loadRemoteSchema(d.name || graph.value?.name)
  try {
    assigneeRows.value = await api.processInstance.getAssigneeTextData(props.instanceId)
  } catch {
    assigneeRows.value = []
  }
}

async function withdraw() {
  if (!props.instanceId) return
  const confirmed = await confirmDialog({
    title: tr('jf.instance.btn.withdraw'),
    message: tr('jf.instance.confirm.withdraw'),
    okText: tr('jf.common.confirm'),
    cancelText: tr('jf.common.cancel'),
    danger: true,
  })
  if (!confirmed) return
  acting.value = true
  try {
    await api.processInstance.withdraw(props.instanceId)
    toast.success(tr('jf.instance.toast.withdrawn'))
    emit('changed')
    await reload()
  } catch (e) {
    toast.error(tr('jf.instance.withdraw.failed', { message: (e as Error).message }))
  } finally {
    acting.value = false
  }
}

/**
 * 重新提交**选中的那条**申请待办（不能用"第一条申请任务"——并行分支可能退回出多条）。
 * submitType 恒为 5；直返待办不派"下一节点处理人"（服务端本就忽略），普通重提保持既有参数面。
 */
async function reSubmit(task: TaskRow) {
  if (!task?.id) return
  const err = await bizFormRef.value?.validate?.()
  if (err) {
    toast.error(err)
    return
  }
  acting.value = true
  try {
    const form: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(bizFormData.value)) {
      if (v === '' || v == null) continue
      form[k.startsWith('f_') ? k : `f_${k}`] = v
    }
    if (targetOf(task)) stripNextOperatorKeys(form)
    await api.processTask.execute(task.id, SubmitType.RE_APPLY, form)
    toast.success(tr('jf.instance.toast.resubmitted'))
    emit('changed')
    await reload()
  } catch (e) {
    toast.error(tr('jf.instance.resubmit.failed', { message: (e as Error).message }))
  } finally {
    acting.value = false
  }
}

async function doCc() {
  if (!props.instanceId || !ccIds.value.length) return
  ccSaving.value = true
  try {
    await api.processInstance.createCCInstance(props.instanceId, ccIds.value)
    toast.success(tr('jf.instance.toast.ccSuccess'))
    ccVisible.value = false
    ccIds.value = []
  } catch (e) {
    toast.error((e as Error).message || tr('jf.instance.cc.failed'))
  } finally {
    ccSaving.value = false
  }
}
</script>

<style scoped>
/* 头部元信息：轻量「标签 值」文本，不做灰底块（灰底会被误读成禁用输入框） */
.jf-reapply-hint--readonly {
  color: var(--jf-text-2, #4b5563); background: var(--jf-hover, #f5f7fa);
  border-color: var(--jf-border, #e8eaed);
}
.jf-detail-meta { gap: 6px 18px; margin: 0 0 14px; font-size: 12px; color: var(--jf-muted, #98a2b3); }
.jf-detail-meta > span { display: inline; background: none; border: 0; padding: 0; }
.jf-detail-meta strong { font-weight: 500; color: var(--jf-text, #344054); margin-left: 4px; }
.jf-detail-actions { justify-content: flex-end; margin: -6px 0 12px; }
.jf-progress-panel {
  border: 1px solid var(--jf-border, #f0f0f0); border-radius: 8px;
  padding: 10px 12px; background: var(--jf-hover-bg, #fafbfc);
  display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px;
}
.jf-progress-title { font-size: 13px; font-weight: 600; color: var(--jf-text, #1f1f1f); }
.jf-progress-members { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.jf-progress-member {
  padding: 2px 10px; border-radius: 12px; font-size: 12px;
  background: var(--jf-bg, #fff); border: 1px solid var(--jf-border, #e5e5e5); color: var(--jf-text-2, #666);
}
.jf-progress-member--active { border-color: var(--jf-primary, #1677ff); color: var(--jf-primary, #1677ff); }
.jf-progress-member--done { background: var(--jf-success-soft, #f6ffed); border-color: var(--jf-success, #b7eb8f); color: var(--jf-success-text, #389e0d); }
</style>
