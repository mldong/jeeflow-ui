#!/usr/bin/env node
/**
 * 发布形态冒烟（@mldong/jeeflow-ui）
 *
 * 把 packages/ui-kit 当成"外部宿主会装的那份 npm 包"验一遍：npm pack → 装进系统临时目录的
 * 最小工程（vue 一并装，peer 缺失会让 import 直接炸，那是环境问题不是产物问题）→ 在工程内
 * 走 exports / main / module / types 四条解析路径断言符号可达。
 *
 * 只碰 npm registry，不碰任何 jeeflow 后端。前置：packages/ui-kit/dist 已构建（pnpm build:kit）。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const KIT = join(ROOT, 'packages', 'ui-kit')
const IS_WIN = process.platform === 'win32'
const KEEP = process.env.JEEFLOW_SMOKE_KEEP === '1'
const quote = (s) => (IS_WIN ? `"${String(s).replace(/"/g, '\\"')}"` : `'${String(s).replace(/'/g, `'\\''`)}'`)

let stage = '启动'
const die = (msg) => {
  console.error(`\n[smoke-published] FAIL @ ${stage}: ${msg}`)
  process.exit(1)
}
const step = (msg) => console.log(`[smoke-published] ${stage} :: ${msg}`)

/** shell: true —— Windows 上 npm 是 npm.cmd，Node ≥18.20 不经 shell 直接 EINVAL；
 *  命令名不进引号（cmd.exe 会把整行的首尾引号吃掉），只给参数加引号 */
function sh(cmd, args, opts = {}) {
  return spawnSync([cmd, ...args.map(quote)].join(' '), {
    shell: true,
    encoding: 'utf8',
    ...opts,
  })
}
function need(cmd, args, opts = {}) {
  const r = sh(cmd, args, opts)
  if (r.status !== 0) {
    const out = [r.stdout, r.stderr].filter(Boolean).join('\n').trim().split('\n').slice(-12).join('\n')
    die(`${cmd} ${args.join(' ')} exit=${r.status}\n${out}`)
  }
  return r
}

stage = '前置产物'
const kitPkg = JSON.parse(readFileSync(join(KIT, 'package.json'), 'utf8'))
step(`包 ${kitPkg.name}@${kitPkg.version}`)
for (const f of ['jeeflow-ui.js', 'jeeflow-ui.umd.cjs', 'index.d.ts', 'style.css']) {
  if (!existsSync(join(KIT, 'dist', f))) die(`packages/ui-kit/dist/${f} 缺失——先跑 pnpm build:kit`)
}

stage = '建临时工程'
const work = mkdtempSync(join(tmpdir(), 'jeeflow-ui-smoke-'))
step(work)
process.on('exit', () => {
  if (KEEP) console.log(`[smoke-published] 保留临时工程：${work}`)
  else rmSync(work, { recursive: true, force: true })
})
writeFileSync(
  join(work, 'package.json'),
  `${JSON.stringify({ name: 'jeeflow-ui-published-smoke', private: true, version: '0.0.0', type: 'module' }, null, 2)}\n`,
)

stage = '取 tarball'
let tarball = process.env.JEEFLOW_SMOKE_TARBALL
if (tarball) {
  tarball = resolve(tarball)
  if (!existsSync(tarball)) die(`JEEFLOW_SMOKE_TARBALL 指向不存在的文件：${tarball}`)
} else {
  const before = new Set(readdirSync(work))
  need('npm', ['pack', '--pack-destination', work], { cwd: KIT })
  const fresh = readdirSync(work).filter((f) => f.endsWith('.tgz') && !before.has(f))
  if (fresh.length !== 1) die(`npm pack 期望落 1 枚 tgz，实际 ${fresh.length}：${fresh.join(', ')}`)
  tarball = join(work, fresh[0])
}
step(`${tarball}（${statSync(tarball).size} B）`)

stage = '装 peer vue'
need('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error', 'vue@^3.4'], { cwd: work, stdio: 'inherit' })

stage = '装发布产物'
need('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error', tarball], { cwd: work, stdio: 'inherit' })
const installedRoot = join(work, 'node_modules', '@mldong', 'jeeflow-ui')
if (!existsSync(installedRoot)) die('安装后找不到 node_modules/@mldong/jeeflow-ui')

stage = '包内出口'
for (const f of ['dist/jeeflow-ui.js', 'dist/jeeflow-ui.umd.cjs', 'dist/index.d.ts', 'dist/style.css']) {
  if (!existsSync(join(installedRoot, f))) die(`tarball 缺 ${f}（files 白名单漏件）`)
}
const installedPkg = JSON.parse(readFileSync(join(installedRoot, 'package.json'), 'utf8'))
step(`已装 ${installedPkg.name}@${installedPkg.version}；peer 自动装配 vue=${peerVersion(work, 'vue')} mldong-flow-designer-dingtalk=${peerVersion(work, 'mldong-flow-designer-dingtalk')}`)

function peerVersion(dir, name) {
  const p = join(dir, 'node_modules', name, 'package.json')
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')).version : '未安装'
}

