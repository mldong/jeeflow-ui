/**
 * api 身份稳定壳的写侧契约：两枚壳都是只读面。
 * 读侧（get / has / ownKeys / getOwnPropertyDescriptor）逐字钉住——48 方法 / 47 action 的计数口径、
 * spread、Object.keys 全走它；写侧（set / deleteProperty / defineProperty）当场硬拒，并把宿主指回
 * JeeflowApiConfig 的注入缝 fetchImpl / onRequest。转发写曾造出一条静默丢数据的路：
 * `api.processTask = 桩` 一路看着生效，直到 update() 重建门面才无声蒸发——比拒绝难查得多（owner 拍板）。
 * 完整性陷阱同在此钉：两枚壳都不接受把非可扩展性落到壳自己身上（defineProperty 除 __v_skip / preventExtensions
 * 硬拒），否则 target 快照会焊死 ownKeys——冻结尝试必须可失败且不留后遗症，要冻的是宿主自己那份。
 * 每条判据都要求"拒完壳没砖"：拒绝之后 in / keys / spread / update 照常。
 */
import { describe, expect, it } from 'vitest'
import { markRaw } from 'vue'
import { createJeeflowApi } from '../api'
import type { JeeflowApi } from '../api'
import { createJeeflowUi } from '../provider'
import { makeConfig, recordingFetch } from './harness'
import type { Call } from './harness'

/** 壳上被拒的键不该在任何读路出现，测试侧统一走这个视图，别把断言强度让给 as any */
type Shell = Record<string, unknown>
const shell = (api: JeeflowApi) => api as unknown as Shell

