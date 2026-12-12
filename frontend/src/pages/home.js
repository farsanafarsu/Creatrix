/**
 * Marketing home page: navbar, ribbon hero with creator cards, logo marquee, illustrated feature
 * panels, product showcase, benefits, promises, how it works, pricing, FAQ, final CTA and footer.
 */
import {
  ArrowRight,
  ArrowUp,
  BadgeCheck,
  Check,
  CircleCheck,
  Heart,
  Layers,
  Mail,
  Menu,
  MessageCircle,
  Phone,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide'
import { auth } from '../lib/auth.js'
import { cx, h, icon, prefersReducedMotion, s } from '../lib/dom.js'
import { button, instagramIcon, logo, tierBadge, tilt, ugcBadge } from '../ui/core.js'
import { illoCampaign, illoPuzzle, illoRates, illoSync, illoTiers } from '../components/landing/illustrations.js'

export function sectionHeading({ eyebrow, title, subtitle, align = 'center' }) {
  return h(
    'div',
    { class: cx('section-heading reveal', align === 'left' && 'is-left') },
    h('p', { class: 'eyebrow' }, eyebrow),
    h('h2', null, title),
    subtitle ? h('p', { class: 'sub' }, subtitle) : null,
  )
}

/** Fade sections up as they scroll into view (instant for reduced motion). */
function revealOnScroll(root, onCleanup) {
  const els = root.querySelectorAll('.reveal')
  if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('is-in'))
    return
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('is-in')
        io.unobserve(entry.target)
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  )
  els.forEach((el) => io.observe(el))
  onCleanup(() => io.disconnect())
}

