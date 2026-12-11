// 产物级样式断言：宿主站点必须真的把 kit CSS 带上。
// 只断言 dist/style.css 存在不够——apps/*/src/main.js 少一笔副作用 import，build 仍 exit 0、
// 线上只是白屏（无样式）。这里按 index.html 的 <link rel="stylesheet"> 追到实际 CSS 文件，
// 再要求里面含 kit 的主题令牌（--jf-primary），确保不是只带上了壳自己的零散样式。
import { readFileSync, existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'

const dist = resolve(process.argv[2] ?? 'apps/demo/dist')
const label = process.argv[3] ?? dist

function fail(msg) {
  console.error(`FAIL ${label}: ${msg}`)
  process.exit(1)
}

const indexFile = resolve(dist, 'index.html')
if (!existsSync(indexFile)) fail(`缺少 ${indexFile}（先构建）`)
const html = readFileSync(indexFile, 'utf8')
const m = html.match(/<link[^>]+rel=["']stylesheet["'][^>]*href=["']([^"']+\.css)["']/i)
  ?? html.match(/<link[^>]+href=["']([^"']+\.css)["'][^>]*rel=["']stylesheet["']/i)
if (!m) fail('index.html 里没有 <link rel="stylesheet">——样式 import 被删或构建未注入')

const href = m[1]
const cssFile = resolve(dist, href.replace(/^\//, ''))
if (!existsSync(cssFile)) fail(`index.html 引用的 ${href} 不在产物里`)
const size = statSync(cssFile).size
if (size <= 10_000) fail(`${href} 只有 ${size} B（疑似只剩壳样式，kit CSS 没进来）`)
const css = readFileSync(cssFile, 'utf8')
if (!css.includes('--jf-primary')) fail(`${href} 里没有 --jf-primary——kit 主题令牌缺失`)
if (!css.includes('.jf-')) fail(`${href} 里没有 .jf-* 类——kit 组件样式缺失`)

console.log(`OK ${label}: ${href} ${size} B，含 --jf-primary 与 .jf-*`)
