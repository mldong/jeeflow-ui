/**
 * 硬编码中文文案棘轮（i18n 批次 Wave 0 哨兵之二）：每个源文件的中文计数预算，只降不升。
 *
 * ── 计数口径（Q-10 裁定的权威定义，后人问「448/449 这些数怎么来的」看这里）──────────────
 * 一处 = 一个**装了中文的文案载体**，按出现次数计（同一串出现两次算两处）：
 *   1. 字符串字面量 `'…'` / `"…"` / `` `…` ``，内容含中文即计 1 处——
 *      **带 ${} 插值的模板字面量计入**（它照样是要迁的文案，只是拆成段而已）。
 *   2. .vue 的 <template> 区里，属性值（含静态与 :prop / v-bind / @evt 绑定值）算一个槽：
 *      槽内有引号子字面量的，按子字面量逐枚计（`:title="formId ? '编辑委托' : '新增委托'"` = 2 处）；
 *      没有子字面量的整槽计 1 处（`title="实例详情"` = 1 处）。
 *   3. <template> 的文本节点（标签之间那一段）整槽计 1 处——`共 {{ n }} 条` 是 1 个可见文案槽，
 *      不按 CJK 串把它劈成两半；劈开只会让计数随排版抖，不会让它更真。
 *   4. <script> / <style> 区里裸写的中文标识符计 1 处（ApplyListPage.vue:85 的
 *      `groups.value = { 全部流程: … }`——它直接当分组标题渲染到页面上，漏了它等于给绕过 i18n 开门）。
 * 剔除（一律不计）：
 *   - 块注释 /* … *\/（JS 与 CSS 通用）
 *   - HTML 注释 <!-- … -->
 *   - 整行 // 注释，以及**字符串外**的行尾 // 注释（行尾这条是从「只剔整行」收紧来的：
 *     types.ts 的 `// 全量任务，…可"重新提交"` 里那对引号是注释内容，按字面量算就成了假阳性——
 *     实测口径下 types.ts 由 1 处归 0 处，差量已随本表上报）。
 *   - 正则字面量内的引号（toast.ts:34 的 /[&<>"']/）不参与引号配对，避免串味后续扫描。
 * 中文判定沿用 testid-registry.spec.ts:41 的同一套区间：扩展A 3400-4DBF / 统一表意 4E00-9FFF /
 * CJK 标点 3000-303F / 全角 FF00-FFEF。
 *
 * 扫描面 = src/**\/*.{vue,ts}，排除规则写在下面代码里（不写进 json——json 归后续批次拥有）。
 * 预算表在 ratchet/*.json，按迁移批次分片；exempt.json 里的是开发期报错文案，
 * **永不参与「终局为 0」的主张**，但同样钉死上限防漂。
 * 复核入口：JEEFLOW_RATCHET_REPORT=1 打印逐文件实际值。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { URL as NodeURL, fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// happy-dom 会顶掉全局 URL，故显式用 node:url 的 URL
const SRC = fileURLToPath(new NodeURL('../', import.meta.url))
const RATCHET = fileURLToPath(new NodeURL('./ratchet/', import.meta.url))

/** 排除规则归本文件拥有：__tests__ 是门禁自身，i18n 是后续批次的译文资源目录 */
function isExcludedDir(name: string): boolean {
  return name === '__tests__' || name === 'i18n'
}
function isScanned(name: string): boolean {
  return /\.(vue|ts)$/.test(name)
}

const CJK_CLASS = '[\\u3400-\\u4DBF\\u4E00-\\u9FFF\\u3000-\\u303F\\uFF00-\\uFFEF]'
const HAS_CJK = new RegExp(CJK_CLASS)
const CJK_RUN = new RegExp(`${CJK_CLASS}+`, 'g')
const STR_LIT = new RegExp("'([^'\\n]*)'|\"([^\"\\n]*)\"|`([\\s\\S]*?)`", 'g')
// 属性值里允许出现另一种引号，故 <[^>]*> 那种写法会把 :disabled="a > b" 截断——这里按引号配对扫标签
const TAG = new RegExp('<(?:[^>\\x27\\x22]|\\x27[^\\x27]*\\x27|\\x22[^\\x22]*\\x22)*>', 'g')

