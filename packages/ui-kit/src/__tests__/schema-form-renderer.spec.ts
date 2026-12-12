import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import StartDrawer from '../drawers/StartDrawer.vue'
import { JeeflowUiKey } from '../adapters'
import { createJeeflowUi } from '../provider'
import type { JeeflowSchemaFormContext, JeeflowUiProviderConfig } from '../provider'
import { resolveSchemaForm, schemaFormAttrs } from '../schema-form-renderer'
import JfSchemaForm from '../ui/JfSchemaForm.vue'
import { makeConfig, recordingFetch } from './harness'

const SCHEMA = {
  columns: [
    { fieldName: 'reason', remark: '事由', component: 'Textarea', ext: { required: 1 } },
  ],
}

const CTX: JeeflowSchemaFormContext = {
  scene: 'start',
  schema: SCHEMA,
  fieldLabels: { reason: '事由' },
  permissions: { reason: 2 },
  readonly: false,
  view: false,
  fieldPrefix: 'f_',
  tableName: 'leave',
  modelValue: {},
  emptyHint: '暂无表单',
}

describe('schemaForm 渲染器扩展', () => {
  it('未注入时回落内置 SchemaForm，且不额外传 scene/tableName', () => {
    const resolved = resolveSchemaForm(makeConfig())
    expect(resolved.component).toBe(JfSchemaForm)
    expect(resolved.builtin).toBe(true)
    const attrs = schemaFormAttrs(resolved, CTX)
    expect(attrs.schema).toBe(SCHEMA)
    expect(attrs.fieldPrefix).toBe('f_')
    expect(attrs).not.toHaveProperty('scene')
    expect(attrs).not.toHaveProperty('tableName')
  })

  it('注入宿主渲染器时透传 scene/tableName，mapProps 可整体接管', () => {
    const HostForm = defineComponent({ render: () => h('div') })
    const resolved = resolveSchemaForm(makeConfig({ schemaForm: { component: HostForm } }))
    expect(resolved.builtin).toBe(false)
    expect(schemaFormAttrs(resolved, CTX)).toMatchObject({
      scene: 'start',
      tableName: 'leave',
      fieldPrefix: 'f_',
    })

    const mapped = schemaFormAttrs(
      resolveSchemaForm(makeConfig({
        schemaForm: { component: HostForm, mapProps: () => ({ hostOnly: true }) },
      })),
      CTX,
    )
    expect(mapped).toEqual({ hostOnly: true })
  })

  it('发起抽屉走宿主渲染器，并等待异步 validate 后再提交', async () => {
    const calls: Parameters<typeof recordingFetch>[0] = []
    let seen: any = null
    const HostForm = defineComponent({
      name: 'HostSchemaForm',
      props: {
        schema: { type: Object, default: null },
        fieldLabels: { type: Object, default: () => ({}) },
        permissions: { type: Object, default: () => ({}) },
        readonly: { type: Boolean, default: false },
        view: { type: Boolean, default: false },
        fieldPrefix: { type: String, default: 'f_' },
        scene: { type: String, default: '' },
        tableName: { type: String, default: '' },
        modelValue: { type: Object, default: () => ({}) },
      },
      emits: ['update:modelValue'],
      setup(props, { expose }) {
        seen = props
        expose({ validate: () => Promise.resolve(null) })
        return () => h('div', { 'data-testid': 'host-schema-form' })
      },
    })
    const config: JeeflowUiProviderConfig = makeConfig({
      hasPermission: () => true,
      fetchImpl: recordingFetch(calls),
      schemaForm: { component: HostForm },
    })
    const ctx = createJeeflowUi(config)
    const wrapper = mount(StartDrawer, {
      props: {
        visible: true,
        define: {
          id: 'def-1',
          name: 'leave',
          displayName: '请假申请',
          jsonObject: {
            name: 'leave',
            nodes: [],
            edges: [],
            __schema__: SCHEMA,
          },
        },
      },
      global: {
        provide: { [JeeflowUiKey]: ctx },
        stubs: { teleport: true },
      },
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="host-schema-form"]').exists()).toBe(true)
    expect(seen.scene).toBe('start')
    expect(seen.tableName).toBe('leave')
    expect(seen.fieldPrefix).toBe('f_')
    expect(seen.schema.columns[0].fieldName).toBe('reason')

    await wrapper.find('[data-testid="jf-start-btn-start"]').trigger('click')
    await flushPromises()
    expect(calls).toHaveLength(1)
  })
})
