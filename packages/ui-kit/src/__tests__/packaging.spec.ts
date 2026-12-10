/**
 * 发布面契约：包元数据不许夹测试产物、样式出口路径必须真存在、门面计数不许漂回文档。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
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
      'mldong-flow-designer-dingtalk': '^3.2.8',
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

  it('readonly config 是类型面契约：JeeflowUiContext 的 config 成员声明了 readonly', () => {
    const provider = readFileSync(`${SRC}provider.ts`, 'utf8')
    const iface = provider.match(/\binterface\s+JeeflowUiContext\s*\{[\s\S]*?\n\}/)?.[0] ?? ''
    expect(iface, 'provider.ts 里没解析到 JeeflowUiContext 声明').not.toBe('')
    // 删掉 readonly 时 44 条用例全绿（防写靠运行期抛 TypeError），故在源码层钉住这条声明
    expect(iface.match(/\n\s*readonly\s+config\s*:/), 'JeeflowUiContext.config 丢了 readonly').not.toBeNull()
  })

  it('主题 token 的层叠面：866b918 补的三枚走 :where(:root)，原有 14 枚留在 :root', () => {
    const css = readFileSync(`${SRC}style.css`, 'utf8')
    const block = (sel: string) =>
      [...css.matchAll(new RegExp(`(?:^|\\n)\\s*${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([\\s\\S]*?)\\}`, 'g'))]
        .map((m) => m[1])
        .join('\n')
    const whereRoot = block(':where(:root)')
    const plainRoot = block(':root')

    // 零特异度：宿主自己 :root 的重定义无论引入先后都压得过，白标机制不被引入顺序左右
    for (const [token, value] of Object.entries({
      '--jf-primary-soft-border': '#bae0ff',
      '--jf-text-muted': '#999',
      '--jf-mask-bg': 'rgba(0, 0, 0, .35)',
    })) {
      expect(whereRoot, `${token} 未声明在 :where(:root) 下`).toContain(`${token}: ${value};`)
      expect(plainRoot, `${token} 仍在普通 :root 里，宿主覆盖会被引入顺序左右`).not.toContain(token)
    }
    // 14 枚原有 token 的层叠行为是既有设计，本用例只保证它们没被顺手挪走
    expect([...plainRoot.matchAll(/--jf-[\w-]+\s*:/g)]).toHaveLength(14)
  })

  it('旧口径「40 action」不得在门面文档里复活', () => {
    const texts = walk(SRC).map((f) => readFileSync(f, 'utf8'))
    const offenders = texts.filter((t) => /40\s*action/.test(t))
    expect(offenders).toEqual([])
    expect(pkg.description).toContain('47 action')
    expect(readFileSync(`${SRC}api.ts`, 'utf8')).toContain('47 个不同 action URL')
  })
})
