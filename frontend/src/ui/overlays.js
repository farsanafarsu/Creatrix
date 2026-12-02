/**
 * Overlays: modal, drawer, confirm dialog, popover menu, toasts, pagination.
 * All are imperative: openModal(...) returns { close, body, foot }.
 */
import { ChevronLeft, ChevronRight, CircleCheck, TriangleAlert, X } from 'lucide'
import { cx, h, icon } from '../lib/dom.js'
import { button, setLoading } from './core.js'

/* ------------------------------------------------------------------ stack */
// Escape closes only the top-most overlay.
const stack = []
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close()
})

function lockScroll() {
  document.body.classList.toggle('no-scroll', stack.some((o) => o.lock))
}

/** Close every open overlay (used on page changes). */
export function closeAllOverlays() {
  ;[...stack].reverse().forEach((o) => o.close())
}

/* ------------------------------------------------------------------ modal */
/**
 * openModal({ title, description, size: 'sm'|'md'|'lg'|'xl', content, footer, onClose })
 * `content` and `footer` are nodes (or arrays). Returns { close, body, foot, root }.
 */
export function openModal({ title, description, size = 'md', content, footer, onClose } = {}) {
  const body = h('div', { class: 'modal-body scroll-thin' }, content)
  const foot = h('div', { class: 'modal-foot' }, footer)
  const closeBtn = h('button', { class: 'icon-btn', 'aria-label': 'Close' }, icon(X, 'icon-lg'))
  const titleEl = h('h2', null, title)
  const root = h(
    'div',
    { class: 'modal-root', role: 'dialog', 'aria-modal': 'true' },
    h('div', { class: 'backdrop' }),
    h('div', { class: `modal modal-${size}` }, h('div', { class: 'modal-head' }, h('div', null, titleEl, description ? h('p', null, description) : null), closeBtn), body, foot),
  )
  const entry = { lock: true, close }
  let closed = false
  function close() {
    if (closed) return
    closed = true
    stack.splice(stack.indexOf(entry), 1)
    root.remove()
    lockScroll()
    onClose?.()
  }
  root.firstChild.addEventListener('click', close)
  closeBtn.addEventListener('click', close)
  stack.push(entry)
  document.body.append(root)
  lockScroll()
  // focus the first autofocus field
  queueMicrotask(() => root.querySelector('[autofocus]')?.focus())
  return {
    close,
    body,
    foot,
    root,
    setTitle: (t) => (titleEl.textContent = t),
    setFooter: (...nodes) => foot.replaceChildren(...nodes.flat().filter(Boolean)),
    setContent: (...nodes) => body.replaceChildren(...nodes.flat().filter(Boolean)),
  }
}

/* ------------------------------------------------------------------ drawer */
/** Right-side panel (full width on mobile). Returns { close, head, body }. */
export function openDrawer({ onClose } = {}) {
  const head = h('div', { class: 'grow' })
  const body = h('div', { class: 'drawer-body scroll-thin' })
  const closeBtn = h('button', { class: 'icon-btn', 'aria-label': 'Close panel' }, icon(X, 'icon-lg'))
  const root = h(
    'div',
    { class: 'drawer-root', role: 'dialog', 'aria-modal': 'true' },
    h('div', { class: 'backdrop' }),
    h('aside', { class: 'drawer' }, h('div', { class: 'drawer-head' }, head, closeBtn), body),
  )
  const entry = { lock: false, close }
  let closed = false
  function close() {
    if (closed) return
    closed = true
    stack.splice(stack.indexOf(entry), 1)
    root.remove()
    lockScroll()
    onClose?.()
  }
  root.firstChild.addEventListener('click', close)
  closeBtn.addEventListener('click', close)
  stack.push(entry)
  document.body.append(root)
  return { close, head, body, get open() { return !closed } }
}

/* ------------------------------------------------------------------ confirm */
/**
 * confirmDialog({ title, message, confirmLabel, danger, onConfirm })
 * onConfirm may be async; the dialog closes when it resolves (unless it returns false).
 */
export function confirmDialog({ title, message, confirmLabel = 'Confirm', danger = true, onConfirm }) {
  const ok = button({ variant: danger ? 'danger' : 'primary' }, confirmLabel)
  const cancel = button({ variant: 'secondary' }, 'Cancel')
  const m = openModal({ title, size: 'sm', content: h('p', { class: 'text-sm muted' }, message), footer: [cancel, ok] })
  cancel.addEventListener('click', m.close)
  ok.addEventListener('click', async () => {
    setLoading(ok, true)
    try {
      const result = await onConfirm()
      if (result !== false) m.close()
    } catch {
      /* the caller already showed the error */
    } finally {
      if (ok.isConnected) setLoading(ok, false)
    }
  })
  return m
}

