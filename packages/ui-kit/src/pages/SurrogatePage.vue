<template>
  <div class="jf-page jf-page--list" data-testid="jf-surrogate-root">
    <h2 class="jf-page-title" :class="{ 'jf-page-title--bare': !showHeader }">
      <JfIcon v-if="showHeader" name="surrogate" :size="18" /> {{ showHeader ? tr('jf.surrogate.title') : '' }}
      <button v-if="can(['wf:processSurrogate:save'])" class="jf-btn jf-btn--primary jf-btn--sm" data-testid="jf-surrogate-btn-new" @click="openForm()">{{ tr('jf.surrogate.btn.new') }}</button>
    </h2>
    <div class="jf-list-body">
      <div v-if="loading" class="jf-loading">{{ tr('jf.surrogate.loading') }}</div>
      <div v-else-if="errorMsg" class="jf-empty" data-testid="jf-surrogate-error">{{ errorMsg }}</div>
      <template v-else>
      <table v-if="rows.length" class="jf-table" data-testid="jf-surrogate-table">
        <thead><tr><th>{{ tr('jf.surrogate.col.process') }}</th><th>{{ tr('jf.surrogate.col.target') }}</th><th>{{ tr('jf.surrogate.col.start') }}</th><th>{{ tr('jf.surrogate.col.state') }}</th><th>{{ tr('jf.surrogate.col.actions') }}</th></tr></thead>
        <tbody>
          <tr v-for="s in rows" :key="s.id" :data-testid="`jf-surrogate-row-${s.id}`">
            <td>{{ processLabel(s.processName) }}</td>
            <td><strong>{{ surrogateLabel(s.surrogate) }}</strong></td>
            <td class="jf-muted">{{ fmtTime(s.startTime, true) }} ~ {{ fmtTime(s.endTime, true) }}</td>
            <td><JfBadge :type="s.enabled === 1 ? 'done' : 'info'">{{ s.enabled === 1 ? tr('jf.surrogate.opt.enabled') : tr('jf.surrogate.opt.disabled') }}</JfBadge></td>
            <td>
              <div class="jf-btn-row">
                <button class="jf-btn jf-btn--ghost jf-btn--sm" :data-testid="`jf-surrogate-row-toggle-${s.id}`" @click="toggleEnabled(s)">{{ s.enabled === 1 ? tr('jf.surrogate.opt.disabled') : tr('jf.surrogate.opt.enabled') }}</button>
                <button class="jf-btn jf-btn--ghost jf-btn--sm" :data-testid="`jf-surrogate-row-edit-${s.id}`" @click="openForm(s)">{{ tr('jf.surrogate.row.edit') }}</button>
                <button v-if="can(['wf:processSurrogate:remove'])" class="jf-btn jf-btn--danger jf-btn--sm" :data-testid="`jf-surrogate-row-remove-${s.id}`" @click="remove(s)">{{ tr('jf.surrogate.row.remove') }}</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="jf-empty" data-testid="jf-surrogate-empty">{{ tr('jf.surrogate.empty') }}</div>

      </template>
    </div>

    <div v-if="!loading && !errorMsg && recordCount > pageSize" class="jf-pagination" data-testid="jf-surrogate-pagination">
      <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum <= 1" data-testid="jf-surrogate-page-prev" @click="go(pageNum - 1)">{{ tr('jf.surrogate.page.prev') }}</button>
      <span class="jf-muted">{{ tr('jf.surrogate.page.summary', { page: pageNum, total: totalPage, n: recordCount }) }}</span>
      <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum >= totalPage" data-testid="jf-surrogate-page-next" @click="go(pageNum + 1)">{{ tr('jf.surrogate.page.next') }}</button>
    </div>

    <!-- 新增/编辑委托 -->
    <JfDrawer v-model:visible="formVisible" :title="formId ? tr('jf.surrogate.form.title.edit') : tr('jf.surrogate.form.title.add')" width="520px">
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.surrogate.form.processName') }}</label>
        <select v-model="form.processName" class="jf-input">
          <option value="">{{ tr('jf.surrogate.allProcesses') }}</option>
          <option v-for="p in processOptions" :key="p.value" :value="p.value">{{ p.label }}</option>
        </select>
      </div>
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.surrogate.form.target') }}</label>
        <JfUserPicker v-model="surrogatePicked" scene="surrogate" :placeholder="tr('jf.surrogate.picker.placeholder')" />
      </div>
      <div class="jf-form-row">
        <div class="jf-form-item">
          <label class="jf-form-label">{{ tr('jf.surrogate.form.start') }}</label>
          <input v-model="form.startTime" class="jf-input" type="datetime-local" />
        </div>
        <div class="jf-form-item">
          <label class="jf-form-label">{{ tr('jf.surrogate.form.end') }}</label>
          <input v-model="form.endTime" class="jf-input" type="datetime-local" />
        </div>
      </div>
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.surrogate.form.state') }}</label>
        <select v-model="form.enabled" class="jf-input">
          <option :value="1">{{ tr('jf.surrogate.opt.enabled') }}</option>
          <option :value="0">{{ tr('jf.surrogate.opt.disabled') }}</option>
        </select>
      </div>
      <div class="jf-drawer-actions">
        <button class="jf-btn jf-btn--ghost" data-testid="jf-surrogate-btn-cancel" @click="formVisible = false">{{ tr('jf.surrogate.btn.cancel') }}</button>
        <button class="jf-btn jf-btn--primary" :disabled="saving" data-testid="jf-surrogate-btn-save" @click="save">{{ tr('jf.surrogate.btn.save') }}</button>
      </div>
    </JfDrawer>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import JfBadge from '../ui/JfBadge.vue'
