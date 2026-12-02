/**
 * Reports: database shape, pricing, engagement, campaign budgets and sync health.
 */
import { ChartNoAxesColumn, RefreshCw } from 'lucide'
import { barList, budgetBars, statTile, syncRunsChart } from '../components/reports/charts.js'
import { PIPELINE } from '../lib/constants.js'
import { h, icon } from '../lib/dom.js'
import { compactMoney, compactNumber, fullNumber, percent } from '../lib/format.js'
import { resource } from '../lib/resource.js'
import { avatar, button, emptyState, skeleton, tierBadges } from '../ui/core.js'

function panel({ title, subtitle, action }, ...children) {
  return h(
    'section',
    { class: 'card card-pad-lg' },
    h('div', { class: 'panel-head' }, h('div', null, h('h2', null, title), subtitle ? h('p', { class: 'text-xs subtle', style: { marginTop: '2px' } }, subtitle) : null), action || null),
    children,
  )
}

export default function ReportsPage(root) {
  document.title = 'Reports · CREATRIX'
  const report = resource({ url: '/reports/', onChange: paint })

  function paint() {
    const data = report.data
    if (report.error) {
      root.replaceChildren(emptyState({ title: "Couldn't load reports", description: report.error, actions: [button({ onClick: () => report.load() }, 'Try again')] }))
      return
    }
    if (report.loading && !data) {
      root.replaceChildren(
        h(
          'div',
          { class: 'stack' },
          skeleton({ height: '36px', width: '192px' }),
          h('div', { class: 'tiles-5' }, Array.from({ length: 5 }, () => skeleton({ height: '112px', borderRadius: 'var(--radius)' }))),
          h('div', { class: 'grid-2' }, [0, 1, 2, 3].map(() => skeleton({ height: '288px', borderRadius: 'var(--radius)' }))),
        ),
      )
      return
    }

    const s = data.summary
    if (!s.total) {
      root.replaceChildren(
        h(
          'div',
          { class: 'card' },
          emptyState({
            icon: ChartNoAxesColumn,
            title: 'Nothing to report yet',
            description: 'Add or import creators and reports fill in automatically.',
            actions: [button({ href: '/app/influencers' }, 'Go to influencers')],
          }),
        ),
      )
      return
    }

    const tierItems = data.by_tier.map((t) => ({
      key: t.tier,
      label: t.label,
      value: t.count,
      tooltip: [[t.label], ['Creators', t.count], ['Avg engagement', percent(t.avg_engagement)], ['Median reel rate', compactMoney(t.median_reel_rate)], ['Combined reach', compactNumber(t.reach)]],
    }))
    const engagementItems = data.by_tier
      .filter((t) => t.avg_engagement !== null)
      .map((t) => ({ key: t.tier, label: t.label, value: t.avg_engagement, display: percent(t.avg_engagement), tooltip: [[t.label], ['Avg engagement', percent(t.avg_engagement)], ['Creators', t.count]] }))
    const rateItems = data.by_tier
      .filter((t) => t.median_reel_rate)
      .map((t) => ({ key: t.tier, label: t.label, value: t.median_reel_rate, display: compactMoney(t.median_reel_rate), tooltip: [[t.label], ['Median reel rate', compactMoney(t.median_reel_rate)], ['Creators', t.count]] }))
    const categoryItems = data.by_category.map((c) => ({ key: c.category, label: c.label, value: c.count, tooltip: [[c.label], ['Creators', c.count], ['Avg engagement', percent(c.avg_engagement)]] }))
    const cityItems = data.top_cities.map((c) => ({ key: c.city, label: c.city, value: c.count, tooltip: [[c.city], ['Creators', c.count]] }))
    const pipelineItems = PIPELINE.map((p) => ({ key: p.value, label: p.label, value: data.pipeline[p.value] || 0, tooltip: [[p.label], ['Creators', data.pipeline[p.value] || 0]] }))
    const missing = data.missing_category

    root.replaceChildren(
      h(
        'div',
        { class: 'stack' },
        h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Reports'), h('p', null, 'How your creator database is shaped, what it costs, and how fresh the data is.'))),
        h(
          'div',
          { class: 'tiles-5' },
          statTile('Creators', fullNumber(s.total), `${s.ugc} flagged UGC`),
          statTile('Combined reach', compactNumber(s.reach), 'Sum of followers'),
          statTile('Avg engagement', percent(s.avg_engagement), 'Across synced creators'),
          statTile('Median reel rate', compactMoney(s.median_reel_rate), `${s.priced_pct}% have a reel rate`),
          statTile('Contact coverage', `${s.contact_pct}%`, 'Have a phone or email'),
        ),
        h(
          'div',
          { class: 'grid-2' },
          panel({ title: 'Creators by tier', subtitle: 'Tiers are recalculated from followers on every save and sync' }, barList(tierItems, { caption: 'Creators by tier' })),
          panel(
            { title: 'Creators by category', subtitle: missing ? `${missing} ${missing === 1 ? 'creator has' : 'creators have'} no category` : 'A creator can sit in more than one category' },
            barList(categoryItems, { caption: 'Creators by category' }),
          ),
          panel(
            { title: 'Average engagement by tier', subtitle: '(avg likes + avg comments) ÷ followers' },
            barList(engagementItems, { caption: 'Average engagement by tier', emptyText: 'Engagement appears after the first sync.' }),
          ),
          panel(
            { title: 'Median reel rate by tier', subtitle: 'Only creators with a reel rate are counted' },
            barList(rateItems, { caption: 'Median reel rate by tier', emptyText: 'Add rates to creators to see pricing.' }),
          ),
          panel({ title: 'Top cities', subtitle: 'Where your creators are based' }, barList(cityItems, { caption: 'Top cities', emptyText: 'Add locations to creators to see this.' })),
          panel(
            { title: 'Highest engagement', subtitle: 'Creators with 10K+ followers' },
            h(
              'ul',
              { class: 'rank-list' },
              data.top_engagement.map((r, i) =>
                h(
                  'li',
                  null,
                  h('span', { class: 'text-xs subtle tabular', style: { width: '16px' } }, String(i + 1)),
                  avatar({ src: r.profile_pic_url, name: r.name, handle: r.handle, size: 32 }),
                  h('div', { class: 'grow' }, h('p', { class: 'truncate text-sm medium heading' }, r.name || r.handle), h('p', { class: 'truncate text-xs muted' }, `@${r.handle} · ${compactNumber(r.followers)}`)),
                  tierBadges(r.tier, r.is_ugc),
                  h('span', { class: 'right text-sm semibold heading tabular', style: { width: '56px' } }, percent(r.engagement_rate)),
                ),
              ),
            ),
          ),
        ),
        h(
          'div',
          { class: 'reports-bottom' },
          panel({ title: 'Campaign budgets', subtitle: "Agreed fees committed against each campaign's budget" }, budgetBars(data.campaigns, compactMoney)),
          panel({ title: 'Campaign pipeline', subtitle: 'Creators in each stage, across all campaigns' }, barList(pipelineItems, { caption: 'Campaign pipeline' })),
        ),
        panel(
          {
            title: 'Sync health',
            subtitle: `Profiles per run, last ${data.sync_runs.length} runs`,
            action: h('a', { href: '/app/sync-history', class: 'row gap-2 text-xs muted hover-lime' }, icon(RefreshCw, 'icon-sm'), 'Sync history'),
          },
          syncRunsChart(data.sync_runs),
        ),
      ),
    )
  }

  report.load()
}
