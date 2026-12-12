<template>
  <div class="jf-page jf-page--list" data-testid="jf-mine-root">
    <div class="jf-page-head">
      <div v-if="showHeader" class="jf-page-head__titles">
        <span class="jf-page-head__icon"><JfIcon name="mine" :size="18" /></span>
        <h2 class="jf-page-head__title">{{ tr('jf.mine.title') }}</h2>
        <span class="jf-page-head__count">{{ recordCount }}</span>
      </div>
      <div class="jf-searchbar" data-testid="jf-mine-searchbar">
        <div class="jf-search__field">
          <JfIcon name="search" :size="14" class="jf-search__icon" />
          <input
            v-model="keyword"
            data-testid="jf-mine-search" class="jf-input jf-search__input"
            :placeholder="tr('jf.mine.search.placeholder')"
            @keyup.enter="goSearch"
          />
        </div>
        <div class="jf-search__field">
          <JfIcon name="search" :size="14" class="jf-search__icon" />
          <input
            v-model="keywordCode"
            data-testid="jf-mine-search-code" class="jf-input jf-search__input"
            :placeholder="tr('jf.mine.search.codePlaceholder')"
            @keyup.enter="goSearch"
          />
        </div>
        <button class="jf-btn jf-btn--primary jf-btn--sm" data-testid="jf-mine-search-btn" @click="goSearch">{{ tr('jf.common.search') }}</button>
        <button class="jf-btn jf-btn--ghost jf-btn--sm" data-testid="jf-mine-search-reset" @click="resetSearch">{{ tr('jf.common.reset') }}</button>
        <button class="jf-icon-btn" data-testid="jf-mine-refresh" :title="tr('jf.common.refresh')" @click="reload"><JfIcon name="refresh" :size="15" /></button>
      </div>
    </div>

    <div class="jf-list-body">
      <div v-if="loading" class="jf-skeleton-list">
        <div v-for="n in 3" :key="n" class="jf-skeleton"></div>
      </div>
      <template v-else>
      <div v-if="rows.length" class="jf-rows" data-testid="jf-mine-table">
        <JfApprovalRow
          v-for="i in rows" :key="i.id" :data-testid="`jf-mine-row-${i.id}`"
          :avatar="rowInitiator(i)" :title="rowTitle(i)"
          :status="stateLabel(i.state, tr)" :status-type="stateBadgeType(i.state)"
          :summary="rowSummary(i)"
          :meta="[i.businessNo || '', rowInitiator(i), rowDept(i)]"
          :time="relTime(i.createTime, tr)" :time-title="fmtTime(i.createTime)"
          @open="openDetail(i.id)"
        >
          <template #actions>
            <button class="jf-link-btn" :data-testid="`jf-mine-row-detail-${i.id}`" @click="openDetail(i.id)">{{ tr('jf.mine.row.detail') }}</button>
            <button v-if="can(['wf:processInstance:withdraw']) && i.state === 10" class="jf-link-btn jf-link-btn--danger" :data-testid="`jf-mine-row-withdraw-${i.id}`" @click="withdraw(i)">{{ tr('jf.mine.row.withdraw') }}</button>
          </template>
        </JfApprovalRow>
      </div>
        <div v-else class="jf-empty-box" data-testid="jf-mine-empty">
          <span class="jf-empty-box__icon"><JfIcon name="mine" :size="22" /></span>
          <span>{{ tr('jf.mine.empty') }}</span>
        </div>
      </template>
    </div>

    <div v-if="!loading && recordCount > 0" class="jf-pagination" data-testid="jf-mine-pagination">
      <span class="jf-pager__info">{{ tr('jf.mine.page.summary', { page: pageNum, total: totalPage, n: recordCount }) }}</span>
      <div class="jf-pager__nav">
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum <= 1" data-testid="jf-mine-page-prev" @click="go(pageNum - 1)">{{ tr('jf.mine.page.prev') }}</button>
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum >= totalPage" data-testid="jf-mine-page-next" @click="go(pageNum + 1)">{{ tr('jf.mine.page.next') }}</button>
        <select v-model.number="pageSize" class="jf-input jf-page-size" data-testid="jf-mine-page-size" @change="go(1)">
          <option v-for="n in PAGE_SIZES" :key="n" :value="n">{{ tr('jf.common.pageSize', { n }) }}</option>
        </select>
      </div>
    </div>

    <InstanceDetailDrawer v-model:visible="detailVisible" :instance-id="detailInstanceId" @changed="reload" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import JfIcon from '../ui/JfIcon.vue'
import JfApprovalRow from '../ui/JfApprovalRow.vue'
import InstanceDetailDrawer from '../drawers/InstanceDetailDrawer.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { fmtTime, stateLabel, stateBadgeType, rowTitle, rowSummary, rowInitiator, rowDept, relTime } from '../helpers'
import { toast } from '../toast'
import { confirmDialog } from '../confirm'
import type { InstanceRow } from '../types'

defineOptions({ name: 'JfMyInstancePage' })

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

const detailVisible = ref(false)
const detailInstanceId = ref<string | null>(null)

async function reload() {
  loading.value = true
  try {
    const r = await api.processInstance.page({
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
    toast.error((e as Error).message || tr('jf.mine.error.load'))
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

function openDetail(id: string) {
  detailInstanceId.value = id
  detailVisible.value = true
}

async function withdraw(row: InstanceRow) {
  const confirmed = await confirmDialog({
    title: tr('jf.mine.row.withdraw'),
    message: tr('jf.mine.confirm.withdraw'),
    okText: tr('jf.common.confirm'),
    cancelText: tr('jf.common.cancel'),
    danger: true,
  })
  if (!confirmed) return
  try {
    await api.processInstance.withdraw(row.id)
    toast.success(tr('jf.mine.toast.withdrawn'))
    reload()
  } catch (e) {
    // 撤回可能因实例已办结/已被办理而失败（负向路径），提示后端原因
    toast.error(tr('jf.mine.withdraw.failed', { msg: (e as Error).message }))
  }
}

onMounted(reload)

// C9：宿主可经 ref.refresh() 就地刷新，不再靠 :key 重挂载
defineExpose({ refresh: reload })
</script>
