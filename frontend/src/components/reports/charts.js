/**
 * Small, dependency-free chart pieces for the Reports and Sync history pages.
 *
 * Conventions (shared across every chart here):
 *  - single-series magnitude -> one hue (lime), no legend box; the title names it
 *  - bars <= 24px thick, 4px rounded data end, square at the baseline
 *  - hairline recessive grid, text always in text tokens (never the series color)
 *  - every mark has a hover tooltip; a hidden table carries the same data
 */
import { h } from '../../lib/dom.js'
import { formatDate } from '../../lib/format.js'

const OK = 'var(--chart-ok)'
const FAIL = 'var(--chart-fail)'

/** lines: [[label, value?, swatch?], ...]; the first line is the title. */
function tooltip(lines) {
  return h(
    'div',
    { class: 'tooltip', role: 'tooltip' },
    lines.map(([label, value, swatch]) =>
      h('p', null, swatch ? h('span', { class: 'swatch', style: { background: swatch } }) : null, h('span', null, label), value !== undefined ? h('span', { class: 'val' }, String(value)) : null),
    ),
  )
}

/** Visually hidden table with the same data, for screen readers. */
function srTable(caption, head, rows) {
  return h(
    'table',
    { class: 'sr-only' },
    caption ? h('caption', null, caption) : null,
    h('thead', null, h('tr', null, head.map((x) => h('th', null, x)))),
    h('tbody', null, rows.map((r) => h('tr', null, r.map((c) => h('td', null, String(c)))))),
  )
}

/**
 * Horizontal bars, one hue. items: [{ key, label, value, display, tooltip: [[label, value]] }]
 * The value label sits at the bar tip.
 */
export function barList(items, { emptyText = 'No data yet.', caption } = {}) {
  if (!items.length) return h('p', { class: 'center text-sm subtle', style: { padding: '24px 0' } }, emptyText)
  const max = Math.max(0, ...items.map((i) => i.value || 0))
  return h(
    'div',
    null,
    h(
      'ul',
      { class: 'bar-list' },
      items.map((item) => {
        const pct = max ? Math.max(1.5, ((item.value || 0) / max) * 100) : 0
        return h(
          'li',
          { class: 'bar-item' },
          h('span', { class: 'truncate text-sm body' }, item.label),
          h(
            'div',
            { class: 'row gap-3' },
            h('div', { class: 'bar-track' }, item.value ? h('div', { class: 'bar-fill', style: { width: `${pct}%` } }) : h('div', { class: 'bar-zero' })),
            h('span', { class: 'bar-val' }, String(item.display ?? item.value)),
          ),
          item.tooltip ? tooltip(item.tooltip) : null,
        )
      }),
    ),
    srTable(caption, ['Item', 'Value'], items.map((i) => [i.label, i.display ?? i.value])),
  )
}

export function chartLegend(items) {
  return h('div', { class: 'legend' }, items.map(([label, color]) => h('span', null, h('i', { style: { background: color } }), label)))
}

/** Stacked columns per sync run: succeeded (bottom) + failed (top), 2px surface gap. */
export function syncRunsChart(runs, height = 160) {
  if (!runs.length) return h('p', { class: 'center text-sm subtle', style: { padding: '40px 0' } }, 'No sync runs yet. Press “Sync latest” to start one.')
  const max = Math.max(1, ...runs.map((r) => r.succeeded + r.failed))
  const ticks = [max, Math.round(max / 2), 0]
  const label = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

  return h(
    'div',
    null,
    chartLegend([
      ['Succeeded', OK],
      ['Failed', FAIL],
    ]),
    h(
      'div',
      { class: 'runs' },
      h('div', { class: 'runs-y', style: { height: `${height}px` } }, ticks.map((t) => h('span', null, String(t)))),
      h(
        'div',
        { class: 'runs-plot' },
        h('div', { class: 'runs-grid', style: { height: `${height}px` } }, ticks.map(() => h('div'))),
        h(
          'div',
          { class: 'runs-cols', style: { height: `${height}px` } },
          runs.map((r) => {
            const total = r.succeeded + r.failed
            const okH = (r.succeeded / max) * height
            const failH = (r.failed / max) * height
            return h(
              'div',
              { class: 'run-col' },
              h(
                'div',
                { class: 'run-stack' },
                r.failed > 0 ? h('div', { style: { height: `${Math.max(3, failH)}px`, background: FAIL, borderRadius: '4px 4px 0 0' } }) : null,
                r.failed > 0 && r.succeeded > 0 ? h('div', { style: { height: '2px', background: 'var(--card)' } }) : null,
                r.succeeded > 0 ? h('div', { style: { height: `${Math.max(3, okH - (r.failed ? 2 : 0))}px`, background: OK, borderRadius: r.failed ? '0' : '4px 4px 0 0' } }) : null,
                total === 0 ? h('div', { style: { height: '1px', background: 'var(--border-strong)' } }) : null,
              ),
              tooltip([[`${formatDate(r.started_at)} · ${r.trigger}`], ['Succeeded', r.succeeded, OK], ['Failed', r.failed, FAIL], ['Status', r.status]]),
            )
          }),
        ),
        // x labels: first, middle, last
        h(
          'div',
          { class: 'runs-x' },
          h('span', null, label(runs[0].started_at)),
          runs.length > 2 ? h('span', null, label(runs[Math.floor(runs.length / 2)].started_at)) : null,
          h('span', null, label(runs[runs.length - 1].started_at)),
        ),
      ),
    ),
    srTable('Sync runs', ['Date', 'Succeeded', 'Failed', 'Status'], runs.map((r) => [formatDate(r.started_at), r.succeeded, r.failed, r.status])),
  )
}

/** Committed vs budget per campaign: lime fill on a same-hue track. */
export function budgetBars(campaigns, format) {
  if (!campaigns.length) return h('p', { class: 'center text-sm subtle', style: { padding: '24px 0' } }, 'No campaigns yet.')
  return h(
    'ul',
    { class: 'stack-md' },
    campaigns.map((c) => {
      const pct = c.budget ? Math.round((c.committed / c.budget) * 100) : null
      const over = pct !== null && pct > 100
      return h(
        'li',
        null,
        h(
          'div',
          { class: 'row justify-between gap-3 text-sm', style: { marginBottom: '6px', alignItems: 'baseline' } },
          h('span', { class: 'truncate body' }, c.name, ' ', h('span', { class: 'subtle' }, `· ${c.brand || 'No brand'}`)),
          h(
            'span',
            { class: 'shrink-0 text-xs muted tabular' },
            h('span', { class: 'heading' }, format(c.committed, c.currency)),
            c.budget ? ` of ${format(c.budget, c.currency)} · ${pct}%` : ' · no budget set',
          ),
        ),
        h(
          'div',
          { class: 'budget-track', title: c.budget ? `${pct}% of budget committed` : 'No budget set' },
          c.budget ? h('div', { class: over ? 'budget-fill is-over' : 'budget-fill', style: { width: `${Math.min(100, pct)}%` } }) : null,
        ),
        over ? h('p', { class: 'mt-1 text-xs warning' }, `Over budget by ${format(c.committed - c.budget, c.currency)}`) : null,
      )
    }),
  )
}

export function statTile(label, value, sub) {
  return h('div', { class: 'card card-pad' }, h('p', { class: 'text-sm muted' }, label), h('p', { class: 'tile-value' }, String(value)), sub ? h('p', { class: 'mt-2 text-xs subtle' }, sub) : null)
}