/* ------------------------------------------------------------------ popover */
/**
 * popover(trigger, build, { align }) — click the trigger to open a menu.
 * build(close) returns the menu contents (rebuilt every time it opens).
 */
export function popover(trigger, build, { align = 'right', class: extra } = {}) {
  const wrap = h('div', { class: 'popover' }, trigger)
  let panel = null
  const close = () => {
    panel?.remove()
    panel = null
    document.removeEventListener('mousedown', onDown)
    document.removeEventListener('keydown', onKey)
    trigger.setAttribute('aria-expanded', 'false')
  }
  const onDown = (e) => !wrap.contains(e.target) && close()
  const onKey = (e) => e.key === 'Escape' && close()
  trigger.setAttribute('aria-haspopup', 'menu')
  trigger.setAttribute('aria-expanded', 'false')
  trigger.addEventListener('click', () => {
    if (panel) return close()
    panel = h('div', { class: cx('popover-panel', extra), role: 'menu', style: align === 'left' ? { left: 0, right: 'auto' } : null }, build(close))
    wrap.append(panel)
    trigger.setAttribute('aria-expanded', 'true')
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
  })
  wrap.close = close
  return wrap
}

export function menuItem({ icon: ic, onClick, active = false, danger = false }, ...children) {
  return h(
    'button',
    { type: 'button', role: 'menuitem', class: cx('menu-item', active && 'is-active', danger && 'is-danger'), onClick },
    ic ? icon(ic) : null,
    h('span', { class: 'grow truncate' }, children),
  )
}

/* ------------------------------------------------------------------ toasts */
let toastBox = null
function push(type, message) {
  if (!toastBox) {
    toastBox = h('div', { class: 'toasts', 'aria-live': 'polite' })
    document.body.append(toastBox)
  }
  while (toastBox.children.length > 3) toastBox.firstChild.remove()
  const el = h(
    'div',
    { class: cx('toast', type === 'error' && 'is-error'), role: 'status' },
    type === 'error' ? icon(TriangleAlert, 'danger') : icon(CircleCheck, 'lime'),
    h('p', null, message),
    h('button', { class: 'subtle hover-heading', 'aria-label': 'Dismiss', onClick: () => el.remove() }, icon(X)),
  )
  toastBox.append(el)
  setTimeout(() => el.remove(), 4200)
}

/** toast.success('Saved'), toast.error('Nope'), toast.info('FYI') */
export const toast = {
  success: (m) => push('success', m),
  error: (m) => push('error', m),
  info: (m) => push('info', m),
}

/* ------------------------------------------------------------------ pagination */
function pageList(page, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages = [...new Set([1, total, page, page - 1, page + 1])].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b)
  const out = []
  pages.forEach((p, i) => {
    if (i && p - pages[i - 1] > 1) out.push('…')
    out.push(p)
  })
  return out
}

/** Server-side pagination controls (returns null when there is nothing to page). */
export function pagination({ page, totalPages, count, pageSize, onPage, onPageSize }) {
  if (!count) return null
  const from = (page - 1) * pageSize + 1
  const to = Math.min(count, page * pageSize)
  const size = h(
    'select',
    { class: 'mini-select', 'aria-label': 'Rows per page', onChange: (e) => onPageSize(Number(e.target.value)) },
    [10, 25, 50, 100].map((n) => h('option', { value: n }, `${n} / page`)),
  )
  size.value = String(pageSize)
  return h(
    'div',
    { class: 'pagination' },
    h('div', { class: 'row gap-3 text-xs muted' }, h('span', null, `${from}–${to} of ${count}`), size),
    h(
      'div',
      { class: 'row gap-1' },
      h('button', { class: 'page-btn', disabled: page <= 1, 'aria-label': 'Previous page', onClick: () => onPage(page - 1) }, icon(ChevronLeft)),
      pageList(page, totalPages).map((p) =>
        p === '…'
          ? h('span', { class: 'subtle', style: { padding: '0 4px' } }, '…')
          : h('button', { class: cx('page-btn', p === page && 'is-active'), 'aria-current': p === page ? 'page' : null, onClick: () => onPage(p) }, String(p)),
      ),
      h('button', { class: 'page-btn', disabled: page >= totalPages, 'aria-label': 'Next page', onClick: () => onPage(page + 1) }, icon(ChevronRight)),
    ),
  )
}
