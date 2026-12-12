/**
 * Influencers: stat cards, Instagram sync bar, filters, the creator table,
 * bulk actions, profile drawer, add/edit and CSV import.
 *
 * Filters live in the URL (?search=&category=&size=&ugc=&location=&status=&sort=&page=)
 * so views are shareable and the global search works.
 */
import { CircleCheck, Download, FileUp, IndianRupee, Plus, Search, SearchX, TriangleAlert, Users, X } from 'lucide'
import { bulkBar, openAddTag, openAddToCampaign } from '../components/influencers/bulk.js'
import { openInfluencerDrawer } from '../components/influencers/drawer.js'
import { openInfluencerForm } from '../components/influencers/form-modal.js'
import { openImportModal } from '../components/influencers/import-modal.js'
import { syncBanner } from '../components/influencers/sync-banner.js'
import api, { downloadFile, errorMessage } from '../lib/api.js'
import { CATEGORIES, DEFAULT_TIERS, NICHES, SORTS, STATUS_FILTERS, categoryLabel } from '../lib/constants.js'
import { cx, debounce, h, icon } from '../lib/dom.js'
import { compactMoney, compactNumber, fullNumber, percent, timeAgo } from '../lib/format.js'
import { resource } from '../lib/resource.js'
import { query, setQuery } from '../lib/router.js'
import { avatar, button, checkbox, emptyState, input, inputOf, select, setLoading, skeleton, syncPill, tierBadges, tilt } from '../ui/core.js'
import { confirmDialog, pagination, toast } from '../ui/overlays.js'

const COLUMNS = ['Influencer', 'Phone', 'Followers', 'Following', 'Posts', 'Engagement', 'Tier', 'Category', 'Location', 'Prices', 'Synced']
const NUMERIC = ['Followers', 'Following', 'Posts', 'Engagement']

function readFilters(q) {
  return {
    search: q.get('search') || '',
    category: q.get('category') || '',
    size: q.get('size') || '',
    ugc: q.get('ugc') || '',
    location: q.get('location') || '',
    status: q.get('status') || '',
    sort: q.get('sort') || 'followers',
    page: Number(q.get('page') || 1),
    page_size: Number(q.get('page_size') || 25),
  }
}

function rangeLabel(t) {
  const k = (n) => (n >= 1e6 ? `${n / 1e6}M` : n >= 1e3 ? `${n / 1e3}K` : String(n))
  if (!t.min) return `<${k(t.max)}`
  return t.max ? `${k(t.min)}–${k(t.max)}` : `${k(t.min)}+`
}

/* ------------------------------------------------------------------ cells */
function priceCell(rates) {
  const parts = [
    ['Reel', rates?.reel],
    ['Story', rates?.story],
    ['Post', rates?.post],
  ].filter(([, v]) => v)
  if (!parts.length) return h('span', { class: 'subtle' }, '—')
  return h(
    'div',
    { class: 'text-xs' },
    parts.slice(0, 2).map(([label, v]) => h('p', { class: 'nowrap' }, h('span', { class: 'subtle' }, label), ' ', h('span', { class: 'heading' }, compactMoney(v, rates.currency)))),
  )
}

/** Click-to-call numbers; a creator can have more than one, separated by commas. */
function phoneLinks(phone) {
  return (phone || '')
    .split(',')
    .map((n) => n.trim())
    .filter(Boolean)
    .map((n) => h('a', { href: `tel:${n.replace(/[^+\d]/g, '')}`, class: 'phone-link', onClick: (e) => e.stopPropagation() }, n))
}

function engagementCell(value) {
  if (value === null || value === undefined) return h('span', { class: 'subtle' }, '—')
  return h('span', { class: cx('medium tabular', value >= 4 ? 'lime' : value >= 2 ? 'heading' : 'muted') }, percent(value))
}

