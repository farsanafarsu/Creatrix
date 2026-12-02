/**
 * Full profile panel opened from a table row.
 * openInfluencerDrawer(id, { onEdit, onDelete }) -> { close, reload }
 */
import { ExternalLink, Heart, Mail, MapPin, MessageCircle, Pencil, Phone, Play, Trash2, TriangleAlert } from 'lucide'
import api, { errorMessage } from '../../lib/api.js'
import { h, icon } from '../../lib/dom.js'
import { categoryLabel } from '../../lib/constants.js'
import { compactNumber, formatDate, fullNumber, money, percent, timeAgo } from '../../lib/format.js'
import { avatar, button, chip, skeleton, statusBadge, syncPill, tierBadges } from '../../ui/core.js'
import { openDrawer } from '../../ui/overlays.js'

const section = (title, ...children) => h('section', { class: 'd-section' }, h('h3', null, title), children)
const metric = (label, value) => h('div', { class: 'metric' }, h('p', null, label), h('p', null, value))
const asList = (v) => (Array.isArray(v) ? v : [])

function contactRow(ic, value, href) {
  return h(
    'li',
    { class: 'row gap-3' },
    icon(ic, 'subtle'),
    value ? (href ? h('a', { href, class: 'heading hover-lime' }, value) : h('span', { class: 'heading' }, value)) : h('span', { class: 'subtle' }, 'Not added'),
  )
}