stage = '宿主侧解析断言'
writeFileSync(join(work, 'probe.mjs'), probeSource())
const probe = sh('node', ['probe.mjs'], { cwd: work })
if (probe.stdout) process.stdout.write(probe.stdout)
if (probe.stderr) process.stderr.write(probe.stderr)
if (probe.status !== 0) die(`probe exit=${probe.status}`)

console.log(`\n[smoke-published] OK —— ${kitPkg.name}@${kitPkg.version} 发布形态四条解析路径全通`)
process.exit(0)

function probeSource() {
  return `import { createRequire } from 'node:module'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const req = createRequire(import.meta.url)
const bad = []
let total = 0
const check = (name, pass, detail) => {
  total += 1
  console.log(\`  \${pass ? 'ok  ' : 'FAIL'} \${name}\${detail ? ' —— ' + detail : ''}\`)
  if (!pass) bad.push(name)
}

const esm = await import('@mldong/jeeflow-ui')
const names = Object.keys(esm)
check('ESM exports 顶层符号数 > 0', names.length > 0, \`\${names.length} 枚\`)

const named = ['createJeeflowUi', 'createJeeflowApi', 'JeeflowUiProvider', 'JeeflowUiKey', 'toast', 'resolveAdapters']
for (const k of named) check(\`导出 \${k}\`, esm[k] != null, typeof esm[k])
check('toast.success/error/info 三法齐', ['success', 'error', 'info'].every((m) => typeof esm.toast?.[m] === 'function'))

const jf = names.filter((n) => n.startsWith('Jf'))
const jfReachable = jf.filter((n) => esm[n] != null)
check('Jf* 页面/抽屉/基件可达 ≥ 8', jfReachable.length >= 8, \`\${jfReachable.length} 枚：\${jfReachable.slice(0, 6).join(', ')} …\`)

const ctx = esm.createJeeflowUi({ baseUrl: '/api', getOperator: () => 'user1', getToken: () => 't', hasPermission: () => true })
check('createJeeflowUi 返回 context', ctx != null)
check('context.update 可达', typeof ctx?.update === 'function')
check('context.setLocale 可达', typeof ctx?.setLocale === 'function')
check('context.api/can/registerForm/adapters 可达', ['api', 'can', 'registerForm', 'adapters'].every((k) => ctx?.[k] != null))
check('context.config 是只读壳（写它抛 TypeError）', (() => { try { ctx.config = {}; return false } catch (e) { return e instanceof TypeError } })())

const cjs = req('@mldong/jeeflow-ui')
const cjsNames = Object.keys(cjs)
check('CJS require 顶层符号数 > 0', cjsNames.length > 0, \`\${cjsNames.length} 枚\`)
check('CJS 侧 createJeeflowUi 同可达', typeof cjs.createJeeflowUi === 'function')

let cssPath = ''
let cssErr = ''
try { cssPath = req.resolve('@mldong/jeeflow-ui/dist/style.css') } catch (e) { cssErr = e.code || e.message }
check('./dist/style.css 可解析', cssPath !== '' && existsSync(cssPath), cssPath || cssErr)
if (cssPath) {
  const css = readFileSync(cssPath, 'utf8')
  check('style.css 含 --jf-* 主题变量', css.includes('--jf-'), \`\${css.length} B\`)
}

let leak = 'no-throw'
try { req.resolve('@mldong/jeeflow-ui/style.css'); leak = 'EXPORTED' } catch (e) { leak = e.code }
check('./style.css 按预期不可导出', leak === 'ERR_PACKAGE_PATH_NOT_EXPORTED', leak)

const mainResolved = req.resolve('@mldong/jeeflow-ui')
const pkgDir = dirname(dirname(mainResolved))
check('require 解析落进 dist（main→umd）', /dist[\\\\/]jeeflow-ui\\.umd\\.cjs$/.test(mainResolved), mainResolved)
const declaredTypes = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).types
check('types 字段指向 dist/index.d.ts', declaredTypes === './dist/index.d.ts', declaredTypes)
const typesEntry = join(pkgDir, declaredTypes.replace(/^\\.\\//, ''))
const typesText = existsSync(typesEntry) ? readFileSync(typesEntry, 'utf8') : ''
check('types 入口在包内且非空', typesText.trim().length > 0, typesEntry)
const typeRefs = [...typesText.matchAll(/from ['"]\\.\\/([^'"]+?)['"]/g)].map((m) => m[1])
const missingTypes = typeRefs.filter((r) => !existsSync(join(pkgDir, 'dist', r + '.d.ts')))
check('types 链上每枚相对引用都随包发布', typeRefs.length > 0 && missingTypes.length === 0,
  \`\${typeRefs.length} 枚引用\${missingTypes.length ? '，缺：' + missingTypes.join(', ') : ''}\`)
const typeDecls = typeRefs
  .map((r) => join(pkgDir, 'dist', r + '.d.ts'))
  .filter((p) => existsSync(p))
  .map((p) => readFileSync(p, 'utf8'))
  .join('')
check('types 链声明 createJeeflowUi 与 context.update', /function createJeeflowUi/.test(typeDecls) && /update:/.test(typeDecls))

if (bad.length) {
  console.error(\`probe: \${bad.length}/\${total} 条断言失败 → \${bad.join(' | ')}\`)
  process.exit(1)
}
console.log(\`probe: \${total} 条断言全过\`)
`
}
