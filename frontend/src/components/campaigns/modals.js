/**
 * Campaign modals: create/edit campaign, attach creators.
 */
import { Search } from 'lucide'
import api, { errorMessage, fieldErrors } from '../../lib/api.js'
import { debounce, h } from '../../lib/dom.js'
import { CAMPAIGN_STATUSES, CURRENCIES } from '../../lib/constants.js'
import { compactNumber } from '../../lib/format.js'
import { avatar, button, checkbox, field, input, inputOf, select, setFieldError, setLoading, skeleton, tierBadges } from '../../ui/core.js'
import { openModal, toast } from '../../ui/overlays.js'

/** openCampaignForm({ campaign, onSaved }) */
export function openCampaignForm({ campaign = null, onSaved } = {}) {
  const editing = Boolean(campaign?.id)
  const c = campaign || {}
  const f = {
    name: field({ label: 'Campaign name *', class: 'span-2' }, input({ placeholder: 'e.g. Diwali Glow Edit', value: c.name || '', autofocus: true })),
    brand: field({ label: 'Brand' }, input({ placeholder: 'Client brand', value: c.brand || '' })),
    status: field({ label: 'Status' }, select({ options: CAMPAIGN_STATUSES, value: c.status || 'draft' })),
    budget: field({ label: 'Budget' }, input({ inputmode: 'numeric', placeholder: '500000', value: c.budget ?? '' })),
    currency: field({ label: 'Currency' }, select({ options: CURRENCIES.map((x) => ({ value: x, label: x })), value: c.currency || 'INR' })),
    start_date: field({ label: 'Start date' }, input({ type: 'date', value: c.start_date || '' })),
    end_date: field({ label: 'End date' }, input({ type: 'date', value: c.end_date || '' })),
  }
  Object.values(f).forEach((w) => w._control.addEventListener('input', () => setFieldError(w, '')))
  const form = h('form', { id: 'campaign-form', novalidate: true, class: 'form-grid cols-2' }, Object.values(f))
  const cancel = button({ variant: 'secondary' }, 'Cancel')
  const save = button({ type: 'submit', form: 'campaign-form' }, editing ? 'Save' : 'Create campaign')
  const m = openModal({ title: editing ? 'Edit campaign' : 'New campaign', content: form, footer: [cancel, save] })
  cancel.addEventListener('click', m.close)

  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    const v = Object.fromEntries(Object.entries(f).map(([k, w]) => [k, w._control.value]))
    const errors = {}
    if (v.name.trim().length < 2) errors.name = 'Give the campaign a name.'
    if (v.budget !== '' && (Number.isNaN(Number(v.budget)) || Number(v.budget) < 0)) errors.budget = 'Enter a valid amount.'
    if (v.start_date && v.end_date && v.end_date < v.start_date) errors.end_date = 'End date must be after the start date.'
    Object.entries(f).forEach(([k, w]) => setFieldError(w, errors[k]))
    if (Object.keys(errors).length) return

    const payload = {
      name: v.name.trim(),
      brand: v.brand.trim(),
      budget: v.budget === '' ? null : Number(v.budget),
      currency: v.currency,
      start_date: v.start_date || null,
      end_date: v.end_date || null,
      status: v.status,
    }
    setLoading(save, true)
    try {
      const { data } = editing ? await api.patch(`/campaigns/${c.id}/`, payload) : await api.post('/campaigns/', payload)
      toast.success(editing ? 'Campaign updated' : 'Campaign created')
      m.close()
      onSaved?.(data)
    } catch (err) {
      const fe = fieldErrors(err)
      Object.entries(f).forEach(([k, w]) => setFieldError(w, fe[k]))
      if (!Object.keys(fe).length) toast.error(errorMessage(err))
      setLoading(save, false)
    }
  })
}

/** Search the workspace's creators and attach them to a campaign. */
export function openAttachInfluencers({ campaignId, existingIds, onAttached }) {
  const picked = new Set()
  const search = input({ icon: Search, autofocus: true, placeholder: 'Search by handle, name, city or tag' })
  const listBox = h('div', { class: 'list-box mt-4' })
  const cancel = button({ variant: 'secondary' }, 'Cancel')
  const submitLabel = h('span', null, 'Add creators')
  const submit = button({ disabled: true }, submitLabel)
  const m = openModal({ size: 'lg', title: 'Add creators to campaign', content: [search, listBox], footer: [cancel, submit] })
  cancel.addEventListener('click', m.close)

  const paintSubmit = () => {
    submit.disabled = !picked.size
    submitLabel.textContent = `Add ${picked.size || ''} creators`.replace('  ', ' ')
  }

  let requestId = 0
  let loaded = false
  async function load() {
    const q = inputOf(search).value
    const id = ++requestId
    if (!loaded) listBox.replaceChildren(...Array.from({ length: 5 }, () => h('div', { class: 'list-row' }, skeleton({ width: '36px', height: '36px', borderRadius: '9999px' }), skeleton({ width: '160px' }))))
    try {
      const { data } = await api.get('/influencers/', { search: q, page_size: 30, sort: 'followers' })
      if (id !== requestId) return
      loaded = true
      const rows = data?.results || []
      if (!rows.length) {
        listBox.replaceChildren(h('p', { class: 'center text-sm subtle', style: { padding: '32px 16px' } }, `No creators match “${q}”.`))
        return
      }
      listBox.replaceChildren(
        ...rows.map((r) => {
          const already = existingIds.has(r.id)
          const row = h('div', { class: already ? 'list-row is-dim' : 'list-row is-clickable' })
          const flip = () => {
            if (already) return
            if (picked.has(r.id)) picked.delete(r.id)
            else picked.add(r.id)
            box.set(picked.has(r.id))
            row.classList.toggle('is-picked', picked.has(r.id))
            paintSubmit()
          }
          const box = checkbox({ checked: already || picked.has(r.id), label: `Select @${r.handle}`, onChange: flip })
          row.classList.toggle('is-picked', picked.has(r.id))
          row.addEventListener('click', flip)
          row.append(
            box,
            avatar({ src: r.profile_pic_url, name: r.name, handle: r.handle, size: 34 }),
            h(
              'div',
              { class: 'grow' },
              h('p', { class: 'truncate text-sm medium heading' }, r.name || r.handle),
              h('p', { class: 'truncate text-xs muted' }, `@${r.handle} · ${compactNumber(r.followers)} followers${already ? ' · already added' : ''}`),
            ),
            tierBadges(r.tier, r.is_ugc),
          )
          return row
        }),
      )
    } catch (err) {
      if (id === requestId) listBox.replaceChildren(h('p', { class: 'text-sm danger', style: { padding: '16px' } }, errorMessage(err)))
    }
  }
  const reload = debounce(load, 300)
  inputOf(search).addEventListener('input', reload)
  load()

  submit.addEventListener('click', async () => {
    setLoading(submit, true)
    try {
      const { data } = await api.post(`/campaigns/${campaignId}/influencers/`, { influencer_ids: [...picked] })
      toast.success(`Added ${data.added} creators`)
      m.close()
      onAttached?.()
    } catch (err) {
      toast.error(errorMessage(err))
      setLoading(submit, false)
    }
  })
}
