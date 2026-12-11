<template>
  <div class="jf-page" data-testid="jf-mine-root">
    <h2 v-if="showHeader" class="jf-page-title"><JfIcon name="mine" :size="18" /> {{ tr('jf.mine.title') }}</h2>
    <div class="jf-searchbar" data-testid="jf-mine-searchbar">
      <div class="jf-field">
        <label>{{ tr('jf.mine.search.nameLabel') }}</label>
        <input
          v-model="keyword"
          data-testid="jf-mine-search" class="jf-input"
          :placeholder="tr('jf.mine.search.placeholder')"
          @keyup.enter="goSearch"
        />
      </div>
      <div class="jf-field">
        <label>{{ tr('jf.mine.search.codeLabel') }}</label>
        <input
          v-model="keywordCode"
          data-testid="jf-mine-search-code" class="jf-input"
          :placeholder="tr('jf.mine.search.codePlaceholder')"
          @keyup.enter="goSearch"
        />
      </div>
      <button class="jf-btn jf-btn--primary jf-btn--sm" data-testid="jf-mine-search-btn" @click="goSearch">{{ tr('jf.common.search') }}</button>
      <button class="jf-btn jf-btn--ghost jf-btn--sm" data-testid="jf-mine-search-reset" @click="resetSearch">{{ tr('jf.common.reset') }}</button>
    </div>
    <div v-if="loading" class="jf-loading">{{ tr('jf.mine.loading') }}</div>
    <template v-else>
      <div class="jf-tablebar">
        <span>{{ tr('jf.common.total', { n: recordCount }) }}</span>
        <button class="jf-btn jf-btn--ghost jf-btn--sm" data-testid="jf-mine-refresh" @click="reload">{{ tr('jf.common.refresh') }}</button>
      </div>
      <table v-if="rows.length" class="jf-table" data-testid="jf-mine-table">
        <thead>
          <tr><th>{{ tr('jf.mine.col.title') }}</th><th>{{ tr('jf.mine.col.summary') }}</th><th>{{ tr('jf.mine.col.process') }}</th><th>{{ tr('jf.mine.col.time') }}</th><th>{{ tr('jf.mine.col.dept') }}</th><th>{{ tr('jf.mine.col.post') }}</th><th>{{ tr('jf.mine.col.state') }}</th><th>{{ tr('jf.mine.col.actions') }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="i in rows" :key="i.id" :data-testid="`jf-mine-row-${i.id}`">
            <td class="jf-cell-ellipsis" :title="rowTitle(i)">{{ rowTitle(i) }}</td>
            <td class="jf-muted">{{ rowSummary(i) }}</td>
            <td>{{ i.displayName || i.processDefineDisplayName }}</td>
            <td class="jf-muted">{{ fmtTime(i.createTime) }}</td>
            <td class="jf-muted">{{ rowDept(i) }}</td>
            <td class="jf-muted">{{ rowPost(i) }}</td>
            <td><JfBadge :type="stateBadgeType(i.state)">{{ stateLabel(i.state, tr) }}</JfBadge></td>
            <td>
              <div class="jf-link-row">
                <button class="jf-link-btn" :data-testid="`jf-mine-row-detail-${i.id}`" @click="openDetail(i.id)">{{ tr('jf.mine.row.detail') }}</button>
                <button v-if="can(['wf:processInstance:withdraw']) && i.state === 10" class="jf-link-btn jf-link-btn--danger" :data-testid="`jf-mine-row-withdraw-${i.id}`" @click="withdraw(i)">{{ tr('jf.mine.row.withdraw') }}</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="jf-empty" data-testid="jf-mine-empty">{{ tr('jf.mine.empty') }}</div>

      <div v-if="recordCount > 0" class="jf-pagination" data-testid="jf-mine-pagination">
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum <= 1" data-testid="jf-mine-page-prev" @click="go(pageNum - 1)">{{ tr('jf.mine.page.prev') }}</button>
        <span class="jf-muted">{{ tr('jf.mine.page.summary', { page: pageNum, total: totalPage, n: recordCount }) }}</span>
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum >= totalPage" data-testid="jf-mine-page-next" @click="go(pageNum + 1)">{{ tr('jf.mine.page.next') }}</button>
        <select v-model.number="pageSize" class="jf-input jf-page-size" data-testid="jf-mine-page-size" @change="go(1)">
          <option v-for="n in PAGE_SIZES" :key="n" :value="n">{{ tr('jf.common.pageSize', { n }) }}</option>
        </select>
      </div>
    </template>

    <InstanceDetailDrawer v-model:visible="detailVisible" :instance-id="detailInstanceId" @changed="reload" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import JfBadge from '../ui/JfBadge.vue'
import JfIcon from '../ui/JfIcon.vue'
import InstanceDetailDrawer from '../drawers/InstanceDetailDrawer.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { fmtTime, stateLabel, stateBadgeType, rowTitle, rowSummary, rowDept, rowPost } from '../helpers'
import { toast } from '../toast'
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
  if (!window.confirm(tr('jf.mine.confirm.withdraw'))) return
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
