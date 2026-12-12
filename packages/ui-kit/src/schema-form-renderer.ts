import type { Component } from 'vue'
import type { JeeflowSchemaFormContext, JeeflowSchemaFormRenderer, JeeflowUiProviderConfig } from './provider'
import SchemaForm from './ui/JfSchemaForm.vue'

export interface ResolvedSchemaForm {
  component: Component
  builtin: boolean
  mapProps?: JeeflowSchemaFormRenderer['mapProps']
}

/** 未注入 config.schemaForm 时回落内置 JfSchemaForm（默认 DOM 与 1.6.x 保持一致） */
export function resolveSchemaForm(config: JeeflowUiProviderConfig): ResolvedSchemaForm {
  const renderer = config.schemaForm
  if (renderer?.component) {
    return { component: renderer.component, builtin: false, mapProps: renderer.mapProps }
  }
  return { component: SchemaForm, builtin: true }
}

/**
 * 生成渲染器 attrs。
 * 内置模式只透传历史已有 props，避免 scene/tableName 变成 DOM 属性影响金样；
 * 宿主模式额外给 scene/tableName，或由 mapProps 完全接管。
 */
export function schemaFormAttrs(
  renderer: ResolvedSchemaForm,
  ctx: JeeflowSchemaFormContext,
): Record<string, any> {
  if (!renderer.builtin && renderer.mapProps) return renderer.mapProps(ctx)
  const attrs: Record<string, any> = {
    schema: ctx.schema,
    fieldLabels: ctx.fieldLabels,
    permissions: ctx.permissions,
    readonly: ctx.readonly,
    view: ctx.view,
    fieldPrefix: ctx.fieldPrefix,
  }
  if (ctx.emptyHint !== undefined) attrs.emptyHint = ctx.emptyHint
  if (!renderer.builtin) {
    attrs.scene = ctx.scene
    attrs.tableName = ctx.tableName
  }
  return attrs
}