/* ------------------------------------------------------------------ navbar */
const LINKS = [
  { href: '#features', label: 'Features' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#pricing', label: 'Pricing' },
  { href: '#faq', label: 'FAQ' },
]

function navbar(onCleanup) {
  const loggedIn = Boolean(auth.user)
  const actions = (mobile) =>
    loggedIn
      ? [button({ href: '/app/influencers', class: mobile ? 'span-2' : '' }, 'Open dashboard')]
      : [button({ href: '/login', variant: mobile ? 'secondary' : 'ghost' }, 'Log in'), button({ href: '/register' }, 'Get started')]

  const toggle = h('button', { class: 'nav-toggle', 'aria-label': 'Open menu', 'aria-expanded': 'false' }, icon(Menu, 'icon-xl'))
  const mobile = h(
    'div',
    { class: 'nav-mobile hidden' },
    LINKS.map((l) => h('a', { class: 'nav-m-link', href: l.href, onClick: () => setOpen(false) }, l.label)),
    h('div', { class: 'grid-2' }, actions(true)),
  )
  const header = h(
    'header',
    { class: 'nav' },
    h(
      'div',
      { class: 'container' },
      h(
        'nav',
        { class: 'nav-inner' },
        logo(),
        h('div', { class: 'nav-links' }, LINKS.map((l) => h('a', { href: l.href }, l.label))),
        h('div', { class: 'nav-actions' }, actions(false)),
        toggle,
      ),
      mobile,
    ),
  )

  let open = false
  function setOpen(next) {
    open = next
    mobile.classList.toggle('hidden', !open)
    toggle.setAttribute('aria-expanded', String(open))
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu')
    toggle.replaceChildren(icon(open ? X : Menu, 'icon-xl'))
    onScroll()
  }
  toggle.addEventListener('click', () => setOpen(!open))

  const onScroll = () => header.classList.toggle('is-solid', window.scrollY > 8 || open)
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
  onCleanup(() => window.removeEventListener('scroll', onScroll))
  return header
}

/* ------------------------------------------------------------------ hero */
const HERO_FACTS = [
  ['Daily', 'Instagram sync'],
  ['4 tiers', 'auto-calculated'],
  ['1-click', 'CSV import'],
  ['100%', 'your data, always exportable'],
]

/*
 * Hero: centred headline over a looping yellow ribbon, with white creator
 * cards floating around it. The creators and numbers are sample data.
 */
const POP_CARDS = [
  { initials: 'KM', tone: 'a', text: 'Fashion & beauty creator from Mumbai, 5.8% engagement.', meta: '84.2K followers', pos: 'c1', speed: '0.05' },
  { initials: 'RI', tone: 'b', text: 'Travel reels across Goa and Kerala, rate card on file.', meta: '412K followers', pos: 'c2', speed: '0.09' },
  { initials: 'DN', tone: 'c', text: 'Fitness coach with the best ER in the micro tier.', meta: '56.9K followers', pos: 'c3', speed: '0.03' },
  { initials: 'AK', tone: 'd', text: 'Mega creator, booked for three brand launches.', meta: '2.4M followers', pos: 'c4', speed: '0.10' },
  { initials: 'MS', tone: 'e', text: 'UGC skincare reels, confirmed for the Diwali campaign.', meta: '188K followers', pos: 'c5', speed: '0.06' },
]

function popCard(c, i) {
  return h(
    'div',
    { class: cx('pop-card', c.pos), dataset: { speed: c.speed }, style: { '--in': `${1050 + i * 70}ms` } },
    h('span', { class: cx('pop-avatar', `tone-${c.tone}`) }, c.initials),
    h('p', { class: 'pop-text' }, c.text),
    h('p', { class: 'pop-meta' }, instagramIcon('icon-xs'), c.meta),
  )
}

/** The looping yellow ribbon behind the hero. */
function ribbon() {
  // Stays low so the copy above it is easy to read: drops in from the left,
  // loops behind the cards twice and climbs out on the right.
  return s(
    'svg',
    { class: 'pop-ribbon', viewBox: '0 0 1440 420', preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true' },
    s('path', {
      d: 'M-60 30 C 90 30 170 130 250 240 C 330 350 470 400 530 320 C 580 250 500 170 420 215 C 330 265 400 375 560 375 C 720 375 800 250 920 235 C 1050 220 1110 320 1040 365 C 970 405 900 330 960 265 C 1040 180 1230 190 1310 120 C 1370 70 1420 30 1500 20',
      pathLength: 1,
    }),
  )
}

/** A line of text that rises out of an invisible mask on load. */
const maskLine = (delay, ...children) => h('span', { class: 'mask' }, h('span', { class: 'mask-in', style: { '--d': `${delay}ms` } }, children))

function hero() {
  return h(
    'section',
    { class: 'hero is-pop' },
    h('div', { class: 'grid-bg hero-grid' }),
    h(
      'div',
      { class: 'pop-screen' },
      ribbon(),
      h(
        'div',
        { class: 'container pop-copy' },
        h('p', { class: 'pop-pill' }, icon(Heart, 'icon-xs'), 'Instagram metrics, refreshed every day'),
        h(
          'h1',
          null,
          maskLine(900, 'Build the ', h('span', { class: 'gradient-text' }, 'influencer'), ' database,'),
          maskLine(1050, 'the one your agency ', h('span', { class: 'pop-green' }, 'actually owns.')),
        ),
        h(
          'p',
          { class: 'hero-lead' },
          maskLine(1200, "Every creator you've ever worked with, in one table: follower counts that update themselves, tiers that sort themselves, rate cards and campaign history."),
        ),
        h(
          'div',
          { class: 'hero-ctas' },
          button({ href: '/register', size: 'lg', iconRight: ArrowRight }, 'Start free for 14 days'),
          button({ href: '#product', size: 'lg', variant: 'secondary', icon: Play }, 'See it in action'),
        ),
      ),
      h('div', { class: 'container pop-stage', 'aria-hidden': 'true' }, POP_CARDS.map(popCard)),
    ),
    h(
      'div',
      { class: 'container hero-stats-wrap' },
      h(
        'div',
        { class: 'hero-stats reveal' },
        HERO_FACTS.map(([big, small]) => h('div', { class: 'hero-stat' }, h('p', { class: 'big' }, big), h('p', { class: 'small' }, small))),
      ),
    ),
  )
}

/* ------------------------------------------------------------------ logo marquee */
// Fictional agency names (placeholders until real customer logos are approved).
const AGENCIES = ['Northstar Media', 'Kinetic Collective', 'Bluefin Social', 'Monsoon & Co.', 'Pixel Bazaar', 'Halo Talent']

function logoStrip() {
  const row = (hidden) => h('div', { class: 'marquee-row', 'aria-hidden': hidden ? 'true' : null }, AGENCIES.map((name) => h('p', null, name)))
  return h(
    'section',
    { class: 'logo-strip' },
    h('p', { class: 'logo-strip-title' }, 'Built for creator teams at agencies like'),
    h('div', { class: 'marquee' }, h('div', { class: 'marquee-track' }, row(false), row(true))),
  )
}

/* ------------------------------------------------------------------ dashboard preview */
const ROWS = [
  { name: 'Kiara Mehta', handle: 'kiara.style', followers: '84.2K', er: '5.81%', tier: 'micro', ugc: true, city: 'Mumbai', price: '₹15K', ago: '2h' },
  { name: 'Rohan Iyer', handle: 'rohan.travels', followers: '412K', er: '3.12%', tier: 'macro', city: 'Goa', price: '₹70K', ago: '2h' },
  { name: 'Ananya Kapoor', handle: 'theananyakapoor', followers: '2.4M', er: '1.74%', tier: 'mega', city: 'Delhi', price: '₹4.2L', ago: '3h' },
  { name: 'Dev Nair', handle: 'dev.fit', followers: '56.9K', er: '6.40%', tier: 'micro', city: 'Bengaluru', price: '₹9K', ago: '5h' },
  { name: 'Meher Sethi', handle: 'meher.glow', followers: '188K', er: '4.02%', tier: 'macro', ugc: true, city: 'Pune', price: '₹48K', ago: '6h' },
]

/** Static mock of the dashboard. Decorative only. */
function dashboardPreview() {
  return h(
    'div',
    { class: 'mock', 'aria-hidden': 'true' },
    h('div', { class: 'mock-blob-a' }),
    h('div', { class: 'mock-blob-b' }),
    h(
      'div',
      { class: 'mock-window' },
      h(
        'div',
        { class: 'mock-chrome' },
        h('span', { class: 'mock-dot' }),
        h('span', { class: 'mock-dot' }),
        h('span', { class: 'mock-dot' }),
        h('div', { class: 'mock-search' }, icon(Search, 'icon-xs'), 'Search creators…'),
      ),
      h(
        'div',
        { class: 'mock-body' },
        h(
          'div',
          { class: 'mock-stats' },
          [
            ['Total', '1,284'],
            ['Synced', '1,262'],
            ['Attention', '22'],
            ['With prices', '948'],
          ].map(([k, v], i) => h('div', { class: 'mock-stat' }, h('p', null, k), h('p', { class: i === 2 ? 'warning' : '' }, v))),
        ),
        h(
          'div',
          { class: 'mock-sync' },
          instagramIcon('icon-sm lime'),
          h('p', { class: 'grow' }, 'Connected as ', h('span', { class: 'lime' }, '@northstar.media'), ' · refreshes daily'),
          h('span', { class: 'mock-sync-btn' }, icon(RefreshCw, 'icon-xs'), 'Sync latest'),
        ),
        h(
          'div',
          { class: 'mock-table' },
          ROWS.map((r) =>
            h(
              'div',
              { class: 'mock-row' },
              h('div', { class: 'mock-avatar' }),
              h('div', { class: 'mock-name' }, h('p', { class: 'truncate medium heading' }, r.name), h('p', { class: 'truncate subtle' }, `@${r.handle}`)),
              h('p', { class: 'w-10 right medium heading' }, r.followers),
              h('p', { class: 'w-10 right lime sm-only' }, r.er),
              h('div', { class: 'mock-badges' }, tierBadge(r.tier), r.ugc ? ugcBadge() : null),
              h('p', { class: 'grow muted lg-only' }, r.city),
              h('p', { class: 'w-10 heading xl-only' }, r.price),
              h('span', { class: 'mock-ok' }, icon(CircleCheck), r.ago),
            ),
          ),
        ),
      ),
    ),
  )
}

/**
 * The dashboard preview as a tilted 3D screen that straightens out as it
 * scrolls into view (CSS 3D, driven by scroll position).
 */
function productShowcase(onCleanup) {
  const screen = h('div', { class: 'showcase-screen' }, dashboardPreview())
  const stage = h('div', { class: 'showcase-stage' }, screen)
  const apply = (progress) => {
    const ease = 1 - Math.pow(1 - progress, 3)
    screen.style.transform = `rotateX(${28 * (1 - ease)}deg) scale(${0.88 + 0.12 * ease})`
  }
  if (prefersReducedMotion()) apply(1)
  else {
    let raf = 0
    const update = () => {
      raf = 0
      const rect = stage.getBoundingClientRect()
      const vh = window.innerHeight
      // flat once the top of the screen reaches ~25% from the top of the viewport
      apply(Math.min(1, Math.max(0, (vh - rect.top) / (vh * 0.75))))
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    requestAnimationFrame(update)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    onCleanup(() => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      cancelAnimationFrame(raf)
    })
  }
  return h(
    'section',
    { id: 'product', class: 'section showcase' },
    h('div', { class: 'blob showcase-blob' }),
    h(
      'div',
      { class: 'container relative' },
      sectionHeading({
        eyebrow: 'The dashboard',
        title: 'Your whole roster, one screen',
        subtitle: "Stat cards, the Instagram sync bar, filters by tier, category and city, and every creator's numbers in one fast table.",
      }),
      stage,
    ),
  )
}

/* ------------------------------------------------------------------ features: split panels */
/** A headline where some words are coloured: ['Plain ', ['word', 'c-purple'], ...]. */
const rich = (parts) => parts.map((p) => (Array.isArray(p) ? h('span', { class: p[1] }, p[0]) : p))

const PANELS = [
  {
    eyebrow: 'Auto Instagram sync',
    title: ['Make it simple to keep ', ['every number', 'c-purple'], ' ', ['current.', 'c-blue']],
    body: 'Followers, following, posts, engagement and recent reels refresh every day through the Instagram Graph API. Hit "Sync latest" before a pitch and the numbers are current.',
    art: illoSync,
  },
  {
    eyebrow: 'Tier categories',
    title: ['Sort your roster into ', ['Micro, Macro', 'c-purple'], ' and ', ['Mega.', 'c-blue']],
    body: 'Tiers are calculated from follower count on every save and sync. Flag UGC creators separately, at any size.',
    art: illoTiers,
  },
  {
    eyebrow: 'Price tracking',
    title: ['Keep every ', ['rate card', 'c-purple'], ' right next to the ', ['reach.', 'c-blue']],
    body: 'Reel, story and post rates live beside the metrics, so you stop digging through WhatsApp for last quarter’s quote.',
    art: illoRates,
  },
  {
    eyebrow: 'Campaign tagging',
    title: ['Shortlist, confirm and ', ['pay', 'c-purple'], ' your ', ['creators.', 'c-blue']],
    body: 'Move creators from contacted to confirmed to paid, and watch every fee roll up against the campaign budget.',
    art: illoCampaign,
  },
]

function features() {
  return h(
    'section',
    { id: 'features', class: 'container section' },
    sectionHeading({
      eyebrow: 'Features',
      title: 'Everything your creator team keeps in spreadsheets, kept up to date for you',
      subtitle: 'CREATRIX replaces the sheet, the stale screenshots and the rate cards buried in chat threads.',
    }),
    h(
      'div',
      { class: 'panels' },
      PANELS.map((p, i) =>
        h(
          'article',
          { class: 'panel reveal', style: { '--d': `${(i % 2) * 120}ms` } },
          h('p', { class: 'panel-eyebrow' }, p.eyebrow),
          h('h3', { class: 'split' }, rich(p.title)),
          h('p', { class: 'panel-body' }, p.body),
          h('div', { class: 'panel-art', dataset: { speed: i % 2 ? '-0.06' : '0.06' } }, p.art()),
        ),
      ),
    ),
  )
}

/* ------------------------------------------------------------------ benefits: four checks + puzzle */
const BENEFITS = [
  { tone: 'purple', title: 'Not just a spreadsheet', body: 'Upload the CSV you already have. We suggest the column mapping and preview it before anything is saved.' },
  { tone: 'green', title: 'Team workspaces', body: 'One workspace per team or client, with owner, admin and member roles. Data never leaks across workspaces.' },
  { tone: 'yellow', title: 'Fresh every morning', body: 'Metrics sync daily, and anyone whose account can’t be read is flagged as needing attention.' },
  { tone: 'blue', title: 'Yours to export', body: 'Your creators, rates and notes stay yours. Export all of it as CSV whenever you like.' },
]

function benefits() {
  return h(
    'section',
    { class: 'section benefits' },
    s(
      'svg',
      { class: 'scroll-ribbon', viewBox: '0 0 1440 700', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
      s('path', { d: 'M-60 120 C 260 40 380 320 220 380 C 80 430 120 220 360 260 C 640 300 820 620 1100 520 C 1300 450 1360 300 1520 340', pathLength: 1 }),
    ),
    h(
      'div',
      { class: 'container relative' },
      h('h2', { class: 'big-title split' }, rich(['Spend less time on ', ['spreadsheets,', 'c-purple'], h('br'), 'more on ', ['campaigns.', 'c-green']])),
      h(
        'div',
        { class: 'checks' },
        BENEFITS.map((b, i) =>
          h(
            'div',
            { class: 'check reveal', style: { '--d': `${i * 110}ms` } },
            h('span', { class: cx('check-dot', `dot-${b.tone}`) }, icon(Check)),
            h('h3', null, b.title),
            h('p', null, b.body),
          ),
        ),
      ),
      h('div', { class: 'benefits-art reveal', dataset: { speed: '-0.08' } }, illoPuzzle()),
    ),
  )
}

/* ------------------------------------------------------------------ crafted for every agency */
const PROMISES = [
  { icon: ShieldCheck, tone: 'yellow', text: 'We never contact your creators. CREATRIX only reads public profile data.' },
  { icon: BadgeCheck, tone: 'purple', text: 'You have 100% ownership of your roster, and you can export the list any time.' },
  { icon: MessageCircle, tone: 'green', text: 'You get to talk to a human for help, or for advice to get your team running.' },
  { icon: Layers, tone: 'blue', text: 'Tiers are recalculated on every sync. No more re-sorting by hand.' },
]

function crafted() {
  return h(
    'section',
    { class: 'container section crafted' },
    h('h2', { class: 'big-title split' }, rich(['Carefully built for creator teams.', h('br'), ['For every kind of agency.', 'c-blue']])),
    h(
      'div',
      { class: 'promises' },
      PROMISES.map((p, i) =>
        h(
          'div',
          { class: 'promise reveal', style: { '--d': `${i * 100}ms` } },
          h('span', { class: cx('promise-icon', `dot-${p.tone}`) }, icon(p.icon, 'icon-xl')),
          h('p', null, p.text),
        ),
      ),
    ),
  )
}

/* ------------------------------------------------------------------ motion */
/** Wrap each word of .split headings so they can rise in one after another. */
function splitWords(root) {
  for (const el of root.querySelectorAll('.split')) {
    let i = 0
    const wrap = (node) => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === Node.TEXT_NODE) {
          const frag = document.createDocumentFragment()
          for (const part of child.textContent.split(/(\s+)/)) {
            if (!part) continue
            if (/^\s+$/.test(part)) frag.append(part)
            else frag.append(h('span', { class: 'w' }, h('span', { style: { '--i': i++ } }, part)))
          }
          child.replaceWith(frag)
        } else if (child.nodeType === Node.ELEMENT_NODE && child.tagName !== 'BR') wrap(child)
      }
    }
    wrap(el)
    el.classList.add('reveal')
  }
}

