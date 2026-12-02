/**
 * Add / edit influencer modal.
 * openInfluencerForm({ influencer, tiers, tagSuggestions, onSaved })
 */
import api, { errorMessage, fieldErrors } from '../../lib/api.js'
import { h } from '../../lib/dom.js'
import { CATEGORIES, CURRENCIES, GENDERS, PLATFORMS } from '../../lib/constants.js'
import { button, checkbox, field, input, inputOf, select, setFieldError, setLoading, tagInput, textarea, tierBadge } from '../../ui/core.js'
import { openModal, toast } from '../../ui/overlays.js'

const toNumber = (v) => (v === '' || v === null || v === undefined ? null : Number(String(v).replace(/[,\s]/g, '')))

/** Tier preview mirrors the backend rule (thresholds come from /meta). */
function previewTier(followers, tiers) {
  const n = toNumber(followers)
  if (n === null || Number.isNaN(n)) return undefined
  return tiers.find((t) => n >= t.min && (t.max === null || n < t.max))?.value || null
}

export function openInfluencerForm({ influencer = null, tiers = [], tagSuggestions = [], onSaved } = {}) {
  const editing = Boolean(influencer?.id)
  const inf = influencer || {}

  /* fields */
  const f = {
    handle: field({ label: 'Handle *' }, input({ placeholder: '@creator.handle', value: inf.handle || '', autofocus: !editing })),
    name: field({ label: 'Name' }, input({ placeholder: 'Display name', value: inf.name || '' })),
    platform: field({ label: 'Platform' }, select({ options: PLATFORMS, value: inf.platform || 'instagram' })),
    followers: field({ label: 'Followers', hint: ' ' }, input({ inputmode: 'numeric', placeholder: 'e.g. 85000', value: inf.followers ?? '' })),
    location: field({ label: 'Location' }, input({ placeholder: 'Mumbai, India', value: inf.location || '' })),
    phone: field({ label: 'Phone' }, input({ type: 'tel', placeholder: '+91 98xxxxxx', value: inf.phone || '' })),
    email: field({ label: 'Email' }, input({ type: 'email', placeholder: 'collabs@creator.com', value: inf.email || '' })),
    gender: field({ label: 'Gender' }, select({ placeholder: 'Not set', options: GENDERS, value: inf.gender || '' })),
    languages: field({ label: 'Languages', hint: 'Comma separated' }, input({ placeholder: 'Malayalam, English', value: (inf.languages || []).join(', ') })),
    website: field({ label: 'Website' }, input({ placeholder: 'creator.in', value: inf.website || '' })),
    notes: field({ label: 'Notes' }, textarea({ placeholder: 'Turnaround time, manager contact, past results…' })),
  }
  f.notes._control.value = inf.notes || ''
  Object.values(f).forEach((w) => w._control.addEventListener('input', () => setFieldError(w, '')))

  // live tier preview under the followers field
  const paintTier = () => {
    const tier = previewTier(f.followers._control.value, tiers)
    f.followers._hint.replaceChildren(
      tier === undefined ? '' : h('span', { class: 'row gap-2' }, 'Tier: ', tierBadge(tier), h('span', { class: 'subtle' }, '(auto-calculated)')),
    )
  }
  f.followers._control.addEventListener('input', paintTier)
  paintTier()

  /* categories */
  let categories = [...(inf.categories || [])]
  const catError = h('p', { class: 'field-error hidden' })
  const catButtons = CATEGORIES.map((c) => {
    const b = h('button', { type: 'button', class: 'toggle-chip' }, c.label)
    b.addEventListener('click', () => {
      categories = categories.includes(c.value) ? categories.filter((x) => x !== c.value) : [...categories, c.value]
      paintCats()
    })
    b._value = c.value
    return b
  })
  const paintCats = () => catButtons.forEach((b) => b.classList.toggle('is-active', categories.includes(b._value)))
  paintCats()

  let isUgc = Boolean(inf.is_ugc)
  const ugc = checkbox({ checked: isUgc, label: 'UGC creator', onChange: (v) => ugc.set((isUgc = v)) })

  /* rates */
  const rate = (k) => input({ inputmode: 'numeric', placeholder: k[0].toUpperCase() + k.slice(1), 'aria-label': `${k} rate`, value: inf.rates?.[k] ?? '' })
  const rates = { reel: rate('reel'), story: rate('story'), post: rate('post') }
  const currency = select({ options: CURRENCIES.map((c) => ({ value: c, label: c })), value: inf.rates?.currency || 'INR', 'aria-label': 'Currency' })
  const ratesError = h('p', { class: 'field-error hidden' })

  const tags = tagInput({ value: inf.tags || [], suggestions: tagSuggestions })

  const form = h(
    'form',
    { id: 'influencer-form', novalidate: true, class: 'stack-lg' },
    h('div', { class: 'form-grid cols-2' }, f.handle, f.name, f.platform, f.followers),
    h(
      'div',
      null,
      h('p', { class: 'label' }, 'Categories'),
      h('div', { class: 'row wrap gap-2' }, catButtons),
      catError,
      h(
        'label',
        { class: 'check-label mt-4 body' },
        ugc,
        'UGC creator ',
        h('span', { class: 'text-xs subtle' }, '(makes content for brands, any audience size)'),
      ),
    ),
    h('div', { class: 'form-grid cols-3' }, f.location, f.phone, f.email),
    h('div', { class: 'form-grid cols-3' }, f.gender, f.languages, f.website),
    h('div', null, h('p', { class: 'label' }, 'Rates per deliverable'), h('div', { class: 'rates-grid' }, rates.reel, rates.story, rates.post, currency), ratesError),
    h('div', null, h('p', { class: 'label' }, 'Tags'), tags),
    f.notes,
  )
  const cancel = button({ variant: 'secondary' }, 'Cancel')
  const save = button({ type: 'submit', form: 'influencer-form' }, editing ? 'Save changes' : 'Add influencer')
  const m = openModal({
    size: 'lg',
    title: editing ? `Edit @${inf.handle}` : 'Add influencer',
    description: editing ? 'Synced metrics are overwritten by the next Instagram sync.' : 'Add the handle and we fill in metrics on the next sync.',
    content: form,
    footer: [cancel, save],
  })
  cancel.addEventListener('click', m.close)

  const val = (w) => w._control.value
  const showError = (el, msg) => {
    el.textContent = msg || ''
    el.classList.toggle('hidden', !msg)
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    // validate
    const errors = {}
    const handle = val(f.handle).trim().replace(/^@/, '')
    if (!handle) errors.handle = 'Handle is required.'
    else if (!/^[A-Za-z0-9._]{1,30}$/.test(handle)) errors.handle = 'Letters, numbers, dots and underscores only.'
    const followers = val(f.followers)
    if (followers !== '' && (Number.isNaN(toNumber(followers)) || toNumber(followers) < 0)) errors.followers = 'Enter a number.'
    if (val(f.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val(f.email))) errors.email = 'Enter a valid email.'
    Object.entries(f).forEach(([k, w]) => setFieldError(w, errors[k]))
    if (Object.keys(errors).length) return

    const payload = {
      handle: val(f.handle).trim(),
      name: val(f.name).trim(),
      platform: val(f.platform),
      followers: toNumber(followers),
      categories,
      is_ugc: isUgc,
      location: val(f.location).trim(),
      phone: val(f.phone).trim(),
      email: val(f.email).trim(),
      tags: tags.value,
      notes: val(f.notes),
      gender: val(f.gender),
      languages: val(f.languages)
        .split(',')
        .map((l) => l.trim().toLowerCase())
        .filter(Boolean),
      website: val(f.website).trim(),
      rates: {
        reel: toNumber(inputOf(rates.reel).value),
        story: toNumber(inputOf(rates.story).value),
        post: toNumber(inputOf(rates.post).value),
        currency: inputOf(currency).value,
      },
    }
    setLoading(save, true)
    try {
      const { data } = editing ? await api.patch(`/influencers/${inf.id}/`, payload) : await api.post('/influencers/', payload)
      toast.success(editing ? 'Influencer updated' : `@${data.handle} added`)
      m.close()
      onSaved?.(data)
    } catch (err) {
      const fe = fieldErrors(err)
      Object.entries(f).forEach(([k, w]) => setFieldError(w, fe[k]))
      showError(catError, fe.categories)
      showError(ratesError, fe.rates)
      if (!Object.keys(fe).length) toast.error(errorMessage(err))
      setLoading(save, false)
    }
  })
  return m
}

