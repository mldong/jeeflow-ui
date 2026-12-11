<template>
  <div class="jf-page jf-page--full" data-testid="jf-design-root" :class="{ 'jf-page--designing': designing }">
    <h2 class="jf-page-title" :class="{ 'jf-page-title--bare': !showHeader }">
      <JfIcon v-if="showHeader" name="design" :size="18" /> {{ showHeader ? tr('jf.design.title') : '' }}
      <input
        v-model="keyword"
        data-testid="jf-design-search" class="jf-input jf-page-search"
        :placeholder="tr('jf.design.searchPlaceholder')"
        @keyup.enter="goSearch"
      />
      <button v-if="can(['wf:processDesign:save'])" class="jf-btn jf-btn--primary jf-btn--sm" data-testid="jf-design-btn-new" @click="createNew">{{ tr('jf.design.btnNew') }}</button>
      <button v-if="can(['wf:processDesign:save'])" class="jf-btn jf-btn--ghost jf-btn--sm" :title="tr('jf.design.importTitle')" data-testid="jf-design-btn-import" @click="triggerImport">{{ tr('jf.design.btnImport') }}</button>
      <input ref="importInput" type="file" accept="application/json" style="display:none" @change="importJson" />
    </h2>

    <!-- 设计列表 -->
    <template v-if="!designing">
      <div v-if="loading" class="jf-loading">{{ tr('jf.design.loading') }}</div>
      <div v-else-if="errorMsg" class="jf-empty" data-testid="jf-design-error">{{ errorMsg }}</div>
      <template v-else>
        <table v-if="rows.length" class="jf-table" data-testid="jf-design-table">
          <thead><tr><th>{{ tr('jf.design.colName') }}</th><th>{{ tr('jf.design.colDisplayName') }}</th><th>{{ tr('jf.design.colType') }}</th><th>{{ tr('jf.design.colDeploy') }}</th><th>{{ tr('jf.design.colUpdateTime') }}</th><th>{{ tr('jf.design.colActions') }}</th></tr></thead>
          <tbody>
            <tr v-for="d in rows" :key="d.id" :data-testid="`jf-design-row-${d.id}`">
              <td class="jf-muted">{{ d.name }}</td>
              <td><strong>{{ d.displayName }}</strong></td>
              <td class="jf-muted">{{ d.type }}</td>
              <td><JfBadge :type="d.isDeployed === 1 ? 'done' : 'info'">{{ d.isDeployed === 1 ? tr('jf.design.deployed') : tr('jf.design.notDeployed') }}</JfBadge></td>
              <td class="jf-muted">{{ fmtTime(d.updateTime || d.createTime, true) }}</td>
              <td>
                <div class="jf-btn-row">
                  <button class="jf-btn jf-btn--ghost jf-btn--sm" :data-testid="`jf-design-row-edit-${d.id}`" @click="edit(d)">{{ tr('jf.design.btnEdit') }}</button>
                  <!-- 已部署 → 重新发布（redeploy，对齐 E2E S8）；未部署 → 首发 -->
                  <button
                    v-if="can(['wf:processDesign:deploy'])"
                    class="jf-btn jf-btn--primary jf-btn--sm"
                    :data-testid="`jf-design-row-deploy-${d.id}`"
                    @click="deploy(d)"
                  >{{ d.isDeployed === 1 ? tr('jf.design.btnRedeploy') : tr('jf.design.btnDeploy') }}</button>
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

        <div v-if="recordCount > pageSize" class="jf-pagination" data-testid="jf-design-pagination">
          <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum <= 1" data-testid="jf-design-page-prev" @click="go(pageNum - 1)">{{ tr('jf.design.pagePrev') }}</button>
          <span class="jf-muted">{{ tr('jf.design.pageInfo', { pageNum, totalPage, recordCount }) }}</span>
          <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum >= totalPage" data-testid="jf-design-page-next" @click="go(pageNum + 1)">{{ tr('jf.design.pageNext') }}</button>
        </div>
      </template>
    </template>

    <!-- 设计器（编辑模式：mldong-flow-designer-dingtalk） -->
    <div v-else class="jf-designer-wrap">
      <div class="jf-designer-bar">
        <input v-model="designName" class="jf-input" :placeholder="tr('jf.design.namePlaceholder')" style="width:200px" />
        <input v-model="designDisplayName" class="jf-input" :placeholder="tr('jf.design.displayNamePlaceholder')" style="width:200px" />
        <span class="jf-muted" style="font-size:13px">{{ design?.isDeployed === 1 ? tr('jf.design.deployedHint') : tr('jf.design.undeployedHint') }}</span>
        <div style="flex:1"></div>
        <button class="jf-btn jf-btn--ghost" data-testid="jf-design-btn-back" @click="designing = false; reload()">{{ tr('jf.design.btnBack') }}</button>
        <button class="jf-btn jf-btn--ghost" :disabled="saving" data-testid="jf-design-btn-save-draft" @click="saveDraft">{{ tr('jf.design.btnSaveDraft') }}</button>
        <button class="jf-btn jf-btn--primary" :disabled="saving" data-testid="jf-design-btn-save-deploy" @click="saveAndDeploy">{{ tr('jf.design.btnSaveDeploy') }}</button>
      </div>
      <div class="jf-designer-body">
        <FlowDesigner
          v-if="designing"
          ref="designerRef"
          v-model:value="designJson"
          v-bind="designerProps"
          @on-save="handleDesignerSave"
          @on-init="handleDesignerInit"
          @on-render="handleDesignerRender"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import FlowDesigner from 'mldong-flow-designer-dingtalk'
