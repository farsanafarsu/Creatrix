/**
 * Campaigns: card list with status filter, and the campaign detail view
 * (KPIs, pipeline stages, creators with editable fee and status).
 */
import { ArrowLeft, CalendarDays, Megaphone, Pencil, Plus, Search, Trash2, UserPlus, Users, X } from 'lucide'
import { openAttachInfluencers, openCampaignForm } from '../components/campaigns/modals.js'
import api, { errorMessage } from '../lib/api.js'
import { CAMPAIGN_STATUSES, PIPELINE } from '../lib/constants.js'
import { cx, debounce, h, icon } from '../lib/dom.js'
import { compactMoney, compactNumber, formatDate, money, percent } from '../lib/format.js'
import { resource } from '../lib/resource.js'
import { navigate } from '../lib/router.js'
import { avatar, button, emptyState, input, inputOf, skeleton, statusBadge, tierBadges } from '../ui/core.js'
import { confirmDialog, toast } from '../ui/overlays.js'

/** Stacked bar of how many creators are in each pipeline stage. */
export function pipelineBar(counts = {}, total = 0) {
  if (!total) return h('div', { class: 'pipe' })
  return h(
    'div',
    { class: 'pipe' },
    PIPELINE.map((p) => (counts[p.value] ? h('div', { class: `pipe-${p.value}`, style: { width: `${(counts[p.value] / total) * 100}%` }, title: `${p.label}: ${counts[p.value]}` }) : null)),
  )
}

const dateRange = (c, empty) => (c.start_date ? `${formatDate(c.start_date)} – ${formatDate(c.end_date)}` : empty)

function campaignCard(c) {
  const spentPct = c.budget ? Math.min(100, Math.round((c.committed / c.budget) * 100)) : 0
  return h(
    'a',
    { href: `/app/campaigns/${c.id}`, class: 'card camp-card' },
    h(
      'div',
      { class: 'row items-start justify-between gap-3' },
      h('div', { class: 'min-w-0' }, h('h3', { class: 'truncate' }, c.name), h('p', { class: 'truncate text-sm muted', style: { marginTop: '2px' } }, c.brand || 'No brand set')),
      statusBadge(c.status),
    ),
    h(
      'div',
      { class: 'row wrap mt-4 text-xs subtle', style: { gap: '4px 16px' } },
      h('span', { class: 'row gap-2' }, icon(CalendarDays, 'icon-sm'), dateRange(c, 'No dates')),
      h('span', { class: 'row gap-2' }, icon(Users, 'icon-sm'), `${c.influencer_count} creators`),
    ),
    h('div', { class: 'mt-5' }, pipelineBar(c.status_counts, c.influencer_count)),
    h(
      'div',
      { class: 'row items-end justify-between mt-4 text-xs', style: { paddingTop: '16px', borderTop: '1px solid var(--border)' } },
      h('div', null, h('p', { class: 'subtle' }, 'Committed'), h('p', { class: 'text-sm semibold heading', style: { marginTop: '2px' } }, compactMoney(c.committed, c.currency))),
      h(
        'div',
        { class: 'right' },
        h('p', { class: 'subtle' }, 'Budget'),
        h(
          'p',
          { class: 'text-sm semibold heading', style: { marginTop: '2px' } },
          c.budget ? compactMoney(c.budget, c.currency) : '—',
          c.budget ? h('span', { class: 'text-xs lime', style: { marginLeft: '6px', fontWeight: 400 } }, `${spentPct}%`) : null,
        ),
      ),
    ),
  )
}

/* ------------------------------------------------------------------ list */
function campaignList(root, onCleanup) {
  document.title = 'Campaigns · CREATRIX'
  let status = ''
  const search = input({ icon: Search, placeholder: 'Search campaigns or brands' })
  const searchEl = inputOf(search)
  const data = resource({ url: '/campaigns/', params: () => ({ status, search: searchEl.value, page_size: 100 }), onChange: paint })
  const reload = debounce(() => data.load(), 300)
  searchEl.addEventListener('input', reload)
  onCleanup(reload.cancel)

  const chips = [{ value: '', label: 'All' }, ...CAMPAIGN_STATUSES].map((s) => {
    const b = h('button', { class: 'toggle-chip' }, s.label)
    b.addEventListener('click', () => {
      status = s.value
      chips.forEach((c) => c.classList.toggle('is-active', c === b))
      data.load()
    })
    return b
  })
  chips[0].classList.add('is-active')

  const newCampaign = () => openCampaignForm({ onSaved: (c) => navigate(`/app/campaigns/${c.id}`) })
  const body = h('div')

  function paint() {
    const filtered = Boolean(status || searchEl.value)
    const list = data.data?.results || []
    if (data.error) {
      body.replaceChildren(emptyState({ title: "Couldn't load campaigns", description: data.error, actions: [button({ onClick: () => data.load() }, 'Try again')] }))
    } else if (data.loading && !data.data) {
      body.replaceChildren(h('div', { class: 'cards-grid' }, [0, 1, 2].map(() => skeleton({ height: '224px', borderRadius: 'var(--radius)' }))))
    } else if (!list.length) {
      body.replaceChildren(
        h(
          'div',
          { class: 'card' },
          emptyState({
            icon: Megaphone,
            title: filtered ? 'No campaigns match' : 'No campaigns yet',
            description: filtered ? 'Try another status or search.' : 'Create a campaign, then shortlist creators from your database and track every deal through to payment.',
            actions: filtered ? [] : [button({ icon: Plus, onClick: newCampaign }, 'Create your first campaign')],
          }),
        ),
      )
    } else {
      body.replaceChildren(h('div', { class: 'cards-grid' }, list.map(campaignCard)))
    }
  }

  root.replaceChildren(
    h(
      'div',
      { class: 'stack' },
      h(
        'div',
        { class: 'page-head' },
        h('div', null, h('h1', null, 'Campaigns'), h('p', null, 'Shortlist creators, track outreach, and keep fees inside budget.')),
        button({ icon: Plus, onClick: newCampaign }, 'New campaign'),
      ),
      h('div', { class: 'page-head', style: { alignItems: 'center', justifyContent: 'flex-start', gap: '12px' } }, h('div', { class: 'w-72' }, search), h('div', { class: 'row wrap gap-2' }, chips)),
      body,
    ),
  )
  data.load()
}

