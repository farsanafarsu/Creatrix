/**
 * Reusable UI pieces, each a function returning a DOM element.
 */
import { Check, ChevronDown, CircleAlert, CircleCheck, Clock3, Eye, EyeOff, LoaderCircle, Lock, Minus, X } from 'lucide'
import { cx, h, icon, nextId, s } from '../lib/dom.js'
import { initials, timeAgo } from '../lib/format.js'

/* ------------------------------------------------------------------ button */
/**
 * button({ variant, size, icon, iconRight, href, onClick, loading, ... }, 'Label')
 * Returns the element; call setLoading(btn, true) to toggle the spinner.
 */
export function button(opts = {}, ...children) {
  const {
    variant = 'primary',
    size = 'md',
    icon: leading,
    iconRight,
    href,
    loading = false,
    class: extra,
    type = 'button',
    ...rest
  } = opts
  const cls = cx('btn', `btn-${variant}`, size !== 'md' && `btn-${size}`, extra)
  const content = [
    leading ? h('span', { class: 'btn-lead row' }, icon(leading)) : null,
    ...children,
    iconRight ? h('span', { class: 'btn-trail row' }, icon(iconRight)) : null,
  ]
  const el = href ? h('a', { class: cls, href, ...rest }, content) : h('button', { class: cls, type, ...rest }, content)
  if (loading) setLoading(el, true)
  return el
}

/** Show a spinner in place of a button's leading icon and disable it. */
export function setLoading(btn, on) {
  if (on) {
    if (!btn.dataset.loading) btn.dataset.wasDisabled = btn.disabled ? '1' : ''
    btn.dataset.loading = '1'
    btn.disabled = true
  } else {
    btn.disabled = btn.dataset.wasDisabled === '1'
    delete btn.dataset.loading
  }
  btn.querySelector(':scope > .btn-spin')?.remove()
  btn.querySelector(':scope > .btn-lead')?.classList.toggle('hidden', on)
  btn.querySelector(':scope > .btn-trail')?.classList.toggle('hidden', on)
  if (on) btn.prepend(h('span', { class: 'btn-spin row' }, icon(LoaderCircle, 'spin')))
}

/** Run an async action with a button's loading state. */
export async function withLoading(btn, fn) {
  setLoading(btn, true)
  try {
    return await fn()
  } finally {
    if (btn.isConnected) setLoading(btn, false)
  }
}

/* ------------------------------------------------------------------ fields */
/**
 * field({ label, hint, error }, control) wraps a control with a label and
 * an error line. Returns the wrapper; use setFieldError(wrapper, msg).
 */
export function field({ label, hint, class: extra } = {}, control) {
  const id = control.id || control.querySelector?.('input,select,textarea')?.id || nextId()
  const inner = control.matches?.('input,select,textarea') ? control : control.querySelector?.('input,select,textarea')
  if (inner && !inner.id) inner.id = id
  const hintEl = hint ? h('p', { class: 'field-hint' }, hint) : null
  const errorEl = h('p', { class: 'field-error hidden', role: 'alert' })
  const wrap = h('div', { class: extra }, label ? h('label', { class: 'label', for: inner?.id || id }, label) : null, control, errorEl, hintEl)
  wrap._error = errorEl
  wrap._hint = hintEl
  wrap._control = inner
  return wrap
}

export function setFieldError(wrap, message) {
  if (!wrap?._error) return
  wrap._error.textContent = message || ''
  wrap._error.classList.toggle('hidden', !message)
  wrap._hint?.classList.toggle('hidden', Boolean(message))
  wrap._control?.classList.toggle('is-error', Boolean(message))
}

/** Text input, optionally with a leading icon. Extra props go to <input>. */
export function input({ icon: leading, class: extra, ...props } = {}) {
  const el = h('input', { class: cx('input', extra), ...props })
  if (!leading) return el
  return h('div', { class: 'input-wrap has-icon' }, icon(leading), el)
}

/** The <input> inside whatever input() returned. */
export const inputOf = (node) => (node.matches('input,select,textarea') ? node : node.querySelector('input,select,textarea'))

export function textarea({ class: extra, ...props } = {}) {
  return h('textarea', { class: cx('input', extra), ...props })
}

/** Native select styled to match. options: [{ value, label }] */
export function select({ options = [], placeholder, value = '', class: extra, ...props } = {}) {
  const el = h(
    'select',
    { class: 'input', ...props },
    placeholder !== undefined ? h('option', { value: '' }, placeholder) : null,
    options.map((o) => h('option', { value: o.value }, o.label)),
  )
  el.value = value ?? ''
  return h('div', { class: cx('select-wrap', extra) }, el, icon(ChevronDown))
}

