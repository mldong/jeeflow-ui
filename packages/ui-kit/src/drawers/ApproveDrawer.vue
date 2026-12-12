<template>
  <JfDrawer :visible="visible" :title="title" :width="width" fill @update:visible="emit('update:visible', $event)">
    <div v-if="loading" class="jf-loading">{{ tr('jf.approve.loading') }}</div>
    <template v-else-if="task">
      <div class="jf-detail-body">
        <!-- 办理头部：先回答"在批哪条、谁提的、什么时候提的"，再进入表单/流程/记录 -->
        <div class="jf-approve-hero" data-testid="jf-approve-hero">
          <div class="jf-approve-hero__title-row">
            <span class="jf-approve-hero__title">{{ approveTitle }}</span>
            <JfBadge v-if="approveNode && approveNode !== approveTitle" type="info">{{ approveNode }}</JfBadge>
          </div>
          <div class="jf-approve-hero__meta">
            <span v-if="approveInitiator && approveInitiator !== '-'">{{ tr('jf.instance.meta.initiator') }}<strong>{{ approveInitiator }}</strong></span>
            <span v-if="approveDept && approveDept !== '-'">{{ approveDept }}</span>
            <span v-if="approveTime">{{ tr('jf.instance.meta.time') }}<strong>{{ approveTime }}</strong></span>
          </div>
        </div>
        <JfTabs v-model="activeKey" :tabs="tabs" data-testid="jf-approve-root">
          <!-- 详情 -->
          <div v-show="activeKey === 'detail'">
            <!-- 申请信息：命中宿主注册的申请表单优先（与详情抽屉对称），办理表单与之同组件时不重复渲染 -->
            <template v-if="!applyAreaRedundant">
              <h3 class="jf-section-title">{{ tr('jf.approve.section.apply') }}</h3>
              <component
                v-if="bizSource === 'registered' && !bizDataEmpty"
                :is="applyFormComponent"
                ref="bizFormRef"
                v-model="bizFormData"
                :view="bizReadonly"
              />
              <component
                v-else-if="bizSource === 'schema' || bizSource === 'data'"
                :is="schemaRenderer.component"
                ref="bizFormRef"
                v-model="bizFormData"
                v-bind="applySchemaAttrs"
              />
              <div v-else class="jf-muted jf-form-hint" data-testid="jf-approve-hint-biz">{{ bizHint }}</div>
            </template>
  
            <component
              :is="taskFormComponent"
              v-if="taskFormComponent && !isFirstTaskNode"
              v-model="formData"
              v-bind="taskFormAttrs"
            />
            <div v-else-if="taskFormUnregistered" class="jf-muted jf-form-hint" data-testid="jf-approve-hint-form-unregistered">
              {{ ` ${tr('jf.approve.formUnregistered', { name: taskFormKey })} ` }}
            </div>
  
            <template v-if="!readonly && isDoing">
              <template v-if="isFirstTaskNode">
                <!-- 退回修改·重提直返：返回节点由引擎钉死，只给只读提示，不给"下一节点处理人" -->
                <div v-if="reapplyTarget" class="jf-reapply-hint">
                  {{ ` ${tr('jf.approve.reapplyTarget')}` }}<strong>{{ reapplyTarget.displayName }}</strong>
                </div>
                <JfInitiateExtras
                  :graph="graph"
                  :hide-operator="Boolean(reapplyTarget)"
                  v-model:cc-actors="ccActors"
                  v-model:next-operators="nextOperators"
                  v-model:apply-reason="applyReason"
                  v-model:attachment="attachment"
                />
                <div class="jf-approve-actions">
                  <button class="jf-btn jf-btn--primary" :disabled="submitting" data-testid="jf-approve-btn-reapply" @click="doReApply">{{ tr('jf.approve.btn.reapply') }}</button>
                </div>
              </template>
              <template v-else>
                <div class="jf-form-item">
                  <label class="jf-form-label">{{ tr('jf.approve.commentLabel') }}</label>
                  <!-- 征询未收齐：讲明白为什么一排按钮点不动、还差几张（issues/247） -->
                  <div v-if="countersignWaiting" class="jf-alert" style="margin-bottom:8px">
                    {{ ` ${tr('jf.approve.countersignWaiting', { a: Number(countersign?.submitted ?? 0), b: Number(countersign?.total ?? 0) })} ` }}
                  </div>
                  <!-- 协办中（issues/253）：协办行办结不驱动流程，主办保留拍板权；wait=true 未齐时办理置灰 -->
                  <div v-if="aidantActive" class="jf-alert" style="margin-bottom:8px">
                    {{ ` ${tr('jf.approve.aidantProgress', { a: Number(aidant?.submitted ?? 0), b: Number(aidant?.total ?? 0) })}` }}
                    <template v-if="aidantWaiting">{{ tr('jf.approve.aidantWaiting') }}</template>
                    <template v-else>{{ tr('jf.approve.aidantFree') }}</template>
                  </div>
                  <textarea v-model="comment" class="jf-input" rows="3" :placeholder="tr('jf.approve.commentPlaceholder')"></textarea>
                </div>
                <JfInitiateExtras
                  :graph="graph"
                  :task-id="taskId"
                  :add-sign-allowed="allowAddSign"
                  v-model:add-sign-checked="addSignChecked"
                  v-model:add-sign-operators="addSignOperators"
                  v-model:cc-actors="ccActors"
                  v-model:next-operators="nextOperators"
                />
                <div class="jf-approve-actions">
                  <button v-if="hasBtn('AGREE') && can(['wf:processTask:execute'])" class="jf-btn jf-btn--primary" :disabled="submitting || countersignWaiting || aidantWaiting" data-testid="jf-approve-btn-agree" @click="doExecute(SubmitType.AGREE)">{{ tr('jf.approve.btn.agree') }}</button>
                  <button v-if="hasBtn('REJECT') && can(['wf:processTask:execute'])" class="jf-btn jf-btn--danger" :disabled="submitting || countersignWaiting || aidantWaiting" data-testid="jf-approve-btn-reject" @click="doExecute(SubmitType.REJECT)">{{ tr('jf.approve.btn.reject') }}</button>
                  <button v-if="hasBtn('ROLLBACK') && can(['wf:processTask:execute'])" class="jf-btn jf-btn--ghost" :disabled="submitting || countersignWaiting || aidantWaiting" data-testid="jf-approve-btn-rollback" @click="doExecute(SubmitType.ROLLBACK)">{{ tr('jf.approve.btn.rollback') }}</button>
                  <button v-if="hasBtn('ROLLBACK_TO_OPERATOR') && can(['wf:processTask:execute'])" class="jf-btn jf-btn--ghost" :disabled="submitting || countersignWaiting || aidantWaiting" data-testid="jf-approve-btn-rollback-operator" @click="doExecute(SubmitType.ROLLBACK_TO_OPERATOR)">{{ tr('jf.approve.btn.rollbackOperator') }}</button>
                  <button v-if="hasBtn('COUNTERSIGN_DISAGREE') && can(['wf:processTask:execute'])" class="jf-btn jf-btn--danger" :disabled="submitting || countersignWaiting || aidantWaiting" data-testid="jf-approve-btn-countersign-disagree" @click="doCountersignDisagree">{{ tr('jf.approve.btn.countersignDisagree') }}</button>
                  <button v-if="hasBtn('JUMP') && can(['wf:processTask:execute'])" class="jf-btn jf-btn--ghost" :disabled="submitting || countersignWaiting || aidantWaiting" data-testid="jf-approve-btn-jump" @click="openJump">{{ tr('jf.approve.btn.jump') }}</button>
                  <button v-if="can(['wf:processTask:transfer'])" class="jf-btn jf-btn--ghost" :disabled="submitting" data-testid="jf-approve-btn-transfer" @click="transferVisible = true">{{ tr('jf.approve.btn.transfer') }}</button>
                  <!-- 协办（issues/253）：独立入口，不寄生在办理动作里。权限码复用 execute（规范 06 §2.6 B 案 OR） -->
                  <button v-if="can(['wf:processTask:execute'])" class="jf-btn jf-btn--ghost" :disabled="submitting" data-testid="jf-approve-btn-aidant" @click="aidantVisible = true">{{ tr('jf.approve.btn.aidant') }}</button>
                  <button v-if="hasBtn('ADD_CANDIDATE') && can(['wf:processTask:execute'])" class="jf-btn jf-btn--ghost" :disabled="submitting" data-testid="jf-approve-btn-add-candidate" @click="addCandidateVisible = true">{{ tr('jf.approve.btn.addCandidate') }}</button>
                  <!-- 征询中（无论收齐与否）都给出唯一恢复出口；未收齐时它是这儿唯一能点的 -->
                  <button v-if="countersignActive && can(['wf:processTask:execute'])" class="jf-btn jf-btn--danger" :disabled="submitting" data-testid="jf-approve-btn-countersign-revoke" @click="doRevokeCountersign">{{ tr('jf.approve.btn.revokeCountersign') }}</button>
                </div>
              </template>
            </template>
            <!-- 只读态（已办入口 / 非 DOING）：审批意见也要回显，不能只留表单 -->
            <div v-else-if="comment" class="jf-form-item">
              <label class="jf-form-label">{{ tr('jf.approve.commentLabel') }}</label>
              <div class="jf-detail-text">{{ comment }}</div>
            </div>
          </div>
  
          <!-- 流程图 -->
          <div v-show="activeKey === 'flow'">
            <div v-if="graph" class="jf-pane-flow">
              <JfFlowViewer
                :graph-data="graph"
                :high-light="highLight"
                :assignee-text-data="assigneeRows"
                height="100%"
              />
            </div>
            <div v-else class="jf-empty" data-testid="jf-approve-empty-flow">{{ tr('jf.approve.emptyFlow') }}</div>
          </div>
  
          <!-- 审批记录 -->
          <div v-show="activeKey === 'record'">
            <JfApprovalRecord :records="records" />
          </div>
        </JfTabs>
      </div>
    </template>
    <div v-else class="jf-empty" data-testid="jf-approve-empty-task">{{ tr('jf.approve.emptyTask') }}</div>

    <JfDrawer v-model:visible="jumpVisible" :title="tr('jf.approve.jumpTitle')" width="420px">
      <div v-if="jumpLoading" class="jf-loading">{{ tr('jf.approve.loading') }}</div>
      <div v-else-if="jumpNodes.length" class="jf-list">
        <button v-for="n in jumpNodes" :key="n.value" class="jf-list-item" :data-testid="`jf-approve-jump-item-${n.value}`" @click="doJump(n.value)">
          {{ n.label }}
        </button>
      </div>
      <div v-else class="jf-empty" data-testid="jf-approve-empty-jump">{{ tr('jf.approve.jumpEmpty') }}</div>
    </JfDrawer>

    <JfDrawer
      :title="tr('jf.approve.addCandidateTitle')"
      :visible="addCandidateVisible"
      width="480px"
      @update:visible="addCandidateVisible = $event"
    >
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.approve.userLabel') }}</label>
        <JfUserPicker
          v-model="actorIds"
          :task-id="taskId"
          scene="candidate"
          :placeholder="tr('jf.approve.userPlaceholder')"
        />
      </div>
      <div class="jf-drawer-actions">
        <button class="jf-btn jf-btn--ghost" data-testid="jf-approve-btn-actor-cancel" @click="addCandidateVisible = false">{{ tr('jf.approve.cancel') }}</button>
        <button class="jf-btn jf-btn--primary" :disabled="actorSaving || !actorIds.length" data-testid="jf-approve-btn-actor-confirm" @click="doActors">{{ tr('jf.approve.confirm') }}</button>
      </div>
    </JfDrawer>

    <!-- 转办（issues/115）：摘掉自己＋换上对方，同一任务不新建。与加签语义相反，故独立弹窗＋单选 -->
    <JfDrawer
      :title="tr('jf.approve.transferTitle')"
      :visible="transferVisible"
      width="480px"
      @update:visible="transferVisible = $event"
    >
      <div class="jf-alert" style="margin-bottom:8px">
        {{ ` ${tr('jf.approve.transferAlert')} ` }}
      </div>
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.approve.transferToLabel') }}</label>
        <JfUserPicker
          v-model="transferTo"
          single
          scene="surrogate"
          :placeholder="tr('jf.approve.userPlaceholder')"
        />
      </div>
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.approve.transferReasonLabel') }}</label>
        <textarea v-model="transferReason" class="jf-input" rows="3" :placeholder="tr('jf.approve.transferReasonPlaceholder')"></textarea>
      </div>
      <div class="jf-drawer-actions">
        <button class="jf-btn jf-btn--ghost" data-testid="jf-approve-btn-transfer-cancel" @click="transferVisible = false">{{ tr('jf.approve.cancel') }}</button>
        <button class="jf-btn jf-btn--primary" :disabled="transferSaving || transferTo.length !== 1" data-testid="jf-approve-btn-transfer-confirm" @click="doTransfer">{{ tr('jf.approve.confirm') }}</button>
      </div>
    </JfDrawer>

    <!-- 协办（issues/253）：派生 task_type=1 子行把"活"交出去，主办行保留、拍板权不转移。
         与转办（摘原人换人）/加签（追加参与人）语义不同 ⇒ 独立弹窗＋多选；等不等由 waitCompletion 决定 -->
    <JfDrawer
      :title="tr('jf.approve.aidantTitle')"
      :visible="aidantVisible"
      width="480px"
      @update:visible="aidantVisible = $event"
    >
      <div class="jf-alert" style="margin-bottom:8px">
        {{ ` ${tr('jf.approve.aidantAlert')} ` }}
      </div>
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.approve.aidantActorLabel') }}</label>
        <JfUserPicker
          v-model="aidantActors"
          scene="surrogate"
          :placeholder="tr('jf.approve.aidantActorPlaceholder')"
        />
      </div>
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.approve.aidantReasonLabel') }}</label>
        <textarea v-model="aidantReason" class="jf-input" rows="3" :placeholder="tr('jf.approve.aidantReasonPlaceholder')"></textarea>
      </div>
      <div class="jf-form-item">
        <label class="jf-form-label" style="display:flex;align-items:center;gap:6px;cursor:pointer">
          <input v-model="aidantWait" type="checkbox" />
          {{ `${tr('jf.approve.aidantWaitLabel')} ` }}
        </label>
        <div class="jf-muted jf-form-hint">
          {{ ` ${tr('jf.approve.aidantWaitHint')} ` }}
        </div>
      </div>
      <div class="jf-drawer-actions">
        <button class="jf-btn jf-btn--ghost" data-testid="jf-approve-btn-aidant-cancel" @click="aidantVisible = false">{{ tr('jf.approve.cancel') }}</button>
        <button class="jf-btn jf-btn--primary" :disabled="aidantSaving || !aidantActors.length" data-testid="jf-approve-btn-aidant-confirm" @click="doAidant">{{ tr('jf.approve.confirm') }}</button>
      </div>
    </JfDrawer>
  </JfDrawer>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { Component } from 'vue'
