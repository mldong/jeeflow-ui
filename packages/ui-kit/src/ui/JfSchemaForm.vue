<template>
  <div class="jf-schema-form">
    <div v-if="!visibleColumns.length" class="jf-muted" data-testid="jf-schemaform-empty-hint" style="padding:8px 0">
      {{ emptyHint ?? tr('jf.schemaForm.emptyHint') }}
    </div>
    <div
      v-for="col in visibleColumns"
      :key="col.fieldName"
      :data-testid="`jf-schemaform-field-${col.fieldName}`"
      class="jf-form-item"
      :style="spanStyle(col)"
    >
      <label class="jf-form-label">
        {{ col.remark || col.fieldName }}
        <span v-if="isRequired(col) && !effectiveReadonly(col) && !view" class="jf-req">*</span>
      </label>
      <!-- 只读明细：纯文本展示（详情/已办），避免一排禁用输入框被误读成表单 -->
      <div v-if="view" class="jf-detail-text" :data-testid="`jf-schemaform-view-${col.fieldName}`">{{ displayOf(col) }}</div>
      <textarea
        v-else-if="isTextarea(col.component)"
        class="jf-input"
        rows="3"
        :disabled="effectiveReadonly(col)"
        :placeholder="placeholderOf(col)"
        :value="String(getVal(col) ?? '')"
        @input="setVal(col, ($event.target as HTMLTextAreaElement).value)"
      />
      <select
        v-else-if="isSelect(col.component)"
        :data-testid="`jf-schemaform-select-${col.fieldName}`"
        class="jf-input"
        :disabled="effectiveReadonly(col)"
        :value="String(getVal(col) ?? '')"
        @change="setVal(col, ($event.target as HTMLSelectElement).value)"
      >
        <option value="">{{ placeholderOf(col) }}</option>
        <option v-for="o in optionsOf(col)" :key="String(o.value)" :value="String(o.value)">{{ o.label }}</option>
      </select>
      <template v-else-if="isUpload(col.component)">
        <input
          v-if="!effectiveReadonly(col)"
          :data-testid="`jf-schemaform-upload-input-${col.fieldName}`"
          class="jf-input"
          type="file"
          @change="onUpload(col, $event)"
        />
        <div v-if="getVal(col)" class="jf-muted" style="margin-top:4px" :data-testid="`jf-schemaform-upload-value-${col.fieldName}`">{{ String(getVal(col)) }}</div>
      </template>
      <input
        v-else
        class="jf-input"
        :type="nativeType(col.component)"
        :disabled="effectiveReadonly(col)"
        :placeholder="placeholderOf(col)"
        :value="getVal(col) ?? ''"
        @input="onInput(col, $event)"
      />
      <div v-if="errors[col.fieldName]" class="jf-form-error" :data-testid="`jf-schemaform-error-${col.fieldName}`">{{ errors[col.fieldName] }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, reactive, watch } from 'vue'
import type { SchemaColumn } from '../helpers'
import { FieldPerm, type FieldPermValue } from '../helpers'
import { JeeflowUiKey } from '../adapters'
import { useJfTranslate } from '../provider'
import type { JeeflowHostAdapters, JeeflowDictItem } from '../adapters'

defineOptions({ name: 'JeeflowSchemaForm' })

const tr = useJfTranslate()

const props = withDefaults(defineProps<{
  modelValue?: Record<string, any>
  schema?: { layout?: string; columns: SchemaColumn[] } | null
  fieldLabels?: Record<string, string>
  permissions?: Record<string, FieldPermValue>
  readonly?: boolean
  /** 只读明细模式：所有字段以纯文本展示（详情/已办），编辑态传 false */
  view?: boolean
  fieldPrefix?: string
  emptyHint?: string
}>(), {
  modelValue: () => ({}),
  schema: null,
  fieldLabels: () => ({}),
  permissions: () => ({}),
  readonly: false,
  view: false,
  fieldPrefix: 'f_',
})

const emit = defineEmits<{
  'update:modelValue': [v: Record<string, any>]
}>()

const errors = reactive<Record<string, string>>({})
const dictCache = reactive<Record<string, JeeflowDictItem[]>>({})
const adapters = inject<{ adapters?: JeeflowHostAdapters } | null>(JeeflowUiKey, null)?.adapters || {}

function modelKey(fieldName: string): string {
  if (fieldName.startsWith('f_') || fieldName.startsWith('tf_')) return fieldName
  return `${props.fieldPrefix}${fieldName}`
}

function permOf(col: SchemaColumn): FieldPermValue {
  const k = col.fieldName
  return props.permissions[k]
    ?? props.permissions[modelKey(k)]
    ?? FieldPerm.EDIT
}

function effectiveReadonly(col: SchemaColumn): boolean {
  return props.readonly || permOf(col) === FieldPerm.READ_ONLY
}

function isRequired(col: SchemaColumn): boolean {
  const r = col.ext?.required
  return r === 1 || r === true || r === '1'
}

function isSelect(component: string): boolean {
  const c = (component || '').toLowerCase()
  return c === 'select' || c === 'radio' || c === 'apidict' || c === 'apiselect'
}

