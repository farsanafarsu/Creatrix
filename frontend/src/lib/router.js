/**
 * Minimal History-API router.
 *
 *   route('/app/campaigns/:id', CampaignDetail, { auth: true, layout: 'app' })
 *
 * The renderer passed to start() mounts the page for a matched route and may
 * return { update?, destroy? } or { redirect, state } (for guards).
 * ctx = { params, query, onCleanup(fn) }.
 * When only the query string changes and the page has update(), it is
 * updated in place instead of being rebuilt (keeps focus and scroll).
 *
 * Same-origin <a href="/..."> clicks are handled automatically.
 */

const routes = []
let renderer = null
let current = null

export function route(path, page, options = {}) {
  const keys = []
  const pattern = new RegExp(
    '^' +
      path.replace(/\/:([^/]+)/g, (_, key) => {
        keys.push(key)
        return '/([^/]+)'
      }) +
      '/?$',
  )
  routes.push({ path, page, options, pattern, keys })
}

export function match(pathname) {
  for (const r of routes) {
    const m = pathname.match(r.pattern)
    if (m) return { ...r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) }
  }
  return null
}

export const query = () => new URLSearchParams(window.location.search)

export function navigate(to, { replace = false, state = null } = {}) {
  const url = new URL(to, window.location.origin)
  const samePath = url.pathname === window.location.pathname
  if (replace) history.replaceState(state, '', url)
  else history.pushState(state, '', url)
  render({ scroll: !samePath && !url.hash })
}

/** Change some query params (empty values are removed) and re-render in place. */
export function setQuery(changes, { resetPage = true } = {}) {
  const next = query()
  Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
  if (resetPage && !('page' in changes)) next.delete('page')
  const qs = next.toString()
  navigate(window.location.pathname + (qs ? `?${qs}` : ''), { replace: true })
}

/** Unmount the current page (used when the layout itself is rebuilt). */
export function teardown() {
  if (!current) return
  current.cleanups.forEach((fn) => fn())
  current.instance?.destroy?.()
  current = null
}

function render({ scroll = false } = {}) {
  const pathname = window.location.pathname
  const matched = match(pathname)
  const key = matched ? `${matched.path}|${JSON.stringify(matched.params)}` : `404|${pathname}`

  // Same page, new query string: update in place if the page supports it.
  if (current && current.key === key && current.instance?.update) {
    current.instance.update({ params: matched.params, query: query() })
    return
  }

  teardown()
  const cleanups = []
  const ctx = { params: matched?.params || {}, query: query(), onCleanup: (fn) => cleanups.push(fn) }
  const result = renderer(matched, ctx)
  if (result?.redirect) {
    // guards (login required, guest only…) send the visitor elsewhere
    cleanups.forEach((fn) => fn())
    navigate(result.redirect, { replace: true, state: result.state || null })
    return
  }
  current = { key, cleanups, instance: result && !(result instanceof Node) ? result : null }
  if (scroll) window.scrollTo(0, 0)
}

/** Re-run the current route from scratch (e.g. after login/logout). */
export function refresh() {
  teardown()
  render()
}

export function start(renderFn) {
  renderer = renderFn
  window.addEventListener('popstate', () => render())
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = e.target.closest('a[href]')
    if (!a || a.target || a.hasAttribute('download')) return
    const href = a.getAttribute('href')
    if (!href.startsWith('/') || href.startsWith('//')) return
    e.preventDefault()
    navigate(href)
  })
  render()
}