/* ------------------------------------------------------------------ detail */
/** Inline editable fee; saves on blur / Enter. */
function feeInput(value, onSave) {
  const el = h('input', { class: 'fee-input', inputmode: 'numeric', placeholder: 'Add fee', 'aria-label': 'Agreed fee', value: value ?? '' })
  let current = value ?? null
  el.addEventListener('keydown', (e) => e.key === 'Enter' && el.blur())
  el.addEventListener('blur', () => {
    const next = el.value === '' ? null : Number(String(el.value).replace(/[,\s]/g, ''))
    if (next !== current && !Number.isNaN(next)) {
      current = next
      onSave(next)
    }
  })
  return el
}

function campaignDetail(root, id) {
  let stage = ''
  const kpis = (c) =>
    h(
      'div',
      { class: 'kpis' },
      [
        ['Creators', c.influencer_count],
        ['Budget', c.budget ? money(c.budget, c.currency) : '—'],
        ['Committed', money(c.committed, c.currency), true],
        ['Remaining', c.budget ? money(c.budget - c.committed, c.currency) : '—'],
      ].map(([label, value, accent]) => h('div', { class: cx('kpi', accent && 'is-accent') }, h('p', { class: 'text-xs subtle' }, label), h('p', null, String(value)))),
    )

  const campaign = resource({ url: `/campaigns/${id}/`, onChange: paintHeader })
  const entries = resource({ url: `/campaigns/${id}/influencers/`, onChange: paintEntries })
  const list = () => entries.data || []

  const refresh = () => {
    campaign.load({ silent: true })
    entries.load({ silent: true })
  }

  const header = h('div')
  const stageBar = h('div')
  const stageChips = h('div', { class: 'row wrap gap-2' })
  const tableBox = h('div', { class: 'card overflow-hidden' })

  function paintHeader() {
    const c = campaign.data
    if (campaign.error) {
      root.replaceChildren(emptyState({ title: 'Campaign not found', description: campaign.error, actions: [button({ href: '/app/campaigns' }, 'Back to campaigns')] }))
      return
    }
    if (!c) {
      header.replaceChildren(skeleton({ height: '128px' }))
    } else {
      document.title = `${c.name} · CREATRIX`
      header.replaceChildren(
        h(
          'div',
          { class: 'card card-pad-lg' },
          h(
            'div',
            { class: 'page-head', style: { alignItems: 'flex-start' } },
            h(
              'div',
              { class: 'min-w-0' },
              h('div', { class: 'row wrap gap-3' }, h('h1', { style: { fontSize: '24px' } }, c.name), statusBadge(c.status)),
              h('p', { class: 'mt-1 muted' }, c.brand || 'No brand set'),
              h('p', { class: 'row gap-2 mt-3 text-xs subtle' }, icon(CalendarDays, 'icon-sm'), dateRange(c, 'No dates set')),
            ),
            h(
              'div',
              { class: 'row gap-2' },
              button({ variant: 'secondary', icon: Pencil, onClick: () => openCampaignForm({ campaign: c, onSaved: refresh }) }, 'Edit'),
              button({ variant: 'danger', icon: Trash2, 'aria-label': 'Delete campaign', onClick: deleteCampaign }),
            ),
          ),
          kpis(c),
        ),
      )
    }
    paintStages()
  }

  function paintStages() {
    const c = campaign.data
    stageBar.replaceChildren(pipelineBar(c?.status_counts || {}, c?.influencer_count || 0))
    const chip = (label, count, value) =>
      h(
        'button',
        {
          class: cx('toggle-chip', (value === '' ? !stage : stage === value) && 'is-active'),
          onClick: () => {
            stage = value === '' || stage === value ? '' : value
            paintStages()
            paintEntries()
          },
        },
        label,
        h('span', { class: 'count' }, String(count)),
      )
    stageChips.replaceChildren(
      chip('All', list().length, ''),
      ...PIPELINE.map((p) => chip(p.label, c?.status_counts?.[p.value] || 0, p.value)),
      button({ size: 'sm', icon: UserPlus, class: 'ml-auto', onClick: attach }, 'Add creators'),
    )
  }

  async function updateEntry(entry, changes) {
    // Optimistic update, rolled back on error.
    const before = entries.data
    entries.data = list().map((e) => (e.id === entry.id ? { ...e, ...changes } : e))
    try {
      await api.patch(`/campaigns/${id}/influencers/${entry.id}/`, changes)
      campaign.load({ silent: true })
    } catch (err) {
      entries.data = before
      paintEntries()
      toast.error(errorMessage(err))
    }
  }

  async function removeEntry(entry) {
    try {
      await api.delete(`/campaigns/${id}/influencers/${entry.id}/`)
      toast.success(`Removed @${entry.influencer.handle}`)
      refresh()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  function deleteCampaign() {
    confirmDialog({
      title: 'Delete this campaign?',
      message: 'The campaign and its pipeline are removed. Creators stay in your database.',
      confirmLabel: 'Delete campaign',
      onConfirm: async () => {
        try {
          await api.delete(`/campaigns/${id}/`)
          toast.success('Campaign deleted')
          navigate('/app/campaigns')
        } catch (err) {
          toast.error(errorMessage(err))
          throw err
        }
      },
    })
  }

  function attach() {
    openAttachInfluencers({
      campaignId: id,
      existingIds: new Set(list().map((e) => e.influencer.id)),
      onAttached: refresh,
    })
  }

  function paintEntries() {
    if (campaign.data) paintStages()
    const all = list()
    const visible = stage ? all.filter((e) => e.status === stage) : all
    if (entries.loading && !entries.data) {
      tableBox.replaceChildren(h('div', { class: 'stack-sm', style: { padding: '20px' } }, [0, 1, 2, 3].map(() => skeleton({ height: '48px' }))))
      return
    }
    if (!visible.length) {
      tableBox.replaceChildren(
        emptyState({
          icon: Users,
          title: all.length ? 'Nobody in this stage' : 'No creators yet',
          description: all.length ? 'Pick another stage above.' : 'Shortlist creators from your database to start tracking outreach.',
          actions: all.length ? [] : [button({ icon: UserPlus, onClick: attach }, 'Add creators')],
        }),
      )
      return
    }
    tableBox.replaceChildren(
      h(
        'div',
        { class: 'table-scroll scroll-thin' },
        h(
          'table',
          { class: 'table', style: { minWidth: '820px' } },
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              ['Creator', 'Followers', 'ER', 'Tier', 'Reel rate', 'Agreed fee', 'Status', ''].map((label, i) => h('th', { class: i === 1 || i === 2 ? 'right' : '', style: i === 7 ? { width: '40px' } : null }, label)),
            ),
          ),
          h(
            'tbody',
            null,
            visible.map((e) => {
              const statusSel = h(
                'select',
                { class: 'mini-select', 'aria-label': `Status for @${e.influencer.handle}`, onChange: (ev) => updateEntry(e, { status: ev.target.value }) },
                PIPELINE.map((p) => h('option', { value: p.value }, p.label)),
              )
              statusSel.value = e.status
              return h(
                'tr',
                null,
                h(
                  'td',
                  null,
                  h(
                    'div',
                    { class: 'row gap-3' },
                    avatar({ src: e.influencer.profile_pic_url, name: e.influencer.name, handle: e.influencer.handle, size: 34 }),
                    h('div', { class: 'min-w-0' }, h('p', { class: 'truncate medium heading' }, e.influencer.name || e.influencer.handle), h('p', { class: 'truncate text-xs muted' }, `@${e.influencer.handle}`)),
                  ),
                ),
                h('td', { class: 'num heading' }, compactNumber(e.influencer.followers)),
                h('td', { class: 'num muted' }, percent(e.influencer.engagement_rate)),
                h('td', null, tierBadges(e.influencer.tier, e.influencer.is_ugc)),
                h('td', { class: 'muted' }, compactMoney(e.influencer.rates?.reel, e.influencer.rates?.currency)),
                h('td', null, feeInput(e.agreed_rate, (v) => updateEntry(e, { agreed_rate: v }))),
                h('td', null, statusSel),
                h('td', null, h('button', { class: 'icon-btn is-danger', 'aria-label': 'Remove from campaign', onClick: () => removeEntry(e) }, icon(X))),
              )
            }),
          ),
        ),
      ),
    )
  }

  root.replaceChildren(
    h(
      'div',
      { class: 'stack' },
      h('a', { href: '/app/campaigns', class: 'back-link' }, icon(ArrowLeft), 'All campaigns'),
      header,
      h('div', { class: 'card', style: { padding: '16px' } }, h('div', { class: 'mb-3' }, stageBar), stageChips),
      tableBox,
    ),
  )
  paintHeader()
  campaign.load()
  entries.load()
}

export default function CampaignsPage(root, { params, onCleanup }) {
  if (params.campaignId) campaignDetail(root, params.campaignId)
  else campaignList(root, onCleanup)
}
