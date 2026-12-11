/**
 * 零差异金样（i18n 批次 Wave 0 哨兵之一）。
 *
 * 主张：**不注入任何 i18n 的宿主，渲染结果逐字节不变**。这是 1.1.0 → 1.2.0 向后兼容唯一的硬证据，
 * 所以它必须在一行文案都还没迁移的树上录下、并在后续每一张迁移单里当闸。
 *
 * 挂载姿势对齐真实宿主（apps/demo/src/main.js:44,75 / apps/embed/src/main.js:82,133 都是
 * createJeeflowUi(cfg) + 手工 app.provide(JeeflowUiKey, ctx)）；本仓 JeeflowUiProvider 零消费者，
 * 拿它挂金样等于验一条线上没人走的路。cfg 里没有 i18n 键——这一条由「命题载体」用例机器核对，
 * 不靠注释自觉。
 *
 * 封版即死：本文件**没有** GOLDEN_UPDATE / -u 之类的重录开关。重录是一次性脚本（用完即删），
 * 产物落盘即封版。金样与源树之间由 manifest.vueTree（22 件 .vue 的内容指纹）焊死——
 * 想动金样必须同时动 manifest，而 manifest 的 vueTree 只能由真实 .vue 内容算出来。
 *
 * 时间不确定性（Q-11）已由实测归一：fixture 时间串一律不带时区后缀（本地挂钟串），
 * 再叠 vi.setSystemTime('2026-12-11T00:00:00')；跨区各跑一遍，22 枚全部逐字相同
 * （canary 反证：把任一 fixture 换成 `...Z` 绝对时刻串，立刻有 4 枚漂）。
 *
 * ⚠️ 跨区复证的跑法（本机 Windows git-bash/MSYS 实测，别照字面乱跑）：
 * - MSYS 会把带斜杠的 TZ **从 process.env 里丢掉**：`TZ=Asia/Shanghai node -e process.env.TZ`
 *   读到 undefined。但 zone 本身确实生效了——同一条命令里 Date 仍解析成 GMT+0800、
 *   Intl 也报 Asia/Shanghai。所以判"这一遍到底在哪个区"只能读 `Intl.DateTimeFormat()
 *   .resolvedOptions().timeZone` 或 getTimezoneOffset()，**绝不能拿 process.env.TZ 当凭据**
 *   （否则会误判成"两次同一配置"）。`TZ=UTC` 这类无斜杠值才会同时写进 process.env.TZ。
 * - 裸跑即本机默认区（实测 Asia/Shanghai），故只需再跑一遍 UTC 即为两区对照。
 * - 要连 process.env.TZ 一起钉住（例如 CI 想留可审计痕迹），用冒号占位再还原：
 *   `process.env.TZ = 'Asia:Shanghai'.split(':').join('/')`，须在 vitest **主进程加载期**设，
 *   worker 才会继承（实测 worker 内 resolved zone 与主进程一致）。
 * 这里刻意**不跳过** happy-dom 与真浏览器 toLocaleString 的差异问题——helpers.ts:55 的 short
 * 分支在 11 个渲染点被金样实际覆盖，跨 TZ 零漂移即证它进不了不确定面。
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { URL as NodeURL, fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  GOLDEN_TARGETS,
  goldenVueTree,
  makeGoldenConfig,
  pinGoldenClock,
  renderGoldenHtml,
  sha256,
  unpinGoldenClock,
} from './fixtures/render-fixtures'

// happy-dom 会顶掉全局 URL（相对解析拿的是 document.baseURI），故显式用 node:url 的 URL
const SRC = fileURLToPath(new NodeURL('../', import.meta.url))
const GOLDEN = fileURLToPath(new NodeURL('./golden/', import.meta.url))

interface Manifest {
  sourceCommit: string
  sealedBy: string
  harness: string
  vueCount: number
  vueTree: string
  files: Record<string, { source: string; sha256: string; bytes: number }>
}

const manifest = JSON.parse(readFileSync(`${GOLDEN}manifest.json`, 'utf8')) as Manifest

/** 仓根：__tests__ → src → ui-kit → packages → 仓根 */
const REPO_ROOT = fileURLToPath(new NodeURL('../../../../', import.meta.url))

/** goldenVueTree 报的是 src/ 相对路径（与棘轮预算表同口径）；目标清单里的 source 带 src/ 前缀便于直接点开 */
const VUE_SOURCES = goldenVueTree(SRC).files.map((f) => `src/${f}`)

/** 金样断了要给得出人话：定位到首个差异行并并排两侧片段，而不是甩两个 sha */
function firstDiff(recorded: string, actual: string): string {
  const a = recorded.split('\n')
  const b = actual.split('\n')
  const at = a.findIndex((l, i) => l !== b[i])
  const line = at < 0 ? Math.min(a.length, b.length) : at
  return [
    `首个差异在第 ${line + 1} 行（金样 ${a.length} 行 / 实测 ${b.length} 行）`,
    `  金样: ${JSON.stringify((a[line] ?? '<无此行>').trim().slice(0, 160))}`,
    `  实测: ${JSON.stringify((b[line] ?? '<无此行>').trim().slice(0, 160))}`,
  ].join('\n')
}

