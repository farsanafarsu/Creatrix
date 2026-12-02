/**
 * Tiny DOM helpers used by every page.
 *
 *   h('button', { class: 'btn', onClick: save }, icon(Plus), 'Add')
 *
 * Text children are always inserted as text nodes (never parsed as HTML),
 * so API data can be rendered safely.
 */
import { createElement as lucideElement } from 'lucide'

const PROPS = new Set(['value', 'checked', 'disabled', 'selected', 'hidden', 'indeterminate', 'readOnly', 'multiple'])
const SVG_NS = 'http://www.w3.org/2000/svg'

/** Join class names, skipping falsy values. */
export function cx(...classes) {
  return classes.flat(Infinity).filter(Boolean).join(' ')
}

function applyProps(el, props) {
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) {
      if (PROPS.has(key)) el[key] = false
      continue
    }
    if (key === 'class' || key === 'className') {
      const cls = Array.isArray(value) ? cx(value) : value
      if (cls) el.setAttribute('class', cls)
    } else if (key === 'style') {
      if (typeof value === 'string') el.style.cssText = value
      else
        for (const [prop, v] of Object.entries(value)) {
          if (v === undefined || v === null) continue
          if (prop.startsWith('--')) el.style.setProperty(prop, v)
          else el.style[prop] = typeof v === 'number' && !/opacity|zIndex|flex/.test(prop) ? `${v}px` : v
        }
    } else if (key === 'dataset') {
      Object.assign(el.dataset, value)
    } else if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value)
    } else if (key === 'ref' && typeof value === 'function') {
      value(el)
    } else if (PROPS.has(key)) {
      el[key] = value
    } else {
      el.setAttribute(key, value === true ? '' : String(value))
    }
  }
}

export function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false || child === true) continue
    el.append(child instanceof Node ? child : document.createTextNode(String(child)))
  }
  return el
}

/** Create an HTML element. */
export function h(tag, props, ...children) {
  const el = document.createElement(tag)
  // allow h('p', 'text') and h('div', [children])
  if (props instanceof Node || typeof props !== 'object' || Array.isArray(props) || props === null) {
    children.unshift(props)
    props = null
  }
  applyProps(el, props)
  return append(el, children)
}

/** Create an SVG element (for the logo and a few custom glyphs). */
export function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVG_NS, tag)
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) el.setAttribute(k, String(v))
  for (const child of children.flat()) if (child) el.append(child)
  return el
}

/** A lucide icon as an <svg>. Pass extra classes like 'icon-sm spin'. */
export function icon(node, className = '', attrs = {}) {
  const el = lucideElement(node, { 'aria-hidden': 'true', ...attrs })
  el.setAttribute('class', cx('icon', className))
  return el
}

/** Replace all children of `el`. */
export function mount(el, ...children) {
  el.replaceChildren()
  return append(el, children)
}

/** Debounce a function. */
export function debounce(fn, wait = 300) {
  let id
  const run = (...args) => {
    clearTimeout(id)
    id = setTimeout(() => fn(...args), wait)
  }
  run.cancel = () => clearTimeout(id)
  return run
}

/** Unique ids for label/input pairs. */
let uid = 0
export const nextId = (prefix = 'f') => `${prefix}-${++uid}`

export const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
