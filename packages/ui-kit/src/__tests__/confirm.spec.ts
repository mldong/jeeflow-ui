import { afterEach, describe, expect, it } from 'vitest'
import { confirmDialog } from '../confirm'

afterEach(() => {
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

const q = <T extends Element>(sel: string) => document.querySelector(sel) as T

describe('confirmDialog', () => {
  it('渲染标题/正文/按钮，确定返回 true 并清场', async () => {
    const p = confirmDialog({ title: '发布', message: '确认发布？', okText: '确定', cancelText: '取消' })
    expect(q('.jf-confirm__title').textContent).toBe('发布')
    expect(q('.jf-confirm__message').textContent).toBe('确认发布？')
    q<HTMLButtonElement>('[data-testid="jf-confirm-ok"]').click()
    await expect(p).resolves.toBe(true)
    expect(document.querySelector('.jf-confirm-host')).toBeNull()
    expect(document.body.style.overflow).toBe('')
  })

  it('取消按钮返回 false', async () => {
    const p = confirmDialog({ message: 'M', okText: 'OK', cancelText: 'Cancel' })
    q<HTMLButtonElement>('[data-testid="jf-confirm-cancel"]').click()
    await expect(p).resolves.toBe(false)
  })

  it('Esc 与点遮罩都按取消结算，危险操作默认聚焦取消', async () => {
    const p1 = confirmDialog({ message: 'M', danger: true })
    expect(document.activeElement).toBe(q('[data-testid="jf-confirm-cancel"]'))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await expect(p1).resolves.toBe(false)

    const p2 = confirmDialog({ message: 'M' })
    q<HTMLElement>('.jf-confirm-host').click()
    await expect(p2).resolves.toBe(false)
  })

  it('后开的确认框顶掉前一枚（前一枚按取消结算）', async () => {
    const first = confirmDialog({ message: 'A' })
    const second = confirmDialog({ message: 'B' })
    await expect(first).resolves.toBe(false)
    expect(document.querySelectorAll('.jf-confirm-host')).toHaveLength(1)
    q<HTMLButtonElement>('[data-testid="jf-confirm-ok"]').click()
    await expect(second).resolves.toBe(true)
  })
})