/** Scroll-linked motion: parallax on [data-speed] and ribbons that draw as you scroll. */
function scrollMotion(root, onCleanup) {
  if (prefersReducedMotion()) return
  const movers = [...root.querySelectorAll('[data-speed]')]
  const ribbons = [...root.querySelectorAll('.scroll-ribbon')]
  let raf = 0
  const update = () => {
    raf = 0
    const vh = window.innerHeight
    for (const el of movers) {
      // Hero cards rest exactly where the layout puts them until the page scrolls.
      if (el.classList.contains('pop-card')) {
        el.style.setProperty('--py', `${(-window.scrollY * Number(el.dataset.speed)).toFixed(1)}px`)
        continue
      }
      const r = el.getBoundingClientRect()
      if (r.bottom < -200 || r.top > vh + 200) continue
      const offset = (r.top + r.height / 2 - vh / 2) * Number(el.dataset.speed)
      el.style.setProperty('--py', `${offset.toFixed(1)}px`)
    }
    for (const svg of ribbons) {
      const r = svg.getBoundingClientRect()
      const progress = Math.min(1, Math.max(0, (vh - r.top) / (r.height + vh * 0.2)))
      svg.firstChild.style.strokeDashoffset = String(1 - progress)
    }
  }
  const onScroll = () => {
    if (!raf) raf = requestAnimationFrame(update)
  }
  update()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
  onCleanup(() => {
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('resize', onScroll)
    cancelAnimationFrame(raf)
  })
}