export function passwordInput(props = {}) {
  const el = h('input', { class: 'input', type: 'password', ...props })
  const toggle = h('button', { type: 'button', class: 'input-toggle', 'aria-label': 'Show password' }, icon(Eye))
  toggle.addEventListener('click', () => {
    const show = el.type === 'password'
    el.type = show ? 'text' : 'password'
    toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password')
    toggle.replaceChildren(icon(show ? EyeOff : Eye))
  })
  return h('div', { class: 'input-wrap has-icon has-toggle' }, icon(Lock), el, toggle)
}

/** Checkbox as a button with role=checkbox. */
export function checkbox({ checked = false, indeterminate = false, label, onChange, class: extra } = {}) {
  const el = h('button', { type: 'button', role: 'checkbox', class: cx('checkbox', extra), 'aria-label': label })
  el.set = (on, mixed = false) => {
    el.checked = on
    el.classList.toggle('is-on', on || mixed)
    el.setAttribute('aria-checked', mixed ? 'mixed' : String(on))
    el.replaceChildren(mixed ? icon(Minus) : on ? icon(Check) : '')
  }
  el.set(checked, indeterminate)
  el.addEventListener('click', (e) => {
    e.stopPropagation()
    onChange?.(!el.checked)
  })
  return el
}

/**
 * Type a tag and press Enter or comma. Backspace on empty removes the last one.
 * Returns the element; read el.value (array).
 */
export function tagInput({ value = [], suggestions = [], placeholder = 'Add a tag and press Enter', onChange } = {}) {
  let tags = [...value]
  const draft = h('input', { 'aria-label': 'Add tag' })
  const box = h('div', { class: 'input tag-input' })
  const sugg = h('div', { class: 'row wrap gap-1 mt-2' })
  const wrap = h('div', null, box, sugg)

  const set = (next) => {
    tags = next
    wrap.value = tags
    paint()
    onChange?.(tags)
  }
  const add = (raw) => {
    const tag = raw.trim().toLowerCase().slice(0, 40)
    if (tag && !tags.includes(tag)) set([...tags, tag])
    draft.value = ''
  }
  draft.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      add(draft.value)
    } else if (e.key === 'Backspace' && !draft.value && tags.length) {
      set(tags.slice(0, -1))
    }
  })
  draft.addEventListener('blur', () => draft.value && add(draft.value))
  box.addEventListener('click', () => draft.focus())

  function paint() {
    box.replaceChildren(
      ...tags.map((tag) =>
        h(
          'span',
          { class: 'tag-chip' },
          `#${tag}`,
          h('button', { type: 'button', 'aria-label': `Remove ${tag}`, onClick: () => set(tags.filter((t) => t !== tag)) }, icon(X, 'icon-xs')),
        ),
      ),
      draft,
    )
    draft.placeholder = tags.length ? '' : placeholder
    const unused = suggestions.filter((s) => !tags.includes(s)).slice(0, 8)
    sugg.classList.toggle('hidden', !unused.length)
    sugg.replaceChildren(...unused.map((s) => h('button', { type: 'button', class: 'suggest', onClick: () => add(s) }, `+ ${s}`)))
  }
  wrap.value = tags
  paint()
  return wrap
}

/* ------------------------------------------------------------------ badges */
const TIER_LABELS = { nano: 'Nano', micro: 'Micro', macro: 'Macro', mega: 'Mega' }

export function tierBadge(tier) {
  if (!tier) return h('span', { class: 'pill tier-none' }, 'Untiered')
  return h('span', { class: `pill tier tier-${tier}` }, TIER_LABELS[tier] || tier)
}

export const ugcBadge = () => h('span', { class: 'pill tier-ugc', title: 'Creates content for brands' }, 'UGC')

export function tierBadges(tier, isUgc) {
  return h('div', { class: 'pill-group' }, tierBadge(tier), isUgc ? ugcBadge() : null)
}

/** Synced column: green pill with relative time, or the failure state. */
export function syncPill(status, lastSyncedAt, error) {
  if (status === 'success') return h('span', { class: 'pill sync tone-success', title: lastSyncedAt || '' }, icon(CircleCheck), timeAgo(lastSyncedAt))
  if (status === 'failed' || status === 'not_found')
    return h('span', { class: 'pill sync tone-danger', title: error || '' }, icon(CircleAlert), status === 'not_found' ? 'Not found' : 'Failed')
  if (status === 'pending') return h('span', { class: 'pill sync tone-cyan' }, icon(LoaderCircle, 'spin'), 'Syncing')
  return h('span', { class: 'pill sync subtle' }, icon(Clock3), 'Never')
}

const STATUS_TONES = {
  draft: 'tone-muted',
  active: 'tone-lime',
  paused: 'tone-warning',
  completed: 'tone-cyan',
  shortlisted: 'tone-muted',
  contacted: 'tone-cyan',
  confirmed: 'tone-lime',
  posted: 'tone-mega',
  paid: 'tone-success',
  // sync runs
  success: 'tone-success',
  partial: 'tone-warning',
  failed: 'tone-danger',
  running: 'tone-cyan',
  // member roles
  owner: 'tone-lime',
  admin: 'tone-cyan',
  member: 'tone-muted',
}