function isUpload(component: string): boolean {
  return (component || '').toLowerCase() === 'upload'
}

function isTextarea(component: string): boolean {
  return (component || '').toLowerCase() === 'textarea'
}

function dictCodeOf(col: SchemaColumn): string {
  return String(col.ext?.dictCode || col.ext?.code || col.ext?.dictType || '')
}

function optionsOf(col: SchemaColumn): Array<{ label: string; value: string | number }> {
  if (col.ext?.options?.length) return col.ext.options
  const code = dictCodeOf(col)
  return (code && dictCache[code]) || []
}

function nativeType(component: string): string {
  const c = (component || 'Input').toLowerCase()
  if (c === 'inputnumber' || c === 'number') return 'number'
  if (c === 'datepicker' || c === 'date') return 'date'
  if (c === 'datetimepicker' || c === 'datetime') return 'datetime-local'
  return 'text'
}

function placeholderOf(col: SchemaColumn): string {
  return (col.ext?.placeholder as string) || tr('jf.schemaForm.placeholder', { name: col.remark || col.fieldName })
}

const fallbackColumns = computed<SchemaColumn[]>(() => {
  const labels = props.fieldLabels
  const keys = Array.from(new Set([
    ...Object.keys(labels),
    ...Object.keys(props.modelValue).filter((k) => {
      const v = props.modelValue[k]
      return v !== '' && v != null && (k.startsWith('f_') || k.startsWith('tf_') || k.startsWith(props.fieldPrefix))
    }),
  ]))
  return keys.map((k) => ({
    fieldName: k.replace(/^f_/, '').replace(/^tf_/, ''),
    remark: labels[k] ?? labels[k.replace(/^f_/, '')] ?? k.replace(/^f_/, '').replace(/^tf_/, ''),
    component: 'Input',
    ext: {},
  }))
})

const columns = computed<SchemaColumn[]>(() => {
  if (props.schema?.columns?.length) return props.schema.columns
  return fallbackColumns.value
})

function hiddenInMode(col: SchemaColumn): boolean {
  return props.view ? col.ext?.viewHide === 1 : col.ext?.editHide === 1
}

const visibleColumns = computed(() =>
  columns.value.filter((c) =>
    permOf(c) !== FieldPerm.HIDDEN
    && !hiddenInMode(c)
    && !(props.view && (getVal(c) == null || getVal(c) === '')),
  ),
)

function spanStyle(col: SchemaColumn): Record<string, string> {
  const span = Number(col.ext?.span)
  if (!span || span >= 24) return { flex: '1 1 100%' }
  const pct = Math.max(25, Math.round((span / 24) * 100))
  return { flex: `1 1 ${pct}%`, maxWidth: `${pct}%` }
}

function getVal(col: SchemaColumn): unknown {
  const k = modelKey(col.fieldName)
  return props.modelValue[k] ?? props.modelValue[col.fieldName] ?? ''
}

function displayOf(col: SchemaColumn): string {
  const v = getVal(col)
  if (v == null || v === '') return '-'
  if (Array.isArray(v)) return v.length ? v.map(String).join(', ') : '-'
  if (isSelect(col.component)) {
    const hit = optionsOf(col).find((o) => String(o.value) === String(v))
    return hit?.label ?? String(v)
  }
  return String(v)
}

function setVal(col: SchemaColumn, val: unknown) {
  const k = modelKey(col.fieldName)
  emit('update:modelValue', { ...props.modelValue, [k]: val })
  if (errors[col.fieldName]) delete errors[col.fieldName]
}

function onInput(col: SchemaColumn, e: Event) {
  const el = e.target as HTMLInputElement
  setVal(col, el.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value)
}

async function onUpload(col: SchemaColumn, e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) {
    setVal(col, '')
    return
  }
  if (adapters.upload) {
    try {
      setVal(col, await adapters.upload(file))
    } catch {
      setVal(col, file.name)
    }
  } else {
    setVal(col, file.name)
  }
}

watch(() => props.modelValue, () => {
  for (const k of Object.keys(errors)) delete errors[k]
})

watch(columns, async (cols) => {
  const getDict = adapters.getDict
  if (!getDict) return
  for (const col of cols) {
    const c = (col.component || '').toLowerCase()
    if (c !== 'apidict' && c !== 'apiselect') continue
    const code = dictCodeOf(col)
    if (!code || dictCache[code]) continue
    try {
      dictCache[code] = (await getDict(code)) || []
    } catch {
      dictCache[code] = []
    }
  }
}, { immediate: true })

function validate(): string | null {
  for (const k of Object.keys(errors)) delete errors[k]
  for (const col of visibleColumns.value) {
    if (effectiveReadonly(col) || !isRequired(col)) continue
    const v = getVal(col)
    if (v === '' || v == null) {
      const msg = tr('jf.schemaForm.required', { name: col.remark || col.fieldName })
      errors[col.fieldName] = msg
      return msg
    }
  }
  return null
}

defineExpose({ validate })
</script>