import JfDrawer from '../ui/JfDrawer.vue'
import JfTabs from '../ui/JfTabs.vue'
import JfBadge from '../ui/JfBadge.vue'
import JfFlowViewer from '../ui/JfFlowViewer.vue'
import JfUserPicker from '../ui/JfUserPicker.vue'
import JfApprovalRecord from '../ui/JfApprovalRecord.vue'
import JfInitiateExtras from '../ui/JfInitiateExtras.vue'
import { SchemaForm } from '../form-registry'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { resolveSchemaForm, schemaFormAttrs } from '../schema-form-renderer'
import { useRemoteSchema } from '../use-remote-schema'
import { SubmitType } from '../types'
import type { TaskDetail, JumpableTaskRow, HighLightData, ApprovalRecordRow, AssigneeTextRow } from '../types'
import {
  parseSchema, buildPermissionMap, findTaskNode, firstTaskNode, firstTaskFormKey,
  resolveActionBtns, isBuiltinSchemaFormKey, resolveFormSource,
  schemaFieldLabels, extractBizFormData, extractTaskFormData,
  pickReapplyTarget, stripNextOperatorKeys, nodeAllowsAddSign,
  fmtTime, stripTimeSuffix, rowTitle, rowInitiator, rowDept, rowInstanceTime,
  type ActionBtnKey, type FormSource,
} from '../helpers'
import { toast } from '../toast'
import { confirmDialog } from '../confirm'

