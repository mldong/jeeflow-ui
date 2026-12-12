<template>
  <JfDrawer :visible="visible" :title="drawerTitle" :width="width" fill @update:visible="emit('update:visible', $event)">
    <div v-if="loading" class="jf-loading">{{ tr('jf.start.loading') }}</div>
    <template v-else>
      <JfTabs v-model="activeKey" :tabs="tabs" data-testid="jf-start-root">
        <div v-show="activeKey === 'form'">
          <component
            :is="formComponent"
            v-if="formComponent"
            ref="formRef"
            v-model="formData"
            v-bind="formExtraAttrs"
            @submit="doStart"
          />
          <JfInitiateExtras
            :graph="graph"
            v-model:cc-actors="ccActors"
            v-model:next-operators="nextOperators"
            v-model:apply-reason="applyReason"
            v-model:attachment="attachment"
          />
          <div class="jf-drawer-actions" data-testid="jf-start-actions">
            <button class="jf-btn jf-btn--ghost" data-testid="jf-start-btn-cancel" @click="emit('update:visible', false)">{{ tr('jf.start.btn.cancel') }}</button>
            <button v-if="can(['wf:processDefine:startAndExecute'])" class="jf-btn jf-btn--primary" :disabled="starting" data-testid="jf-start-btn-start" @click="doStart">
              {{ starting ? tr('jf.start.btn.starting') : tr('jf.start.btn.start') }}
            </button>
          </div>
        </div>
        <div v-show="activeKey === 'flow'">
          <div v-if="graph" class="jf-pane-flow">
            <JfFlowViewer :graph-data="graph" height="100%" />
          </div>
          <div v-else class="jf-empty" data-testid="jf-start-empty-flow">{{ tr('jf.start.empty.flow') }}</div>
        </div>
      </JfTabs>
    </template>
  </JfDrawer>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { Component } from 'vue'
import JfDrawer from '../ui/JfDrawer.vue'
import JfTabs from '../ui/JfTabs.vue'
import JfFlowViewer from '../ui/JfFlowViewer.vue'
import JfInitiateExtras from '../ui/JfInitiateExtras.vue'
import { useJeeflowUi, useJfTranslate } from '../provider'
import { resolveSchemaForm, schemaFormAttrs } from '../schema-form-renderer'
import { useRemoteSchema } from '../use-remote-schema'
import {
  firstTaskFormKey, firstTaskNode, parseSchema, buildPermissionMap,
  isBuiltinSchemaFormKey, schemaFieldLabels,
} from '../helpers'
import { toast } from '../toast'

defineOptions({ name: 'JfStartDrawer' })

const props = withDefaults(defineProps<{
  visible: boolean
  define?: Record<string, any> | null
  title?: string
  width?: string
}>(), { width: '60%' })

const emit = defineEmits<{
  'update:visible': [v: boolean]
  started: [instanceId: string]
}>()

const { api, getForm, can, config } = useJeeflowUi()
const tr = useJfTranslate()
const { remoteSchema, loadRemoteSchema } = useRemoteSchema()

const loading = ref(false)
const starting = ref(false)
const activeKey = ref('form')
const tabs = [
  { key: 'form', label: tr('jf.start.tab.form') },
  { key: 'flow', label: tr('jf.start.tab.flow') },
]
const formKey = ref('')
const formData = ref<Record<string, any>>({})
const graph = ref<Record<string, any> | null>(null)
const formRef = ref<any>(null)
const ccActors = ref<string[]>([])
const nextOperators = ref<string[]>([])
const applyReason = ref('')
const attachment = ref('')

const drawerTitle = computed(() =>
  props.define?.displayName
    ? tr('jf.start.title', { name: props.define.displayName })
    : (props.title ?? tr('jf.start.drawerTitle')))

const parsedSchema = computed(() => parseSchema(graph.value))
const effectiveSchema = computed(() => parsedSchema.value || remoteSchema.value)
const permMap = computed(() => buildPermissionMap(graph.value, firstTaskNode(graph.value), effectiveSchema.value?.columns))

const schemaRenderer = computed(() => resolveSchemaForm(config))
const registeredForm = computed<Component | null>(() => {
  if (formKey.value && !isBuiltinSchemaFormKey(formKey.value)) {
    return getForm(formKey.value, 'start')
  }
  return null
})
const formComponent = computed<Component>(() =>
  registeredForm.value ?? schemaRenderer.value.component,
)

const formExtraAttrs = computed(() => {
  if (registeredForm.value) return {}
  return schemaFormAttrs(schemaRenderer.value, {
    scene: 'start',
    schema: effectiveSchema.value,
    fieldLabels: schemaFieldLabels(graph.value),
    permissions: permMap.value,
    readonly: false,
    view: false,
    fieldPrefix: 'f_',
    tableName: props.define?.name || graph.value?.name,
    modelValue: formData.value,
  })
})

watch(() => props.visible, async (v) => {
  if (!v) return
  formKey.value = ''
  formData.value = {}
  graph.value = null
  activeKey.value = 'form'
  ccActors.value = []
  nextOperators.value = []
  applyReason.value = ''
  attachment.value = ''
  if (!props.define) return
  loading.value = true
  try {
    let g = props.define.jsonObject
    const defineId = props.define.processDefineId || props.define.id
    if (!g && defineId) {
      const d = await api.processDefine.detail(defineId)
      g = d.jsonObject
    }
    graph.value = g || null
    formKey.value = firstTaskFormKey(g)
    if (!parsedSchema.value) {
      await loadRemoteSchema(props.define.name || graph.value?.name)
    }
  } finally {
    loading.value = false
  }
}, { immediate: true })

async function doStart() {
  const defineId = props.define?.processDefineId || props.define?.id
  if (!defineId) {
    toast.error(tr('jf.start.error.noDefine'))
    return
  }
  const err = await formRef.value?.validate?.()
  if (err) {
    toast.error(err)
    return
  }
  starting.value = true
  try {
    const form: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(formData.value)) {
      if (v === '' || v == null) continue
      form[k.startsWith('f_') ? k : `f_${k}`] = v
    }
    if (ccActors.value.length) form.f_ccActors = ccActors.value
    if (nextOperators.value.length) form.f_nextNodeOperator = nextOperators.value
    if (applyReason.value.trim()) form.f_applyReason = applyReason.value.trim()
    if (attachment.value) form.f_attachment = attachment.value
    const r = await api.processDefine.startAndExecute(defineId, form)
    toast.success(tr('jf.start.toast.started'))
    emit('started', r.processInstanceId)
    emit('update:visible', false)
  } catch (e) {
    toast.error((e as Error).message || tr('jf.start.toast.failed'))
  } finally {
    starting.value = false
  }
}
</script>