describe('零差异金样（未注入 i18n 的宿主渲染面）', () => {
  beforeAll(() => pinGoldenClock())
  afterAll(() => unpinGoldenClock())

  it('覆盖面＝src/**/*.vue 全部在册，且与 manifest、与目标清单一一枚射', () => {
    const tree = goldenVueTree(SRC)
    expect(manifest.vueCount, 'manifest.vueCount 与源树 .vue 件数不符').toBe(tree.vueCount)
    expect(GOLDEN_TARGETS, '目标清单必须覆盖每一件 .vue（新组件也要录金样）').toHaveLength(tree.vueCount)
    expect(new Set(GOLDEN_TARGETS.map((t) => t.id)).size, '金样 id 撞名').toBe(GOLDEN_TARGETS.length)
    for (const t of GOLDEN_TARGETS) {
      expect(manifest.files[t.id], `manifest 里没有 ${t.id}`).toBeDefined()
      expect(manifest.files[t.id].source, `${t.id} 的 source 与目标清单不符`).toBe(t.source)
      expect(VUE_SOURCES, `目标登记的源文件不在 .vue 清单里：${t.source}`).toContain(t.source)
    }
    // 反向：源树里有 .vue 但没人给它录金样，等于新组件绕过零差异主张
    const covered = new Set(GOLDEN_TARGETS.map((t) => t.source))
    expect(VUE_SOURCES.filter((f) => !covered.has(f)), '以下 .vue 未纳入金样覆盖面').toEqual([])
  })

  it('golden/*.html 落盘件数与目标清单一致，且不多不少（漏一枚等于该组件无人看守）', () => {
    const onDisk = readdirSync(GOLDEN).filter((f) => f.endsWith('.html')).map((f) => f.replace(/\.html$/, ''))
    expect(onDisk).toHaveLength(GOLDEN_TARGETS.length)
    expect([...onDisk].sort()).toEqual(GOLDEN_TARGETS.map((t) => t.id).sort())
  })

  it('封版完整性：每枚 html 的 sha256 与字节数都与 manifest 相符', () => {
    const offenders: string[] = []
    for (const [id, meta] of Object.entries(manifest.files)) {
      const p = `${GOLDEN}${id}.html`
      if (!existsSync(p)) { offenders.push(`${id}: 文件缺失`); continue }
      const buf = readFileSync(p)
      if (sha256(buf) !== meta.sha256) offenders.push(`${id}: sha256 与 manifest 不符`)
      if (buf.byteLength !== meta.bytes) offenders.push(`${id}: 字节数 ${buf.byteLength} ≠ manifest ${meta.bytes}`)
    }
    expect(offenders, `金样被手改过而 manifest 没跟上\n${offenders.join('\n')}`).toEqual([])
  })

  it('源树指纹未漂：manifest.vueTree 必须由当前 22 件 .vue 实算得出', () => {
    const tree = goldenVueTree(SRC)
    expect(tree.digest, '金样与源树已分离——有 .vue 动过。先归因是 i18n 迁移还是误改，再决定退 manifest 还是退产物').toBe(manifest.vueTree)
    expect(manifest.sourceCommit).toMatch(/^[0-9a-f]{40}$/)
  })

  it('sourceCommit 与 git 对账：必须存在且是 HEAD 的祖先（不是只验格式）', () => {
    const sha = manifest.sourceCommit
    const git = (...args: string[]) =>
      execFileSync('git', ['-C', REPO_ROOT, ...args], { stdio: 'pipe', encoding: 'utf8' })
    expect(() => git('cat-file', '-e', `${sha}^{commit}`), 'sourceCommit 在 git 里不存在——manifest 被手改过？').not.toThrow()
    expect(() => git('merge-base', '--is-ancestor', sha, 'HEAD'), 'sourceCommit 不是 HEAD 的祖先——金样锚在别的分支/伪造提交上').not.toThrow()
  })

  it('命题载体：金样宿主配置里不存在 i18n 键（也不许有同名近义键混进去）', () => {
    const cfg = makeGoldenConfig() as unknown as Record<string, unknown>
    expect(Object.keys(cfg)).not.toContain('i18n')
    expect(Object.keys(cfg).filter((k) => /i18n|locale|messages|intl/i.test(k)), '配置里混进了译文注入键，金样不再是「未注入 i18n 的宿主」').toEqual([])
    // 宿主真实挂载姿势所需的三件套齐备
    for (const key of ['baseUrl', 'getOperator', 'fetchImpl']) expect(cfg[key], `金样配置缺 ${key}`).toBeDefined()
  })

  it('金样录的是就绪态：JfFlowViewer 的 100ms ready 已被显式越过，不是偶然停在加载态', () => {
    const html = readFileSync(`${GOLDEN}ui__JfFlowViewer.html`, 'utf8')
    expect(html).toContain('jf-flowviewer-root')
    expect(html, '金样录在加载态——flushRenders 的 220ms settle 失效了，跨机器会漂').not.toContain('jf-flowviewer-loading')
    expect(html).toContain('ding-designer')
    expect(html).toContain('jf-viewer-legend')
  })

  it.each(GOLDEN_TARGETS.map((t) => [t.id, t] as const))('%s 渲染产物逐字节等于金样', async (_id, t) => {
    const recorded = readFileSync(`${GOLDEN}${t.id}.html`, 'utf8')
    const actual = await renderGoldenHtml(t)
    expect(actual, `${t.source} 的渲染结果偏离金样（未注入 i18n 的宿主不该看到任何差异）\n${firstDiff(recorded, actual)}`).toBe(recorded)
    expect(sha256(actual), `${t.id} 实测 sha256 与 manifest 不符`).toBe(manifest.files[t.id].sha256)
  })
})