defineOptions({ name: 'JfApproveDrawer' })

const props = withDefaults(defineProps<{
  visible: boolean
  taskId: string | null
  width?: string
  readonly?: boolean
}>(), { width: '60%', readonly: false })

const emit = defineEmits<{
  'update:visible': [v: boolean]
  changed: []
}>()

const { api, getForm, config, can } = useJeeflowUi()
const tr = useJfTranslate()
const { remoteSchema, loadRemoteSchema } = useRemoteSchema()

const loading = ref(false)
const task = ref<TaskDetail | null>(null)
/** 实例级上下文（标题/发起人/部门/时间）：任务详情出口不一定带 instanceExt，best-effort 补一份 */
const instCtx = ref<Record<string, any> | null>(null)
const highLight = ref<HighLightData | null>(null)
const records = ref<ApprovalRecordRow[]>([])
const assigneeRows = ref<AssigneeTextRow[]>([])
const formData = ref<Record<string, any>>({})
const bizFormData = ref<Record<string, any>>({})
const comment = ref('')
const submitting = ref(false)
const activeKey = ref('detail')
const bizFormRef = ref<any>(null)

const jumpVisible = ref(false)
const jumpLoading = ref(false)
const jumpNodes = ref<JumpableTaskRow[]>([])
const transferVisible = ref(false)
const transferTo = ref<string[]>([])
const transferReason = ref('')
const transferSaving = ref(false)
const addCandidateVisible = ref(false)
const actorIds = ref<string[]>([])
const actorSaving = ref(false)
// 动态协办（issues/253）：独立弹窗，多选协办人＋原因（选填）＋等待开关（缺省关）
const aidantVisible = ref(false)
const aidantActors = ref<string[]>([])
const aidantReason = ref('')
const aidantWait = ref(false)
const aidantSaving = ref(false)
const ccActors = ref<string[]>([])
const nextOperators = ref<string[]>([])
const addSignChecked = ref(false)
const addSignOperators = ref<string[]>([])
const applyReason = ref('')
const attachment = ref('')