/* ------------------------------------------------------------------ how it works */
const STEPS = [
  { title: 'Import your creators', body: 'Upload the sheet you already have or add handles one by one. We map the columns, merge duplicates and keep your notes.' },
  { title: 'Connect Instagram', body: 'Link your agency’s Business account once. CREATRIX pulls fresh metrics for every creator daily and flags anyone who needs attention.' },
  { title: 'Filter, shortlist, launch', body: 'Filter by tier, category, city or engagement, add the right creators to a campaign, and track every deal through to payment.' },
]

function howItWorks() {
  return h(
    'section',
    { id: 'how-it-works', class: 'band', style: { scrollMarginTop: '80px' } },
    h(
      'div',
      { class: 'container section how' },
      h(
        'div',
        { class: 'how-head' },
        sectionHeading({
          eyebrow: 'How it works',
          title: 'From messy sheet to living database in an afternoon',
          subtitle: 'Three steps, no migration project. Your team keeps working while the numbers fill in.',
          align: 'left',
        }),
        h('div', { class: 'reveal mt-6' }, button({ href: '/register', iconRight: ArrowRight }, 'Start your workspace')),
      ),
      h(
        'ol',
        { class: 'how-steps' },
        STEPS.map((step, i) =>
          h(
            'li',
            { class: 'how-step reveal', style: { '--d': `${i * 90}ms` } },
            h('span', { class: 'how-num' }, String(i + 1).padStart(2, '0')),
            h('div', null, h('h3', null, step.title), h('p', null, step.body)),
          ),
        ),
      ),
    ),
  )
}

