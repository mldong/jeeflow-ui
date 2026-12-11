<template>
  <div class="jf-page" data-testid="jf-mine-root">
    <h2 class="jf-page-title" :class="{ 'jf-page-title--bare': !showHeader }">
      <JfIcon v-if="showHeader" name="mine" :size="18" /> {{ showHeader ? tr('jf.mine.title') : '' }}
      <input
        v-model="keyword"
        data-testid="jf-mine-search" class="jf-input jf-page-search"
        :placeholder="tr('jf.mine.search.placeholder')"
        @keyup.enter="goSearch"
      />
      <input
        v-model="keywordCode"
        data-testid="jf-mine-search-code" class="jf-input jf-page-search"
        :placeholder="tr('jf.mine.search.codePlaceholder')"
        @keyup.enter="goSearch"
      />
    </h2>
    <div v-if="loading" class="jf-loading">{{ tr('jf.mine.loading') }}</div>
    <template v-else>
      <table v-if="rows.length" class="jf-table" data-testid="jf-mine-table">
        <thead><tr><th>ID</th><th>{{ tr('jf.mine.col.process') }}</th><th>{{ tr('jf.mine.col.title') }}</th><th>{{ tr('jf.mine.col.dept') }}</th><th>{{ tr('jf.mine.col.post') }}</th><th>{{ tr('jf.mine.col.state') }}</th><th>{{ tr('jf.mine.col.time') }}</th><th>{{ tr('jf.mine.col.actions') }}</th></tr></thead>
        <tbody>
          <tr v-for="i in rows" :key="i.id" :data-testid="`jf-mine-row-${i.id}`">
            <td class="jf-muted">{{ i.id }}</td>
            <td>{{ i.displayName || i.processDefineDisplayName }}</td>
            <td>{{ rowTitle(i) }}</td>
            <td class="jf-muted">{{ rowDept(i) }}</td>
            <td class="jf-muted">{{ rowPost(i) }}</td>
            <td><JfBadge :type="stateBadgeType(i.state)">{{ stateLabel(i.state, tr) }}</JfBadge></td>
            <td class="jf-muted">{{ fmtTime(i.createTime, true) }}</td>
            <td>
              <div class="jf-btn-row">
                <button class="jf-btn jf-btn--ghost jf-btn--sm" :data-testid="`jf-mine-row-detail-${i.id}`" @click="openDetail(i.id)">{{ tr('jf.mine.row.detail') }}</button>
                <button v-if="can(['wf:processInstance:withdraw']) && i.state === 10" class="jf-btn jf-btn--ghost jf-btn--sm" :data-testid="`jf-mine-row-withdraw-${i.id}`" @click="withdraw(i)">{{ tr('jf.mine.row.withdraw') }}</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="jf-empty" data-testid="jf-mine-empty">{{ tr('jf.mine.empty') }}</div>

      <div v-if="recordCount > pageSize" class="jf-pagination" data-testid="jf-mine-pagination">
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum <= 1" data-testid="jf-mine-page-prev" @click="go(pageNum - 1)">{{ tr('jf.mine.page.prev') }}</button>
        <span class="jf-muted">{{ tr('jf.mine.page.summary', { page: pageNum, total: totalPage, n: recordCount }) }}</span>
        <button class="jf-btn jf-btn--ghost jf-btn--sm" :disabled="pageNum >= totalPage" data-testid="jf-mine-page-next" @click="go(pageNum + 1)">{{ tr('jf.mine.page.next') }}</button>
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
import { fmtTime, stateLabel, stateBadgeType, rowTitle, rowDept, rowPost } from '../helpers'
import { toast } from '../toast'
import type { InstanceRow } from '../types'

defineOptions({ name: 'JfMyInstancePage' })

/** showHeader=false：宿主已有页头时隐藏组件自带的标题行，搜索框保留 */
withDefaults(defineProps<{ showHeader?: boolean }>(), { showHeader: true })

const { api, can } = useJeeflowUi()
const tr = useJfTranslate()

const loading = ref(false)
const rows = ref<InstanceRow[]>([])
const pageNum = ref(1)
const pageSize = 10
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
      pageNum: pageNum.value, pageSize,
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

<style scoped>
.jf-page-search { width: 220px; margin-left: auto; font-weight: normal; }
</style>