const tabs = computed(() => [
  { key: 'detail', label: tr('jf.approve.tab.detail') },
  { key: 'flow', label: tr('jf.approve.tab.flow') },
  { key: 'record', label: tr('jf.approve.tab.record') },
])

const title = computed(() => (task.value ? tr('jf.approve.title.withName', { name: task.value.displayName }) : tr('jf.approve.title')))
const heroVars = computed<Record<string, any>>(() => {
  const d = instCtx.value
  for (const cand of [d?.ext, d?.instanceExt, d?.variables]) {
    if (cand && typeof cand === 'object' && Object.keys(cand).length) return cand
  }
  return {}
})
const approveTitle = computed(() => {
  if (!task.value) return ''
  const t = heroVars.value.autoGenTitle || heroVars.value.f_title
  return t ? stripTimeSuffix(String(t)) : rowTitle(task.value)
})
const approveNode = computed(() => (task.value ? String(task.value.displayName || '') : ''))
const approveInitiator = computed(() => {
  const name = heroVars.value.u_realName
  return name ? String(name) : task.value ? rowInitiator(task.value) : ''
})
const approveDept = computed(() => {
  const dept = heroVars.value.u_deptName
  return dept ? String(dept) : task.value ? rowDept(task.value) : ''
})
const approveTime = computed(() => {
  const t = instCtx.value?.createTime || (task.value ? rowInstanceTime(task.value) : null)
  return t ? fmtTime(t) : ''
})
const graph = computed(() => (task.value?.jsonObject as Record<string, any>) || null)
const isDoing = computed(() => task.value?.taskState === 10)
const isFirstTaskNode = computed(() => {
  const t = task.value as any
  if (t?.ext?.isFirstTaskNode || t?.isFirstTaskNode) return true
  const first = firstTaskNode(graph.value)
  return Boolean(first && (first.id === t?.taskName || first.properties?.name === t?.taskName))
})
const currentTaskNode = computed(() => {
  const t = task.value
  if (!t) return null
  return findTaskNode(graph.value, t.taskName)
    || { properties: { ...(t as any).taskModel, field: (t as any).taskModel?.ext || (t as any).taskModel?.field } }
})
/**
 * 直返返回目标（退回修改·重提直返）：只读，取自门面投影 reapplyTarget 或任务变量 `_reapplyContext`。
 * 有值时重提走 submitType=5 且不派"下一节点处理人"；无值仍是普通重新提交（申请节点出边）。
 */
