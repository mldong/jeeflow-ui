/**
 * data-testid 注册表：纯静态守卫（读源码模板，不挂载组件）。
 *
 * 立规动机：下一轮 i18n 会替换约 235 处硬编码中文，E2E 定位器若按中文文案匹配会被翻译连带打断。
 * 故本轮先把 DOM 钩子钉死在模板上，并要求命名口径自证：
 *   - 数量对账：源码里 data-testid 出现次数必须等于清单上报数；
 *   - 命名口径：全小写 kebab、`jf-` 前缀、只描述角色，绝不掺中文/CSS 类；
 *   - 稳定身份：动态行用数据键（id/key/field），不接受裸数组下标做唯一定位——
 *     **豁免：数据面本身没有稳定键的行**。`ApprovalRecordRow`（`src/types.ts`）无 id 字段，
 *     故 `ui/JfApprovalRecord.vue` 的 `jf-approval-item-${i}` / `jf-approval-item-operator-${i}` /
 *     `jf-approval-table-row-${i}` / `jf-approval-table-operator-${i}` 四枚按下标定位，属预期而非漏网；
 *     下面的动态钩子断言实际只拦「插值里没有标识符」这种空定位，口径别读成「下标一律不许出现」。
 *   - Tier-1 精确在册：闸控件、置闸待迁移兄弟、适配器缺位降级态、未注册表单提示渲染点逐枚存在。
 *
 * 本文件只 fs.read + 正则扫 <template> 区，不 import 组件、不 mount，保持零副作用。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { URL as NodeURL, fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const SRC = fileURLToPath(new NodeURL('../', import.meta.url))

function walkVue(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = `${dir}/${name}`
    if (statSync(full).isDirectory()) return walkVue(full)
    return name.endsWith('.vue') ? [full] : []
  })
}

// 取模板区（首个 <script 之前），避开脚本/样式里的同名字符串
function templateOf(file: string): string {
  const text = readFileSync(file, 'utf8')
  const i = text.indexOf('<script')
  return i < 0 ? text : text.slice(0, i)
}

// data-testid 值：静态为裸串，动态为 `prefix-${expr}`（外层反引号 + 尾部 ${...}）
type Hook = { file: string; raw: string; dynamic: boolean; staticPart: string }
// CJK 区间：扩展A(3400-4DBF) / 统一表意(4E00-9FFF) / CJK标点(3000-303F) / 全角(FF00-FFEF)
const CJK = /[\u3400-\u4DBF\u4E00-\u9FFF\u3000-\u303F\uFF00-\uFFEF]/

const hooks: Hook[] = walkVue(SRC).flatMap((file) =>
  [...templateOf(file).matchAll(/(?<!\w)data-testid="([^"]*)"/g)].map((m) => {
    const raw = m[1]
    const dynamic = raw.startsWith('`') && raw.endsWith('`')
    const inner = dynamic ? raw.slice(1, -1) : raw
    // 动态值里的 ${...} 是运行时插值，命名守卫只校验其固定骨架（截到首个 ${ 之前）
    const staticPart = dynamic ? inner.slice(0, inner.indexOf('${')) : inner
    return { file, raw, dynamic, staticPart }
  }),
)

// —— 清单上报数（见 scratch inventory.md）——
const EXPECTED_TOTAL = 233
const TIER1_STATIC = [
  'jf-approve-hint-biz',
  'jf-approve-hint-form-unregistered',
  'jf-approve-btn-transfer',
  'jf-approve-btn-aidant',
  'jf-approve-btn-countersign-revoke',
  'jf-detail-btn-withdraw',
  'jf-detail-btn-cc',
  'jf-detail-hint-biz',
  'jf-detail-reapply-banner',
  'jf-design-btn-new',
  'jf-design-btn-import',
  'jf-design-btn-save-draft',
  'jf-design-search-name',
  'jf-design-check-all',
  'jf-design-batch-remove',
  'jf-design-meta-save',
  'jf-design-meta-cancel',
  'jf-surrogate-btn-new',
  'jf-userpicker-error-tip',
  'jf-userpicker-empty-tip',
  'jf-userpicker-flat-prev',
  'jf-userpicker-flat-next',
  'jf-userpicker-trigger',
  'jf-userpicker-confirm',
  'jf-extras-attachment-value',
  'jf-mine-search-code',
  'jf-cc-search-code',
]
const TIER1_DYN = [
  'jf-todo-row-surrogate',
  'jf-todo-row-transfer',
  'jf-todo-row-aidant',
  'jf-todo-row-execute',
  'jf-workbench-row-execute',
  'jf-cc-row-cc',
  'jf-done-row-recall',
  'jf-mine-row-withdraw',
  'jf-define-row-toggle',
  'jf-define-row-remove',
  'jf-design-row-deploy',
  'jf-design-row-redeploy',
  'jf-design-row-detail',
  'jf-design-row-design',
  'jf-design-check',
  'jf-design-row-remove',
  'jf-approval-item-operator',
  'jf-approval-table-operator',
  'jf-schemaform-select',
  'jf-schemaform-upload-value',
]

describe('data-testid 注册表（静态守卫，不挂载）', () => {
  it('数量对账：模板内 data-testid 出现次数＝清单上报数', () => {
    expect(hooks.length).toBe(EXPECTED_TOTAL)
  })

  it('命名口径：全小写 kebab、jf- 前缀；静态为完整 id，动态以数据键收口（骨架以 - 结尾）', () => {
    const staticOk = /^jf-[a-z0-9]+(?:-[a-z0-9]+)*$/
    const dynOk = /^jf-[a-z0-9]+(?:-[a-z0-9]+)*-$/
    const offenders: string[] = []
    for (const h of hooks) {
      const re = h.dynamic ? dynOk : staticOk
      if (!re.test(h.staticPart)) offenders.push(`${h.file}: ${h.raw}`)
    }
    expect(offenders).toEqual([])
  })

  it('零中文：任何 data-testid 值都不得含 CJK 字符', () => {
    const offenders = hooks.filter((h) => CJK.test(h.raw)).map((h) => `${h.file}: ${h.raw}`)
    expect(offenders).toEqual([])
    // 反向自证：CJK 正则本身可用（否则该断言形同虚设）
    expect(CJK.test('jf-按钮')).toBe(true)
    expect(CJK.test('jf-btn')).toBe(false)
  })

  it('动态钩子必须引用某数据键，不接受空插值定位', () => {
    const offenders = hooks
      .filter((h) => h.dynamic)
      .filter((h) => {
        const expr = h.raw.slice(1, -1)
        const inside = expr.slice(expr.indexOf('${') + 2, expr.lastIndexOf('}'))
        return !/\w/.test(inside)
      })
      .map((h) => `${h.file}: ${h.raw}`)
    expect(offenders).toEqual([])
  })

  it('Tier-1 静态钩子逐枚在册（精确名）', () => {
    const staticSet = new Set(hooks.filter((h) => !h.dynamic).map((h) => h.staticPart))
    const missing = TIER1_STATIC.filter((id) => !staticSet.has(id))
    expect(missing, `缺失 Tier-1 静态 id: ${missing.join(', ')}`).toEqual([])
  })

  it('Tier-1 动态钩子逐枚在册（精确前缀）', () => {
    const dynSet = new Set(hooks.filter((h) => h.dynamic).map((h) => h.staticPart.replace(/-$/, '')))
    const missing = TIER1_DYN.filter((p) => !dynSet.has(p))
    expect(missing, `缺失 Tier-1 动态前缀: ${missing.join(', ')}`).toEqual([])
  })

  it('id 全局唯一：跨文件不得重名', () => {
    const seen = new Map<string, string>()
    const dupes: string[] = []
    for (const h of hooks) {
      const prev = seen.get(h.raw)
      if (prev && prev !== h.file) dupes.push(`${h.raw} @ ${prev} & ${h.file}`)
      seen.set(h.raw, h.file)
    }
    expect(dupes).toEqual([])
  })
})
