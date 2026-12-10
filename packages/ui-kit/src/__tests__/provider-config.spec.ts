/**
 * L2-02：换 config 必须真的换门面，且不能把宿主注册的业务表单洗掉。
 */
import { describe, expect, it } from 'vitest'
import { createFormRegistry } from '../form-registry'
import { createJeeflowUi } from '../provider'
import type { JeeflowUiProviderConfig } from '../provider'
import { StubForm, StubForm2, makeConfig, mountKit, recordingFetch } from './harness'
import type { Call } from './harness'

describe('JeeflowUiProvider × config 变化', () => {
  it('L2-02 主案：换 config 后宿主表单仍在，且请求打到新 baseUrl（两半都钉住）', async () => {
    const calls: Call[] = []
    const cfgA = makeConfig({ baseUrl: '/api-a', fetchImpl: recordingFetch(calls) })
    const cfgB = makeConfig({ baseUrl: '/api-b', fetchImpl: recordingFetch(calls) })
    const kit = mountKit(cfgA)

    kit.ctx().registerForm('demoA', StubForm)
    await kit.setConfig(cfgB)

    // 半边一：注册表没被重建洗掉
    expect(kit.refs().getForm('demoA')).toBe(StubForm)
    expect(kit.ctx().getForm('demoA')).toBe(StubForm)
    // 半边二：解构出来的 api 也绑到新 config（字符串 baseUrl 同样生效，不靠函数式懒求值）
    await kit.refs().api.processDefine.page({ pageNo: 1 })
    expect(calls.map((c) => c.url)).toEqual(['/api-b/wf/processDefine/page'])
    kit.unmount()
  })

  it('换 config 后 hasPermission / adapters 按新配置走，无需重建 Provider', async () => {
    const calls: Call[] = []
    const kit = mountKit(makeConfig({ baseUrl: '/api-a', fetchImpl: recordingFetch(calls) }))
    const { api, can, adapters } = kit.refs()
    await kit.setConfig(makeConfig({
      baseUrl: '/api-b',
      fetchImpl: recordingFetch(calls),
      hasPermission: (codes) => codes.includes('wf:ok'),
      adapters: { listUsers: async () => [{ userId: 'u2', realName: '新源' }] },
    }))

    expect(can(['wf:ok'])).toBe(true)
    expect(can(['wf:no'])).toBe(false)
    expect((await adapters.listUsers!('q', { scene: 'cc' }))[0].realName).toBe('新源')
    await api.processSurrogate.page()
    expect(calls[calls.length - 1]!.url).toBe('/api-b/wf/processSurrogate/page')
    kit.unmount()
  })

  it('原地改 config 字段（不换对象）：baseUrl / hasPermission 按次生效，无需 update', async () => {
    const calls: Call[] = []
    const granted = new Set<string>()
    const cfg = makeConfig({
      fetchImpl: recordingFetch(calls),
      hasPermission: (codes) => codes.some((c) => granted.has(c)),
    })
    const kit = mountKit(cfg)
    expect(kit.refs().can(['wf:x'])).toBe(false)
    granted.add('wf:x')
    cfg.baseUrl = '/api-mut'
    expect(kit.refs().can(['wf:x'])).toBe(true)
    await kit.refs().api.processInstance.detail('1')
    expect(calls[0]!.url).toBe('/api-mut/wf/processInstance/detail')
    kit.unmount()
  })

  it('函数式 baseUrl 的按次求值未被破坏（apps/demo 热切后端依赖此路）', async () => {
    const calls: Call[] = []
    let backend = '/java-api'
    const kit = mountKit(makeConfig({ baseUrl: () => backend, fetchImpl: recordingFetch(calls) }))
    await kit.refs().api.processTask.todoList()
    backend = '/go-api'
    await kit.refs().api.processTask.todoList()
    expect(calls.map((c) => c.url)).toEqual([
      '/java-api/wf/processTask/todoList',
      '/go-api/wf/processTask/todoList',
    ])
    kit.unmount()
  })

  it('注册表实例唯一：换 config 前后 keys() 同源、无孤儿副本，场景约束一并保住', async () => {
    const registry = createFormRegistry()
    const kit = mountKit(makeConfig())
    // Provider 自带的 registry 与外部 registry 各跑一遍同一判据：条目集必须一模一样
    kit.ctx().registerForm('onlyA', StubForm)
    kit.ctx().registerForm('approveOnly', StubForm2, { scenes: ['approve'] })
    const before = kit.refs().getForm

    await kit.setConfig(makeConfig({ baseUrl: '/api-b' }))
    expect(before('onlyA')).toBe(StubForm)
    expect(before('approveOnly', 'approve')).toBe(StubForm2)
    expect(before('approveOnly', 'start')).toBeNull()

    // 换 config 之后注册的，旧上下文同样看得到——两侧是同一个 registry，不是副本
    kit.ctx().registerForm('afterChange', StubForm2)
    expect(before('afterChange')).toBe(StubForm2)
    kit.unmount()

    const ctx = createJeeflowUi(makeConfig(), registry)
    ctx.registerForm('leave', StubForm)
    registry.register('expense', StubForm2)
    const keysBefore = registry.keys()
    expect([...keysBefore].sort()).toEqual(['expense', 'leave'])
    ctx.update(makeConfig({ baseUrl: '/api-b' }))
    expect(registry.keys()).toEqual(keysBefore)
    expect(ctx.getForm('leave')).toBe(StubForm)
    expect(ctx.getForm('expense')).toBe(StubForm2)
  })

  it('createJeeflowUi 接受外部 registry：两个上下文共享一份注册表（重建不丢的机制）', () => {
    const registry = createFormRegistry()
    const cfgA = makeConfig()
    const ctx1 = createJeeflowUi(cfgA, registry)
    ctx1.registerForm('shared', StubForm)
    registry.register('viaRaw', StubForm2)
    const ctx2 = createJeeflowUi(makeConfig({ baseUrl: '/api-b' }), registry)

    expect(ctx2.getForm('shared')).toBe(StubForm)
    expect(ctx1.getForm('viaRaw')).toBe(StubForm2)
    expect(ctx2.getForm('nope')).toBeNull()
    ctx1.update(makeConfig({ baseUrl: '/api-c' }))
    expect(ctx1.getForm('shared')).toBe(StubForm)
  })

  it('公开面非破坏：六个原键仍在，config 指向当前那份', async () => {
    const cfgA = makeConfig()
    const cfgB = makeConfig({ baseUrl: '/api-b' })
    const kit = mountKit(cfgA)
    const ctx = kit.ctx()
    for (const key of ['api', 'can', 'registerForm', 'getForm', 'config', 'adapters'] as const) {
      expect(key in ctx, `缺少公开键 ${key}`).toBe(true)
      expect(Object.keys(ctx), `公开键 ${key} 不可枚举`).toContain(key)
    }
    expect(typeof ctx.can).toBe('function')
    expect(typeof ctx.registerForm).toBe('function')
    expect(typeof ctx.getForm).toBe('function')
    // config 是身份稳定壳（见 provider.ts createStableConfig），不再等于宿主传进来的那份对象：
    // 判据改成"内容逐字段等于当前配置 + 转发指向随 update 走"，比 toBe 更严（多一条同引用断言）
    const shell = ctx.config
    expect(shell.baseUrl).toBe('/base-a')
    expect(shell.getOperator).toBe(cfgA.getOperator)
    expect(Object.keys(shell).sort()).toEqual(Object.keys(cfgA).sort())
    await kit.setConfig(cfgB)
    expect(ctx.config.baseUrl).toBe('/api-b')
    expect(ctx.config.getOperator).toBe(cfgB.getOperator)
    expect(ctx.config).toBe(shell)
    kit.unmount()
  })

  it('已废弃的顶层 listUsers 仍被折进 adapters，换 config 也不报硬错', async () => {
    const kit = mountKit(makeConfig({
      listUsers: async (kw: string) => [{ userId: 'legacy-a', realName: `A:${kw}` }],
    }))
    const { adapters } = kit.refs()
    expect(typeof adapters.listUsers).toBe('function')
    // 废弃路径不得变成硬错
    await expect(adapters.listUsers!('kim', { scene: 'surrogate' })).resolves.toHaveLength(1)
    expect((await adapters.listUsers!('kim', { scene: 'surrogate' }))[0].userId).toBe('legacy-a')

    await kit.setConfig(makeConfig({
      baseUrl: '/api-b',
      adapters: { listUsers: async () => [{ userId: 'modern-b', realName: 'B' }] },
      listUsers: async () => [{ userId: 'ignored', realName: 'I' }],
    }))
    expect((await adapters.listUsers!('x', { scene: 'cc' }))[0].userId).toBe('modern-b')

    await kit.setConfig(makeConfig({ baseUrl: '/api-c' }))
    expect(adapters.listUsers).toBeUndefined()

    await kit.setConfig(makeConfig({
      baseUrl: '/api-d',
      listUsers: async () => [{ userId: 'legacy-d', realName: 'D' }],
    }))
    expect((await adapters.listUsers!('x', { scene: 'assignee' }))[0].userId).toBe('legacy-d')
    kit.unmount()
  })

  it('T-PR-09 解构出来的 config 在 update 后仍指向新配置（ApproveDrawer.vue:266 的形状）', async () => {
    const calls: Call[] = []
    const kit = mountKit(makeConfig({ baseUrl: '/api-a', getOperator: () => 'u-A', fetchImpl: recordingFetch(calls) }))
    // 复现真实用法：setup 里一次性解构，之后再也不回读 ctx
    const { config, api } = kit.refs()
    expect(config.getOperator()).toBe('u-A')
    expect(config.baseUrl).toBe('/api-a')

    await kit.setConfig(makeConfig({ baseUrl: '/api-b', getOperator: () => 'u-B', fetchImpl: recordingFetch(calls) }))

    expect(config.getOperator()).toBe('u-B')
    expect(config.baseUrl).toBe('/api-b')
    // 一次请求只该有一个身份来源：fromActor 与自动注入的 operator 必须同源
    await api.processTask.transfer('t1', config.getOperator(), 'to-1')
    expect(calls[0]!.url).toBe('/api-b/wf/processTask/transfer')
    expect(calls[0]!.body).toMatchObject({ fromActor: 'u-B', operator: 'u-B' })
    kit.unmount()
  })

  it('T-PR-09b 函数式 baseUrl / getToken 同样跟随新配置；ctx.update 与换 :config 等价', async () => {
    const calls: Call[] = []
    const ctx = createJeeflowUi(makeConfig({
      baseUrl: '/api-a', getOperator: () => 'u-A',
      getToken: () => 'tok-A', fetchImpl: recordingFetch(calls),
    }))
    const { config, api } = ctx
    await api.processInstance.detail('1')
    expect(calls[0]!.url).toBe('/api-a/wf/processInstance/detail')
    expect(calls[0]!.headers.Authorization).toBe('Bearer tok-A')

    ctx.update(makeConfig({
      baseUrl: () => '/api-lazy', getOperator: () => 'u-B',
      getToken: () => 'tok-B', fetchImpl: recordingFetch(calls),
    }))
    // 壳是纯转发：函数式 baseUrl 原样递出（求值发生在门面内部），但取到的已是新那份函数
    expect(typeof config.baseUrl).toBe('function')
    expect((config.baseUrl as () => string)()).toBe('/api-lazy')
    expect(config.getOperator()).toBe('u-B')
    await api.processInstance.detail('2')
    expect(calls[1]!.url).toBe('/api-lazy/wf/processInstance/detail')
    expect(calls[1]!.headers.Authorization).toBe('Bearer tok-B')
  })

  it('T-PR-10 简写方法经稳定壳调用：this 是壳而非宿主对象，字段转发让它照样取到宿主值', async () => {
    const kit = mountKit(makeConfig({ baseUrl: '/api-a', getOperator: () => 'u-A' }))
    // 宿主自带的额外字段 + 简写方法——真实宿主常见写法
    const cfgB = { ...makeConfig({ baseUrl: '/api-b' }), current: 'emp-B' } as JeeflowUiProviderConfig & {
      current: string
      whoAreYou(this: unknown): string
    }
    cfgB.getOperator = function (this: { current: string }) { return this.current }
    cfgB.whoAreYou = function (this: { current?: string }) { return String(this?.current ?? 'LOST') }
    await kit.setConfig(cfgB)

    const { config } = kit.refs()
    expect(config.getOperator()).toBe('emp-B')
    expect(cfgB.whoAreYou()).toBe('emp-B')
    expect((config as unknown as { whoAreYou: () => string }).whoAreYou()).toBe('emp-B')
    // 取到值不是因为 this 等于宿主对象（Proxy 做不到），而是壳把 this 上的字段读转发回当前配置；
    // 反向判据见 C3 用例：经壳调用方法时 this === 宿主那份对象为 false，类实例私有字段直接抛
    expect((config as unknown as { current: string }).current).toBe('emp-B')
    expect(() => config.getOperator.call(undefined)).toThrow(TypeError)
    kit.unmount()
  })

  it('T-PR-11 config 是只读面：写入当场抛 TypeError 且不落进当前配置，delete 同拦', async () => {
    const cfgA = makeConfig({ baseUrl: '/api-a' })
    const ctx = createJeeflowUi(cfgA)
    const { config } = ctx
    expect(() => { (config as { baseUrl: string }).baseUrl = '/hijack' }).toThrow(TypeError)
    expect(config.baseUrl).toBe('/api-a')
    expect(cfgA.baseUrl).toBe('/api-a')
    expect(() => { delete (config as { baseUrl?: string }).baseUrl }).toThrow(TypeError)
    expect(Object.keys(config).sort()).toEqual(['baseUrl', 'getOperator'])
    // ctx.config 是 getter-only 访问器属性：赋值在严格模式（ESM 恒严格）当场抛
    const d = Object.getOwnPropertyDescriptor(ctx, 'config')
    expect(typeof d?.get).toBe('function')
    expect(d?.set).toBeUndefined()
    expect(() => { (ctx as { config: unknown }).config = makeConfig() }).toThrow(TypeError)
    expect(ctx.config.baseUrl).toBe('/api-a')
  })

  it('C1 宿主配置带取值器（getter）：枚举面不砖，四枚写陷阱对同一份配置仍硬拒', () => {
    const cfgGetter = Object.defineProperties(
      { getOperator: () => 'u-get' },
      { baseUrl: { get: () => '/a', enumerable: true, configurable: true } },
    ) as unknown as JeeflowUiProviderConfig
    const ctx = createJeeflowUi(cfgGetter)
    const { config } = ctx

    // 给描述符多补一枚 writable 曾经让这四条路全抛 TypeError: Invalid property descriptor
    expect(Object.keys(config)).toContain('baseUrl')
    expect(Object.keys({ ...config })).toContain('baseUrl')
    expect(JSON.parse(JSON.stringify(config))).toEqual({ baseUrl: '/a' })
    const d = Object.getOwnPropertyDescriptor(config, 'baseUrl')
    expect(typeof d?.get).toBe('function')
    expect(d?.writable, 'accessor 描述符不许带 writable').toBeUndefined()
    expect(d?.configurable).toBe(true)
    expect(config.baseUrl).toBe('/a')
    // receiver 钉在宿主那份对象上：取值器里的 this 就是它
    expect(cfgGetter.baseUrl).toBe('/a')

    expect(() => { (config as { baseUrl: string }).baseUrl = '/hijack' }).toThrow(/ctx.config 只读：赋值 "baseUrl"/)
    expect(() => { delete (config as { baseUrl?: string }).baseUrl }).toThrow(/ctx.config 只读：删除 "baseUrl"/)
    expect(() => Object.defineProperty(config, 'ghost', { value: 1, configurable: true })).toThrow(/ctx.config 只读：定义 "ghost"/)
    expect(() => Object.freeze(config)).toThrow(/ctx.config 只读：冻结/)

    // 拒完依旧不砖：读侧照常，且 update 换纯字段配置后同一条枚举面继续可用
    expect(Object.keys(config)).toContain('baseUrl')
    expect(({ ...config }).getOperator).toBeTypeOf('function')
    ctx.update(makeConfig({ baseUrl: '/api-b' }))
    expect(Object.keys(config)).toContain('baseUrl')
    expect(config.baseUrl).toBe('/api-b')
  })

  it('C3 壳只保证取值器的 receiver，不保证方法 this：类实例配置的私有字段当场抛（已知不支持面）', () => {
    interface HostCfg extends JeeflowUiProviderConfig {
      who(): boolean
      readonly probe: boolean
    }
    const cfgOriginal: HostCfg = {
      baseUrl: '/a',
      getOperator: () => 'u1',
      who(this: HostCfg) { return this === cfgOriginal },
      get probe() { return (this as HostCfg) === cfgOriginal },
    }
    const ctx = createJeeflowUi(cfgOriginal)
    const cfg = ctx.config as unknown as HostCfg

    // 取值器：receiver 生效，this 就是宿主那份对象
    expect(cfg.probe).toBe(true)
    // 方法：经壳调用时 this 是壳——旧注释宣称的"简写方法 this 不变"是假话，这里钉成断言
    expect(cfg.who()).toBe(false)
    expect(cfgOriginal.who()).toBe(true)
    // 字段读被转发，故"this 是壳"在普通字段上不可见（这才是 T-PR-10 能过的原因）
    expect(Object.keys(ctx.config)).toContain('who')

    class ClassCfg {
      #tok = 'secret'
      baseUrl = '/cls'
      getOperator = () => 'u-cls'
      token(this: ClassCfg) { return this.#tok }
    }
    const cls = new ClassCfg()
    const ctx2 = createJeeflowUi(cls as unknown as JeeflowUiProviderConfig)
    const cfg2 = ctx2.config as unknown as ClassCfg

    expect(Object.keys(ctx2.config)).toEqual(['baseUrl', 'getOperator'])
    expect(() => cfg2.token()).toThrow(TypeError)
    expect(() => cfg2.token()).toThrow(/private member/)
    // 同一个调用打在宿主对象上没问题——抛的原因是 this 换成了壳，Proxy 语义修不了
    expect(cls.token()).toBe('secret')
  })
})