const reapplyTarget = computed(() => pickReapplyTarget(task.value, graph.value))
/**
 * 后加签（可重复）显隐闸：当前节点 `properties.allowAddSign` 为真才出现「加签给下一位」组。
 * 读的是抽屉里已载的流程定义 JSON（graph），不依赖后端投影；首节点/直返重提一律不开
 * （规范 02 §4.3 禁止首任务节点配该开关，申请节点的办理是发起/重提语义）。
 */
const allowAddSign = computed(() =>
  !isFirstTaskNode.value && !reapplyTarget.value
  && nodeAllowsAddSign(graph.value, task.value?.taskName))
/**
 * 动态会签（征询模式，issues/247）投影：真身在 `processTask/detail` 出口的
 * `ext.dynamicCountersign = {active, round, total, submitted, actors}`。
 * 未收齐时主办**全部** submitType 动作置灰（owner 拍"全部置灰＋撤回接口"，暂停语义不做），
 * 唯一恢复出口是下面的「撤回动态会签」。
 */
const countersign = computed<Record<string, any> | null>(() => {
  const dc = (task.value as any)?.ext?.dynamicCountersign
  return dc && typeof dc === 'object' ? dc : null
})
const countersignActive = computed(() =>
  !!countersign.value && (countersign.value.active === true || countersign.value.active === 1))
const countersignWaiting = computed(() => {
  if (!countersignActive.value) return false
  return Number(countersign.value?.submitted ?? 0) < Number(countersign.value?.total ?? 0)
})
/**
 * 动态协办（issues/253）投影：真身在 `processTask/detail` 出口的
 * `ext.aidant = {active, round, total, submitted, actors, wait}`（规范 06 §2.7）。
 * 与征询的本质差异：征询强制等收齐，协办**等不等由发起参数 waitCompletion 决定**——
 * 只有 `wait=true` 且未办结齐时才置灰主办办理动作；`wait=false`（缺省）主办可随时拍板推进。
 * 协办行办结不驱动流程，主办行保留 ⇒ 派生成功后任务仍 DOING，只重读投影、不关抽屉。
 */
const aidant = computed<Record<string, any> | null>(() => {
  const ad = (task.value as any)?.ext?.aidant
  return ad && typeof ad === 'object' ? ad : null
})
const aidantActive = computed(() =>
  !!aidant.value && (aidant.value.active === true || aidant.value.active === 1))