import JfDrawer from '../ui/JfDrawer.vue'
import JfUserPicker from '../ui/JfUserPicker.vue'
import JfIcon from '../ui/JfIcon.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { fmtTime } from '../helpers'
import { toast } from '../toast'
import { confirmDialog } from '../confirm'
import type { SurrogateRow } from '../types'

defineOptions({ name: 'JfSurrogatePage' })

/** showHeader=false：宿主已有页头时隐藏组件自带的标题行，新建按钮保留 */
withDefaults(defineProps<{ showHeader?: boolean }>(), { showHeader: true })

const { api, can, adapters } = useJeeflowUi()
const tr = useJfTranslate()

const loading = ref(false)
const errorMsg = ref('')
const rows = ref<SurrogateRow[]>([])
const pageNum = ref(1)
const pageSize = 10
const recordCount = ref(0)
const totalPage = ref(0)

const formVisible = ref(false)
const formId = ref<string | null>(null)
const form = ref<Record<string, any>>({})
const saving = ref(false)
const processLabels = ref<Record<string, string>>({})
const userNames = ref<Record<string, string>>({})
const processOptions = computed(() =>
  Object.entries(processLabels.value).map(([value, label]) => ({ value, label })),
)

function processLabel(name: string | null | undefined): string {
  if (!name) return tr('jf.surrogate.allProcesses')
  return processLabels.value[name] || name
}

function surrogateLabel(id: string | null | undefined): string {
  if (!id) return '-'
  return userNames.value[id] || id
}

async function loadLookups() {
  const names = [...new Set(rows.value.map((r) => r.processName).filter(Boolean))] as string[]
  const userIds = [...new Set(rows.value.map((r) => r.surrogate).filter(Boolean))] as string[]
  const [defs, users] = await Promise.all([
    api.processDefine.page({ pageNum: 1, pageSize: 200 }).catch(() => null),
    userIds.length && adapters.getUsersByIds
      ? adapters.getUsersByIds(userIds).catch(() => [])
      : Promise.resolve([]),
  ])
  if (defs) {
    const labels: Record<string, string> = {}
    for (const d of defs.rows) labels[d.name] = d.displayName || d.name
    for (const name of names) if (!labels[name]) labels[name] = name
    processLabels.value = labels
  }
  if (users?.length) {
    userNames.value = Object.fromEntries(users.map((u) => [u.userId, u.realName]))
  }
}