/* ------------------------------------------------------------------ pricing */
const PLANS = [
  {
    name: 'Starter',
    monthly: 2499,
    blurb: 'For freelancers and small teams running a few campaigns a month.',
    features: ['Up to 500 creators', '1 workspace, 2 seats', 'Daily Instagram sync', 'Tiers, rates and tags', 'CSV import & export'],
    cta: 'Start with Starter',
  },
  {
    name: 'Growth',
    monthly: 7999,
    popular: true,
    blurb: 'For agencies running campaigns across several brands.',
    features: ['Up to 5,000 creators', '3 workspaces, 10 seats', 'On-demand "Sync latest"', 'Campaign pipeline & budgets', 'Bulk actions', 'Email support'],
    cta: 'Start with Growth',
  },
  {
    name: 'Agency',
    monthly: 19999,
    blurb: 'For networks managing creators for many clients at scale.',
    features: ['Unlimited creators', 'Unlimited workspaces & seats', 'Priority sync queue', 'Roles: owner, admin, member', 'API access', 'Dedicated onboarding'],
    cta: 'Talk to us',
  },
]

const inr = (n) => new Intl.NumberFormat('en-IN').format(n)

function pricing() {
  let yearly = true
  const prices = []
  const toggles = [
    [false, 'Monthly'],
    [true, 'Yearly · 2 months free'],
  ].map(([val, label]) => {
    const b = h('button', { class: 'seg-btn', onClick: () => setYearly(val) }, label)
    b._val = val
    return b
  })

  const cards = PLANS.map((p) => {
    const amount = h('b')
    const note = h('p', { class: 'text-xs subtle', style: { marginTop: '4px', height: '16px' } })
    prices.push({ p, amount, note })
    return tilt(
      h(
        'div',
        { class: cx('card plan', p.popular && 'is-popular') },
        p.popular ? h('span', { class: 'plan-flag' }, 'Most popular') : null,
        h('h3', null, p.name),
        h('p', { class: 'blurb' }, p.blurb),
        h('p', { class: 'price' }, amount, h('span', { class: 'text-sm subtle' }, '/ month')),
        note,
        h('ul', null, p.features.map((f) => h('li', null, icon(Check), f))),
        button({ href: '/register', variant: p.popular ? 'primary' : 'secondary', size: 'lg', class: 'btn-block mt-6' }, p.cta),
      ),
      { max: 5 },
    )
  })

  function setYearly(val) {
    yearly = val
    toggles.forEach((b) => b.classList.toggle('is-active', b._val === yearly))
    for (const { p, amount, note } of prices) {
      amount.textContent = `₹${inr(yearly ? Math.round((p.monthly * 10) / 12) : p.monthly)}`
      note.textContent = yearly ? `Billed ₹${inr(p.monthly * 10)} yearly` : 'Billed monthly'
    }
  }
  setYearly(true)

  return h(
    'section',
    { id: 'pricing', class: 'container section' },
    sectionHeading({ eyebrow: 'Pricing', title: 'Simple plans that grow with your roster', subtitle: 'Every plan includes a 14-day free trial. Prices in INR, excluding GST.' }),
    h('div', { class: 'row justify-center mt-6' }, h('div', { class: 'segmented' }, toggles)),
    h('div', { class: 'plans reveal' }, cards),
  )
}