const aidantWaiting = computed(() => {
  if (!aidantActive.value) return false
  const wait = aidant.value?.wait
  if (!(wait === true || wait === 1 || wait === '1' || wait === 'true')) return false
  return Number(aidant.value?.submitted ?? 0) < Number(aidant.value?.total ?? 0)
})
// 两组互斥（规范 06 §2.7：tf_addSignOperators 与 tf_nextNodeOperator 同传服务端报错）——
// 勾其一则另一组整组隐藏并清空值；隐藏不等于值消失，提交侧还要再删一次键（见 collectTf）
watch(addSignChecked, (checked) => {
  if (checked && nextOperators.value.length) nextOperators.value = []
})
watch(nextOperators, (list) => {
  if (list.length && (addSignChecked.value || addSignOperators.value.length)) {
    addSignChecked.value = false
    addSignOperators.value = []
  }
})
const parsedSchema = computed(() => parseSchema(graph.value))
const effectiveSchema = computed(() => parsedSchema.value || remoteSchema.value)
const permMap = computed(() =>
  buildPermissionMap(graph.value, currentTaskNode.value, effectiveSchema.value?.columns))
const bizLabels = computed(() => schemaFieldLabels(graph.value))
const schemaRenderer = computed(() => resolveSchemaForm(config))
const actionBtns = computed(() =>
  resolveActionBtns(currentTaskNode.value, task.value?.performType))
const bizReadonly = computed(() => {
  if (props.readonly || !isDoing.value) return true
  if (isFirstTaskNode.value) return false
  // 启用字段权限时审批节点也可按 PERMISSION_* 编辑
  return !graph.value?.enableFieldPerm
})
const applySchemaAttrs = computed(() =>
  schemaFormAttrs(schemaRenderer.value, {
    scene: 'approve',
    schema: effectiveSchema.value,
    fieldLabels: bizLabels.value,
    permissions: permMap.value,
    readonly: bizReadonly.value,
    view: bizReadonly.value,
    fieldPrefix: 'f_',
    tableName: (task.value as any)?.name || graph.value?.name,
    modelValue: bizFormData.value,
    emptyHint: tr('jf.approve.schemaEmptyHint'),
  }),
)

function hasBtn(k: ActionBtnKey): boolean {
  return actionBtns.value.includes(k)
}

const taskFormKey = computed(() => task.value?.formKey ?? '')
// 任务表单只渲染宿主注册的审批表单；不再回落 SchemaForm——
// 流程级 __schema__ 已由"申请信息"表单按字段权限渲染，回落会画出一整份绑空数据的重复表单
const taskFormComponent = computed<Component | null>(() => {
  if (!taskFormKey.value || isBuiltinSchemaFormKey(taskFormKey.value)) {
    return null
  }
  return getForm(taskFormKey.value, 'approve') ?? null
})
const taskFormAttrs = computed(() =>
  taskFormComponent.value === SchemaForm
    ? {
        schema: effectiveSchema.value,
        fieldLabels: bizLabels.value,
        permissions: permMap.value,
        readonly: props.readonly,
        fieldPrefix: 'tf_',
      }
    // 已办 / 只读入口（对齐 vben5-wf：已办的详情就是办理抽屉）走只读明细，不再渲染可编辑控件
    : { task: task.value, view: props.readonly || !isDoing.value })

/** 申请节点的 formKey 与宿主注册组件——与 InstanceDetailDrawer 同口径（办理抽屉此前缺这一路） */
const applyFormKey = computed(() => firstTaskFormKey(graph.value))
const applyFormComponent = computed<Component | null>(() => {
  const k = applyFormKey.value
  if (!k || isBuiltinSchemaFormKey(k)) return null
  return getForm(k, 'detail') ?? null
})
const bizSource = computed<FormSource>(() =>
  resolveFormSource({
    formKey: applyFormKey.value,
    registered: applyFormComponent.value,
    schema: effectiveSchema.value,
    dataCount: Object.keys(bizFormData.value).length,
  }))
/** 办理节点复用的就是申请表单本身（如"含驳回流程"task1 的 formKey=apply-form）且无申请数据可展示：
 *  下面那份可编辑表单已覆盖，不再画一份空的重复表单（dd130fa 的病灶） */
const applyAreaRedundant = computed(() =>
  Boolean(taskFormComponent.value)
  && taskFormComponent.value === applyFormComponent.value
  && !Object.keys(bizFormData.value).length)
/** 命中注册组件但没有 f_* 数据、又不是可编辑态：铺一串 "-" 会被读成"没回显"，改给一行说明 */
const bizDataEmpty = computed(() => !Object.keys(bizFormData.value).length && bizReadonly.value)
const bizHint = computed(() => {
  if (bizSource.value === 'unregistered') return tr('jf.approve.bizHint.unregistered', { name: applyFormKey.value })
  if (bizDataEmpty.value) return tr('jf.approve.bizHint.noData')
  return tr('jf.approve.bizHint.noForm')
})
/** 有 formKey 但宿主未注册 approve 表单：给可读提示，不再静默空白 */
const taskFormUnregistered = computed(() =>
  !isFirstTaskNode.value && Boolean(taskFormKey.value) && !taskFormComponent.value
  && !isBuiltinSchemaFormKey(taskFormKey.value))