describe('api 稳定壳 × 写侧硬拒（注入缝在 config，不在门面）', () => {
  it('赋值当场硬拒并指回 fetchImpl / onRequest：拒完 in / keys / spread 一个键都没多', () => {
    const { api } = createJeeflowUi(makeConfig())
    const before = Object.keys(api).sort()

    expect(() => { shell(api).hostStub = { ping: () => 'pong' } }).toThrow(TypeError)
    expect(() => { shell(api).hostStub = 1 }).toThrow(/api 只读：赋值 "hostStub"/)
    expect(() => { shell(api).hostStub = 1 }).toThrow(/fetchImpl \/ onRequest/)

    expect(shell(api).hostStub).toBeUndefined()
    expect('hostStub' in api).toBe(false)
    // spread 走 ownKeys → getOwnPropertyDescriptor（判可枚举）→ get，任一 trap 被写侧带偏都会掉键
    expect(Object.keys(api).sort()).toEqual(before)
    expect(Object.keys({ ...api } as unknown as Shell).sort()).toEqual(before)
  })

  it('delete 当场硬拒：命名空间没被摘掉，本 ctx 的枚举面与别的 ctx 都不受影响', () => {
    const ctx = createJeeflowUi(makeConfig())
    expect(ctx.api.processSurrogate).toBeDefined()

    expect(() => { delete shell(ctx.api).processSurrogate }).toThrow(/api 只读：删除 "processSurrogate"/)
    expect(ctx.api.processSurrogate).toBeDefined()
    expect('processSurrogate' in ctx.api).toBe(true)
    expect(Object.keys(ctx.api)).toContain('processSurrogate')
    // 拒绝不落任何状态：隔壁实例的门面本来就互不相干
    expect(createJeeflowUi(makeConfig()).api.processSurrogate).toBeDefined()
  })

  it('patch 命名空间被拒后真实通道照常：请求仍打到 fetchImpl，不被静默改写', async () => {
    const calls: Call[] = []
    const { api } = createJeeflowUi(makeConfig({ fetchImpl: recordingFetch(calls) }))

    expect(() => { shell(api).processTask = { todoList: async () => 'stubbed' } })
      .toThrow(/api 只读：赋值 "processTask"/)

    await api.processTask.todoList()
    expect(calls.map((c) => c.url)).toEqual(['/base-a/wf/processTask/todoList'])
  })

  it('patch api.flow 被拒后 action 仍走门面内通道：拦截点是 onRequest，不是替换 flow', async () => {
    const calls: Call[] = []
    const seen: string[] = []
    const { api } = createJeeflowUi(makeConfig({
      fetchImpl: recordingFetch(calls),
      onRequest: (action) => { seen.push(action) },
    }))

    expect(() => { shell(api).flow = async () => 'via-stub' }).toThrow(/api 只读：赋值 "flow"/)

    await api.flow('custom/action')
    expect(seen).toEqual(['custom/action'])
    expect(calls.map((c) => c.url)).toEqual(['/base-a/wf/custom/action'])
  })

  it('markRaw 的 __v_skip 是唯一放行的属性定义：两枚壳都不抛、标记落内层对象、枚举面不变', () => {
    const ctx = createJeeflowUi(makeConfig())
    const apiKeys = Object.keys(ctx.api).sort()
    const cfgKeys = Object.keys(ctx.config).sort()

    expect(() => markRaw(ctx.config)).not.toThrow()
    expect(() => markRaw(ctx.api)).not.toThrow()

    // 非枚举 + 只在 ownKeys 层可见：落到内层那份对象，壳的 target 仍是空壳（镜像进 target 会撞不变量）
    expect(Object.keys(ctx.api).sort()).toEqual(apiKeys)
    expect(Object.keys(ctx.config).sort()).toEqual(cfgKeys)
    expect(Object.getOwnPropertyNames(ctx.api)).toContain('__v_skip')
    expect(ctx.config.baseUrl).toBe('/base-a')
    expect(ctx.config.getOperator()).toBe('u1')

    // 放行一枚标记不等于放开写面：其余定义照旧各按各的口径拒
    expect(() => Object.defineProperty(ctx.api, 'spied', { value: 'v', configurable: true }))
      .toThrow(/api 只读：定义 "spied"/)
    expect(() => Object.defineProperty(ctx.config, 'ghost', { value: 1, configurable: true }))
      .toThrow(/ctx.config 只读：定义 "ghost"/)
  })

  it('defineProperty 转发已撤：可配置定义同样硬拒且不留幽灵键；configurable:false 仍按原口径拒；换 config 后照常枚举', () => {
    const ctx = createJeeflowUi(makeConfig())
    const keys = Object.keys(ctx.api).sort()

    expect(() => Object.defineProperty(ctx.api, 'spied', {
      value: 'v', enumerable: true, writable: true, configurable: true,
    })).toThrow(/api 只读：定义 "spied"/)
    expect(shell(ctx.api).spied).toBeUndefined()
    expect(Object.keys(ctx.api).sort()).toEqual(keys)

    expect(() => Object.defineProperty(ctx.api, 'locked', {
      value: 'v', enumerable: true, writable: false, configurable: false,
    })).toThrow(/configurable:false/)
    expect(shell(ctx.api).locked).toBeUndefined()
    expect(Object.keys(ctx.api)).not.toContain('locked')
    // 壳没被焊死：换 config 重建门面后照常枚举（镜像非可配置进 target 就会在这一步炸）
    ctx.update(makeConfig({ baseUrl: '/api-b' }))
    expect(() => Object.keys(ctx.api)).not.toThrow()
    expect(Object.keys(ctx.api).length).toBeGreaterThan(0)
  })

  it('读侧既有保证未漂：壳与裸门面枚举出的命名空间/方法集逐字相同；两枚壳同为只读面', () => {
    const calls: Call[] = []
    const ctx = createJeeflowUi(makeConfig({ fetchImpl: recordingFetch(calls) }))
    const bare = createJeeflowApi(makeConfig({ fetchImpl: recordingFetch(calls) })).api
    const list = (a: JeeflowApi) => Object.keys(a)
      .filter((k) => k !== 'flow')
      .sort()
      .map((ns) => [ns, Object.keys(a[ns as keyof JeeflowApi] as Record<string, unknown>).sort()] as const)

    expect(list(ctx.api)).toEqual(list(bare))
    expect(list(ctx.api).flatMap(([, ms]) => ms).length).toBe(48)
    // 1.0.11 起两枚壳写侧同口径：都是当场抛 TypeError 的只读面，注入只认 config 的缝
    expect(() => { (ctx.config as unknown as Shell).baseUrl = '/hijack' }).toThrow(TypeError)
    expect(() => { shell(ctx.api).flow = 1 }).toThrow(TypeError)
    expect(ctx.config.baseUrl).toBe('/base-a')
  })

  it('config 壳没漏 defineProperty 陷阱：定义当场拒，且不落幽灵键、枚举/in/update 照常', () => {
    const ctx = createJeeflowUi(makeConfig())
    const cfgView = ctx.config as unknown as Shell

    expect(() => Object.defineProperty(ctx.config, 'ghost', {
      value: 1, enumerable: true, configurable: false,
    })).toThrow(/只读：定义/)
    expect(() => Object.defineProperty(ctx.config, 'ghost2', {
      value: 1, enumerable: true, configurable: true,
    })).toThrow(/只读：定义/)

    expect(cfgView.ghost).toBeUndefined()
    expect('ghost' in ctx.config).toBe(false)
    // 缺 defineProperty 陷阱时，幽灵键会静默落进空壳 target，ownKeys 与 has 从此长期抛穿
    expect(Object.keys(ctx.config)).toContain('baseUrl')
    expect(Object.keys(ctx.config)).not.toContain('ghost')
    ctx.update(makeConfig({ baseUrl: '/api-b' }))
    expect(Object.keys(ctx.config)).toContain('baseUrl')
    expect(ctx.config.baseUrl).toBe('/api-b')
  })

  it('冻结两枚壳当场硬拒：拒完壳没废——仍可枚举、可换形状，写侧也照样拒', () => {
    const ctx = createJeeflowUi(makeConfig())

    expect(() => Object.freeze(ctx.api)).toThrow(/preventExtensions/)
    expect(() => Object.freeze(ctx.config)).toThrow(/只读：冻结/)
    expect(() => Object.seal(ctx.api)).toThrow(TypeError)
    expect(() => Reflect.preventExtensions(ctx.config)).toThrow(TypeError)

    // 非可扩展性一旦落在壳的 target 上，ownKeys 就被焊死在那一刻的键集快照上
    expect(Object.isExtensible(ctx.api)).toBe(true)
    expect(Object.isExtensible(ctx.config)).toBe(true)
    expect(Object.keys(ctx.api).length).toBeGreaterThan(0)
    expect(Object.keys(ctx.config)).toContain('baseUrl')

    // 冻结失败后不会"退而求其次"允许晚到的 patch
    expect(() => { shell(ctx.api).latePatch = 1 }).toThrow(/api 只读：赋值 "latePatch"/)
    expect(Object.keys(ctx.api)).not.toContain('latePatch')
    ctx.update(Object.assign(makeConfig({ baseUrl: '/api-b' }), { extraKey: true }))
    expect(Object.keys(ctx.config)).toContain('extraKey')
    expect(Object.keys(ctx.api).length).toBeGreaterThan(0)
  })

  it('写侧硬拒让 update() 不再有静默丢失：patch 从未落地，换门面前后键集只跟门面走', () => {
    const ctx = createJeeflowUi(makeConfig())
    expect(() => { shell(ctx.api).hostStub = 'before' }).toThrow(/api 只读：赋值/)
    expect(Object.keys(ctx.api)).not.toContain('hostStub')
    const before = Object.keys(ctx.api).sort()

    ctx.update(makeConfig({ baseUrl: '/api-b' }))
    // 旧口径里这一步是"patch 无声蒸发"；现在写根本进不来，故没有任何东西可丢
    expect(shell(ctx.api).hostStub).toBeUndefined()
    expect(Object.keys(ctx.api).sort()).toEqual(before)
    expect(Object.keys(ctx.api).length).toBeGreaterThan(0)
    expect(ctx.config.baseUrl).toBe('/api-b')
  })
})