/* ------------------------------------------------------------------ faq */
const FAQS = [
  {
    q: 'Which Instagram accounts can CREATRIX sync?',
    a: 'We use the official Instagram Graph API (Business Discovery), which reads public metrics of Business and Creator accounts. Most creators who work with brands already use one. Personal accounts are flagged as "needs attention" so you can follow up.',
  },
  {
    q: 'Do creators need to log in or give us access?',
    a: 'No. You connect your agency’s own Instagram Business account once, and CREATRIX reads public profile data for the handles in your database. Nothing is posted and creators don’t have to do anything.',
  },
  {
    q: 'How are Micro, Macro and Mega tiers decided?',
    a: 'Automatically, from follower count: Micro is 10K to 100K, Macro is 100K to 1M and Mega is 1M and above. Tiers are recalculated every time a creator is saved or synced. UGC is a separate label you set yourself, because UGC creators can be any size.',
  },
  {
    q: 'Can I bring my existing spreadsheet?',
    a: 'Yes. Upload a CSV, and we suggest which column maps to which field and show a preview before importing. Existing handles are updated instead of duplicated, and blank cells never overwrite data you already have.',
  },
  {
    q: 'Is our data shared with other agencies?',
    a: 'Never. Every query is scoped to your workspace, so your creators, rates, notes and campaigns are visible only to members you invite. Your database stays yours, and you can export all of it at any time.',
  },
  {
    q: 'What happens when the free trial ends?',
    a: 'Pick a plan to keep going. If you don’t, your workspace becomes read-only and you can still export everything as CSV.',
  },
]