watch(() => [props.visible, props.taskId] as const, async ([v, id]) => {
  if (!v || !id) return
  loading.value = true
  task.value = null
  instCtx.value = null
  highLight.value = null
  records.value = []
  assigneeRows.value = []
  formData.value = {}
  bizFormData.value = {}
  comment.value = ''
  actorIds.value = []
  aidantActors.value = []
  aidantReason.value = ''
  aidantWait.value = false
  ccActors.value = []
  nextOperators.value = []
  addSignChecked.value = false
  addSignOperators.value = []
  applyReason.value = ''
  attachment.value = ''
  activeKey.value = 'detail'
  try {
    task.value = await api.processTask.detail(id)
    // 任务级表单回显：引擎在 taskFormData 里给审批人上一轮填过的 tf_*（vben5-wf 同口径，此前零消费）
    const tf = extractTaskFormData(task.value)
    formData.value = tf
    comment.value = String(tf.tf_approvalComment ?? '')
    bizFormData.value = extractBizFormData(task.value)
    const instId = task.value.processInstanceId
    const jobs: Promise<void>[] = [
      api.processInstance.highLight(instId).then((hl) => { highLight.value = hl }).catch(() => { highLight.value = null }),
      api.processInstance.approvalRecord(instId).then((rec) => { records.value = rec }).catch(() => { records.value = [] }),
      api.processInstance.getAssigneeTextData(instId).then((rows) => { assigneeRows.value = rows }).catch(() => { assigneeRows.value = [] }),
      // 头部上下文与表单兜底同源：任务详情不带 instanceExt 的栈（如 Go demo）靠它补标题/发起人
      api.processInstance.detail(instId).then((d) => {
        instCtx.value = d as unknown as Record<string, any>
        if (!task.value?.jsonObject && d.jsonObject) {
          (task.value as any).jsonObject = d.jsonObject
        }
        const more = extractBizFormData(d)
        if (Object.keys(more).length) bizFormData.value = more
      }).catch(() => { instCtx.value = null }),
    ]
    await Promise.all(jobs)
    if (!parsedSchema.value) {
      await loadRemoteSchema((task.value as any)?.name || graph.value?.name)
    }
  } finally {
    loading.value = false
  }
}, { immediate: true })

async function openJump() {
  jumpVisible.value = true
  jumpNodes.value = []
  if (!task.value) return
  jumpLoading.value = true
  try {
    jumpNodes.value = await api.processTask.jumpAbleTaskNameList(task.value.processInstanceId)
  } catch {
    jumpNodes.value = []
  } finally {
    jumpLoading.value = false
  }
}

function collectTf(): Record<string, unknown> {
  const tf: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(formData.value)) {
    if (v === '' || v == null) continue
    tf[k.startsWith('tf_') ? k : `tf_${k}`] = v
  }
  if (comment.value.trim() && !('tf_approvalComment' in tf)) {
    tf.tf_approvalComment = comment.value.trim()
  }
  if (ccActors.value.length) tf.tf_ccActors = ccActors.value
  // 「加签给下一位」与「指定下一节点处理人」互斥（规范 06 §2.7，服务端同传报错是权威兜底）：
  // 未启用那一组的键一律删掉——整组隐藏不等于值消失，回显与残留都可能把它带进 payload
  if (allowAddSign.value && addSignChecked.value) {
    if (addSignOperators.value.length) tf.tf_addSignOperators = addSignOperators.value
    delete tf.tf_nextNodeOperator
  } else {
    if (nextOperators.value.length) tf.tf_nextNodeOperator = nextOperators.value
    delete tf.tf_addSignOperators
  }
  return tf
}

function collectBiz(): Record<string, unknown> {
  const form: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(bizFormData.value)) {
    if (v === '' || v == null) continue
    form[k.startsWith('f_') ? k : `f_${k}`] = v
  }
  if (ccActors.value.length) form.f_ccActors = ccActors.value
  if (nextOperators.value.length) form.f_nextNodeOperator = nextOperators.value
  if (applyReason.value.trim()) form.f_applyReason = applyReason.value.trim()
  if (attachment.value) form.f_attachment = attachment.value
  return form
}