/** Extra profile fields (from imports like LynkLead, or edited by hand). Hidden when empty. */
function profileDetails(inf) {
  const hashtags = asList(inf.top_hashtags)
  const rows = [
    ['Name on Instagram', inf.ig_name && inf.ig_name !== inf.name ? inf.ig_name : ''],
    ['Gender', inf.gender],
    ['Languages', asList(inf.languages).map((l) => l[0].toUpperCase() + l.slice(1)).join(', ')],
    ['Region', [inf.state, inf.country].filter(Boolean).join(', ')],
    ['Posts a week', inf.posts_per_week ?? ''],
    ['Last post', inf.last_post_at ? `${formatDate(inf.last_post_at)} (${timeAgo(inf.last_post_at)})` : ''],
    ['Website', inf.website],
    ['Mentions', asList(inf.mentions).map((m) => `@${m}`).join(', ')],
  ].filter(([, v]) => v !== '' && v !== undefined && v !== null)
  if (!rows.length && !hashtags.length) return null
  return section(
    'Profile details',
    h(
      'dl',
      { class: 'dl' },
      rows.map(([label, value]) => [
        h('dt', null, label),
        h(
          'dd',
          null,
          label === 'Website'
            ? h('a', { href: /^https?:/i.test(value) ? value : `https://${value}`, target: '_blank', rel: 'noreferrer', class: 'hover-lime' }, String(value).replace(/^https?:\/\//, '').slice(0, 48))
            : String(value),
        ),
      ]),
    ),
    hashtags.length
      ? h('div', { class: 'mt-3' }, h('p', { class: 'text-xs subtle', style: { marginBottom: '6px' } }, 'Top hashtags'), h('div', { class: 'row wrap gap-1' }, hashtags.slice(0, 12).map((t) => chip(`#${t}`))))
      : null,
    inf.source === 'lynklead' ? h('p', { class: 'mt-3 text-2xs subtle' }, 'Imported from LynkLead') : null,
  )
}

function profile(inf, { onEdit, onDelete }) {
  return [
    h(
      'div',
      { class: 'row wrap gap-2', style: { padding: '16px 20px', borderBottom: '1px solid var(--border)' } },
      tierBadges(inf.tier, inf.is_ugc),
      syncPill(inf.sync_status, inf.last_synced_at, inf.sync_error),
      h(
        'div',
        { class: 'row gap-2 ml-auto' },
        inf.platform === 'instagram'
          ? button({ variant: 'secondary', size: 'sm', icon: ExternalLink, href: `https://www.instagram.com/${inf.handle}/`, target: '_blank', rel: 'noreferrer' }, 'Profile')
          : null,
        button({ variant: 'secondary', size: 'sm', icon: Pencil, onClick: () => onEdit(inf) }, 'Edit'),
        button({ variant: 'danger', size: 'sm', icon: Trash2, 'aria-label': 'Delete influencer', onClick: () => onDelete(inf) }),
      ),
    ),

    inf.needs_attention
      ? h(
          'div',
          { class: 'alert alert-warning', style: { margin: '20px 20px 0' } },
          icon(TriangleAlert),
          h('div', null, h('p', { class: 'medium' }, 'Needs attention'), h('p', { class: 'text-xs', style: { opacity: 0.9 } }, inf.attention_reason || '')),
        )
      : null,

    section(
      'Audience',
      h(
        'div',
        { class: 'metric-grid' },
        metric('Followers', compactNumber(inf.followers)),
        metric('Following', compactNumber(inf.following)),
        metric('Posts', compactNumber(inf.posts_count)),
        metric('Engagement', percent(inf.engagement_rate)),
        metric('Avg likes', compactNumber(inf.avg_likes)),
        metric('Avg reel views', compactNumber(inf.avg_reel_views)),
      ),
      inf.bio ? h('p', { class: 'mt-4 text-sm muted pre-line' }, inf.bio) : null,
    ),

    profileDetails(inf),

    section(
      'Contact',
      h(
        'ul',
        { class: 'stack-sm text-sm' },
        contactRow(Mail, inf.email, inf.email && `mailto:${inf.email}`),
        contactRow(Phone, inf.phone, inf.phone && `tel:${inf.phone.replace(/\s/g, '')}`),
        contactRow(MapPin, inf.location),
      ),
    ),

    section(
      `Rates (${inf.rates.currency})`,
      h(
        'div',
        { class: 'grid-3' },
        ['reel', 'story', 'post'].map((k) =>
          h(
            'div',
            { class: 'metric' },
            h('p', { class: 'capitalize' }, k),
            h('p', { class: inf.rates[k] ? 'text-sm semibold lime' : 'text-sm subtle', style: { fontFamily: 'var(--font-sans)' } }, money(inf.rates[k], inf.rates.currency)),
          ),
        ),
      ),
    ),

    section(
      'Categories & tags',
      h(
        'div',
        { class: 'row wrap gap-1' },
        inf.categories.map((c) => chip(categoryLabel(c), 'is-body')),
        inf.tags.map((t) => chip(`#${t}`, 'is-tag')),
        !inf.categories.length && !inf.tags.length ? h('p', { class: 'text-sm subtle' }, 'No categories or tags yet.') : null,
      ),
    ),

    section('Notes', h('p', { class: 'text-sm muted pre-line' }, inf.notes || 'No notes yet. Add context like turnaround time or who manages their deals.')),

    section(
      'Campaigns',
      inf.campaigns.length
        ? h(
            'ul',
            { class: 'stack-sm' },
            inf.campaigns.map((c) =>
              h(
                'li',
                null,
                h(
                  'a',
                  { href: `/app/campaigns/${c.campaign_id}`, class: 'link-row' },
                  h('div', { class: 'min-w-0' }, h('p', { class: 'truncate text-sm medium heading' }, c.name), h('p', { class: 'truncate text-xs subtle' }, c.brand || '')),
                  statusBadge(c.status),
                ),
              ),
            ),
          )
        : h('p', { class: 'text-sm subtle' }, 'Not in any campaign yet.'),
    ),

    section(
      'Recent posts',
      inf.recent_posts?.length
        ? h(
            'div',
            { class: 'posts' },
            inf.recent_posts.slice(0, 9).map((p) =>
              h(
                'a',
                { href: p.permalink, target: '_blank', rel: 'noreferrer', class: 'post', title: p.caption || '' },
                p.thumbnail_url ? h('img', { src: p.thumbnail_url, alt: '', loading: 'lazy' }) : null,
                p.type === 'reel' ? icon(Play, 'post-reel') : null,
                h('div', { class: 'post-meta' }, h('span', null, icon(Heart, 'icon-xs'), compactNumber(p.likes)), h('span', null, icon(MessageCircle, 'icon-xs'), compactNumber(p.comments))),
              ),
            ),
          )
        : h('p', { class: 'text-sm subtle' }, 'Recent posts appear after the first sync.'),
    ),

    h('p', { class: 'text-2xs subtle', style: { padding: '16px 20px' } }, `Added ${formatDate(inf.created_at)} · updated ${timeAgo(inf.updated_at)} · ${fullNumber(inf.followers)} followers`),
  ]
}

export function openInfluencerDrawer(id, { onEdit, onDelete, onClose } = {}) {
  const d = openDrawer({ onClose })

  async function load() {
    d.head.replaceChildren(skeleton({ width: '192px', height: '40px' }))
    d.body.replaceChildren(h('div', { class: 'stack-md', style: { padding: '20px' } }, Array.from({ length: 6 }, () => skeleton({ height: '64px' }))))
    try {
      const { data: inf } = await api.get(`/influencers/${id}/`)
      if (!d.open) return
      d.head.replaceChildren(
        h(
          'div',
          { class: 'row gap-3' },
          avatar({ src: inf.profile_pic_url, name: inf.name, handle: inf.handle, size: 44 }),
          h(
            'div',
            { class: 'min-w-0' },
            h('p', { class: 'truncate display semibold heading' }, inf.name || `@${inf.handle}`),
            h('p', { class: 'truncate text-xs muted' }, `@${inf.handle} · `, h('span', { class: 'capitalize' }, inf.platform)),
          ),
        ),
      )
      d.body.replaceChildren(...profile(inf, { onEdit, onDelete }).filter(Boolean))
    } catch (err) {
      d.body.replaceChildren(h('p', { class: 'text-sm danger', style: { padding: '20px' } }, errorMessage(err)))
    }
  }

  load()
  return { close: d.close, reload: load, id }
}
