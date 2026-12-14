/**
 * 发布面契约：包元数据不许夹测试产物、样式出口路径必须真存在、门面计数不许漂回文档。
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { basename } from 'node:path'
import { URL as NodeURL, fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createJeeflowUi } from '../provider'
import { makeConfig, recordingFetch } from './harness'
import type { Call } from './harness'

// happy-dom 会顶掉全局 URL（相对解析拿的是 document.baseURI），故显式用 node:url 的 URL
const SRC = fileURLToPath(new NodeURL('../', import.meta.url))
const KIT_ROOT = fileURLToPath(new NodeURL('../../', import.meta.url))
const pkg = JSON.parse(readFileSync(`${KIT_ROOT}package.json`, 'utf8')) as {
  version: string
  description: string
  dependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  files?: string[]
  exports?: Record<string, unknown>
  scripts?: Record<string, string>
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = `${dir}/${name}`
    if (statSync(full).isDirectory()) return name === '__tests__' ? [] : walk(full)
    return /\.(ts|vue|css)$/.test(name) ? [full] : []
  })
}

describe('发布面 / 口径契约', () => {
  it('包元数据：零 runtime 依赖、peerDeps 只有 vue + 设计器、发布面＝dist ＋ 合规三件套', () => {
    expect(pkg.dependencies ?? {}).toEqual({})
    expect(Object.keys(pkg.dependencies ?? {})).toHaveLength(0)
    expect(pkg.peerDependencies).toEqual({
      vue: '^3.4.0',
      'mldong-flow-designer-dingtalk': '^3.2.10',
    })
    // 合规三件套必须随包发（Apache-2.0 再分发要带许可证正文与 NOTICE），仍严禁夹带测试产物
    expect(pkg.files).toEqual(['dist', 'README.md', 'LICENSE', 'NOTICE'])
    // 版本号不写死：发版轮必然先 bump 再跑门禁，钉死具体号会让"绿过的证据"在发布那一刻变红。
    // 需要精确核对时由发布运行显式注入 JEEFLOW_EXPECT_VERSION（见 RELEASE 流程），平时不参与断言。
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?$/)
    if (process.env.JEEFLOW_EXPECT_VERSION) {
      expect(pkg.version).toBe(process.env.JEEFLOW_EXPECT_VERSION)
    }
  })

  it('样式出口只有 ./dist/style.css，且源码里不再有指向不存在文件的引入说明', () => {
    expect(Object.keys(pkg.exports ?? {})).toEqual(['.', './dist/style.css'])
    const refs = walk(SRC).flatMap((f) => {
      const text = readFileSync(f, 'utf8')
      return [...text.matchAll(/@mldong\/jeeflow-ui\/dist\/[\w.-]+/g)].map((m) => `${f}: ${m[0]}`)
    })
    expect(refs.filter((r) => !r.endsWith('/dist/style.css'))).toEqual([])
    expect(refs.length).toBeGreaterThan(0)
  })

  it('声明产物不得包含测试文件：build 走排除 __tests__ 的 tsconfig', () => {
    expect(pkg.scripts?.build).toContain('tsconfig.build.json')
    const build = readFileSync(`${KIT_ROOT}tsconfig.build.json`, 'utf8')
    expect(build).toMatch(/"exclude"\s*:\s*\[[^\]]*"src\/__tests__"/)
    expect(JSON.parse(readFileSync(`${KIT_ROOT}tsconfig.json`, 'utf8')).include).toEqual(['src'])
  })

  it('门面计数与文档同代：48 方法 / 47 个不同 action URL，只有 listByTypeAsArray 不另发请求', async () => {
    const calls: Call[] = []
    const { api } = createJeeflowUi(makeConfig({ fetchImpl: recordingFetch(calls, {}) }))
    const arg = {
      id: '1', pageNo: 1, pageSize: 10, start: '2026-01-01 00:00:00',
      end: '2026-01-02 00:00:00', granularity: 'day', dimension: 'define', limit: 5,
    }
    const namespaces = Object.keys(api).filter((k) => k !== 'flow')
    const methods: Array<[string, (...args: unknown[]) => Promise<unknown>]> = []
    for (const ns of namespaces) {
      for (const [name, fn] of Object.entries(api[ns as keyof typeof api] as Record<string, unknown>)) {
        if (typeof fn === 'function') {
          methods.push([`${ns}.${name}`, fn as (...args: unknown[]) => Promise<unknown>])
        }
      }
    }
    expect(methods).toHaveLength(48)
    for (const [, fn] of methods) await fn(arg, arg, arg)
    const actions = new Set(calls.map((c) => c.url.replace(/^\/base-a\/wf\//, '')))
    expect(actions.size).toBe(47)
    expect([...actions]).toContain('processDesign/listByType')
    expect([...actions]).not.toContain('processDesign/listByTypeAsArray')
  })

  it('门面消费口径与 api.ts 头注同代（静态源码，不跑网络）：48 方法 / 47 action / 41 已消费 + 7 枚未消费清单逐项相等', () => {
    const apiText = readFileSync(`${SRC}api.ts`, 'utf8')

    // 定义面：走查 api 对象字面量——命名空间 4 空格 `ns: {`，方法 6 空格 `name: (` / `name: async ((`
    const defined: string[] = []
    let ns: string | null = null
    for (const line of apiText.split(/\r?\n/)) {
      const open = line.match(/^    (process[A-Za-z]+): \{/)
      if (open) { ns = open[1]; continue }
      if (ns && /^    \},/.test(line)) { ns = null; continue }
      const m = ns && line.match(/^      ([A-Za-z]\w*):\s*(?:async\s*)?\(/)
      if (m) defined.push(`${ns}.${m[1]}`)
    }
    // action 面：flow('ns/method') 实参字面量去重（listByTypeAsArray 复用 listByType，不另发请求）
    const actions = new Set([...apiText.matchAll(/'(process[A-Za-z]+\/[^']+)'/g)].map((m) => m[1]))

    // 消费面：src/** 组件里 `api.ns.method(` 调用点。排除定义文件 api.ts——其内部
    // api.processDesign.listByType() 是 listByTypeAsArray 的委派、不是消费；本包无解构 ns 后调用点
    const consumed = new Set<string>()
    for (const f of walk(SRC)) {
      if (!/\.(vue|ts)$/.test(f) || basename(f) === 'api.ts') continue
      for (const m of readFileSync(f, 'utf8').matchAll(/\bapi\.(process[A-Za-z]+)\.([A-Za-z]\w*)\s*\(/g)) {
        consumed.add(`${m[1]}.${m[2]}`)
      }
    }
    const definedSet = new Set(defined)
    expect(defined, '门面方法出现重名（缩进走查异常）').toHaveLength(definedSet.size)
    expect([...consumed].filter((c) => !definedSet.has(c)), '组件调用点引用了门面未定义的方法').toEqual([])
    const unconsumed = defined.filter((d) => !consumed.has(d)).sort()

    expect(defined, '门面方法总数').toHaveLength(48)
    expect(actions.size, '不同 action URL 数').toBe(47)
    expect(consumed.size, '已消费方法数').toBe(41)
    expect(unconsumed, '未消费方法数').toHaveLength(7)

    // 头注＝事实：把 api.ts 注释登记的计数与清单跟实测逐项对齐。组件消费面一漂，注释即谎言——本用例当场红
    const prose = apiText.split(/\r?\n/).filter((l) => /^\s*\*/.test(l)).map((l) => l.replace(/^\s*\*+/, '')).join('').replace(/\s+/g, '')
    const nums = prose.match(/现定义(\d+)个方法、对应(\d+)个不同actionURL.*其中(\d+)个已被本包组件消费，余下(\d+)个/)
    expect(nums, 'api.ts 头注没解析到「现定义 N 个方法…其中 M 个已消费」计数口径').not.toBeNull()
    expect(nums!.slice(1).map(Number), 'api.ts 头注计数与源码实测不符').toEqual([48, 47, 41, 7])
    const listed = prose.match(/留给宿主的出口（([^）]+)）/)?.[1] ?? ''
    expect(listed, 'api.ts 头注没解析到未消费清单（出口（…）段）').not.toBe('')
    // 注释混用简写（task.xxx / 裸名 deploy）：归一到 ns.method 再逐项比。裸名须唯一映射到一个未消费方法，
    // 否则红——逼作者在同名跨命名空间（如 deploy 有 processDefine/processDesign 两枚）时写全名
    const resolved = listed.split('/')
      .map((tok) => tok.trim().replace(/^task\./, 'processTask.'))
      .map((tok) => {
        if (tok.includes('.')) return tok
        const c = unconsumed.filter((u) => u.endsWith(`.${tok}`))
        expect(c, `头注裸名 "${tok}" 无法唯一映射到未消费方法`).toHaveLength(1)
        return c[0]
      })
      .sort()
    expect(resolved, 'api.ts 头注登记的未消费清单与实测逐项不等').toEqual(unconsumed)
  })

  it('权限码清单与源码同代：README 枚举的三段码＝组件实际查询的那几枚', () => {
    const readme = readFileSync(`${fileURLToPath(new NodeURL('../../../../', import.meta.url))}README.md`, 'utf8')
    const section = readme.split('### 权限码清单')[1]?.split('\n### ')[0] ?? ''
    // 只取表格「权限码」那一列，正文里的示例码不参与对账
    const documented = section
      .split('\n')
      .filter((l) => l.trimStart().startsWith('| `wf:'))
      .flatMap((l) => [...l.matchAll(/`(wf:[A-Za-z]+:[A-Za-z]+)`/g)].map((m) => m[1]))
    expect(documented.length, 'README 权限码小节没解析到任何一行').toBeGreaterThan(0)
    const queried = new Set<string>()
    for (const f of walk(SRC)) {
      if (!/\.(vue|ts)$/.test(f)) continue
      const text = readFileSync(f, 'utf8')
      // can(['a','b']) 内联（单/双引号）与 can(CODES) 同文件常量数组两种写法都算；
      // can(m.perms) 这类动态参数结构上就进不了上面两条，JfLayout 的宿主自定义菜单码不在此集
      const lists = [...text.matchAll(/can\(\s*\[([^\]]*)\]/g)].map((m) => m[1])
      for (const m of text.matchAll(/can\(\s*([A-Za-z_$][\w$]*)\s*\)/g)) {
        for (const d of text.matchAll(new RegExp(`\\b(?:const|let|var)\\s+${m[1]}\\s*(?::[^=]+)?=\\s*\\[([^\\]]*)\\]`, 'g'))) {
          lists.push(d[1])
        }
      }
      for (const list of lists) {
        for (const code of list.matchAll(/'([^']+)'/g)) queried.add(code[1])
        for (const code of list.matchAll(/"([^"]+)"/g)) queried.add(code[1])
      }
    }
    expect(new Set(documented).size, 'README 清单里有重码').toBe(documented.length)
    expect([...queried].sort()).toEqual([...new Set(documented)].sort())
    // 两段式（wf:{action}）是过期口径，不许以权限码形态出现在组件里
    expect([...queried].filter((c) => !/^wf:[A-Za-z]+:[A-Za-z]+$/.test(c))).toEqual([])
  })

  it('readonly 是类型面契约：JeeflowUiContext 的 api 与 config 两枚成员都声明了 readonly', () => {
    const provider = readFileSync(`${SRC}provider.ts`, 'utf8')
    const iface = provider.match(/\binterface\s+JeeflowUiContext\s*\{[\s\S]*?\n\}/)?.[0] ?? ''
    expect(iface, 'provider.ts 里没解析到 JeeflowUiContext 声明').not.toBe('')
    // 删掉 readonly 时用例全绿（防写靠运行期抛 TypeError），故在源码层钉住这两条声明。
    // api 与 config 同为只读稳定壳（写侧当场抛 TypeError，见 api-shell.spec）——类型面不能只写 config。
    expect(iface.match(/\n\s*readonly\s+config\s*:/), 'JeeflowUiContext.config 丢了 readonly').not.toBeNull()
    expect(iface.match(/\n\s*readonly\s+api\s*:/), 'JeeflowUiContext.api 丢了 readonly（运行面已是拒写壳，类型面必须对齐）').not.toBeNull()
  })

  const distFile = `${KIT_ROOT}dist/provider.d.ts`
  // dist 由 build:kit 产出、且不入库（gitignore）⇒ 只有"Build ui-kit 排在 Test ui-kit 之前"的腿才真跑到：
  // gate.yml 的 gate 与 release.yml 的 publish 现都已这样排，门禁机与发版机必然执行本断言。
  // 只跑 pnpm test 的场合（本地 fresh clone）用 skipIf 让本条在报告里显式成 skipped，
  // 不再静默 return——上一轮教训正是"源码写了、发射面没验"，而 ✓ passed 让人以为验过了。
  it.skipIf(!existsSync(distFile))('发射面同真：dist/provider.d.ts 的 JeeflowUiContext 里 api 与 config 都带 readonly（需先 pnpm build:kit）', () => {
    const emitted = readFileSync(distFile, 'utf8')
    const iface = emitted.match(/\binterface\s+JeeflowUiContext\s*\{[\s\S]*?\n\}/)?.[0] ?? ''
    expect(iface, 'dist/provider.d.ts 里没解析到 JeeflowUiContext——build 是否漏出该声明').not.toBe('')
    expect(iface.match(/\n\s*readonly\s+config\s*:/), '发射面丢了 readonly config').not.toBeNull()
    expect(iface.match(/\n\s*readonly\s+api\s*:/), '发射面丢了 readonly api（源码写了但没落到 .d.ts）').not.toBeNull()
  })

  it('主题 token 的层叠面：白标两枚走 :where(:root)，默认浅色在 :root，深色块覆盖同一批表面 token', () => {
    const css = readFileSync(`${SRC}style.css`, 'utf8')
    const block = (sel: string) =>
      [...css.matchAll(new RegExp(`(?:^|\\n)\\s*${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([\\s\\S]*?)\\}`, 'g'))]
        .map((m) => m[1])
        .join('\n')
    const whereRoot = block(':where(:root)')
    const plainRoot = block(':root')
    const darkRoot = block("html.dark, html[data-theme='dark']")

    // 零特异度：宿主自己 :root 的重定义无论引入先后都压得过，白标机制不被引入顺序左右
    for (const [token, value] of Object.entries({
      '--jf-primary-soft-border': '#bae0ff',
      '--jf-mask-bg': 'rgba(0, 0, 0, .35)',
    })) {
      expect(whereRoot, `${token} 未声明在 :where(:root) 下`).toContain(`${token}: ${value};`)
      expect(plainRoot, `${token} 仍在普通 :root 里，宿主覆盖会被引入顺序左右`).not.toContain(token)
    }
    // 浅色默认面在 :root；深色块（vben5 同口径 html.dark）必须覆盖同一批表面/文本 token
    for (const token of ['--jf-bg', '--jf-content-bg', '--jf-input-bg', '--jf-text', '--jf-border']) {
      expect(plainRoot, `:root 缺默认浅色 token ${token}`).toContain(token)
      expect(darkRoot, `深色块缺 ${token}——切 .dark 会留下浅色面`).toContain(token)
    }
  })

  it('旧口径「40 action」不得在门面文档里复活', () => {
    const texts = walk(SRC).map((f) => readFileSync(f, 'utf8'))
    const offenders = texts.filter((t) => /40\s*action/.test(t))
    expect(offenders).toEqual([])
    expect(pkg.description).toContain('47 action')
    expect(readFileSync(`${SRC}api.ts`, 'utf8')).toContain('47 个不同 action URL')
  })
})