function blank(m: string): string { return ' '.repeat(m.length) }

/** 块注释 / HTML 注释 / 整行 // ——按长度抹平，保住后续每处命中的真实行号 */
function stripBlockComments(text: string, isVue: boolean): string {
  let s = isVue ? text.replace(/<!--[\s\S]*?-->/g, blank) : text
  s = s.replace(/\/\*[\s\S]*?\*\//g, blank)
  return s.split('\n').map((l) => (/^\s*\/\//.test(l) ? blank(l) : l)).join('\n')
}

/**
 * 抹掉字符串外的 // 行尾注释。逐字符跟踪引号态，于是
 * `'https://x'`（串内）、`/[&<>"']/`（正则内）、`// 含引号"的注释` 都不会把状态带偏。
 */
function stripLineComments(s: string): string {
  const out: string[] = []
  let i = 0
  let q: string | null = null
  let prev = ''
  while (i < s.length) {
    const c = s[i]
    if (q) {
      out.push(c)
      if (c === '\\') { if (i + 1 < s.length) out.push(s[i + 1]); i += 2; continue }
      if (c === q) q = null
      i++
      continue
    }
    if (c === '"' || c === "'" || c === '`') { q = c; out.push(c); i++; prev = c; continue }
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue }
    // 只有「此处该出现值」的位置才可能是正则字面量，否则 a / b 会被当成串
    if (c === '/' && /[(,=:[!&|?{};+\-*%~^]|^$/.test(prev)) {
      let j = i + 1
      let cls = false
      while (j < s.length && (cls || s[j] !== '/')) {
        if (s[j] === '\\') { j += 2; continue }
        if (s[j] === '[') cls = true
        else if (s[j] === ']') cls = false
        else if (s[j] === '\n') break
        j++
      }
      if (j < s.length && s[j] === '/' && s[j + 1] !== '*') {
        out.push(s.slice(i, j + 1))
        i = j + 1
        while (i < s.length && /[gimsuy]/.test(s[i])) { out.push(s[i]); i++ }
        prev = '/'
        continue
      }
    }
    out.push(c)
    i++
    if (!/\s/.test(c)) prev = c
  }
  return out.join('')
}

function stringLiterals(s: string): string[] {
  return [...s.matchAll(new RegExp(STR_LIT.source, 'g'))]
    .map((m) => m[1] ?? m[2] ?? m[3])
    .filter((x) => HAS_CJK.test(x))
}

/** 字符串外的裸中文（`{ 全部流程: … }` 这类中文属性名） */
function bareCjkRuns(s: string): string[] {
  const masked = stripLineComments(s).split('')
  for (const m of masked.join('').matchAll(new RegExp(STR_LIT.source, 'g'))) {
    for (let i = m.index; i < m.index + m[0].length; i++) masked[i] = ' '
  }
  return [...masked.join('').matchAll(new RegExp(CJK_RUN.source, 'g'))].map((m) => m[0])
}

interface Regions { tpl: string; scr: string; sty: string }
/** .vue 分三区：真实源文件一律 template 在前（22 件已逐件核过），故按首个出现位置切 */
function regionsOf(s: string): Regions {
  const t = s.indexOf('<template')
  const sc = s.indexOf('<script')
  const st = s.indexOf('<style')
  const endAfter = (at: number) => [sc, st, s.length].filter((x) => x > at).sort((a, b) => a - b)[0] ?? s.length
  return {
    tpl: t >= 0 ? s.slice(t, endAfter(t)) : '',
    scr: sc >= 0 ? s.slice(sc, endAfter(sc)) : '',
    sty: st >= 0 ? s.slice(st, endAfter(st)) : '',
  }
}

/** 从开引号处读出配对闭合的完整属性值（允许内层出现另一种引号） */
function readQuoted(s: string, i: number): { val: string; end: number } | null {
  const q = s[i]
  if (q !== '"' && q !== "'") return null
  const j = s.indexOf(q, i + 1)
  return j < 0 ? { val: s.slice(i + 1), end: s.length } : { val: s.slice(i + 1, j), end: j }
}

/** <template> 区的文案载体：属性值按子字面量拆，文本节点整槽计 */
function templateCarriers(tpl: string): string[] {
  const out: string[] = []
  const tagRe = new RegExp(TAG.source, 'g')
  let last = 0
  let m: RegExpExecArray | null
  const scanTag = (tag: string) => {
    let k = 0
    while (k < tag.length) {
      const eq = tag.indexOf('=', k)
      if (eq < 0) break
      let q = eq + 1
      while (q < tag.length && /\s/.test(tag[q])) q++
      const r = readQuoted(tag, q)
      if (!r) { k = eq + 1; continue }
      if (HAS_CJK.test(r.val)) {
        const inner = stringLiterals(r.val)
        out.push(...(inner.length ? inner : [r.val]))
      }
      k = r.end + 1
    }
  }
  while ((m = tagRe.exec(tpl))) {
    const text = tpl.slice(last, m.index)
    if (HAS_CJK.test(text)) out.push(text)
    scanTag(m[0])
    last = m.index + m[0].length
  }
  const tail = tpl.slice(last)
  if (HAS_CJK.test(tail)) out.push(tail)
  return out
}

/** 一个文件里的中文文案载体（导出给一次性生成分片表的脚本，闸与表同源、不可能各算一套口径） */
export function cjkCarriersOf(absPath: string): string[] {
  const isVue = absPath.endsWith('.vue')
  const stripped = stripBlockComments(readFileSync(absPath, 'utf8'), isVue)
  if (!isVue) {
    const t = stripLineComments(stripped)
    return [...stringLiterals(t), ...bareCjkRuns(t)]
  }
  const { tpl, scr, sty } = regionsOf(stripped)
  const s = stripLineComments(scr)
  const y = stripLineComments(sty)
  return [...templateCarriers(tpl), ...stringLiterals(s), ...bareCjkRuns(s), ...stringLiterals(y), ...bareCjkRuns(y)]
}

export function countCjk(absPath: string): number {
  return cjkCarriersOf(absPath).length
}

function walkScanned(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = `${dir}/${name}`
    if (statSync(full).isDirectory()) return isExcludedDir(name) ? [] : walkScanned(full)
    return isScanned(name) ? [full] : []
  })
}

/** 预算表键＝src/ 相对路径（与分片、与迁移单口径一致） */
export function relOf(absPath: string): string {
  return absPath.slice(SRC.length + 1).split('\\').join('/')
}

interface Shard {
  shard: string
  batch: string
  /** 该分片是否承诺「迁到 0」——exempt 分片否 */
  slatedForZero: boolean
  note: string
  budget: Record<string, number>
}

function loadShards(): Array<{ file: string } & Shard> {
  return readdirSync(RATCHET)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((file) => ({ file, ...JSON.parse(readFileSync(`${RATCHET}${file}`, 'utf8')) } as { file: string } & Shard))
}

const shards = loadShards()
const budgetOf = new Map<string, { n: number; shard: string; slatedForZero: boolean }>()
for (const sh of shards) {
  for (const [k, v] of Object.entries(sh.budget)) {
    budgetOf.set(k, { n: v, shard: sh.shard, slatedForZero: sh.slatedForZero })
  }
}

const actuals = walkScanned(SRC)
  .map((f) => ({ rel: relOf(f), n: countCjk(f) }))
  .sort((a, b) => a.rel.localeCompare(b.rel))

const REPORT = process.env.JEEFLOW_RATCHET_REPORT === '1'

/**
 * Wave 0 上报的全树硬编码中文基线。这是**上界**，不是等值：迁移只会让它变小，
 * 若写成 `total === 基线`，文案真迁完的那一刻唯一的消红方式是下调这个常量——
 * 正是"要靠改断言才能变绿"的形状（P1）。预算表合计仍必须等于实算（budgeted === total）。
 */
const WAVE0_BASELINE = 449

describe('硬编码中文棘轮（预算只降不升）', () => {
  it('分片表齐备且键不重名', () => {
    expect(shards.map((s) => s.shard).sort()).toEqual(
      ['exempt', 't2-core', 't3-pages-a', 't4-pages-b', 't5-drawers-ui'],
    )
    const dupes = shards.flatMap((s) => Object.keys(s.budget)).filter((k, i, all) => all.indexOf(k) !== i)
    expect([...new Set(dupes)], `同一文件出现在多个分片里: ${dupes.join(', ')}`).toEqual([])
    for (const s of shards) {
      expect(s.batch, `${s.file} 没写 batch`).toBeTruthy()
      expect(s.note, `${s.file} 没写 note`).toBeTruthy()
    }
  })

  it('预算表里不得登记已不存在的源文件（迁完/删掉就退键，别留幽灵预算）', () => {
    const present = new Set(actuals.map((a) => a.rel))
    const ghosts = [...budgetOf.keys()].filter((k) => !present.has(k))
    expect(ghosts, `以下预算键在 src/ 里已无对应文件: ${ghosts.join(', ')}`).toEqual([])
  })

  it('只降不升：逐文件实际计数不得超过预算', () => {
    const over: string[] = []
    for (const a of actuals) {
      const b = budgetOf.get(a.rel)
      if (b && a.n > b.n) over.push(`${a.rel} 实际 ${a.n} > 预算 ${b.n}（分片 ${b.shard}）`)
    }
    expect(over, `新增硬编码中文，或分片预算被抬高：\n${over.join('\n')}`).toEqual([])
  })

  it('漏网即红：有中文却没进预算表的源文件必须登记', () => {
    const unregistered = actuals.filter((a) => a.n > 0 && !budgetOf.has(a.rel))
    expect(unregistered, `以下文件含硬编码中文但不在任何分片里（绕过棘轮）: ${unregistered.map((u) => `${u.rel}=${u.n}`).join(', ')}`).toEqual([])
  })

  it('exempt 面只管开发期报错文案，不得被拿去夹带界面文案', () => {
    const exempt = shards.find((s) => !s.slatedForZero)
    expect(exempt, '找不到 slatedForZero=false 的 exempt 分片').toBeDefined()
    expect(Object.keys(exempt!.budget).sort()).toEqual(['form-registry.ts', 'provider.ts'])
    // 14 处逐字对齐 owner 核实的规模：provider 13 + form-registry 1
    expect(Object.values(exempt!.budget).reduce((s, n) => s + n, 0), 'exempt 总额应为 provider 13 + form-registry 1 = 14').toBe(14)
    for (const [k, v] of Object.entries(exempt!.budget)) {
      const a = actuals.find((x) => x.rel === k)
      expect(a, `exempt 键 ${k} 不在扫描面上`).toBeDefined()
      expect(a!.n, `exempt 文件 ${k} 实际 ${a!.n} ≠ 登记 ${v}——开发期报错文案漂了，先归因再改表`).toBe(v)
    }
  })

  it(`基线自证：实算不超过 Wave 0 上界 ${WAVE0_BASELINE}，且预算表总额＝实算总额`, () => {
    const total = actuals.reduce((s, a) => s + a.n, 0)
    const budgeted = [...budgetOf.values()].reduce((s, b) => s + b.n, 0)
    expect(total, `全树实算 ${total} 处超过 Wave 0 上界 ${WAVE0_BASELINE}——新增了硬编码中文`).toBeLessThanOrEqual(WAVE0_BASELINE)
    expect(budgeted, `预算表合计 ${budgeted} 与实算 ${total} 不符（迁移后须同步下调分片预算，不许只改基线）`).toBe(total)
    expect(actuals.filter((a) => a.n > 0).length, '含中文的源文件件数超过 Wave 0 的 22 件').toBeLessThanOrEqual(22)
    if (REPORT) {
      console.log('[ratchet] 逐文件实际值 / 预算：\n' + actuals
        .map((a) => `  ${String(a.n).padStart(3)}  ${(budgetOf.get(a.rel)?.n ?? '-').toString().padStart(3)}  ${a.rel}`)
        .join('\n'))
      console.log(`[ratchet] 合计 ${total} 处 / 扫描文件 ${actuals.length} 件 / 含中文 ${actuals.filter((a) => a.n > 0).length} 件`)
    }
  })
})