function faq() {
  const items = FAQS.map((item, i) => {
    const q = h('button', { class: 'faq-q', 'aria-expanded': 'false' }, h('span', null, item.q), h('span', { class: 'faq-icon' }, icon(Plus)))
    const el = h('div', { class: 'faq-item' }, q, h('div', { class: 'faq-a' }, h('div', null, h('p', null, item.a))))
    q.addEventListener('click', () => setOpen(el.classList.contains('is-open') ? -1 : i))
    return el
  })
  function setOpen(index) {
    items.forEach((el, i) => {
      el.classList.toggle('is-open', i === index)
      el.firstChild.setAttribute('aria-expanded', String(i === index))
    })
  }
  setOpen(0)
  return h(
    'section',
    { id: 'faq', class: 'container section faq-wrap' },
    h(
      'div',
      { class: 'faq-head' },
      sectionHeading({ eyebrow: 'FAQ', title: 'Questions agencies ask us', subtitle: 'Syncing, tiers, imports and who can see your data.', align: 'left' }),
    ),
    h('div', { class: 'faq reveal' }, items),
  )
}

/* ------------------------------------------------------------------ final cta + footer */
function finalCta() {
  return h(
    'section',
    { class: 'container section' },
    h(
      'div',
      { class: 'cta-box reveal' },
      h('div', { class: 'cta-rings', 'aria-hidden': 'true' }),
      h(
        'div',
        { class: 'relative' },
        h('p', { class: 'cta-eyebrow' }, 'Ready when your next brief is'),
        h('h2', null, "Your next brief deserves better than last quarter's spreadsheet."),
        h('p', { class: 'cta-sub' }, 'Set up your workspace, import your creators and run your first sync today.'),
        h(
          'div',
          { class: 'cta-actions' },
          button({ href: '/register', size: 'lg', variant: 'dark', iconRight: ArrowRight }, 'Get started free'),
          button({ href: '/login', size: 'lg', variant: 'outline-dark' }, 'See the demo workspace'),
        ),
      ),
    ),
  )
}

/** Contact details in the footer. Anything left empty is simply not shown. */
const CONTACT = {
  email: 'support@creatrix.app',
  phone: '', // '+91 98000 00000'
  whatsapp: '', // digits only, with country code: '919800000000'
  address: '',
  directions: '', // Google Maps link
}