async function doExecute(
  submitType: number,
  extra: Record<string, unknown> = {},
  options: { omitNextOperator?: boolean } = {},
) {
  if (!props.taskId) return
  submitting.value = true
  try {
    const extraForm = (!isFirstTaskNode.value && graph.value?.enableFieldPerm) ? collectBiz() : {}
    const payload: Record<string, unknown> = { ...collectTf(), ...extraForm, ...extra }
    // 直返重提：下一节点由引擎钉死，operator 覆写参数一个都不发（服务端本就忽略）
    if (options.omitNextOperator) stripNextOperatorKeys(payload)
    await api.processTask.execute(props.taskId, submitType as any, payload)
    toast.success(tr('jf.approve.toast.done'))
    emit('changed')
    emit('update:visible', false)
  } catch (e) {
    toast.error((e as Error).message || tr('jf.approve.toast.doneFail'))
  } finally {
    submitting.value = false
  }
}

async function doReApply() {
  const err = await bizFormRef.value?.validate?.()
  if (err) {
    toast.error(err)
    return
  }
  // submitType=5 恒定；是否剥 operator 取决于本待办有没有直返目标
  await doExecute(SubmitType.RE_APPLY, collectBiz(), { omitNextOperator: Boolean(reapplyTarget.value) })
}

function doCountersignDisagree() {
  return doExecute(SubmitType.COUNTERSIGN_DISAGREE, { countersignDisagreeFlag: true })
}

/** 撤回动态会签（issues/247）：清掉未交意见的成员行，闸门恢复。任务没办结 ⇒ 只重读投影，不关抽屉 */
async function doRevokeCountersign() {
  if (!props.taskId) return
  const confirmed = await confirmDialog({
    title: tr('jf.approve.btn.revokeCountersign'),
    message: tr('jf.approve.confirm.revoke'),
    okText: tr('jf.common.confirm'),
    cancelText: tr('jf.common.cancel'),
    danger: true,
  })
  if (!confirmed) return
  submitting.value = true
  try {
    await api.processTask.revokeDynamicCountersign(props.taskId, tr('jf.approve.revoke.reason'))
    toast.success(tr('jf.approve.toast.revoked'))
    task.value = await api.processTask.detail(props.taskId)
    const instId = task.value?.processInstanceId
    if (instId) records.value = await api.processInstance.approvalRecord(instId).catch(() => records.value)
    emit('changed')
  } catch (e) {
    toast.error((e as Error).message || tr('jf.approve.toast.revokeFail'))
  } finally {
    submitting.value = false
  }
}

async function doJump(taskName: string) {
  await doExecute(SubmitType.JUMP, { taskName })
  jumpVisible.value = false
}

async function doActors() {
  if (!props.taskId || !actorIds.value.length) return
  actorSaving.value = true
  try {
    await api.processTask.addCandidate(props.taskId, actorIds.value)
    addCandidateVisible.value = false
    actorIds.value = []
    emit('changed')
  } catch (e) {
    toast.error((e as Error).message || tr('jf.approve.toast.addCandidateFail'))
  } finally {
    actorSaving.value = false
  }
}

/**
 * 转办（issues/115）：fromActor 恒为当前登录人（引擎判 operator == fromActor，
 * 转别人的待办会被拒），toActor 单选。成功后待办已不在我名下 ⇒ 关抽屉，与办理成功同路。
 */
async function doTransfer() {
  if (!props.taskId || transferTo.value.length !== 1) return
  transferSaving.value = true
  try {
    await api.processTask.transfer(
      props.taskId, config.getOperator(), transferTo.value[0],
      transferReason.value.trim() || undefined,
    )
    toast.success(tr('jf.approve.toast.transferred'))
    transferVisible.value = false
    transferTo.value = []
    transferReason.value = ''
    emit('changed')
    emit('update:visible', false)
  } catch (e) {
    toast.error((e as Error).message || tr('jf.approve.toast.transferFail'))
  } finally {
    transferSaving.value = false
  }
}

/**
 * 动态协办（issues/253）：派生协办子行，主办行原样保留、任务仍 DOING
 * ⇒ 照征询撤回那路只重读详情/投影刷新，**不关办理抽屉**（关抽屉是"办结/转办"才走的路）。
 * operator 由 api.flow 自动注入（config.getOperator），与 transfer/recall 同口径。
 */
async function doAidant() {
  if (!props.taskId || !aidantActors.value.length) return
  aidantSaving.value = true
  try {
    await api.processTask.aidant(
      props.taskId, aidantActors.value,
      aidantReason.value.trim() || undefined,
      aidantWait.value,
    )
    toast.success(tr('jf.approve.toast.aidantDone'))
    aidantVisible.value = false
    aidantActors.value = []
    aidantReason.value = ''
    aidantWait.value = false
    task.value = await api.processTask.detail(props.taskId)
    const instId = task.value?.processInstanceId
    if (instId) records.value = await api.processInstance.approvalRecord(instId).catch(() => records.value)
    emit('changed')
  } catch (e) {
    toast.error((e as Error).message || tr('jf.approve.toast.aidantFail'))
  } finally {
    aidantSaving.value = false
  }
}
</script>
