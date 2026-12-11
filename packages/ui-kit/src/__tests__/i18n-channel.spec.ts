/**
 * i18n 通道（Wave 1 · T2a）：只验"管道"，不动任何一条文案。
 *
 * 钉住四件事：
 *  1. 回落链五环 + translate 最高优先级 + 全链未命中返回键本身（src/i18n/resolve.ts 的口径）；
 *  2. ctx.t 函数标识稳定 + locale 切换走响应式 ⇒ 组件实例不重挂载（C5）；
 *  3. 只读面（api / config 两枚壳）不因新增通道而破；
 *  4. 未注入 i18n 的宿主渲染面与金样逐字节同（拿 ui__JfBadge 现场重渲染对盘）。
 *
 * 本文件在 __tests__ 下，棘轮与 vueTree 指纹都排除该目录——测试用中文串不参与计数。
 */
import { readFileSync } from 'node:fs'
import { URL as NodeURL, fileURLToPath } from 'node:url'
import { defineComponent, h, nextTick, onMounted } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { createJeeflowUi, JeeflowUiProvider, useJeeflowUi } from '../provider'
import type { JeeflowUiContext, JeeflowUiProviderConfig } from '../provider'
import { registerJeeflowBuiltinMessages } from '../i18n'
import { makeConfig, mountKit } from './harness'
import { GOLDEN_TARGETS, makeGoldenConfig, renderGoldenHtml, sha256 } from './fixtures/render-fixtures'

const GOLDEN = fileURLToPath(new NodeURL('./golden/', import.meta.url))

const cfg = (over: Partial<JeeflowUiProviderConfig> = {}): JeeflowUiProviderConfig => makeConfig(over)

describe('回落链（translate → messages[locale] → messages[fallback] → builtin[locale] → builtin[fallback] → key）', () => {
  it('分支①：translate 命中即停，且优先级高于 messages', () => {
    const ctx = createJeeflowUi(cfg({
      i18n: {
        locale: 'zh-CN',
        messages: { 'zh-CN': { 'common.ok': '表里的好' } },
        translate: (key) => (key === 'common.ok' ? '翻译器的好' : undefined),
      },
    }))
    expect(ctx.t('common.ok')).toBe('翻译器的好')
  })

  it('分支①负：translate 返回 undefined＝"我不管这个键"，继续走 messages', () => {
    const ctx = createJeeflowUi(cfg({
      i18n: {
        locale: 'zh-CN',
        messages: { 'zh-CN': { 'common.ok': '确定' } },
        translate: (key) => (key === '别的键' ? '串台' : undefined),
      },
    }))
    expect(ctx.t('common.ok')).toBe('确定')
  })

  it('分支②：messages[locale] 命中', () => {
    const ctx = createJeeflowUi(cfg({
      i18n: { locale: 'en-US', messages: { 'en-US': { 'a.b': 'Hello' }, 'zh-CN': { 'a.b': '你好' } } },
    }))
    expect(ctx.t('a.b')).toBe('Hello')
  })

  it('分支③：messages[locale] 未命中 → messages[fallbackLocale]', () => {
    const ctx = createJeeflowUi(cfg({
      i18n: { locale: 'en-US', fallbackLocale: 'fr-FR', messages: { 'fr-FR': { 'a.b': 'Bonjour' } } },
    }))
    expect(ctx.t('a.b')).toBe('Bonjour')
  })

  it('分支④：messages 全miss → builtin[locale]（内建表容器）', () => {
    registerJeeflowBuiltinMessages('t2a-b1', { 't2a.onlyB1': '内建一', 't2a.onlyB2': '内建二' })
    registerJeeflowBuiltinMessages('t2a-b2', { 't2a.onlyB2': '内建二（兜底档）' })
    const ctx = createJeeflowUi(cfg({
      i18n: { locale: 't2a-b1', fallbackLocale: 't2a-b2', messages: {} },
    }))
    expect(ctx.t('t2a.onlyB1')).toBe('内建一')
  })

  it('分支⑤：builtin[locale] 未命中该键 → builtin[fallbackLocale]', () => {
    const ctx = createJeeflowUi(cfg({
      i18n: { locale: 't2a-b1', fallbackLocale: 't2a-b2', messages: {} },
    }))
    // t2a.onlyB2 在 b1 表里存在，换一个只进 b2 的键验证第⑤环本身
    registerJeeflowBuiltinMessages('t2a-b2', { 't2a.onlyB2b': '兜底档' })
    expect(ctx.t('t2a.onlyB2b')).toBe('兜底档')
  })

  it('分支⑥：全链未命中 → 返回键本身（宿主未注入 i18n 时 t 只会走这一环与④⑤的内建缺省档）', () => {
    expect(createJeeflowUi(cfg()).t('nope.nothere')).toBe('nope.nothere')
    const ctx = createJeeflowUi(cfg({ i18n: { locale: 'xx-YY', messages: {} } }))
    expect(ctx.t('nope.nothere')).toBe('nope.nothere')
  })

  it('空串是有效译文（命中判据是 string，不是 truthy）', () => {
    const ctx = createJeeflowUi(cfg({ i18n: { locale: 'zh-CN', messages: { 'zh-CN': { 'x.empty': '' } } } }))
    expect(ctx.t('x.empty')).toBe('')
  })

  it('宿主只给 locale 不给 fallbackLocale → 缺省回落 zh-CN（内建文案的语言）', () => {
    registerJeeflowBuiltinMessages('zh-CN', { 't2a.default.fallback': '缺省内建' })
    const ctx = createJeeflowUi(cfg({ i18n: { locale: 'de-DE', messages: {} } }))
    expect(ctx.t('t2a.default.fallback')).toBe('缺省内建')
  })
})

