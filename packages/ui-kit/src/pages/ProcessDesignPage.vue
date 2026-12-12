<template>
  <div class="jf-page jf-page--full jf-page--list" data-testid="jf-design-root">
    <h2 class="jf-page-title" :class="{ 'jf-page-title--bare': !showHeader }">
      <JfIcon v-if="showHeader" name="design" :size="18" /> {{ showHeader ? tr('jf.design.title') : '' }}
      <input
        v-model="keywordDisplay"
        data-testid="jf-design-search"
        class="jf-input jf-page-search"
        :placeholder="tr('jf.design.searchDisplay')"
        @keyup.enter="goSearch"
      />
      <input
        v-model="keywordName"
        data-testid="jf-design-search-name"
        class="jf-input jf-page-search"
        :placeholder="tr('jf.design.searchName')"
        @keyup.enter="goSearch"
      />
      <button v-if="can(['wf:processDesign:save'])" class="jf-btn jf-btn--primary jf-btn--sm" data-testid="jf-design-btn-new" @click="openCreate">{{ tr('jf.design.btnNew') }}</button>
      <button v-if="can(['wf:processDesign:save'])" class="jf-btn jf-btn--ghost jf-btn--sm" :title="tr('jf.design.importTitle')" data-testid="jf-design-btn-import" @click="triggerImport">{{ tr('jf.design.btnImport') }}</button>
      <button
        v-if="selectedIds.length && can(['wf:processDesign:remove'])"
        class="jf-btn jf-btn--danger jf-btn--sm"
        data-testid="jf-design-batch-remove"
        @click="removeSelected"
      >{{ tr('jf.design.batchRemove') }} ({{ selectedIds.length }})</button>
      <input ref="importInput" type="file" accept="application/json" style="display:none" @change="importJson" />
    </h2>

    <div class="jf-list-body">
      <div v-if="loading" class="jf-loading">{{ tr('jf.design.loading') }}</div>
      <div v-else-if="errorMsg" class="jf-empty" data-testid="jf-design-error">{{ errorMsg }}</div>
      <template v-else>
        <table v-if="rows.length" class="jf-table" data-testid="jf-design-table">
          <thead>
            <tr>
              <th class="jf-checkbox-cell">
                <input type="checkbox" class="jf-design-check" data-testid="jf-design-check-all" :checked="allSelected" @change="toggleAll" />
              </th>
              <th>{{ tr('jf.design.colDisplayName') }}</th>
              <th>{{ tr('jf.design.colName') }}</th>
              <th>{{ tr('jf.design.colType') }}</th>
              <th>{{ tr('jf.design.colDeploy') }}</th>
              <th>{{ tr('jf.design.colRemark') }}</th>
              <th>{{ tr('jf.design.colUpdateTime') }}</th>
              <th>{{ tr('jf.design.colActions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="d in rows" :key="d.id" :data-testid="`jf-design-row-${d.id}`">
              <td class="jf-checkbox-cell">
                <input type="checkbox" class="jf-design-check" :data-testid="`jf-design-check-${d.id}`" :checked="selectedIds.includes(d.id)" @change="toggleOne(d.id, $event)" />
              </td>
              <td><strong>{{ d.displayName }}</strong></td>
              <td class="jf-muted">{{ d.name }}</td>
              <td class="jf-muted">{{ processTypeLabel(d.type) }}</td>
              <td><JfBadge :type="d.isDeployed === 1 ? 'done' : 'info'">{{ d.isDeployed === 1 ? tr('jf.design.deployed') : tr('jf.design.notDeployed') }}</JfBadge></td>
              <td class="jf-muted">{{ d.remark || '-' }}</td>
              <td class="jf-muted">{{ fmtTime(d.updateTime || d.createTime, true) }}</td>
              <td>
                <div class="jf-btn-row">
                  <button class="jf-btn jf-btn--ghost jf-btn--sm" :data-testid="`jf-design-row-detail-${d.id}`" @click="openDetail(d)">{{ tr('jf.design.btnDetail') }}</button>
                  <button class="jf-btn jf-btn--ghost jf-btn--sm" :data-testid="`jf-design-row-design-${d.id}`" @click="openDesign(d)">{{ tr('jf.design.btnDesign') }}</button>
                  <button class="jf-btn jf-btn--ghost jf-btn--sm" :data-testid="`jf-design-row-edit-${d.id}`" @click="openEdit(d)">{{ tr('jf.design.btnEdit') }}</button>
                  <button
                    v-if="can(['wf:processDesign:deploy'])"
                    class="jf-btn jf-btn--primary jf-btn--sm"
                    :disabled="d.isDeployed === 1"
                    :title="d.isDeployed === 1 ? tr('jf.design.hintDeployed') : tr('jf.design.hintDeploy')"
                    :data-testid="`jf-design-row-deploy-${d.id}`"
                    @click="deployNew(d)"
                  >{{ tr('jf.design.btnDeploy') }}</button>
                  <button
                    v-if="can(['wf:processDesign:redeploy'])"
                    class="jf-btn jf-btn--ghost jf-btn--sm"
                    :disabled="d.isDeployed === 1"
                    :title="d.isDeployed === 1 ? tr('jf.design.hintDeployed') : tr('jf.design.hintRedeploy')"
                    :data-testid="`jf-design-row-redeploy-${d.id}`"
                    @click="redeploy(d)"
                  >{{ tr('jf.design.btnRedeploy') }}</button>
                  <button
                    v-if="can(['wf:processDesign:remove'])"
                    class="jf-btn jf-btn--danger jf-btn--sm"
                    :data-testid="`jf-design-row-remove-${d.id}`"
                    @click="remove(d)"
                  >{{ tr('jf.design.btnRemove') }}</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-else class="jf-empty" data-testid="jf-design-empty">{{ tr('jf.design.empty') }}</div>
      </template>
    </div>

    <div v-if="!loading && !errorMsg && recordCount > pageSize" class="jf-pagination" data-testid="jf-design-pagination">
      <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum <= 1" data-testid="jf-design-page-prev" @click="go(pageNum - 1)">{{ tr('jf.design.pagePrev') }}</button>
      <span class="jf-muted">{{ tr('jf.design.pageInfo', { pageNum, totalPage, recordCount }) }}</span>
      <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum >= totalPage" data-testid="jf-design-page-next" @click="go(pageNum + 1)">{{ tr('jf.design.pageNext') }}</button>
    </div>

    <!-- 基本信息：新建 / 编辑 -->
    <JfDrawer v-model:visible="metaVisible" :title="metaEditingId ? tr('jf.design.form.titleEdit') : tr('jf.design.form.titleNew')" width="520px">
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.design.form.name') }}<span class="jf-req">*</span></label>
        <input v-model="metaForm.name" class="jf-input" :placeholder="tr('jf.design.namePlaceholder')" />
      </div>
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.design.form.displayName') }}<span class="jf-req">*</span></label>
        <input v-model="metaForm.displayName" class="jf-input" :placeholder="tr('jf.design.displayNamePlaceholder')" />
      </div>
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.design.form.type') }}</label>
        <select v-model="metaForm.type" class="jf-input">
          <option v-for="opt in typeChoices" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </div>
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.design.form.icon') }}</label>
        <slot name="icon-picker" :value="metaForm.icon" :update="setMetaIcon">
          <input v-model="metaForm.icon" class="jf-input" :placeholder="tr('jf.design.form.iconPlaceholder')" />
        </slot>
      </div>
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.design.form.remark') }}</label>
        <textarea v-model="metaForm.remark" class="jf-input" rows="3" />
      </div>
      <div class="jf-drawer-actions">
        <button class="jf-btn jf-btn--ghost" data-testid="jf-design-meta-cancel" @click="metaVisible = false">{{ tr('jf.common.cancel') }}</button>
        <button class="jf-btn jf-btn--primary" :disabled="metaSaving" data-testid="jf-design-meta-save" @click="saveMeta">{{ tr('jf.design.btnSave') }}</button>
      </div>
    </JfDrawer>

    <!-- 详情：基本信息 + 流程图 -->
    <JfDrawer v-model:visible="detailVisible" :title="detail?.displayName || tr('jf.design.detailTitle')" width="820px" fill>
      <div v-if="detail" class="jf-detail-body">
        <div class="jf-design-meta">
          <div class="jf-design-meta-item"><span class="jf-muted">{{ tr('jf.design.colName') }}</span><strong>{{ detail.name }}</strong></div>
          <div class="jf-design-meta-item"><span class="jf-muted">{{ tr('jf.design.colDisplayName') }}</span><strong>{{ detail.displayName }}</strong></div>
          <div class="jf-design-meta-item"><span class="jf-muted">{{ tr('jf.design.colType') }}</span><span>{{ processTypeLabel(detail.type) || '-' }}</span></div>
          <div class="jf-design-meta-item">
            <span class="jf-muted">{{ tr('jf.design.colDeploy') }}</span>
            <JfBadge :type="detail.isDeployed === 1 ? 'done' : 'info'">{{ detail.isDeployed === 1 ? tr('jf.design.deployed') : tr('jf.design.notDeployed') }}</JfBadge>
          </div>
          <div class="jf-design-meta-item"><span class="jf-muted">{{ tr('jf.design.colRemark') }}</span><span>{{ detail.remark || '-' }}</span></div>
          <div class="jf-design-meta-item"><span class="jf-muted">{{ tr('jf.design.colUpdateTime') }}</span><span>{{ fmtTime(detail.updateTime || detail.createTime, true) }}</span></div>
        </div>
        <div v-if="detail.jsonObject" class="jf-detail-graph">
          <JfFlowViewer :graph-data="detail.jsonObject" />
        </div>
        <div v-else class="jf-empty" data-testid="jf-design-detail-empty-flow">{{ tr('jf.define.detailEmptyFlow') }}</div>
      </div>
    </JfDrawer>

    <!-- 设计器：只存内容，发布/重新发布在列表执行 -->
    <JfDrawer v-model:visible="designVisible" :title="design?.displayName || tr('jf.design.title')" width="100%" fill @close="onDesignerClosed">
      <div class="jf-designer-wrap">
        <div class="jf-designer-bar">
          <span class="jf-muted">{{ design?.isDeployed === 1 ? tr('jf.design.deployedHint') : tr('jf.design.undeployedHint') }}</span>
          <div style="flex:1"></div>
          <button class="jf-btn jf-btn--primary" :disabled="saving" data-testid="jf-design-btn-save-draft" @click="saveDraft">{{ tr('jf.design.btnSave') }}</button>
        </div>
        <div class="jf-designer-body">
          <FlowDesigner
            v-if="designVisible"
            ref="designerRef"
            v-model:value="designJson"
            v-bind="designerProps"
            @on-save="handleDesignerSave"
            @on-init="handleDesignerInit"
            @on-render="handleDesignerRender"
          />
        </div>
      </div>
    </JfDrawer>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import FlowDesigner from 'mldong-flow-designer-dingtalk'
import 'mldong-flow-designer-dingtalk/lib/style.css'
import JfBadge from '../ui/JfBadge.vue'
import JfDrawer from '../ui/JfDrawer.vue'
import JfFlowViewer from '../ui/JfFlowViewer.vue'
import JfIcon from '../ui/JfIcon.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { fmtTime } from '../helpers'
import { toast } from '../toast'
import { confirmDialog } from '../confirm'
import { useProcessTypeLabels } from '../use-process-type'
import type { DesignRow } from '../types'

defineOptions({ name: 'JfProcessDesignPage' })

/**
 * showHeader=false：宿主已有页头时隐藏组件自带的标题行，搜索/新建按钮保留。
 * hostDesignerPanels=true：宿主接管节点/流程属性面板（监听 designer-task-click /
 * designer-blank-contextmenu）；默认 false，沿用设计器内置属性面板，保证单独接入即可用。
 */
const props = withDefaults(
  defineProps<{ showHeader?: boolean; hostDesignerPanels?: boolean }>(),
  { showHeader: true, hostDesignerPanels: false },
)

const emit = defineEmits<{
  'designer-task-click': [payload: { event: any; lf: any }]
  'designer-blank-contextmenu': [payload: { event: any; lf: any }]
  'designer-init': [api: any]
  'designer-render': []
}>()

const { api, can, config } = useJeeflowUi()
const tr = useJfTranslate()
const { loadProcessTypeLabels, processTypeLabel, processTypeOptions } = useProcessTypeLabels()

const loading = ref(false)
const errorMsg = ref('')
const rows = ref<DesignRow[]>([])
const pageNum = ref(1)
const pageSize = 10
const recordCount = ref(0)
const totalPage = ref(0)
const keywordDisplay = ref('')
const keywordName = ref('')
const selectedIds = ref<string[]>([])

const importInput = ref<HTMLInputElement | null>(null)

// 基本信息
const metaVisible = ref(false)
const metaEditingId = ref<string | null>(null)
const metaSaving = ref(false)
const metaForm = reactive({ name: '', displayName: '', type: 'approval', icon: '', remark: '' })
const typeChoices = computed(() =>
  processTypeOptions.value.length
    ? processTypeOptions.value
    : [{ value: metaForm.type || 'approval', label: metaForm.type || 'approval' }],
)

// 详情
const detailVisible = ref(false)
const detail = ref<(DesignRow & { jsonObject?: any }) | null>(null)

// 设计器
const designVisible = ref(false)
const design = ref<(DesignRow & { jsonObject?: any }) | null>(null)
const designJson = ref<any>(null)
const designerRef = ref<{ getDesignerApi?: () => { getGraphData?: () => any } } | null>(null)
const designerApi = ref<any>(null)
const saving = ref(false)

const allSelected = computed(() => rows.value.length > 0 && rows.value.every((d) => selectedIds.value.includes(d.id)))

/** 设计器二开：宿主经 config.designer 注入 props / onInit / onRender；默认把节点点击与画布右键抛给宿主 */
function handleDesignerInit(apiRef: any) {
  designerApi.value = apiRef
  config.designer?.onInit?.(apiRef)
  emit('designer-init', apiRef)
}
function handleDesignerRender() {
  config.designer?.onRender?.()
  emit('designer-render')
}
function handleTaskNodeClick(event: any) {
  emit('designer-task-click', { event, lf: designerApi.value })
}
function handleBlankContextmenu(event: any) {
  emit('designer-blank-contextmenu', { event, lf: designerApi.value })
}
const defaultDndPanel = [{ type: 'snaker:task', nodeClick: handleTaskNodeClick }]
const designerProps = computed(() => ({
  mode: 'dingtalk' as const,
  ...(props.hostDesignerPanels
    ? { dndPanel: defaultDndPanel, blankContextmenu: handleBlankContextmenu }
    : {}),
  ...(config.designer?.props || {}),
}))

function triggerImport() {
  importInput.value?.click()
}

async function importJson(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!file) return
  try {
    const json = JSON.parse(await file.text())
    if (!json || typeof json !== 'object') throw new Error(tr('jf.design.importInvalidJson'))
    design.value = {
      id: '',
      name: json.name || '',
      displayName: json.displayName || tr('jf.design.importFallbackName'),
      type: json.type || 'approval',
      isDeployed: 0,
      jsonObject: json,
    }
    designJson.value = json
    designVisible.value = true
    toast.success(tr('jf.design.toastImported'))
  } catch (err) {
    toast.error((err as Error).message || tr('jf.design.importFailed'))
  }
}

async function reload() {
  loading.value = true
  errorMsg.value = ''
  try {
    const r = await api.processDesign.page({
      pageNum: pageNum.value,
      pageSize,
      orderBy: 't.update_time desc',
      ...(keywordDisplay.value.trim() ? { m_LIKE_displayName: keywordDisplay.value.trim() } : {}),
      ...(keywordName.value.trim() ? { m_LIKE_name: keywordName.value.trim() } : {}),
    })
    rows.value = r.rows
    recordCount.value = r.recordCount
    totalPage.value = r.totalPage
    selectedIds.value = []
  } catch (e) {
    // 后端未注册扩展仓储（IProcessExtRepository）时 processDesign/* 不可用
    errorMsg.value = tr('jf.design.unavailable', { message: (e as Error).message })
  } finally {
    loading.value = false
  }
}

function go(p: number) {
  pageNum.value = p
  reload()
}

function goSearch() {
  pageNum.value = 1
  reload()
}

function toggleAll(e: Event) {
  selectedIds.value = (e.target as HTMLInputElement).checked ? rows.value.map((d) => d.id) : []
}
function toggleOne(id: string, e: Event) {
  const checked = (e.target as HTMLInputElement).checked
  selectedIds.value = checked
    ? [...new Set([...selectedIds.value, id])]
    : selectedIds.value.filter((x) => x !== id)
}

function openCreate() {
  metaEditingId.value = null
  Object.assign(metaForm, { name: '', displayName: '', type: typeChoices.value[0]?.value || 'approval', icon: '', remark: '' })
  metaVisible.value = true
}

function openEdit(d: DesignRow) {
  metaEditingId.value = d.id
  Object.assign(metaForm, {
    name: d.name || '',
    displayName: d.displayName || '',
    type: d.type || 'approval',
    icon: d.icon || '',
    remark: d.remark || '',
  })
  metaVisible.value = true
}

function setMetaIcon(value: unknown) {
  metaForm.icon = String(value ?? '')
}

async function saveMeta() {
  if (!metaForm.name.trim() || !metaForm.displayName.trim()) {
    toast.error(tr('jf.design.form.required'))
    return
  }
  metaSaving.value = true
  try {
    const payload = {
      name: metaForm.name.trim(),
      displayName: metaForm.displayName.trim(),
      type: metaForm.type || 'approval',
      icon: metaForm.icon || '',
      remark: metaForm.remark || '',
    }
    if (metaEditingId.value) {
      await api.processDesign.update(metaEditingId.value, payload)
      toast.success(tr('jf.design.toastUpdated'))
    } else {
      await api.processDesign.save(payload)
      toast.success(tr('jf.design.toastCreated'))
    }
    metaVisible.value = false
    reload()
  } catch (e) {
    toast.error((e as Error).message || tr('jf.design.saveFailed'))
  } finally {
    metaSaving.value = false
  }
}

async function openDetail(d: DesignRow) {
  try {
    detail.value = { ...d, jsonObject: (await api.processDesign.detail(d.id)).jsonObject }
    detailVisible.value = true
  } catch (e) {
    toast.error(tr('jf.design.openDetailFailed', { message: (e as Error).message }))
  }
}

async function openDesign(d: DesignRow) {
  try {
    const info = await api.processDesign.detail(d.id)
    design.value = { ...d, jsonObject: info.jsonObject }
    designJson.value = info.jsonObject ? { ...info.jsonObject } : null
    designVisible.value = true
  } catch (e) {
    toast.error(tr('jf.design.openDesignFailed', { message: (e as Error).message }))
  }
}

function onDesignerClosed() {
  design.value = null
  designJson.value = null
  designerApi.value = null
  reload()
}

/** 发布：生成新流程定义（version+1，旧版本保留） */
async function deployNew(d: DesignRow) {
  const confirmed = await confirmDialog({
    title: tr('jf.design.btnDeploy'),
    message: tr('jf.design.confirmDeploy', { name: d.displayName }),
    okText: tr('jf.common.confirm'),
    cancelText: tr('jf.common.cancel'),
  })
  if (!confirmed) return
  try {
    await api.processDesign.deploy(d.id)
    toast.success(tr('jf.design.toastDeploySuccess'))
    reload()
  } catch (e) {
    toast.error((e as Error).message || tr('jf.design.deployFailed'))
  }
}

/** 重新发布：用当前设计稿覆盖最新定义（version/state 不变） */
async function redeploy(d: DesignRow) {
  const confirmed = await confirmDialog({
    title: tr('jf.design.btnRedeploy'),
    message: tr('jf.design.confirmRedeploy', { name: d.displayName }),
    okText: tr('jf.common.confirm'),
    cancelText: tr('jf.common.cancel'),
  })
  if (!confirmed) return
  try {
    await api.processDesign.redeploy(d.id)
    toast.success(tr('jf.design.toastRedeploySuccess'))
    reload()
  } catch (e) {
    toast.error((e as Error).message || tr('jf.design.deployFailed'))
  }
}

async function remove(d: DesignRow) {
  const confirmed = await confirmDialog({
    title: tr('jf.design.btnRemove'),
    message: tr('jf.design.confirmRemove', { name: d.displayName }),
    okText: tr('jf.common.confirm'),
    cancelText: tr('jf.common.cancel'),
    danger: true,
  })
  if (!confirmed) return
  try {
    await api.processDesign.remove(d.id)
    toast.success(tr('jf.design.toastRemoved'))
    reload()
  } catch (e) {
    toast.error((e as Error).message || tr('jf.design.removeFailed'))
  }
}

async function removeSelected() {
  const confirmed = await confirmDialog({
    title: tr('jf.design.batchRemove'),
    message: tr('jf.design.confirmBatchRemove', { n: selectedIds.value.length }),
    okText: tr('jf.common.confirm'),
    cancelText: tr('jf.common.cancel'),
    danger: true,
  })
  if (!confirmed) return
  try {
    await api.processDesign.remove(selectedIds.value)
    toast.success(tr('jf.design.toastRemoved'))
    reload()
  } catch (e) {
    toast.error((e as Error).message || tr('jf.design.removeFailed'))
  }
}

/** 设计器保存（@on-save）：导入稿先补建元数据，再把画布内容写入设计稿 */
async function handleDesignerSave(data: any) {
  saving.value = true
  try {
    if (!design.value?.id) {
      const r = await api.processDesign.save({
        name: design.value?.name || data?.name || 'new-flow',
        displayName: design.value?.displayName || data?.displayName || tr('jf.design.newFallbackName'),
        type: design.value?.type || data?.type || 'approval',
      })
      design.value = { ...design.value!, id: r.id, isDeployed: 0 }
    }
    // 属性面板提交只写内部树，保存前向设计器要现算数据（同 saveDraft）
    await api.processDesign.updateDefine(design.value.id, {
      ...data,
      name: design.value.name || data?.name,
      displayName: design.value.displayName || data?.displayName,
      type: design.value.type || data?.type || 'approval',
    })
    design.value.isDeployed = 0
    toast.success(tr('jf.design.toastSaved'))
    reload()
  } catch (e) {
    toast.error((e as Error).message || tr('jf.design.saveFailed'))
  } finally {
    saving.value = false
  }
}

/** 保存：以当前画布内容入库（属性面板改动需向设计器要现算数据） */
async function saveDraft() {
  await handleDesignerSave(designerRef.value?.getDesignerApi?.()?.getGraphData?.() ?? designJson.value)
}

onMounted(() => {
  loadProcessTypeLabels()
  reload()
})

// C9：宿主可经 ref.refresh() 就地刷新，不再靠 :key 重挂载
defineExpose({ refresh: reload })
</script>

<style scoped>
.jf-page-search { width: 180px; font-weight: normal; }
.jf-checkbox-cell { width: 40px; text-align: center; }
.jf-design-check { width: 15px; height: 15px; cursor: pointer; accent-color: var(--jf-primary, #1677ff); }
.jf-designer-wrap { height: 100%; min-height: 0; display: flex; flex-direction: column; }
.jf-designer-bar { display: flex; align-items: center; gap: 8px; padding: 0 2px 10px; flex-shrink: 0; }
.jf-designer-body { flex: 1; min-height: 0; }
.jf-detail-body { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.jf-design-meta {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 10px 20px; padding: 14px 16px; flex-shrink: 0;
  background: var(--jf-canvas-bg, #fafbfc); border: 1px solid var(--jf-border, #f0f0f0); border-radius: 8px;
}
.jf-design-meta-item { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.jf-detail-graph { flex: 1; min-height: 0; margin-top: 14px; }
</style>
