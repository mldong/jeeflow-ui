<template>
  <div class="jup">
    <!-- 树模式：宿主注入 listDepts 时启用（引擎候选场景仍走平铺，避免树筛选对引擎参数无效） -->
    <template v-if="treeMode">
      <div
        class="jup-trigger"
        :class="{ 'jup-trigger--disabled': disabled }"
        data-testid="jf-userpicker-trigger"
        @click="openTree"
      >
        <span v-for="uid in modelValue" :key="uid" class="jup-chip">
          {{ nameOf(uid) }}
          <i v-if="!disabled" class="jup-chip-x" @click.stop="remove(uid)">&times;</i>
        </span>
        <span v-if="!modelValue.length" class="jup-trigger__ph">
          {{ placeholder ?? tr('jf.userPicker.select') }}
        </span>
      </div>

      <JfDrawer :visible="treeOpen" :title="tr('jf.userPicker.title')" width="760px" fill @update:visible="onTreeVisible">
        <div class="jup-drawer">
          <aside class="jup-side">
            <input
              v-model="deptKeyword"
              data-testid="jf-userpicker-dept-search"
              class="jf-input jup-side__search"
              :placeholder="tr('jf.userPicker.deptSearch')"
            />
            <div
              class="jup-dept"
              :class="{ 'jup-dept--active': !selectedDept }"
              data-testid="jf-userpicker-all-depts"
              @click="selectDept(null)"
            >{{ tr('jf.userPicker.allDepts') }}</div>
            <div
              v-for="d in visibleDepts"
              :key="d.id"
              class="jup-dept"
              :class="{ 'jup-dept--active': selectedDept === d.id }"
              :style="{ paddingLeft: `${8 + d.depth * 14}px` }"
              @click="selectDept(d.id)"
            >
              <span v-if="d.hasChildren" class="jup-dept__caret" @click.stop="toggleDept(d.id)">{{ expanded.has(d.id) ? '▾' : '▸' }}</span>
              <span v-else class="jup-dept__caret"></span>
              <span class="jup-dept__name">{{ d.name }}</span>
            </div>
            <div v-if="deptsLoading" class="jup-tip">{{ tr('jf.userPicker.loading') }}</div>
            <div v-else-if="deptsError" class="jup-tip">{{ deptsError }}</div>
            <div v-else-if="!visibleDepts.length" class="jup-tip">{{ tr('jf.userPicker.deptEmpty') }}</div>
          </aside>

          <section class="jup-main">
            <div class="jup-main__bar">
              <input
                v-model="keyword"
                data-testid="jf-userpicker-search"
                class="jf-input"
                :placeholder="tr('jf.userPicker.placeholder')"
                @input="onTreeInput"
                @keyup.enter="searchNow"
              />
              <button class="jf-btn jf-btn--primary jf-btn--sm" @click="searchNow">{{ tr('jf.common.search') }}</button>
            </div>

            <div class="jup-table-wrap">
              <div v-if="loading" class="jup-tip">{{ tr('jf.userPicker.loading') }}</div>
              <div v-else-if="errorMsg" class="jup-tip">{{ errorMsg }}</div>
              <div v-else-if="!treeRows.length" class="jup-tip" data-testid="jf-userpicker-tree-empty-tip">{{ tr('jf.userPicker.noMatch') }}</div>
              <table v-else class="jup-table">
                <thead>
                  <tr>
                    <th class="jup-table__check"></th>
                    <th>{{ tr('jf.userPicker.col.name') }}</th>
                    <th>{{ tr('jf.userPicker.col.dept') }}</th>
                    <th>{{ tr('jf.userPicker.col.post') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="u in treeRows"
                    :key="u.userId"
                    :class="{ 'jup-table__row--picked': draft.includes(u.userId) }"
                    @click="toggleDraft(u)"
                  >
                    <td class="jup-table__check">
                      <input
                        :type="single ? 'radio' : 'checkbox'"
                        :checked="draft.includes(u.userId)"
                        @click.stop
                        @change="toggleDraft(u)"
                      />
                    </td>
                    <td>{{ u.realName || u.userId }}</td>
                    <td class="jup-muted">{{ u.deptName || '-' }}</td>
                    <td class="jup-muted">{{ u.postName || '-' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="treeTotal > 0" class="jup-pager">
              <button
                class="jf-btn jf-btn--ghost jf-btn--sm"
                data-testid="jf-userpicker-page-prev"
                :disabled="pageNum <= 1"
                @click="goPage(pageNum - 1)"
              >{{ tr('jf.userPicker.prev') }}</button>
              <span class="jup-muted">{{ tr('jf.userPicker.page', { page: pageNum, total: totalPage }) }}</span>
              <button
                class="jf-btn jf-btn--ghost jf-btn--sm"
                data-testid="jf-userpicker-page-next"
                :disabled="pageNum >= totalPage"
                @click="goPage(pageNum + 1)"
              >{{ tr('jf.userPicker.next') }}</button>
              <select v-model.number="pageSize" class="jf-input jup-pager__size" @change="loadUsers(1)">
                <option v-for="n in PAGE_SIZES" :key="n" :value="n">{{ tr('jf.common.pageSize', { n }) }}</option>
              </select>
            </div>

            <div class="jup-footer">
              <span class="jup-muted">{{ tr('jf.userPicker.selected', { n: draft.length }) }}</span>
              <span class="jup-footer__actions">
                <button class="jf-btn jf-btn--ghost" data-testid="jf-userpicker-cancel" @click="closeTree">{{ tr('jf.common.cancel') }}</button>
                <button class="jf-btn jf-btn--primary" data-testid="jf-userpicker-confirm" @click="confirmTree">{{ tr('jf.common.confirm') }}</button>
              </span>
            </div>
          </section>
        </div>
      </JfDrawer>
    </template>

    <!-- 平铺模式：原有内联联想（未注入 listDepts 或引擎候选场景） -->
    <template v-else>
      <!-- 选择框：已选 chips + 搜索输入 -->
      <div class="jup-box" :class="{ 'jup-box--focus': focused }" @click="focusInput">
        <span v-for="uid in modelValue" :key="uid" class="jup-chip">
          {{ nameOf(uid) }}
          <i v-if="!disabled" class="jup-chip-x" @click.stop="remove(uid)">&times;</i>
        </span>
        <input
          ref="inputEl"
          v-model="keyword"
          data-testid="jf-userpicker-input" class="jup-input"
          :placeholder="modelValue.length ? '' : (placeholder ?? tr('jf.userPicker.placeholder'))"
          :disabled="disabled"
          @focus="onFocus"
          @blur="onBlur"
          @input="onInput"
        />
      </div>
      <!-- 搜索结果下拉 -->
      <div v-if="focused" class="jup-pop" @mousedown.prevent>
        <div v-if="searching" class="jup-tip">{{ tr('jf.userPicker.searching') }}</div>
        <div v-else-if="errorMsg" class="jup-tip" data-testid="jf-userpicker-error-tip">{{ errorMsg }}</div>
        <div v-else-if="!results.length" class="jup-tip" data-testid="jf-userpicker-empty-tip">{{ tr('jf.userPicker.noMatch') }}</div>
        <template v-else>
          <div
            v-for="u in results"
            :key="u.userId"
            class="jup-item"
            @click="pick(u)"
          >
            <span class="jup-item-avatar">{{ (u.realName || u.userId || '?').slice(0, 1) }}</span>
            <span class="jup-item-main">
              <span class="jup-item-name">{{ u.realName || u.userId }}</span>
              <span v-if="u.deptName || u.postName" class="jup-item-sub">
                {{ [u.deptName, u.postName].filter(Boolean).join(' · ') }}
              </span>
            </span>
          </div>
        </template>
        <div v-if="!searching && !errorMsg && useEngine && flatTotal > FLAT_PAGE_SIZE" class="jup-pager">
          <button
            class="jf-btn jf-btn--ghost jf-btn--sm"
            data-testid="jf-userpicker-flat-prev"
            :disabled="flatPageNum <= 1"
            @click="goFlatPage(flatPageNum - 1)"
          >{{ tr('jf.userPicker.prev') }}</button>
          <span class="jup-muted">{{ tr('jf.userPicker.page', { page: flatPageNum, total: flatTotalPage }) }}</span>
          <button
            class="jf-btn jf-btn--ghost jf-btn--sm"
            data-testid="jf-userpicker-flat-next"
            :disabled="flatPageNum >= flatTotalPage"
            @click="goFlatPage(flatPageNum + 1)"
          >{{ tr('jf.userPicker.next') }}</button>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch } from 'vue'
import JfDrawer from './JfDrawer.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import type { JeeflowUserPickerScene, JeeflowUserRow, JeeflowDeptRow } from '../adapters'

defineOptions({ name: 'JfUserPicker' })

const props = withDefaults(defineProps<{
  /** 已选 userId 列表（v-model） */
  modelValue?: string[]
  /** 任务上下文：scene=candidate/nextOperator 时走 candidatePage */
  taskId?: string | null
  /** 选人场景；有 taskId 时默认 candidate，否则 cc */
  scene?: JeeflowUserPickerScene
  /** 流程 JSON selectUserApi，透传给 adapters.listUsers */
  apiHint?: string
  placeholder?: string
  disabled?: boolean
  /** 单选：选中新人即替换已选（转办这类一对一交接用；多人场景保持默认 false） */
  single?: boolean
  /** 部门树开关：宿主注入 listDepts 时生效；false 强制平铺，引擎候选场景始终平铺 */
  showDeptTree?: boolean
}>(), {
  modelValue: () => [],
  taskId: null,
  apiHint: '',
  disabled: false,
  single: false,
  showDeptTree: true,
})

const emit = defineEmits<{
  'update:modelValue': [v: string[]]
  change: [v: string[]]
}>()

const PAGE_SIZES = [10, 20, 50]

const { api, adapters } = useJeeflowUi()
const tr = useJfTranslate()

const inputEl = ref<HTMLInputElement | null>(null)
const keyword = ref('')
const focused = ref(false)
const searching = ref(false)
const errorMsg = ref('')
const results = ref<Array<Record<string, any>>>([])
const nameCache = reactive<Record<string, string>>({})
const pickedNames = reactive<Record<string, string>>({})

let timer: ReturnType<typeof setTimeout> | null = null

const scene = computed<JeeflowUserPickerScene>(() =>
  props.scene || (props.taskId ? 'candidate' : 'cc'),
)
/** 引擎候选池的 m_ 白名单不认识部门过滤参数 ⇒ 该场景强制平铺，避免"树点了没反应" */
const useEngine = computed(() =>
  !!props.taskId && (scene.value === 'candidate' || scene.value === 'nextOperator'),
)
const FLAT_PAGE_SIZE = 10
const flatPageNum = ref(1)
const flatTotal = ref(0)
const flatTotalPage = computed(() => Math.max(1, Math.ceil(flatTotal.value / FLAT_PAGE_SIZE)))
const treeMode = computed(() => props.showDeptTree && !!adapters.listDepts && !useEngine.value)

// ── 树模式状态 ──
const treeOpen = ref(false)
const depts = ref<JeeflowDeptRow[]>([])
const deptsLoaded = ref(false)
const deptsLoading = ref(false)
const deptsError = ref('')
const deptKeyword = ref('')
const expanded = reactive(new Set<string>())
const selectedDept = ref<string | null>(null)
const loading = ref(false)
const treeRows = ref<JeeflowUserRow[]>([])
const allRows = ref<JeeflowUserRow[]>([])
const serverPaged = ref(false)
const treeTotal = ref(0)
const pageNum = ref(1)
const pageSize = ref(10)
const draft = ref<string[]>([])

const totalPage = computed(() => Math.max(1, Math.ceil(treeTotal.value / pageSize.value)))

interface FlatDept { id: string; name: string; depth: number; hasChildren: boolean }
const visibleDepts = computed<FlatDept[]>(() => {
  const kw = deptKeyword.value.trim().toLowerCase()
  const out: FlatDept[] = []
  const walk = (nodes: JeeflowDeptRow[], depth: number, parentVisible: boolean) => {
    for (const n of nodes) {
      const children = n.children ?? []
      const matched = !kw || String(n.name).toLowerCase().includes(kw)
      if (kw) {
        if (matched) out.push({ id: n.id, name: n.name, depth, hasChildren: children.length > 0 })
      } else if (parentVisible) {
        out.push({ id: n.id, name: n.name, depth, hasChildren: children.length > 0 })
      }
      walk(children, depth + 1, kw ? true : parentVisible && expanded.has(n.id))
    }
  }
  walk(depts.value, 0, true)
  return out
})

function nameOf(uid: string): string {
  return pickedNames[uid] || nameCache[uid] || uid
}

function clearTimer() {
  if (timer) { clearTimeout(timer); timer = null }
}

// ── 平铺模式 ──
function focusInput() {
  if (!props.disabled) inputEl.value?.focus()
}

function onFocus() {
  focused.value = true
  search(1)
}

function onBlur() {
  focused.value = false
  keyword.value = ''
}

function onInput() {
  clearTimer()
  timer = setTimeout(() => search(1), 300)
}

watch(() => props.modelValue.slice(), async (ids) => {
  const missing = ids.filter((id) => id && !nameCache[id])
  if (!missing.length || !adapters.getUsersByIds) return
  try {
    const rows = await adapters.getUsersByIds(missing)
    for (const u of rows) if (u?.userId && u?.realName) nameCache[u.userId] = u.realName
  } catch { /* 回显失败仍显示 userId */ }
}, { immediate: true })

/** 平铺检索：candidate/nextOperator+taskId → candidatePage；否则宿主 adapters.listUsers */
async function search(p = 1) {
  searching.value = true
  errorMsg.value = ''
  try {
    const kw = keyword.value.trim()
    let rows: JeeflowUserRow[] = []
    if (useEngine.value) {
      const r = await api.processTask.candidatePage(props.taskId!, {
        ...(kw ? { keywords: kw } : {}),
        pageNum: p, pageSize: FLAT_PAGE_SIZE,
      })
      rows = r.rows as JeeflowUserRow[]
      flatPageNum.value = p
      flatTotal.value = Number(r.recordCount ?? rows.length)
    } else if (adapters.listUsers) {
      rows = await adapters.listUsers(kw, {
        scene: scene.value,
        taskId: props.taskId,
        apiHint: props.apiHint || undefined,
      })
      flatPageNum.value = 1
      flatTotal.value = rows.length
    } else {
      errorMsg.value = tr('jf.userPicker.noUserSource')
    }
    for (const u of rows) if (u?.realName) nameCache[u.userId] = u.realName
    results.value = rows.filter((u) => !props.modelValue.includes(u.userId))
  } catch (e) {
    errorMsg.value = (e as Error).message || tr('jf.userPicker.searchFail')
    results.value = []
  } finally {
    searching.value = false
  }
}

function goFlatPage(p: number) {
  if (p < 1 || p > flatTotalPage.value) return
  search(p)
}

function pick(u: Record<string, any>) {
  const next = props.single ? [u.userId] : [...props.modelValue, u.userId]
  emit('update:modelValue', next)
  emit('change', next)
  keyword.value = ''
  results.value = results.value.filter((x) => x.userId !== u.userId)
  inputEl.value?.focus()
}

function remove(uid: string) {
  const next = props.modelValue.filter((x) => x !== uid)
  draft.value = draft.value.filter((x) => x !== uid)
  emit('update:modelValue', next)
  emit('change', next)
}

// ── 树模式 ──
async function openTree() {
  if (props.disabled) return
  draft.value = [...props.modelValue]
  for (const id of props.modelValue) if (nameCache[id]) pickedNames[id] = nameCache[id]
  keyword.value = ''
  deptKeyword.value = ''
  errorMsg.value = ''
  selectedDept.value = null
  pageNum.value = 1
  treeOpen.value = true
  if (!deptsLoaded.value) await loadDepts()
  await loadUsers(1)
}

function onTreeVisible(v: boolean) {
  if (!v) treeOpen.value = false
}

function closeTree() {
  treeOpen.value = false
}

async function loadDepts() {
  if (!adapters.listDepts) return
  deptsLoading.value = true
  deptsError.value = ''
  try {
    depts.value = await adapters.listDepts()
    deptsLoaded.value = true
    for (const d of depts.value) if (d.children?.length) expanded.add(d.id)
  } catch (e) {
    deptsError.value = (e as Error).message || tr('jf.userPicker.searchFail')
  } finally {
    deptsLoading.value = false
  }
}

function toggleDept(id: string) {
  if (expanded.has(id)) expanded.delete(id)
  else expanded.add(id)
}

function selectDept(id: string | null) {
  selectedDept.value = id
  if (id) expanded.add(id)
  loadUsers(1)
}

function onTreeInput() {
  clearTimer()
  timer = setTimeout(() => loadUsers(1), 300)
}

function searchNow() {
  clearTimer()
  loadUsers(1)
}

async function loadUsers(p = 1) {
  loading.value = true
  errorMsg.value = ''
  const kw = keyword.value.trim()
  const deptIds = selectedDept.value ? [selectedDept.value] : []
  try {
    if (adapters.pageUsers) {
      const r = await adapters.pageUsers({
        keyword: kw,
        deptIds,
        pageNum: p,
        pageSize: pageSize.value,
        scene: scene.value,
        taskId: props.taskId,
        apiHint: props.apiHint || undefined,
      })
      pageNum.value = p
      treeRows.value = r.rows
      treeTotal.value = r.recordCount
      serverPaged.value = true
      for (const u of r.rows) if (u?.realName) nameCache[u.userId] = u.realName
    } else if (adapters.listUsers) {
      const rows = await adapters.listUsers(kw, {
        scene: scene.value,
        taskId: props.taskId,
        apiHint: props.apiHint || undefined,
        deptIds,
      })
      allRows.value = rows
      treeTotal.value = rows.length
      serverPaged.value = false
      for (const u of rows) if (u?.realName) nameCache[u.userId] = u.realName
      applyClientPage(1)
    } else {
      errorMsg.value = tr('jf.userPicker.noUserSource')
    }
  } catch (e) {
    errorMsg.value = (e as Error).message || tr('jf.userPicker.searchFail')
    treeRows.value = []
    treeTotal.value = 0
  } finally {
    loading.value = false
  }
}

function applyClientPage(p: number) {
  pageNum.value = p
  const start = (p - 1) * pageSize.value
  treeRows.value = allRows.value.slice(start, start + pageSize.value)
}

function goPage(p: number) {
  if (p < 1 || p > totalPage.value) return
  pageNum.value = p
  if (serverPaged.value) loadUsers(p)
  else applyClientPage(p)
}

function toggleDraft(u: JeeflowUserRow) {
  if (props.single) {
    draft.value = [u.userId]
  } else {
    draft.value = draft.value.includes(u.userId)
      ? draft.value.filter((x) => x !== u.userId)
      : [...draft.value, u.userId]
  }
  if (u.realName) pickedNames[u.userId] = u.realName
}

function confirmTree() {
  for (const id of draft.value) if (pickedNames[id]) nameCache[id] = pickedNames[id]
  const next = [...draft.value]
  emit('update:modelValue', next)
  emit('change', next)
  treeOpen.value = false
}
</script>

<style scoped>
.jup { position: relative; }
.jup-chip {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 2px 8px; border-radius: 4px; font-size: 12px;
  background: var(--jf-chip-bg, #f0f5ff); color: var(--jf-primary, #1677ff);
}
.jup-chip-x { font-style: normal; cursor: pointer; opacity: .7; }
.jup-chip-x:hover { opacity: 1; }

/* 树模式触发器 */
.jup-trigger {
  display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
  padding: 5px 10px; border: 1px solid var(--jf-border, #d9d9d9); border-radius: 6px;
  background: var(--jf-bg, #fff); cursor: pointer; min-height: 36px;
}
.jup-trigger:hover { border-color: var(--jf-primary, #1677ff); }
.jup-trigger--disabled { background: var(--jf-hover, #f5f7fa); cursor: not-allowed; opacity: .7; }
.jup-trigger__ph { font-size: 13px; color: var(--jf-text-muted, #999); }

/* 抽屉：左部门树 + 右用户表 */
.jup-drawer { display: flex; flex-direction: row; gap: 12px; flex: 1; min-height: 0; }
.jup-side {
  width: 200px; flex-shrink: 0; overflow-y: auto;
  border-right: 1px solid var(--jf-border, #eef0f3); padding-right: 10px;
}
.jup-side__search { width: 100%; margin-bottom: 8px; }
.jup-dept {
  display: flex; align-items: center; gap: 4px; padding: 6px 8px;
  border-radius: 6px; cursor: pointer; font-size: 13px; color: var(--jf-text-2, #4b5563);
}
.jup-dept:hover { background: var(--jf-hover, #f5f7fa); }
.jup-dept--active { background: var(--jf-primary-soft, #e8f1ff); color: var(--jf-primary, #1677ff); }
.jup-dept__caret { width: 12px; flex-shrink: 0; color: var(--jf-muted, #98a2b3); font-size: 11px; }
.jup-dept__name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.jup-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10px; }
.jup-main__bar { display: flex; gap: 8px; }
.jup-table-wrap { flex: 1; min-height: 0; overflow-y: auto; }
.jup-table { width: 100%; border-collapse: collapse; }
.jup-table th, .jup-table td {
  padding: 9px 10px; text-align: left; font-size: 13px;
  border-bottom: 1px solid var(--jf-border, #eef0f3);
}
.jup-table th { background: var(--jf-hover, #fafafa); font-weight: 600; color: var(--jf-text-2, #4b5563); }
.jup-table tbody tr { cursor: pointer; }
.jup-table tbody tr:hover { background: var(--jf-hover, #f5f7fa); }
.jup-table__row--picked { background: var(--jf-primary-soft, #e8f1ff); }
.jup-table__check { width: 36px; }
.jup-check { width: 36px; }

.jup-pager { display: flex; align-items: center; gap: 8px; }
.jup-pager .jup-muted { font-size: 12px; }
.jup-pager__size { width: 104px; height: 28px; padding: 0 6px; }
.jup-footer {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  border-top: 1px solid var(--jf-border, #eef0f3); padding-top: 12px;
}
.jup-footer__actions { display: flex; gap: 8px; }

/* 平铺模式 */
.jup-box {
  display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
  padding: 5px 10px; border: 1px solid var(--jf-border, #d9d9d9); border-radius: 6px;
  background: var(--jf-bg, #fff); cursor: text; min-height: 36px;
}
.jup-box--focus { border-color: var(--jf-primary, #1677ff); }
.jup-input { flex: 1; min-width: 80px; border: none; outline: none; font-size: 13px; padding: 2px 0; }
.jup-pop {
  position: absolute; left: 0; right: 0; top: calc(100% + 4px); z-index: 20;
  background: var(--jf-bg, #fff); border: 1px solid var(--jf-border, #f0f0f0); border-radius: 8px;
  box-shadow: var(--jf-shadow-md, 0 6px 16px rgba(0, 0, 0, .08)); max-height: 260px; overflow-y: auto; padding: 4px;
}
.jup-tip { padding: 12px; font-size: 13px; color: var(--jf-text-muted, #999); text-align: center; }
.jup-item { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 6px; cursor: pointer; }
.jup-item:hover { background: var(--jf-hover-bg, #f5f7fa); }
.jup-item-avatar {
  width: 28px; height: 28px; border-radius: 50%; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  background: var(--jf-primary-soft, #e6f0ff); color: var(--jf-primary, #1677ff); font-size: 13px;
}
.jup-item-main { display: flex; flex-direction: column; min-width: 0; }
.jup-item-name { font-size: 13px; color: var(--jf-text, #1f1f1f); }
.jup-item-sub { font-size: 12px; color: var(--jf-text-muted, #999); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.jup-muted { color: var(--jf-muted, #98a2b3); }
</style>
