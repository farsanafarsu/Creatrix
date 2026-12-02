/**
 * Bulk actions on selected influencers: floating bar + "add to campaign"
 * and "add tag" modals.
 */
import { Download, Megaphone, Tag, Trash2, X } from 'lucide'
import api, { errorMessage } from '../../lib/api.js'
import { cx, h, icon } from '../../lib/dom.js'
import { button, emptyState, field, input, setLoading, skeleton, statusBadge } from '../../ui/core.js'
import { openModal, toast } from '../../ui/overlays.js'

/** Floating bar shown while rows are selected. Returns { el, update(count) }. */
export function bulkBar({ onClear, onAddToCampaign, onAddTag, onExport, onDelete }) {
  const count = h('span', { class: 'lime' })
  const el = h(
    'div',
    { class: 'bulk-bar hidden' },
    h(
      'div',
      { class: 'bulk-inner' },
      h('span', { class: 'text-sm medium heading nowrap', style: { padding: '0 10px' } }, count, ' selected'),
      h('div', { class: 'vr' }),
      button({ variant: 'ghost', size: 'sm', icon: Megaphone, onClick: onAddToCampaign }, h('span', { class: 'label-sm' }, 'Add to campaign')),
      button({ variant: 'ghost', size: 'sm', icon: Tag, onClick: onAddTag }, h('span', { class: 'label-sm' }, 'Add tag')),
      button({ variant: 'ghost', size: 'sm', icon: Download, onClick: onExport }, h('span', { class: 'label-sm' }, 'Export')),
      button({ variant: 'ghost-danger', size: 'sm', icon: Trash2, onClick: onDelete }, h('span', { class: 'label-sm' }, 'Delete')),
      h('div', { class: 'vr' }),
      h('button', { class: 'icon-btn', 'aria-label': 'Clear selection', onClick: onClear }, icon(X)),
    ),
  )
  return {
    el,
    update(n) {
      count.textContent = String(n)
      el.classList.toggle('hidden', !n)
    },
  }
}

/** Bulk: add selected influencers to a campaign. */
export function openAddToCampaign(ids, { onDone } = {}) {
  let campaignId = ''
  const submit = button({ disabled: true }, 'Add to campaign')
  const cancel = button({ variant: 'secondary' }, 'Cancel')
  const list = h('div', { class: 'stack-sm' }, [0, 1, 2].map(() => skeleton({ height: '56px' })))
  const m = openModal({ title: `Add ${ids.length} to a campaign`, content: list, footer: [cancel, submit] })
  cancel.addEventListener('click', m.close)

  api
    .get('/campaigns/', { page_size: 100 })
    .then(({ data }) => {
      const campaigns = data?.results || []
      if (!campaigns.length) {
        list.replaceChildren(
          emptyState({
            icon: Megaphone,
            title: 'No campaigns yet',
            description: 'Create a campaign in the Campaigns tab first.',
            actions: [button({ href: '/app/campaigns' }, 'Go to campaigns')],
          }),
        )
        return
      }
      const picks = campaigns.map((c) => {
        const b = h(
          'button',
          { type: 'button', class: 'pick' },
          h('div', null, h('p', { class: 'text-sm medium heading' }, c.name), h('p', { class: 'text-xs subtle' }, `${c.brand || 'No brand'} · ${c.influencer_count} creators`)),
          statusBadge(c.status),
        )
        b.addEventListener('click', () => {
          campaignId = c.id
          picks.forEach((p) => p.classList.toggle('is-picked', p === b))
          submit.disabled = false
        })
        return b
      })
      list.replaceChildren(...picks)
    })
    .catch((err) => list.replaceChildren(h('p', { class: 'text-sm danger' }, errorMessage(err))))

  submit.addEventListener('click', async () => {
    setLoading(submit, true)
    try {
      const { data: res } = await api.post('/influencers/bulk/', { action: 'add_to_campaign', ids, campaign_id: campaignId })
      toast.success(`Added ${res.added} to campaign${res.already_attached ? ` (${res.already_attached} were already in it)` : ''}`)
      m.close()
      onDone?.()
    } catch (err) {
      toast.error(errorMessage(err))
      setLoading(submit, false)
    }
  })
}

/** Bulk: add a tag to selected influencers. */
export function openAddTag(ids, { suggestions = [], onDone } = {}) {
  const tagField = field({ label: 'Tag' }, input({ placeholder: 'e.g. diwali-2026', autofocus: true }))
  const tagInput = tagField._control
  const cancel = button({ variant: 'secondary' }, 'Cancel')
  const submit = button({ type: 'submit', disabled: true }, 'Add tag')
  const sync = () => (submit.disabled = !tagInput.value.trim())
  tagInput.addEventListener('input', sync)
  const form = h(
    'form',
    { class: 'stack-md' },
    tagField,
    suggestions.length
      ? h(
          'div',
          { class: 'row wrap gap-1' },
          suggestions.slice(0, 10).map((s) =>
            h(
              'button',
              {
                type: 'button',
                class: cx('suggest'),
                style: { fontSize: '12px' },
                onClick: () => {
                  tagInput.value = s
                  sync()
                },
              },
              `#${s}`,
            ),
          ),
        )
      : null,
    h('div', { class: 'form-actions' }, cancel, submit),
  )
  const m = openModal({ size: 'sm', title: `Tag ${ids.length} creators`, content: form })
  cancel.addEventListener('click', m.close)
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (!tagInput.value.trim()) return
    setLoading(submit, true)
    try {
      const { data } = await api.post('/influencers/bulk/', { action: 'add_tag', ids, tag: tagInput.value })
      toast.success(`Tagged ${data.updated} creators with #${data.tag}`)
      m.close()
      onDone?.()
    } catch (err) {
      toast.error(errorMessage(err))
      setLoading(submit, false)
    }
  })
}
