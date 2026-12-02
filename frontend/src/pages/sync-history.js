/**
 * Sync history: every Instagram sync run, its trigger, duration and failures.
 */
import { ChevronDown, CircleCheck, History, TriangleAlert } from 'lucide'
import { statTile, syncRunsChart } from '../components/reports/charts.js'
import { syncBanner } from '../components/influencers/sync-banner.js'
import { cx, h, icon } from '../lib/dom.js'
import { timeAgo } from '../lib/format.js'
import { resource } from '../lib/resource.js'
import { button, emptyState, skeleton, statusBadge } from '../ui/core.js'
import { pagination } from '../ui/overlays.js'

const TRIGGERS = { manual: 'Sync latest button', scheduled: 'Daily schedule', command: 'Management command' }

function duration(log) {
  if (!log.finished_at) return '—'
  const s = Math.max(0, Math.round((new Date(log.finished_at) - new Date(log.started_at)) / 1000))
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`
}

const formatDateTime = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export default function SyncHistoryPage(root, { onCleanup }) {
  document.title = 'Sync history · CREATRIX'
  let page = 1
  let pageSize = 25
  let open = null

  const logs = resource({ url: '/instagram/sync-logs/', params: () => ({ page, page_size: pageSize }), onChange: () => (paintTable(), paintTiles()) })
  const recent = resource({ url: '/instagram/sync-logs/', params: () => ({ page: 1, page_size: 14 }), onChange: () => (paintChart(), paintTiles()) })
  const stats = resource({ url: '/influencers/stats/', onChange: () => paintTiles() })

  const reload = () => {
    logs.load({ silent: true })
    recent.load({ silent: true })
    stats.load({ silent: true })
  }

  const tiles = h('div', { class: 'tiles-4' })
  const chart = h('div')
  const chartSub = h('p', { class: 'text-xs subtle', style: { margin: '2px 0 20px' } })
  const tableBox = h('section', { class: 'card overflow-hidden' })

  const runs = () => [...(recent.data?.results || [])].reverse()
  const finished = () => runs().filter((r) => r.status !== 'running')

  function paintTiles() {
    const done = finished()
    const processed = done.reduce((n, r) => n + r.succeeded + r.failed, 0)
    const successRate = processed ? Math.round((done.reduce((n, r) => n + r.succeeded, 0) / processed) * 100) : null
    const all = runs()
    const last = all[all.length - 1]
    tiles.replaceChildren(
      statTile('Runs', logs.data?.count ?? '—', 'All time'),
      statTile('Profile success rate', successRate === null ? '—' : `${successRate}%`, `Last ${done.length} runs`),
      statTile('Last run', last ? timeAgo(last.started_at) : '—', last ? TRIGGERS[last.trigger] : 'No runs yet'),
      h(
        'a',
        { href: '/app/influencers?status=attention', class: 'card card-pad', style: { transition: 'border-color 150ms' } },
        h('p', { class: 'text-sm muted' }, 'Need attention'),
        h('p', { class: 'tile-value' }, String(stats.data?.need_attention ?? '—')),
        h('p', { class: 'mt-2 text-xs subtle' }, 'View these creators →'),
      ),
    )
  }

  function paintChart() {
    chartSub.textContent = `Last ${runs().length} runs, oldest on the left`
    chart.replaceChildren(recent.loading && !recent.data ? skeleton({ height: '176px' }) : syncRunsChart(finished()))
  }

  function paintTable() {
    if (logs.loading && !logs.data) {
      tableBox.replaceChildren(h('div', { class: 'stack-sm', style: { padding: '20px' } }, [0, 1, 2, 3, 4].map(() => skeleton({ height: '40px' }))))
      return
    }
    if (logs.error) {
      tableBox.replaceChildren(emptyState({ title: "Couldn't load sync history", description: logs.error, actions: [button({ onClick: () => logs.load() }, 'Try again')] }))
      return
    }
    const rows = logs.data?.results || []
    if (!rows.length) {
      tableBox.replaceChildren(emptyState({ icon: History, title: 'No syncs yet', description: 'Connect Instagram and press “Sync latest”, or wait for the daily run.' }))
      return
    }
    tableBox.replaceChildren(
      h(
        'div',
        { class: 'table-scroll scroll-thin' },
        h(
          'table',
          { class: 'table', style: { minWidth: '760px' } },
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              ['Started', 'Trigger', 'Mode', 'Status', 'Synced', 'Failed', 'Duration', ''].map((label, i) => h('th', { class: i >= 4 && i <= 6 ? 'right' : '', style: i === 7 ? { width: '40px' } : null }, label)),
            ),
          ),
          h(
            'tbody',
            null,
            rows.flatMap((log) => {
              const expandable = log.errors?.length > 0 || log.message
              const isOpen = open === log.id
              const tr = h(
                'tr',
                {
                  class: cx(expandable && 'is-clickable', isOpen && 'is-open'),
                  onClick: () => {
                    if (!expandable) return
                    open = isOpen ? null : log.id
                    paintTable()
                  },
                },
                h('td', { class: 'heading' }, formatDateTime(log.started_at), h('span', { class: 'text-xs subtle', style: { marginLeft: '8px' } }, timeAgo(log.started_at))),
                h('td', { class: 'muted' }, TRIGGERS[log.trigger] || log.trigger),
                h('td', null, h('span', { class: cx('text-xs medium uppercase', log.mode === 'live' ? 'lime' : 'cyan') }, log.mode === 'live' ? 'Live' : 'Demo')),
                h('td', null, statusBadge(log.status)),
                h('td', { class: 'num heading' }, String(log.succeeded), h('span', { class: 'subtle' }, ` / ${log.total}`)),
                h('td', { class: cx('num', log.failed ? 'danger' : 'subtle') }, String(log.failed)),
                h('td', { class: 'num muted' }, duration(log)),
                h('td', { class: 'subtle' }, expandable ? icon(ChevronDown, '', { style: `transition: transform 150ms; ${isOpen ? 'transform: rotate(180deg)' : ''}` }) : null),
              )
              if (!isOpen) return [tr]
              return [
                tr,
                h(
                  'tr',
                  { style: { background: 'var(--bg)' } },
                  h(
                    'td',
                    { colspan: 8, style: { padding: '16px 20px' } },
                    h('p', { class: 'row gap-2 text-sm body' }, log.failed ? icon(TriangleAlert, 'warning') : icon(CircleCheck, 'success'), log.message || ''),
                    log.errors?.length
                      ? h(
                          'ul',
                          { class: 'grid-2 mt-3', style: { gap: '6px' } },
                          log.errors.map((e) =>
                            h(
                              'li',
                              { class: 'card text-xs', style: { padding: '8px 12px', borderRadius: '8px' } },
                              h('a', { href: `/app/influencers?search=${encodeURIComponent(e.handle)}`, class: 'medium heading hover-lime' }, `@${e.handle}`),
                              h('span', { class: 'muted' }, ` · ${e.error}`),
                            ),
                          ),
                        )
                      : null,
                  ),
                ),
              ]
            }),
          ),
        ),
      ),
      pagination({
        page,
        totalPages: logs.data?.total_pages || 1,
        count: logs.data?.count || 0,
        pageSize,
        onPage: (p) => {
          page = p
          logs.load()
        },
        onPageSize: (n) => {
          pageSize = n
          page = 1
          logs.load()
        },
      }) || '',
    )
  }

  const banner = syncBanner({ onSynced: reload })
  onCleanup(banner.destroy)

  root.replaceChildren(
    h(
      'div',
      { class: 'stack' },
      h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Sync history'), h('p', null, 'Every Instagram sync: what triggered it, how long it took and which profiles failed.'))),
      banner.el,
      tiles,
      h('section', { class: 'card card-pad-lg' }, h('h2', { class: 'text-base' }, 'Profiles per run'), chartSub, chart),
      tableBox,
    ),
  )
  paintTiles()
  logs.load()
  recent.load()
  stats.load()
}
