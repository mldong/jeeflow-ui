import { ref } from 'vue'
import type { ParsedSchema } from './helpers'
import { useJeeflowUi } from './provider'

/**
 * 流程详情/办理/发起共用的宿主元数据兜底：
 * 流程 JSON 未内嵌 __schema__（现网 provider 的 detail 出口常常剥离）时，按流程名回查宿主数据模型。
 */
export function useRemoteSchema() {
  const { adapters } = useJeeflowUi()
  const remoteSchema = ref<ParsedSchema | null>(null)
  const cache = new Map<string, ParsedSchema | null>()

  async function loadRemoteSchema(tableName: string | null | undefined) {
    remoteSchema.value = null
    const name = String(tableName || '').trim()
    if (!name || !adapters.getSchema) return
    if (cache.has(name)) {
      remoteSchema.value = cache.get(name) ?? null
      return
    }
    try {
      const schema = await adapters.getSchema(name)
      const parsed = schema
        ? { layout: schema.layout, columns: schema.columns as ParsedSchema['columns'] }
        : null
      cache.set(name, parsed)
      remoteSchema.value = parsed
    } catch {
      remoteSchema.value = null
    }
  }

  return { remoteSchema, loadRemoteSchema }
}
