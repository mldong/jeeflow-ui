import { ref } from 'vue'
import { useJeeflowUi } from './provider'

export const PROCESS_TYPE_DICT = 'wf_process_type'

/** 流程类型枚举 → 宿主字典标签与下拉项（设计/定义/发起申请共用） */
export function useProcessTypeLabels() {
  const { adapters } = useJeeflowUi()
  const labels = ref<Record<string, string>>({})
  const options = ref<Array<{ label: string; value: string }>>([])

  async function loadProcessTypeLabels() {
    const getDict = adapters.getDict
    if (!getDict || Object.keys(labels.value).length) return
    try {
      const rows = await getDict(PROCESS_TYPE_DICT)
      const next: Record<string, string> = {}
      for (const row of rows || []) {
        const value = String(row.value ?? '')
        if (value) next[value] = String(row.label ?? value)
      }
      labels.value = next
      options.value = Object.entries(next).map(([value, label]) => ({ value, label }))
    } catch {
      labels.value = {}
      options.value = []
    }
  }

  function processTypeLabel(type: unknown): string {
    if (type == null || type === '') return ''
    const key = String(type)
    return labels.value[key] || key
  }

  return { loadProcessTypeLabels, processTypeLabel, processTypeOptions: options }
}
