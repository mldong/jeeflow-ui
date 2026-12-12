/**
 * 轻量确认框（@mldong/jeeflow-ui）
 *
 * 与 toast.ts 同口径：ui-kit 零 UI 框架依赖，不引 Element Plus / Ant Design，
 * 宿主自带弹窗体系时可忽略本工具。返回 Promise<boolean>，省略 window.confirm。
 *
 * 样式出口仍是 dist/style.css（.jf-confirm-*），文案由调用方传入（组件内不写死中文）。
 */

export interface ConfirmDialogOptions {
  title?: string
  message: string
  okText?: string
  cancelText?: string
  /** 危险操作：确认按钮走 danger 配色，且默认焦点落在取消 */
  danger?: boolean
}

let seq = 0
let active: (() => void) | null = null

export function confirmDialog(options: ConfirmDialogOptions): Promise<boolean> {
  if (typeof document === 'undefined') return Promise.resolve(false)
  // 同一时刻只保留一枚：新确认框顶掉旧的（旧框按取消结算）
  active?.()

  return new Promise((resolve) => {
    const previousFocus = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    const id = `jf-confirm-title-${++seq}`

    const host = document.createElement('div')
    host.className = 'jf-confirm-host'
    host.setAttribute('role', 'dialog')
    host.setAttribute('aria-modal', 'true')
    if (options.title) host.setAttribute('aria-labelledby', id)
    else host.setAttribute('aria-label', options.message)

    const panel = document.createElement('div')
    panel.className = 'jf-confirm'

    if (options.title) {
      const title = document.createElement('h3')
      title.id = id
      title.className = 'jf-confirm__title'
      title.textContent = options.title
      panel.appendChild(title)
    }

    const message = document.createElement('p')
    message.className = 'jf-confirm__message'
    message.textContent = options.message
    panel.appendChild(message)

    const actions = document.createElement('div')
    actions.className = 'jf-confirm__actions'

    const cancelBtn = document.createElement('button')
    cancelBtn.type = 'button'
    cancelBtn.className = 'jf-btn jf-btn--ghost'
    cancelBtn.dataset.testid = 'jf-confirm-cancel'
    cancelBtn.textContent = options.cancelText || 'Cancel'

    const okBtn = document.createElement('button')
    okBtn.type = 'button'
    okBtn.className = `jf-btn ${options.danger ? 'jf-btn--danger' : 'jf-btn--primary'}`
    okBtn.dataset.testid = 'jf-confirm-ok'
    okBtn.textContent = options.okText || 'OK'

    actions.append(cancelBtn, okBtn)
    panel.appendChild(actions)
    host.appendChild(panel)

    let settled = false
    const close = (confirmed: boolean) => {
      if (settled) return
      settled = true
      window.removeEventListener('keydown', onKeydown)
      host.remove()
      document.body.style.overflow = previousOverflow
      active = null
      previousFocus?.focus?.()
      resolve(confirmed)
    }

    const onKeydown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close(false)
        return
      }
      if (e.key === 'Tab') {
        // 两枚按钮之间循环，避免焦点跑到遮罩后的页面
        const atFirst = document.activeElement === cancelBtn
        const atLast = document.activeElement === okBtn
        if (e.shiftKey && atFirst) {
          e.preventDefault()
          okBtn.focus()
        } else if (!e.shiftKey && atLast) {
          e.preventDefault()
          cancelBtn.focus()
        }
      }
    }

    cancelBtn.addEventListener('click', () => close(false))
    okBtn.addEventListener('click', () => close(true))
    host.addEventListener('click', (e) => {
      if (e.target === host) close(false)
    })
    window.addEventListener('keydown', onKeydown)

    document.body.appendChild(host)
    document.body.style.overflow = 'hidden'
    active = () => close(false)
    ;(options.danger ? cancelBtn : okBtn).focus()
  })
}
