/**
 * can() 的缺省语义是契约，不是巧合：fail-open 默认不许漂，fail-closed 要能显式选。
 */
import { describe, expect, it } from 'vitest'
import { createJeeflowApi } from '../api'
import { createJeeflowUi } from '../provider'
import { makeConfig, mountKit } from './harness'

describe('can() 权限契约', () => {
  it('未注入 hasPermission：默认 fail-open，can 一律放行（显式 open 同值）', () => {
    const open = createJeeflowUi(makeConfig())
    expect(open.can(['wf:processDefine/deploy'])).toBe(true)
    expect(open.can([])).toBe(true)
    const explicit = createJeeflowUi(makeConfig({ permissionMode: 'open' }))
    expect(explicit.can(['wf:nope'])).toBe(true)
  })

  it('permissionMode: closed 且未注入 hasPermission：fail-closed', () => {
    const ctx = createJeeflowUi(makeConfig({ permissionMode: 'closed' }))
    expect(ctx.can(['wf:processDefine/deploy'])).toBe(false)
    expect(ctx.can([])).toBe(false)
  })

  it('注入 hasPermission 时按码集 OR 判定，且码集原样透传', () => {
    const seen: string[][] = []
    const granted = new Set(['wf:processDefine/page'])
    const ctx = createJeeflowUi(makeConfig({
      hasPermission: (codes) => { seen.push([...codes]); return codes.some((c) => granted.has(c)) },
    }))
    expect(ctx.can(['wf:processDefine/page'])).toBe(true)
    expect(ctx.can(['wf:processDefine/deploy', 'wf:processDefine/page'])).toBe(true)
    expect(ctx.can(['wf:processDefine/deploy', 'wf:processInstance/withdraw'])).toBe(false)
    expect(seen).toEqual([
      ['wf:processDefine/page'],
      ['wf:processDefine/deploy', 'wf:processDefine/page'],
      ['wf:processDefine/deploy', 'wf:processInstance/withdraw'],
    ])
  })

  it('hasPermission 优先于 permissionMode：closed 也不覆盖宿主判定', () => {
    const ctx = createJeeflowUi(makeConfig({
      permissionMode: 'closed',
      hasPermission: (codes) => codes.includes('wf:ok'),
    }))
    expect(ctx.can(['wf:ok'])).toBe(true)
    expect(ctx.can(['wf:no'])).toBe(false)
  })

  it('换 config 后 can 跟随新的 hasPermission / permissionMode（解构引用同样生效）', async () => {
    const kit = mountKit(makeConfig())
    const { can } = kit.refs()
    expect(can(['wf:any'])).toBe(true)

    await kit.setConfig(makeConfig({ baseUrl: '/api-b', permissionMode: 'closed' }))
    expect(can(['wf:any'])).toBe(false)

    await kit.setConfig(makeConfig({
      baseUrl: '/api-c',
      permissionMode: 'closed',
      hasPermission: () => true,
    }))
    expect(can(['wf:any'])).toBe(true)
    kit.unmount()
  })

  it('两条 can 同判据：门面 createJeeflowApi(...).can 与上下文 .can 逐码等值（open / closed 都测）', () => {
    const codes = ['wf:processTask:execute', 'wf:processDefine:remove', 'wf:nope']
    const cases: Array<[string, Partial<ReturnType<typeof makeConfig>>]> = [
      ['缺省（未注入 hasPermission）', {}],
      ['显式 open', { permissionMode: 'open' as const }],
      ['closed 且未注入', { permissionMode: 'closed' as const }],
      ['closed + 宿主判定（须以宿主为准）', {
        permissionMode: 'closed' as const,
        hasPermission: (c: string[]) => c.includes('wf:processTask:execute'),
      }],
      ['open + 宿主判定全拒', { hasPermission: () => false }],
    ]
    for (const [name, over] of cases) {
      const cfg = makeConfig(over)
      const facade = createJeeflowApi(cfg).can
      const ctx = createJeeflowUi(cfg).can
      for (const code of codes) {
        expect(ctx([code]), `${name} / ${code}`).toBe(facade([code]))
      }
      expect(ctx([]), `${name} / 空码集`).toBe(facade([]))
    }
    // 具体值也钉一遍，防止两边同时漂到另一个语义
    expect(createJeeflowApi(makeConfig()).can(['wf:nope'])).toBe(true)
    expect(createJeeflowApi(makeConfig({ permissionMode: 'closed' })).can(['wf:nope'])).toBe(false)
  })

  it('permissionMode 声明在 JeeflowApiConfig 上：按门面类型标注的对象不再撞多余属性检查', () => {
    // 该断言的"编译期"部分由 vue-tsc --noEmit 覆盖；此处只跑运行时等价性
    const cfg: Parameters<typeof createJeeflowApi>[0] = {
      baseUrl: '/api', getOperator: () => 'u1', permissionMode: 'closed',
    }
    expect(createJeeflowApi(cfg).can(['wf:x'])).toBe(false)
    expect(createJeeflowUi(cfg).can(['wf:x'])).toBe(false)
  })
})