function footer() {
  const loggedIn = Boolean(auth.user)
  const group = (title, links) =>
    h(
      'div',
      { class: 'footer-group' },
      h('p', { class: 'footer-title' }, title),
      h('ul', null, links.map(([label, href, ic]) => h('li', null, h('a', { href }, ic ? icon(ic, 'icon-md') : null, label)))),
    )
  const orbButton = (href, label, outline) =>
    h('a', { href, class: cx('orb-btn', outline && 'is-outline') }, label, h('span', { class: 'orb-dot' }, icon(ArrowRight, 'icon-md')))
  const infoRow = (title, text, href, linkLabel) =>
    h(
      'div',
      { class: 'footer-info' },
      h('p', { class: 'footer-title' }, title),
      h('p', null, text),
      href ? h('a', { href, class: 'footer-more', target: href.startsWith('http') ? '_blank' : null, rel: 'noopener noreferrer' }, linkLabel, icon(ArrowRight)) : null,
    )

  const connect = [
    CONTACT.phone && [CONTACT.phone, `tel:${CONTACT.phone.replace(/\s/g, '')}`, Phone],
    CONTACT.whatsapp && ['WhatsApp', `https://wa.me/${CONTACT.whatsapp}`, MessageCircle],
    CONTACT.email && [CONTACT.email, `mailto:${CONTACT.email}`, Mail],
  ].filter(Boolean)

  return h(
    'footer',
    { class: 'footer' },
    h(
      'div',
      { class: 'footer-panels' },
      h(
        'div',
        { class: 'footer-card footer-main' },
        h(
          'nav',
          { class: 'footer-cols', 'aria-label': 'Footer' },
          h(
            'div',
            { class: 'footer-col' },
            group('Product', [['Features', '#features'], ['How it works', '#how-it-works'], ['Pricing', '#pricing'], ['FAQ', '#faq']]),
            group('Account', loggedIn ? [['Open dashboard', '/app/influencers'], ['Settings', '/app/settings']] : [['Log in', '/login'], ['Sign up', '/register']]),
          ),
          group('Workspace', [
            ['Product tour', '#product'],
            ['Influencer database', '/app/influencers'],
            ['Campaigns', '/app/campaigns'],
            ['Reports', '/app/reports'],
            ['Sync history', '/app/sync-history'],
          ]),
          group('Connect', connect),
        ),
        h(
          'div',
          { class: 'footer-infos' },
          CONTACT.address ? infoRow('Address', CONTACT.address, CONTACT.directions, 'Get directions') : null,
          infoRow('Instagram', 'Metrics come from the official Instagram Graph API. Instagram is a trademark of Meta Platforms, Inc.', '#how-it-works', 'How syncing works'),
        ),
      ),
      h(
        'div',
        { class: 'footer-side' },
        h('div', { class: 'footer-brand' }, logo()),
        h(
          'div',
          { class: 'footer-pitch' },
          h('p', null, "The influencer database for marketing agencies. Every creator, rate card and campaign, in a workspace that's yours."),
          h(
            'div',
            { class: 'footer-actions' },
            loggedIn ? orbButton('/app/influencers', 'Open dashboard') : [orbButton('/register', 'Get started'), orbButton('/login', 'See the demo', true)],
          ),
        ),
      ),
    ),
    h(
      'div',
      { class: 'footer-card footer-base' },
      h('p', null, `© ${new Date().getFullYear()} CREATRIX.`),
      h('div', { class: 'footer-legal' }, ['Privacy', 'Terms', 'Data processing'].map((l) => h('a', { href: '#' }, l))),
      h(
        'div',
        { class: 'footer-end' },
        h('p', null, 'Designed by ', h('a', { href: 'https://farsanaa.in', target: '_blank', rel: 'noopener noreferrer', class: 'footer-credit' }, 'Farsana')),
        h('button', { type: 'button', class: 'footer-top', onClick: () => window.scrollTo({ top: 0 }) }, 'Back to top', icon(ArrowUp, 'icon-sm')),
      ),
    ),
  )
}

/* ------------------------------------------------------------------ page */
export default function HomePage(root, { onCleanup }) {
  document.title = 'CREATRIX · Own your influencer database'
  const page = h(
    'div',
    { class: 'home', style: { minHeight: '100vh' } },
    navbar(onCleanup),
    h('main', null, hero(), logoStrip(), features(), productShowcase(onCleanup), benefits(), crafted(), howItWorks(), pricing(), faq(), finalCta()),
    footer(),
  )
  splitWords(page)
  root.replaceChildren(page)
  revealOnScroll(page, onCleanup)
  scrollMotion(page, onCleanup)
}