function influencerCell(row) {
  return h(
    'div',
    { class: 'row gap-3 min-w-0' },
    avatar({ src: row.profile_pic_url, name: row.name, handle: row.handle }),
    h(
      'div',
      { class: 'min-w-0' },
      h(
        'p',
        { class: 'row gap-2 truncate medium heading' },
        h('span', { class: 'truncate' }, row.name || row.handle),
        row.needs_attention ? h('span', { title: row.attention_reason || '' }, icon(TriangleAlert, 'icon-sm warning')) : null,
      ),
      h('p', { class: 'truncate text-xs muted' }, `@${row.handle}`),
    ),
  )
}

/* ------------------------------------------------------------------ stat cards */
function statCard({ icon: ic, label, accent = 'lime', onClick }) {
  const value = h('p', { class: 'stat-value' })
  const sub = h('p', { class: 'mt-1 truncate text-xs subtle' })
  const body = h('div')
  const card = h(
    'button',
    { type: 'button', class: 'card stat', onClick },
    h('div', { class: 'row justify-between' }, h('p', { class: 'text-sm muted' }, label), h('span', { class: `stat-icon accent-${accent}` }, icon(ic))),
    body,
  )
  return {
    el: tilt(card, { max: 6 }),
    set({ loading, value: v, sub: s, active }) {
      card.classList.toggle('is-active', Boolean(active))
      if (loading) body.replaceChildren(skeleton({ marginTop: '16px', height: '32px', width: '80px' }), skeleton({ marginTop: '8px', height: '12px', width: '128px' }))
      else {
        value.textContent = v
        sub.textContent = s
        body.replaceChildren(value, sub)
      }
    },
  }
}