describe('整包委托与参数插值', () => {
  it('宿主 $t 直接当 translate 传入：键与 params 原样转交，返回值不再二次插值', () => {
    const hostDict: Record<string, string> = { 'wf.approve': 'Approve {n}' }
    const hostT = vi.fn((key: string, params?: Record<string, unknown>) => hostDict[key])
    const ctx = createJeeflowUi(cfg({
      i18n: { locale: 'en-US', translate: hostT, messages: { 'en-US': { 'wf.approve': '表值不该被读到' } } },
    }))
    expect(ctx.t('wf.approve', { n: 3 })).toBe('Approve {n}')
    expect(hostT).toHaveBeenCalledWith('wf.approve', { n: 3 })
  })

  it('messages/builtin 命中的模板做 {name} 插值：给值替换、漏传占位原样保留、容忍花括号内空白', () => {
    const ctx = createJeeflowUi(cfg({
      i18n: {
        locale: 'zh-CN',
        messages: { 'zh-CN': { 'list.total': '共 {n} 条，页 { page }，含 {missing} 与 {zero}' } },
      },
    }))
    expect(ctx.t('list.total', { n: 12, page: 2, zero: 0 })).toBe('共 12 条，页 2，含 {missing} 与 0')
    expect(ctx.t('list.total'), '不传 params 时模板原样返回').toBe('共 {n} 条，页 { page }，含 {missing} 与 {zero}')
  })
})

describe('ctx.t 身份稳定 × locale 响应式（C5：不重挂载）', () => {
  const MESSAGES = {
    'zh-CN': { 'probe.greet': '你好 {n}' },
    'en-US': { 'probe.greet': 'hi {n}' },
  }

  /** 子组件 setup 解构 t（真实组件的姿势），并数自己被打了几次 setup / mounted */
  function makeProbe(counts: { setups: number; mounts: number; renders: number }) {
    return defineComponent({
      name: 'I18nProbe',
      setup() {
        counts.setups += 1
        onMounted(() => { counts.mounts += 1 })
        const { t } = useJeeflowUi()
        return () => {
          counts.renders += 1
          return h('span', { 'data-testid': 'i18n-probe' }, t('probe.greet', { n: 1 }))
        }
      },
    })
  }

  it('换 :config 对象切 locale：文本变了、setup/onMounted 计数不变（就地 patch，非重挂载）', async () => {
    const counts = { setups: 0, mounts: 0, renders: 0 }
    const Probe = makeProbe(counts)
    const w = mount(JeeflowUiProvider, {
      props: { config: cfg({ i18n: { locale: 'zh-CN', messages: MESSAGES } }) },
      slots: { default: () => h(Probe) },
    })
    expect(w.get('[data-testid="i18n-probe"]').text()).toBe('你好 1')
    expect(counts.setups, '挂载期不该有第二次 setup').toBe(1)
    expect(counts.mounts, '挂载期不该有第二次 onMounted').toBe(1)

    await w.setProps({ config: cfg({ i18n: { locale: 'en-US', messages: MESSAGES } }) })
    await nextTick()
    expect(w.get('[data-testid="i18n-probe"]').text(), 'locale 切换必须就地更新文本').toBe('hi 1')
    expect(counts.setups, 'C5 回归：子组件被重挂载（setup 又跑了一次）').toBe(1)
    expect(counts.mounts, 'C5 回归：子组件被重挂载（onMounted 又跑了一次）').toBe(1)
    expect(counts.renders, '重渲染必须真的发生过，否则"响应式"是假绿').toBeGreaterThan(1)
    w.unmount()
  })

  it('不重挂 Provider、直接 ctx.update 切 locale：同样就地更新', async () => {
    const counts = { setups: 0, mounts: 0, renders: 0 }
    const Probe = makeProbe(counts)
    let ctx!: JeeflowUiContext
    const Holder = defineComponent({
      setup() {
        ctx = useJeeflowUi()
        return () => h(Probe)
      },
    })
    const w = mount(JeeflowUiProvider, {
      props: { config: cfg({ i18n: { locale: 'zh-CN', messages: MESSAGES } }) },
      slots: { default: () => h(Holder) },
    })
    expect(w.text()).toBe('你好 1')
    ctx.update(cfg({ i18n: { locale: 'en-US', messages: MESSAGES } }))
    await nextTick()
    expect(w.text()).toBe('hi 1')
    expect(counts.setups).toBe(1)
    expect(counts.mounts).toBe(1)
    w.unmount()
  })

  it('t 函数标识稳定：update 前后、挂解构快照后都是同一引用', async () => {
    const kit = mountKit(cfg({ i18n: { locale: 'zh-CN', messages: MESSAGES } }))
    const ctx = kit.ctx()
    const tRef = ctx.t
    expect(tRef).toBe(ctx.t)
    await kit.setConfig(cfg({ i18n: { locale: 'en-US', messages: MESSAGES } }))
    expect(ctx.t).toBe(tRef)
    expect(ctx.t('probe.greet', { n: 2 })).toBe('hi 2')
    kit.unmount()
  })

  it('setLocale 只换语言：api/adapters 身份不变、t 引用不变、译文就地更新', async () => {
    const counts = { setups: 0, mounts: 0, renders: 0 }
    const Probe = makeProbe(counts)
    let ctx!: JeeflowUiContext
    const Holder = defineComponent({
      setup() {
        ctx = useJeeflowUi()
        return () => h(Probe)
      },
    })
    const w = mount(JeeflowUiProvider, {
      props: { config: cfg({ i18n: { locale: 'zh-CN', messages: MESSAGES } }) },
      slots: { default: () => h(Holder) },
    })
    const apiRef = ctx.api
    const adaptersRef = ctx.adapters
    const tRef = ctx.t
    expect(w.text()).toBe('你好 1')
    ctx.setLocale('en-US')
    await nextTick()
    expect(w.text(), 'setLocale 必须就地更新文本').toBe('hi 1')
    expect(ctx.api, 'setLocale 不许重建门面').toBe(apiRef)
    expect(ctx.adapters, 'setLocale 不许清空 adapters').toBe(adaptersRef)
    expect(ctx.t).toBe(tRef)
    expect(counts.setups).toBe(1)
    expect(counts.mounts).toBe(1)
    w.unmount()
  })

  it('update 传同一对象是 no-op（既有 update 语义），t 引用与译文都不动', () => {
    const one = cfg({ i18n: { locale: 'zh-CN', messages: MESSAGES } })
    const ctx = createJeeflowUi(one)
    const tRef = ctx.t
    ctx.update(one)
    expect(ctx.t).toBe(tRef)
    expect(ctx.t('probe.greet', { n: 1 })).toBe('你好 1')
  })
})

