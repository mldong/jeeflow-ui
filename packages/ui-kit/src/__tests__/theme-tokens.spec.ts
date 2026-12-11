/**
 * 深浅主题 token 守卫（静态，不挂载）：
 *  1. 深色块必须覆盖所有"表面/文本"类核心 token，否则切了 .dark 会出现黑底黑字；
 *  2. 组件 <style> 与全局 style.css 里不得再出现裸色值（必须走 --jf-* token），
 *     防止新增样式把暗色主题撕开缺口。色值只允许出现在 token 定义行。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { URL as NodeURL, fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const SRC = fileURLToPath(new NodeURL('../', import.meta.url))
const CSS = readFileSync(`${SRC}style.css`, 'utf8')
const HEX = /#[0-9a-fA-F]{3,8}/
const HEX_ALL = /#[0-9a-fA-F]{3,8}/g

function block(text: string, opener: RegExp): string {
  const m = opener.exec(text)
  if (!m) return ''
  const start = text.indexOf('{', m.index)
  let depth = 0
  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') depth++
    else if (text[i] === '}' && --depth === 0) return text.slice(start + 1, i)
  }
  return ''
}

function stripComments(s: string): string {
  return s.replace(/\/\*[\s\S]*?\*\//g, '')
}

function tokensOf(blockText: string): Set<string> {
  return new Set([...blockText.matchAll(/(--jf-[a-z0-9-]+)\s*:/g)].map((m) => m[1]))
}

function walkVue(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = `${dir}/${name}`
    if (statSync(full).isDirectory()) return name === '__tests__' ? [] : walkVue(full)
    return name.endsWith('.vue') ? [full] : []
  })
}

const ROOT = stripComments(block(CSS, /^:root\s*\{/m))
const WHERE_ROOT = stripComments(block(CSS, /^:where\(:root\)\s*\{/m))
const DARK = stripComments(block(CSS, /^html\.dark,\s*html\[data-theme='dark'\]\s*\{/m))

describe('深浅主题 token', () => {
  it('定义深色块与 color-scheme', () => {
    expect(DARK, 'style.css 缺少 html.dark 深色块').not.toBe('')
    expect(DARK).toContain('color-scheme: dark')
  })

  it('深色块覆盖全部表面/文本核心 token', () => {
    const mustOverride = [
      '--jf-bg', '--jf-input-bg', '--jf-th-bg', '--jf-content-bg', '--jf-header-bg', '--jf-sider-bg',
      '--jf-hover', '--jf-hover-bg', '--jf-border', '--jf-border-strong',
      '--jf-text', '--jf-text-2', '--jf-muted', '--jf-text-muted',
      '--jf-primary-soft', '--jf-primary-soft-border',
      '--jf-success-soft', '--jf-warn-soft', '--jf-danger-soft', '--jf-info-soft',
      '--jf-canvas-bg', '--jf-toast-bg',
    ]
    const rootTokens = new Set([...tokensOf(ROOT), ...tokensOf(WHERE_ROOT)])
    const darkTokens = tokensOf(DARK)
    const missingInRoot = mustOverride.filter((t) => !rootTokens.has(t))
    const missingInDark = mustOverride.filter((t) => !darkTokens.has(t))
    expect(missingInRoot, `浅色 :root 缺 token: ${missingInRoot.join(', ')}`).toEqual([])
    expect(missingInDark, `深色块缺 token: ${missingInDark.join(', ')}`).toEqual([])
  })

  it('全局 style.css：除 token 定义行外无裸色值', () => {
    const stripped = stripComments(CSS)
      .split('\n')
      .filter((line) => !/^\s*--jf-[a-z0-9-]+\s*:/.test(line))
      .join('\n')
    const offenders = stripped.split('\n')
      .map((line, i) => ({ line, i }))
      .filter(({ line }) => HEX.test(line) && !/var\(--jf-/.test(line))
      .map(({ line, i }) => `${i + 1}: ${line.trim()}`)
    expect(offenders).toEqual([])
  })

  it('组件 <style> 无裸色值（必须引 --jf-* token）', () => {
    const offenders: string[] = []
    for (const file of walkVue(SRC)) {
      const text = readFileSync(file, 'utf8')
      const i = text.search(/<style[^>]*>/)
      if (i < 0) continue
      const style = stripComments(text.slice(i))
      for (const line of style.split('\n')) {
        if (/^\s*--jf-/.test(line)) continue
        const bare = line.replace(/var\([^)]*\)/g, '')
        if (HEX.test(bare)) offenders.push(`${file.replace(SRC, '')}: ${line.trim()}`)
      }
    }
    expect(offenders).toEqual([])
  })
})