// 单选语义：JfUserPicker 是数组模型，取首元素写入 form.surrogate
const surrogatePicked = computed<string[]>({
  get: () => (form.value.surrogate ? [form.value.surrogate] : []),
  set: (v) => { form.value.surrogate = v[0] ?? '' },
})

async function reload() {
  loading.value = true
  errorMsg.value = ''
  try {
    const r = await api.processSurrogate.page({ pageNum: pageNum.value, pageSize })
    rows.value = r.rows
    recordCount.value = r.recordCount
    totalPage.value = r.totalPage
    await loadLookups()
  } catch (e) {
    // 后端未注册扩展仓储时 processSurrogate/* 不可用
    errorMsg.value = tr('jf.surrogate.error.unavailable', { msg: (e as Error).message })
  } finally {
    loading.value = false
  }
}

function go(p: number) {
  pageNum.value = p
  reload()
}

function openForm(s?: SurrogateRow) {
  formId.value = s?.id ?? null
  form.value = {
    processName: s?.processName ?? '',
    surrogate: s?.surrogate ?? '',
    startTime: s?.startTime ? s.startTime.slice(0, 16) : '',
    endTime: s?.endTime ? s.endTime.slice(0, 16) : '',
    enabled: s?.enabled ?? 1,
  }
  formVisible.value = true
}

async function save() {
  if (!form.value.surrogate || !form.value.startTime || !form.value.endTime) {
    toast.error(tr('jf.surrogate.validate.required'))
    return
  }
  saving.value = true
  try {
    const payload: Record<string, any> = {
      ...form.value,
      startTime: form.value.startTime ? form.value.startTime.replace('T', ' ') + ':00' : null,
      endTime: form.value.endTime ? form.value.endTime.replace('T', ' ') + ':00' : null,
    }
    if (formId.value) payload.id = formId.value
    await api.processSurrogate.save(payload)
    toast.success(tr('jf.surrogate.toast.saved'))
    formVisible.value = false
    reload()
  } catch (e) {
    toast.error(tr('jf.surrogate.save.failed', { msg: (e as Error).message }))
  } finally {
    saving.value = false
  }
}

/** 快捷启停：facade save 带 id 时全量覆盖字段，须回传整行 */
async function toggleEnabled(s: SurrogateRow) {
  try {
    await api.processSurrogate.save({
      id: s.id,
      processName: s.processName ?? '',
      surrogate: s.surrogate,
      startTime: s.startTime,
      endTime: s.endTime,
      enabled: s.enabled === 1 ? 0 : 1,
    })
    toast.success(s.enabled === 1 ? tr('jf.surrogate.toast.disabled') : tr('jf.surrogate.toast.enabled'))
    reload()
  } catch (e) {
    toast.error(tr('jf.surrogate.action.failed', { msg: (e as Error).message }))
  }
}

async function remove(s: SurrogateRow) {
  const confirmed = await confirmDialog({
    title: tr('jf.surrogate.row.remove'),
    message: tr('jf.surrogate.confirm.remove'),
    okText: tr('jf.common.confirm'),
    cancelText: tr('jf.common.cancel'),
    danger: true,
  })
  if (!confirmed) return
  try {
    await api.processSurrogate.remove(s.id)
    toast.success(tr('jf.surrogate.toast.removed'))
    reload()
  } catch (e) {
    toast.error(tr('jf.surrogate.remove.failed', { msg: (e as Error).message }))
  }
}

onMounted(reload)

// C9：宿主可经 ref.refresh() 就地刷新，不再靠 :key 重挂载
defineExpose({ refresh: reload })
</script>