describe('只读面不因 i18n 通道而破', () => {
  const MESSAGES_LITE = { 'zh-CN': { 'probe.greet': '你好' } }

  it('写 ctx.config 成员（含 i18n 键）当场抛 TypeError', () => {
    const ctx = createJeeflowUi(cfg({ i18n: { locale: 'zh-CN' } }))
    expect(() => { (ctx.config as { i18n?: unknown }).i18n = { locale: 'en-US' } }).toThrow(TypeError)
    expect(() => { delete (ctx.config as { baseUrl?: unknown }).baseUrl }).toThrow(TypeError)
    expect(() => { Object.assign(ctx.config, { i18n: { locale: 'en-US' } }) }).toThrow(TypeError)
  })

  it('写 ctx.api 成员仍抛 TypeError；config 壳把 i18n 键如实转发出来', () => {
    const i18n = { locale: 'zh-CN', messages: MESSAGES_LITE }
    const ctx = createJeeflowUi(cfg({ i18n }))
    expect(() => { (ctx.api as unknown as Record<string, unknown>).processDefine = {} }).toThrow(TypeError)
    expect(ctx.config.i18n).toBe(i18n)
    expect(Object.keys(ctx.config)).toContain('i18n')
  })
})

describe('未注入 i18n 的宿主渲染面与金样逐字节同', () => {
  it('ui__JfBadge：现场重渲染等于落盘金样（makeGoldenConfig 无 i18n 键）', async () => {
    const target = GOLDEN_TARGETS.find((t) => t.id === 'ui__JfBadge')
    expect(target, '金样清单里找不到 ui__JfBadge').toBeDefined()
    const recorded = readFileSync(`${GOLDEN}${target!.id}.html`, 'utf8')
    const actual = await renderGoldenHtml(target!)
    expect(actual).toBe(recorded)
    expect(sha256(actual)).toBe(sha256(recorded))
    // 载体自查：这份"金样宿主配置"确实没有 i18n 键，t 全链落到"返回键本身"
    const goldenCfg = makeGoldenConfig() as unknown as Record<string, unknown>
    expect(Object.keys(goldenCfg)).not.toContain('i18n')
    expect(createJeeflowUi(goldenCfg as unknown as JeeflowUiProviderConfig).t('anything.at.all')).toBe('anything.at.all')
  })
})