/* ------------------------------------------------------------------ page */
export default function InfluencersPage(root, { onCleanup }) {
  document.title = 'Influencers · CREATRIX'
  let filters = readFilters(query())
  let selected = new Set()
  let drawer = null

  const queryParams = () => Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== ''))

  /* ---------------- data ---------------- */
  const list = resource({ url: '/influencers/', params: queryParams, onChange: paintList })
  const stats = resource({ url: '/influencers/stats/', onChange: paintStats })
  const meta = resource({ url: '/influencers/meta/', onChange: paintMeta })
  const tiers = () => meta.data?.tiers || DEFAULT_TIERS
  const tagNames = () => (meta.data?.tags || []).map((t) => t.name)
  const rows = () => list.data?.results || []

  function refreshAll() {
    list.load({ silent: true })
    stats.load({ silent: true })
    meta.load({ silent: true })
  }

  /* ---------------- stat cards ---------------- */
  const toggleStatus = (status) => setQuery({ status: filters.status === status ? '' : status })
  const cards = {
    total: statCard({ icon: Users, label: 'Total influencers', onClick: () => setQuery({ status: '' }) }),
    synced: statCard({ icon: CircleCheck, accent: 'success', label: 'Synced', onClick: () => toggleStatus('synced') }),
    attention: statCard({ icon: TriangleAlert, accent: 'warning', label: 'Need attention', onClick: () => toggleStatus('attention') }),
    prices: statCard({ icon: IndianRupee, accent: 'cyan', label: 'With prices', onClick: () => toggleStatus('has_prices') }),
  }

  function paintStats() {
    const loading = stats.loading && !stats.data
    const s = stats.data || {}
    cards.total.set({
      loading,
      value: fullNumber(s.total ?? 0),
      sub: s.by_tier ? `${s.by_tier.nano ? `${s.by_tier.nano} nano · ` : ''}${s.by_tier.micro ?? 0} micro · ${s.by_tier.macro ?? 0} macro · ${s.by_tier.mega ?? 0} mega · ${s.ugc ?? 0} UGC` : '',
    })
    cards.synced.set({ loading, value: fullNumber(s.synced ?? 0), sub: s.last_synced_at ? `Last synced ${timeAgo(s.last_synced_at)}` : 'Not synced yet', active: filters.status === 'synced' })
    cards.attention.set({
      loading,
      value: fullNumber(s.need_attention ?? 0),
      sub: s.failed_sync ? `${s.failed_sync} failed sync · rest missing data` : 'Missing data or failed sync',
      active: filters.status === 'attention',
    })
    cards.prices.set({ loading, value: fullNumber(s.with_prices ?? 0), sub: `${fullNumber(s.with_contact ?? 0)} have phone or email`, active: filters.status === 'has_prices' })
  }

  /* ---------------- filter bar ---------------- */
  const searchBox = input({ icon: Search, placeholder: 'Search handle, name, city, tag', 'aria-label': 'Search influencers', value: filters.search })
  const searchEl = inputOf(searchBox)
  const pushSearch = debounce(() => {
    if (searchEl.value !== filters.search) setQuery({ search: searchEl.value })
  }, 350)
  searchEl.addEventListener('input', pushSearch)
  onCleanup(pushSearch.cancel)

  const categorySel = select({ 'aria-label': 'Category', placeholder: 'All categories', options: CATEGORIES, class: 'w-40' })
  const statusSel = select({ 'aria-label': 'Status', placeholder: 'Any status', options: STATUS_FILTERS, class: 'w-40' })
  const sortSel = select({ 'aria-label': 'Sort', options: SORTS, class: 'w-44' })
  const locationSel = select({ 'aria-label': 'Location', placeholder: 'All locations', options: [], class: 'w-44' })
  inputOf(locationSel).addEventListener('change', (e) => setQuery({ location: e.target.value }))
  inputOf(categorySel).addEventListener('change', (e) => setQuery({ category: e.target.value }))
  inputOf(statusSel).addEventListener('change', (e) => setQuery({ status: e.target.value }))
  inputOf(sortSel).addEventListener('change', (e) => setQuery({ sort: e.target.value }))

  // Quick filters: click to filter, click again to undo. One size and one category
  // at a time; UGC is its own switch, so it combines with both.
  const chip = (label, isOn, changes, title) => {
    const el = h('button', { type: 'button', class: 'toggle-chip', title, onClick: () => setQuery(changes(isOn())) }, label)
    return {
      el,
      paint() {
        el.classList.toggle('is-active', isOn())
        el.setAttribute('aria-pressed', String(isOn()))
      },
    }
  }
  const valueChip = (param, value, label, title) => chip(label, () => filters[param] === value, (on) => ({ [param]: on ? '' : value }), title)
  const nicheChips = [
    chip('All', () => !filters.category && !filters.ugc, () => ({ category: '', ugc: '' })),
    ...NICHES.map((n) => valueChip(n.param, n.value, n.label)),
  ]
  let sizeChips = []
  const sizeBox = h('div', { class: 'chip-group', role: 'group', 'aria-label': 'Filter by size' })
  function buildSizeChips() {
    sizeChips = [chip('All', () => !filters.size, () => ({ size: '' })), ...tiers().map((t) => valueChip('size', t.value, t.label, `${rangeLabel(t)} followers`))]
    sizeBox.replaceChildren(h('span', { class: 'chip-label' }, 'Size'), ...sizeChips.map((c) => c.el))
  }
  buildSizeChips()
  const chipBar = h(
    'div',
    { class: 'chip-bar' },
    h('div', { class: 'chip-group', role: 'group', 'aria-label': 'Filter by niche' }, h('span', { class: 'chip-label' }, 'Niche'), nicheChips.map((c) => c.el)),
    sizeBox,
  )

  /** Fill the location list from the creators in this workspace. */
  function fillLocations() {
    const el = inputOf(locationSel)
    const options = [...(meta.data?.locations || [])]
    // Keep a location from a shared link selectable even if nobody is listed there.
    if (filters.location && !options.some((o) => o.value === filters.location)) options.unshift({ value: filters.location, label: filters.location })
    el.replaceChildren(h('option', { value: '' }, 'All locations'), ...options.map((o) => h('option', { value: o.value }, o.count ? `${o.label} (${o.count})` : o.label)))
    el.value = filters.location
  }

  const clearSlot = h('div')
  const clearFilters = () => setQuery({ search: '', category: '', size: '', ugc: '', location: '', status: '' })

  const exportBtn = button({ variant: 'secondary', icon: Download }, h('span', { class: 'label-sm' }, 'Export CSV'))
  exportBtn.addEventListener('click', () => exportCsv(null, exportBtn))

  const filterBar = h(
    'div',
    { class: 'filters' },
    h(
      'div',
      { class: 'filters-left' },
      h('div', { class: 'w-64' }, searchBox),
      h('div', { class: 'filters-selects' }, categorySel, locationSel, statusSel, sortSel),
      clearSlot,
    ),
    h(
      'div',
      { class: 'filters-right' },
      button({ variant: 'secondary', icon: FileUp, onClick: openImport }, h('span', { class: 'label-sm' }, 'Import')),
      exportBtn,
      button({ icon: Plus, class: 'grow-mobile', onClick: () => openForm(null) }, 'Add influencer'),
    ),
  )

  function syncFilterControls() {
    if (document.activeElement !== searchEl) searchEl.value = filters.search
    inputOf(categorySel).value = filters.category
    fillLocations()
    inputOf(statusSel).value = filters.status
    inputOf(sortSel).value = filters.sort
    ;[...nicheChips, ...sizeChips].forEach((c) => c.paint())
    const active = ['category', 'size', 'ugc', 'location', 'status'].filter((k) => filters[k]).length + (filters.search ? 1 : 0)
    clearSlot.replaceChildren(active ? button({ variant: 'ghost', size: 'sm', icon: X, style: { height: '40px' }, onClick: clearFilters }, `Clear (${active})`) : '')
  }

  /* ---------------- table ---------------- */
  const listBox = h('div')
  const toggle = (id) => {
    if (selected.has(id)) selected.delete(id)
    else selected.add(id)
    paintSelection()
  }
  const toggleAll = () => {
    const allOn = rows().every((r) => selected.has(r.id))
    rows().forEach((r) => (allOn ? selected.delete(r.id) : selected.add(r.id)))
    paintSelection()
  }

  // Row checkboxes, kept so selection can be repainted without rebuilding the table.
  let rowChecks = []
  let headCheck = null

  function paintSelection() {
    for (const { id, boxes, rowEls } of rowChecks) {
      const on = selected.has(id)
      boxes.forEach((b) => b.set(on))
      rowEls.forEach((r) => r.classList.toggle('is-selected', on))
    }
    if (headCheck) {
      const all = rows().length > 0 && rows().every((r) => selected.has(r.id))
      const some = rows().some((r) => selected.has(r.id))
      headCheck.set(all, !all && some)
    }
    bar.update(selected.size)
  }

  function table(loading) {
    rowChecks = []
    headCheck = checkbox({ label: 'Select all on this page', onChange: toggleAll })
    const desktopRows = loading
      ? Array.from({ length: 8 }, () =>
          h(
            'tr',
            null,
            h('td', null, skeleton({ width: '16px' })),
            h('td', null, h('div', { class: 'row gap-3' }, skeleton({ width: '36px', height: '36px', borderRadius: '9999px' }), h('div', { class: 'stack-sm' }, skeleton({ width: '112px', height: '14px' }), skeleton({ width: '80px', height: '12px' })))),
            COLUMNS.slice(1).map(() => h('td', null, skeleton({ width: '56px', height: '14px' }))),
          ),
        )
      : rows().map((row) => {
          const box = checkbox({ label: `Select @${row.handle}`, onChange: () => toggle(row.id) })
          const tr = h(
            'tr',
            { class: 'is-clickable', onClick: () => openDrawer(row.id) },
            h('td', { style: { width: '48px' } }, box),
            h('td', { style: { maxWidth: '256px' } }, influencerCell(row)),
            h('td', null, row.phone ? phoneLinks(row.phone) : h('span', { class: 'subtle' }, '—')),
            h('td', { class: 'num medium heading', title: fullNumber(row.followers) }, compactNumber(row.followers)),
            h('td', { class: 'num muted' }, compactNumber(row.following)),
            h('td', { class: 'num muted' }, compactNumber(row.posts_count)),
            h('td', { class: 'num' }, engagementCell(row.engagement_rate)),
            h('td', null, tierBadges(row.tier, row.is_ugc)),
            h('td', { class: 'muted' }, row.categories.length ? row.categories.map(categoryLabel).join(', ') : h('span', { class: 'warning', style: { opacity: 0.8 } }, 'Missing')),
            h('td', { class: 'muted truncate', style: { maxWidth: '144px' } }, row.location || '—'),
            h('td', null, priceCell(row.rates)),
            h('td', null, syncPill(row.sync_status, row.last_synced_at, row.sync_error)),
          )
          rowChecks.push({ id: row.id, boxes: [box], rowEls: [tr] })
          return tr
        })

    const mobileRows = loading
      ? Array.from({ length: 5 }, () =>
          h('div', { class: 'mobile-card row' }, skeleton({ width: '40px', height: '40px', borderRadius: '9999px' }), h('div', { class: 'grow stack-sm' }, skeleton({ width: '128px', height: '14px' }), skeleton({ width: '192px', height: '12px' }))),
        )
      : rows().map((row) => {
          const box = checkbox({ label: `Select @${row.handle}`, onChange: () => toggle(row.id), class: 'mt-3' })
          const card = h(
            'div',
            { class: 'mobile-card', onClick: () => openDrawer(row.id) },
            box,
            h(
              'div',
              { class: 'grow' },
              influencerCell(row),
              h(
                'div',
                { class: 'row wrap mt-3 text-xs muted', style: { gap: '8px 16px' } },
                h('span', null, h('b', { class: 'heading' }, compactNumber(row.followers)), ' followers'),
                h('span', null, engagementCell(row.engagement_rate), ' ER'),
                tierBadges(row.tier, row.is_ugc),
                syncPill(row.sync_status, row.last_synced_at),
                phoneLinks(row.phone),
              ),
            ),
          )
          const entry = rowChecks.find((r) => r.id === row.id)
          entry.boxes.push(box)
          entry.rowEls.push(card)
          return card
        })

    return [
      h(
        'div',
        { class: 'desktop-only table-scroll scroll-thin' },
        h(
          'table',
          { class: 'table inf-table' },
          h('thead', null, h('tr', null, h('th', null, headCheck), COLUMNS.map((c) => h('th', { class: NUMERIC.includes(c) ? 'right' : '' }, c)))),
          h('tbody', null, desktopRows),
        ),
      ),
      h('div', { class: 'mobile-only' }, mobileRows),
    ]
  }

  function paintList() {
    syncFilterControls()
    const hasFilters = ['search', 'category', 'size', 'ugc', 'location', 'status'].some((k) => filters[k])
    if (list.error) {
      listBox.replaceChildren(emptyState({ icon: SearchX, title: "Couldn't load influencers", description: list.error, actions: [button({ onClick: () => list.load() }, 'Try again')] }))
      return
    }
    if (!list.loading && !hasFilters && list.data?.count === 0) {
      listBox.replaceChildren(
        emptyState({
          icon: Users,
          title: 'Your database is empty',
          description: 'Add creators one by one, or import the spreadsheet you already have. Metrics fill in on the next sync.',
          actions: [button({ icon: Plus, onClick: () => openForm(null) }, 'Add influencer'), button({ variant: 'secondary', icon: FileUp, onClick: openImport }, 'Import CSV')],
        }),
      )
      return
    }
    if (!list.loading && rows().length === 0) {
      listBox.replaceChildren(
        emptyState({
          icon: SearchX,
          title: 'No creators match these filters',
          description: 'Try a different search or clear the filters.',
          actions: [button({ variant: 'secondary', onClick: clearFilters }, 'Clear filters')],
        }),
      )
      return
    }
    const loading = list.loading && !list.data
    listBox.replaceChildren(
      ...table(loading),
      pagination({
        page: filters.page,
        totalPages: list.data?.total_pages || 1,
        count: list.data?.count || 0,
        pageSize: filters.page_size,
        onPage: (page) => setQuery({ page: page > 1 ? String(page) : '' }),
        onPageSize: (size) => setQuery({ page_size: String(size) }),
      }) || '',
    )
    paintSelection()
  }

  function paintMeta() {
    buildSizeChips()
    syncFilterControls()
  }

  /* ---------------- actions ---------------- */
  async function exportCsv(ids, btn) {
    if (btn) setLoading(btn, true)
    try {
      const { page: _p, page_size: _ps, ...rest } = queryParams()
      await downloadFile('/influencers/export/', ids ? { ids: ids.join(',') } : rest, 'influencers.csv')
    } catch (err) {
      toast.error(errorMessage(err, 'Export failed'))
    } finally {
      if (btn) setLoading(btn, false)
    }
  }

  function openForm(influencer) {
    openInfluencerForm({
      influencer,
      tiers: tiers(),
      tagSuggestions: tagNames(),
      onSaved: (saved) => {
        if (drawer && drawer.id === saved.id) drawer.reload()
        refreshAll()
      },
    })
  }

  function openImport() {
    openImportModal({ onImported: refreshAll })
  }

  function openDrawer(id) {
    drawer = openInfluencerDrawer(id, {
      onEdit: (inf) => openForm(inf),
      onDelete: (inf) => deleteOne(inf),
      onClose: () => (drawer = null),
    })
  }

  function deleteOne(inf) {
    confirmDialog({
      title: `Delete @${inf.handle}?`,
      message: 'This removes the creator, their notes and their campaign history from this workspace.',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          await api.delete(`/influencers/${inf.id}/`)
          toast.success(`@${inf.handle} deleted`)
          drawer?.close()
          selected.delete(inf.id)
          refreshAll()
        } catch (err) {
          toast.error(errorMessage(err))
          throw err
        }
      },
    })
  }

  function bulkDelete() {
    const ids = [...selected]
    confirmDialog({
      title: `Delete ${ids.length} influencers?`,
      message: "They will be removed from this workspace and from any campaigns. This can't be undone.",
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          const { data } = await api.post('/influencers/bulk/', { action: 'delete', ids })
          toast.success(`Deleted ${data.deleted} influencers`)
          selected = new Set()
          refreshAll()
        } catch (err) {
          toast.error(errorMessage(err))
          throw err
        }
      },
    })
  }

  const clearSelection = () => {
    selected = new Set()
    paintSelection()
  }

  const bar = bulkBar({
    onClear: clearSelection,
    onAddToCampaign: () => openAddToCampaign([...selected], { onDone: clearSelection }),
    onAddTag: () =>
      openAddTag([...selected], {
        suggestions: tagNames(),
        onDone: () => {
          clearSelection()
          refreshAll()
        },
      }),
    onExport: () => exportCsv([...selected]),
    onDelete: bulkDelete,
  })

  /* ---------------- layout ---------------- */
  const banner = syncBanner({ onSynced: refreshAll })
  onCleanup(banner.destroy)

  root.replaceChildren(
    h(
      'div',
      { class: 'stack' },
      h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Influencers'), h('p', null, 'Every creator your agency works with, with metrics that stay fresh.'))),
      h('div', { class: 'stats-4' }, Object.values(cards).map((c) => c.el)),
      banner.el,
      h('div', { class: 'card overflow-hidden' }, chipBar, filterBar, listBox),
    ),
    bar.el,
  )

  paintStats()
  list.load()
  stats.load()
  meta.load()

  return {
    // Query string changed (filters, paging, global search): reload in place.
    update({ query: q }) {
      filters = readFilters(q)
      paintStats()
      list.load()
    },
  }
}
