<template>
  <div class="jf-page" data-testid="jf-cc-root">
    <h2 v-if="showHeader" class="jf-page-title"><JfIcon name="cc" :size="18" /> {{ tr('jf.cc.title') }}</h2>
    <div class="jf-searchbar" data-testid="jf-cc-searchbar">
      <div class="jf-field">
        <label>{{ tr('jf.cc.search.nameLabel') }}</label>
        <input
          v-model="keyword"
          data-testid="jf-cc-search" class="jf-input"
          :placeholder="tr('jf.cc.searchPlaceholder')"
          @keyup.enter="goSearch"
        />
      </div>
      <div class="jf-field">
        <label>{{ tr('jf.cc.search.codeLabel') }}</label>
        <input
          v-model="keywordCode"
          data-testid="jf-cc-search-code" class="jf-input"
          :placeholder="tr('jf.cc.searchCodePlaceholder')"
          @keyup.enter="goSearch"
        />
      </div>
      <button class="jf-btn jf-btn--primary jf-btn--sm" data-testid="jf-cc-search-btn" @click="goSearch">{{ tr('jf.common.search') }}</button>
      <button class="jf-btn jf-btn--ghost jf-btn--sm" data-testid="jf-cc-search-reset" @click="resetSearch">{{ tr('jf.common.reset') }}</button>
    </div>
    <div v-if="loading" class="jf-loading">{{ tr('jf.cc.loading') }}</div>
    <template v-else>
      <div class="jf-tablebar">
        <span>{{ tr('jf.common.total', { n: recordCount }) }}</span>
        <button class="jf-btn jf-btn--ghost jf-btn--sm" data-testid="jf-cc-refresh" @click="reload">{{ tr('jf.common.refresh') }}</button>
      </div>
      <table v-if="rows.length" class="jf-table" data-testid="jf-cc-table">
        <thead>
          <tr><th>{{ tr('jf.cc.col.title') }}</th><th>{{ tr('jf.cc.col.summary') }}</th><th>{{ tr('jf.cc.col.initiator') }}</th><th>{{ tr('jf.cc.col.time') }}</th><th>{{ tr('jf.cc.col.dept') }}</th><th>{{ tr('jf.cc.col.post') }}</th><th>{{ tr('jf.cc.col.instanceState') }}</th><th>{{ tr('jf.cc.col.readState') }}</th><th>{{ tr('jf.cc.col.action') }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="i in rows" :key="i.id" :data-testid="`jf-cc-row-${i.id}`">
            <td class="jf-cell-ellipsis" :title="rowTitle(i)">{{ rowTitle(i) }}</td>
            <td class="jf-muted">{{ rowSummary(i) }}</td>
            <td>{{ rowInitiator(i) }}</td>
            <td class="jf-muted">{{ fmtTime(i.createTime) }}</td>
            <td class="jf-muted">{{ rowDept(i) }}</td>
            <td class="jf-muted">{{ rowPost(i) }}</td>
            <td><JfBadge :type="stateBadgeType(i.state)">{{ stateLabel(i.state, tr) }}</JfBadge></td>
            <td>
              <JfBadge :type="readIds.has(i.id) ? 'done' : 'doing'">
                {{ readIds.has(i.id) ? tr('jf.cc.read') : tr('jf.cc.unread') }}
              </JfBadge>
            </td>
            <td>
              <div class="jf-link-row">
                <button class="jf-link-btn" :data-testid="`jf-cc-row-detail-${i.id}`" @click="openDetail(i.id)">{{ tr('jf.cc.detail') }}</button>
                <button
                  v-if="can(['wf:processInstance:createCCInstance'])"
                  class="jf-link-btn"
                  :data-testid="`jf-cc-row-cc-${i.id}`"
                  @click="openCc(i.id)"
                >{{ tr('jf.cc.ccOthers') }}</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="jf-empty" data-testid="jf-cc-empty">{{ tr('jf.cc.empty') }}</div>

      <div v-if="recordCount > 0" class="jf-pagination" data-testid="jf-cc-pagination">
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum <= 1" data-testid="jf-cc-page-prev" @click="go(pageNum - 1)">{{ tr('jf.cc.page.prev') }}</button>
        <span class="jf-muted">{{ pageNum }}/{{ totalPage }}{{ tr('jf.cc.page.count', { n: recordCount }) }}</span>
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum >= totalPage" data-testid="jf-cc-page-next" @click="go(pageNum + 1)">{{ tr('jf.cc.page.next') }}</button>
        <select v-model.number="pageSize" class="jf-input jf-page-size" data-testid="jf-cc-page-size" @change="go(1)">
          <option v-for="n in PAGE_SIZES" :key="n" :value="n">{{ tr('jf.common.pageSize', { n }) }}</option>
        </select>
      </div>
    </template>

    <InstanceDetailDrawer v-model:visible="detailVisible" :instance-id="detailInstanceId" @changed="reload" />

    <!-- 手动抄送（行级：针对具体实例） -->
    <JfDrawer v-model:visible="ccVisible" :title="tr('jf.cc.drawerTitle')" width="480px">
      <div class="jf-form-item">
        <label class="jf-form-label">{{ tr('jf.cc.userLabel') }}</label>
        <JfUserPicker v-model="ccIds" scene="cc" :placeholder="tr('jf.cc.userPlaceholder')" />
      </div>
      <div class="jf-drawer-actions">
        <button class="jf-btn jf-btn--ghost" data-testid="jf-cc-btn-cancel" @click="ccVisible = false">{{ tr('jf.cc.cancel') }}</button>
        <button class="jf-btn jf-btn--primary" :disabled="ccSaving || !ccIds.length" data-testid="jf-cc-btn-confirm" @click="doCc">{{ tr('jf.cc.confirm') }}</button>
      </div>
    </JfDrawer>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import JfBadge from '../ui/JfBadge.vue'
import JfDrawer from '../ui/JfDrawer.vue'
import JfUserPicker from '../ui/JfUserPicker.vue'
import JfIcon from '../ui/JfIcon.vue'
import InstanceDetailDrawer from '../drawers/InstanceDetailDrawer.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { fmtTime, stateLabel, stateBadgeType, rowTitle, rowSummary, rowInitiator, rowDept, rowPost } from '../helpers'
import { toast } from '../toast'
import type { InstanceRow } from '../types'

defineOptions({ name: 'JfCcListPage' })

/** showHeader=false：宿主已有页头时隐藏组件自带的标题行，搜索栏保留 */
withDefaults(defineProps<{ showHeader?: boolean }>(), { showHeader: true })

const PAGE_SIZES = [10, 20, 50]

const { api, can } = useJeeflowUi()
const tr = useJfTranslate()

const loading = ref(false)
const rows = ref<InstanceRow[]>([])
const pageNum = ref(1)
const pageSize = ref(10)
const recordCount = ref(0)
const totalPage = ref(0)
const keyword = ref('')
const keywordCode = ref('')
/** 已读实例集合（ccList 出口不带 cc.state：打开详情标已读后本地维护） */
const readIds = reactive(new Set<string>())

const detailVisible = ref(false)
const detailInstanceId = ref<string | null>(null)

const ccVisible = ref(false)
const ccTargetId = ref<string | null>(null)
const ccIds = ref<string[]>([])
const ccSaving = ref(false)

async function reload() {
  loading.value = true
  try {
    const r = await api.processInstance.ccList({
      pageNum: pageNum.value, pageSize: pageSize.value,
      ...(keyword.value.trim()
        ? { m_pd_LIKE_displayName: keyword.value.trim() } : {}),
      ...(keywordCode.value.trim()
        ? { m_pd_LIKE_name: keywordCode.value.trim() } : {}),
    })
    rows.value = r.rows
    recordCount.value = r.recordCount
    totalPage.value = r.totalPage
  } catch (e) {
    toast.error((e as Error).message || tr('jf.cc.loadFail'))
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

function resetSearch() {
  keyword.value = ''
  keywordCode.value = ''
  goSearch()
}

/** 打开详情：先 updateCCStatus 标已读（后端落库）再展示 */
async function openDetail(id: string) {
  try {
    await api.processInstance.updateCCStatus(id)
    readIds.add(id)
  } catch { /* 标已读失败不阻塞查看 */ }
  detailInstanceId.value = id
  detailVisible.value = true
}

function openCc(instanceId: string) {
  ccTargetId.value = instanceId
  ccIds.value = []
  ccVisible.value = true
}

async function doCc() {
  if (!ccTargetId.value || !ccIds.value.length) return
  ccSaving.value = true
  try {
    await api.processInstance.createCCInstance(ccTargetId.value, ccIds.value)
    toast.success(tr('jf.cc.success'))
    ccVisible.value = false
    ccIds.value = []
  } catch (e) {
    toast.error((e as Error).message || tr('jf.cc.fail'))
  } finally {
    ccSaving.value = false
  }
}

onMounted(reload)

// C9：宿主可经 ref.refresh() 就地刷新，不再靠 :key 重挂载
defineExpose({ refresh: reload })
</script>