export function statusBadge(status, label) {
  return h('span', { class: cx('pill status', STATUS_TONES[status] || 'muted') }, label || status || '')
}

export const chip = (text, extra) => h('span', { class: cx('chip', extra) }, text)

/* ------------------------------------------------------------------ avatar */
/** Profile picture with an initials fallback when the image is missing or fails. */
export function avatar({ src, name, handle, size = 36 } = {}) {
  const style = { width: `${size}px`, height: `${size}px`, fontSize: `${Math.max(10, size * 0.36)}px` }
  const fallback = () => h('div', { class: 'avatar', style }, initials(name || '', handle || ''))
  if (!src) return fallback()
  const img = h('img', { class: 'avatar', src, alt: '', loading: 'lazy', style })
  img.addEventListener('error', () => img.replaceWith(fallback()), { once: true })
  return img
}

/* ------------------------------------------------------------------ feedback */
export const skeleton = (style = {}, extra) => h('div', { class: cx('skeleton', extra), style })

export const spinner = () => h('div', { class: 'spinner', role: 'status', 'aria-label': 'Loading' })

/** Friendly empty / error state with optional actions. */
export function emptyState({ icon: ic, title, description, actions = [], compact = false } = {}) {
  return h(
    'div',
    { class: cx('empty', compact && 'is-compact') },
    ic ? h('div', { class: 'empty-icon' }, icon(ic, 'icon-lg')) : null,
    h('h3', null, title),
    description ? h('p', null, description) : null,
    actions.filter(Boolean).length ? h('div', { class: 'empty-action' }, actions) : null,
  )
}

export function alert(message, tone = 'danger', ic = CircleAlert) {
  return h('div', { class: `alert alert-${tone}`, role: 'alert' }, icon(ic), h('span', null, message))
}

/* ------------------------------------------------------------------ brand */
export function logoMark(size = 32) {
  return s(
    'svg',
    { viewBox: '0 0 32 32', width: size, height: size, class: 'shrink-0', 'aria-hidden': 'true' },
    s('rect', { width: 32, height: 32, rx: 9, fill: '#0A0A0A', stroke: '#1F1F1F' }),
    s('path', { d: 'M21.5 10.2a8 8 0 1 0 0 11.6', fill: 'none', stroke: 'var(--lime)', 'stroke-width': 3.2, 'stroke-linecap': 'round' }),
    s('circle', { cx: 22, cy: 16, r: 2.2, fill: 'var(--cyan)' }),
  )
}

/** CREATRIX logo mark + wordmark (a link). */
export function logo({ to = '/', compact = false } = {}) {
  return h('a', { href: to, class: 'logo', 'aria-label': 'CREATRIX home' }, logoMark(), compact ? null : h('span', { class: 'logo-word' }, 'CREATRIX'))
}

/** Instagram glyph (lucide no longer ships brand icons). */
export function instagramIcon(className = '') {
  return s(
    'svg',
    { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', class: cx('icon', className), 'aria-hidden': 'true' },
    s('rect', { x: 3, y: 3, width: 18, height: 18, rx: 5 }),
    s('circle', { cx: 12, cy: 12, r: 4 }),
    s('circle', { cx: 17.5, cy: 6.5, r: 0.6, fill: 'currentColor' }),
  )
}

/* ------------------------------------------------------------------ tilt */
const canTilt = () =>
  window.matchMedia?.('(hover: hover) and (pointer: fine)').matches && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * Make `el` tilt in 3D toward the cursor with a soft moving glare.
 * Pure CSS transforms; disabled for touch and reduced motion.
 * Returns a wrapper that provides the perspective.
 */
export function tilt(el, { max = 8, glare = true } = {}) {
  el.classList.add('tilt')
  if (glare) el.append(h('span', { class: 'tilt-glare', 'aria-hidden': 'true' }))
  let frame = 0
  el.addEventListener('mousemove', (e) => {
    if (!canTilt()) return
    const rect = el.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width
    const y = (e.clientY - rect.top) / rect.height
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      el.style.setProperty('--rx', `${(0.5 - y) * max}deg`)
      el.style.setProperty('--ry', `${(x - 0.5) * max}deg`)
      el.style.setProperty('--gx', `${x * 100}%`)
      el.style.setProperty('--gy', `${y * 100}%`)
      el.style.setProperty('--glare', '1')
    })
  })
  el.addEventListener('mouseleave', () => {
    cancelAnimationFrame(frame)
    el.style.setProperty('--rx', '0deg')
    el.style.setProperty('--ry', '0deg')
    el.style.setProperty('--glare', '0')
  })
  return h('div', { class: 'tilt-wrap' }, el)
}
