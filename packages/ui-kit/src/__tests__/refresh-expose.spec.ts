/**
 * C9：9 个页面都必须对宿主暴露 refresh()，宿主切后端/切用户时就地刷新而不是 :key 重挂载。
 * 静态门禁——页面新增/改名时漏暴露会当场红。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { URL as NodeURL, fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const PAGES = fileURLToPath(new NodeURL('../pages/', import.meta.url))

describe('C9 refresh 暴露面', () => {
  it('pages/*.vue 全部 defineExpose({ refresh: <已定义的加载函数> })', () => {
    const files = readdirSync(PAGES).filter((f) => f.endsWith('.vue'))
    expect(files.length).toBeGreaterThanOrEqual(9)
    const missing: string[] = []
    for (const f of files) {
      const text = readFileSync(`${PAGES}${f}`, 'utf8')
      const m = text.match(/defineExpose\(\{\s*refresh:\s*([A-Za-z_$][\w$]*)\s*\}\)/)
      if (!m) { missing.push(`${f}: 没有 defineExpose({ refresh })`); continue }
      const fn = m[1]
      if (!new RegExp(`(?:async\\s+)?function\\s+${fn}\\s*\\(|const\\s+${fn}\\s*=`).test(text)) {
        missing.push(`${f}: refresh 指向的 ${fn} 未在本文件定义`)
      }
    }
    expect(missing, `以下页面缺 refresh 暴露：\n${missing.join('\n')}`).toEqual([])
  })
})