import 'mldong-flow-designer-dingtalk/lib/style.css'
import JfBadge from '../ui/JfBadge.vue'
import JfIcon from '../ui/JfIcon.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { fmtTime } from '../helpers'
import { toast } from '../toast'
import type { DesignRow } from '../types'

defineOptions({ name: 'JfProcessDesignPage' })

/** showHeader=false：宿主已有页头时隐藏组件自带的标题行，搜索/新建按钮保留 */
withDefaults(defineProps<{ showHeader?: boolean }>(), { showHeader: true })

const { api, can, config } = useJeeflowUi()
const tr = useJfTranslate()

/** 设计器二开：宿主通过 config.designer 注入 props / onInit / onRender（见 JeeflowDesignerExtension） */
const designerProps = computed(() => ({
  mode: 'dingtalk' as const,
  ...(config.designer?.props || {}),
}))
function handleDesignerInit(api: any) {
  config.designer?.onInit?.(api)
}
function handleDesignerRender() {
  config.designer?.onRender?.()
}

const loading = ref(false)
const errorMsg = ref('')
const rows = ref<DesignRow[]>([])
const pageNum = ref(1)
const pageSize = 10
const recordCount = ref(0)
const totalPage = ref(0)
const keyword = ref('')

// 设计器状态
const designing = ref(false)
const design = ref<DesignRow & { jsonObject?: any } | null>(null)
const designName = ref('')
const designDisplayName = ref('')
const designJson = ref<any>(null)
const designerRef = ref<{ getDesignerApi?: () => { getGraphData?: () => any } } | null>(null)
const saving = ref(false)
const importInput = ref<HTMLInputElement | null>(null)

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
    design.value = { id: '', name: json.name || '', displayName: json.displayName || '', type: json.type || 'approval', isDeployed: 0, jsonObject: json }
    designName.value = json.name || 'imported'
    designDisplayName.value = json.displayName || tr('jf.design.importFallbackName')
    designJson.value = json
    designing.value = true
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
      pageNum: pageNum.value, pageSize, orderBy: 't.update_time desc',
      ...(keyword.value.trim() ? { m_LIKE_displayName: keyword.value.trim() } : {}),
    })
    rows.value = r.rows
    recordCount.value = r.recordCount
    totalPage.value = r.totalPage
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

async function createNew() {
  design.value = { id: '', name: '', displayName: '', type: 'approval', isDeployed: 0, jsonObject: null }
  designName.value = ''
  designDisplayName.value = ''
  designJson.value = null
  designing.value = true
}

async function edit(d: DesignRow) {
  const detail = await api.processDesign.detail(d.id)
  design.value = { ...d, jsonObject: detail.jsonObject }
  designName.value = d.name
  designDisplayName.value = d.displayName
  // 设计器 v-model 数据：取最新设计稿内容（含 name/displayName/type 补齐）
  designJson.value = detail.jsonObject ? { ...detail.jsonObject } : null
  designing.value = true
}

/** 发布/重新发布：未部署走 deploy；已部署走 redeploy（改版重发布，对齐 E2E S8） */
async function deploy(d: DesignRow) {
  const re = d.isDeployed === 1
  if (!window.confirm(re
    ? tr('jf.design.confirmRedeploy', { name: d.displayName })
    : tr('jf.design.confirmDeploy', { name: d.displayName }))) return
  try {
    if (re) await api.processDesign.redeploy(d.id)
    else await api.processDesign.deploy(d.id)
    toast.success(re ? tr('jf.design.toastRedeploySuccess') : tr('jf.design.toastDeploySuccess'))
    reload()
  } catch (e) {
    toast.error((e as Error).message || tr('jf.design.deployFailed'))
  }
}

async function remove(d: DesignRow) {
  if (!window.confirm(tr('jf.design.confirmRemove', { name: d.displayName }))) return
  try {
    await api.processDesign.remove(d.id)
    toast.success(tr('jf.design.toastRemoved'))
    reload()
  } catch (e) {
    toast.error((e as Error).message || tr('jf.design.removeFailed'))
  }
}

/** 设计器保存（@on-save）：先确保设计存在（新建先 save 拿 id），再 updateDefine 存草稿 */
async function handleDesignerSave(data: any) {
  saving.value = true
  try {
    if (!design.value?.id) {
      const r = await api.processDesign.save({
        name: designName.value || data?.name || 'new-flow',
        displayName: designDisplayName.value || data?.displayName || tr('jf.design.newFallbackName'),
        type: data?.type || 'approval',
      })
      design.value = { ...design.value!, id: r.id, isDeployed: 0 }
    } else {
      await api.processDesign.update(design.value.id, {
        name: designName.value, displayName: designDisplayName.value,
      })
    }
    // 内容快照：流程 JSON（name/displayName/type 与顶部输入对齐）
    await api.processDesign.updateDefine(design.value.id, {
      ...data,
      name: designName.value || data?.name,
      displayName: designDisplayName.value || data?.displayName,
      type: data?.type || design.value?.type || 'approval',
    })
    reload()
  } finally {
    saving.value = false
  }
}

/** 保存草稿：以当前画布内容入库（未进设计器时仅保存基本信息） */
async function saveDraft() {
  if (designJson.value) {
    // 设计器属性面板提交只写内部树，刻意不往 v-model 同步（DingTalkDesigner 的 closeEditPanel 不调 syncToGraph）
    // ⇒ 直接存 v-model 会把面板里改过的节点属性（含 reapplyMode）整批丢掉，保存前向设计器要现算数据
    await handleDesignerSave(designerRef.value?.getDesignerApi?.()?.getGraphData?.() ?? designJson.value)
  } else {
    saving.value = true
    try {
      if (!design.value?.id) {
        const r = await api.processDesign.save({
          name: designName.value || 'new-flow',
          displayName: designDisplayName.value || tr('jf.design.newFallbackName'),
          type: 'approval',
        })
        design.value = { ...design.value!, id: r.id, isDeployed: 0 }
      } else {
        await api.processDesign.update(design.value.id, {
          name: designName.value, displayName: designDisplayName.value,
        })
      }
      reload()
    } finally {
      saving.value = false
    }
  }
}

/** 保存并发布：画布内容入库 + 生成流程定义（version+1） */
async function saveAndDeploy() {
  await saveDraft()
  if (design.value?.id) {
    try {
      await api.processDesign.deploy(design.value.id)
      toast.success(tr('jf.design.toastDeploySuccess'))
      reload()
    } catch (e) {
      toast.error((e as Error).message || tr('jf.design.deployFailed'))
    }
  }
}

onMounted(reload)

// C9：宿主可经 ref.refresh() 就地刷新，不再靠 :key 重挂载
defineExpose({ refresh: reload })
</script>

<style scoped>
.jf-page-search { width: 220px; font-weight: normal; }
</style>
