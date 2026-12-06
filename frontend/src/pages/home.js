/**
 * Marketing home page: navbar, floating-creators hero, logo marquee, product showcase,
 * bento features, how it works, pricing, FAQ, final CTA and footer.
 */
import {
  ArrowRight,
  Check,
  CircleCheck,
  FileSpreadsheet,
  Heart,
  IndianRupee,
  Layers,
  Megaphone,
  Menu,
  Play,
  Plus,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide'
import { auth } from '../lib/auth.js'
import { cx, h, icon, prefersReducedMotion } from '../lib/dom.js'
import { button, instagramIcon, logo, tierBadge, tilt, ugcBadge } from '../ui/core.js'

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
 * Hero background: Instagram creator tiles flying toward the viewer.
 * Far tiles start small and dim near the centre, drift outward and grow as
 * they approach, then fade and respawn far away. The handles and numbers
 * are sample data. Decorative only.
 */
const TILES = [
  { kind: 'avatar', text: 'KM', label: '@kiara.style', sub: '84.2K · micro' },
  { kind: 'text', text: '84K', label: 'followers', sub: 'synced' },
  { kind: 'avatar', text: 'RI', label: '@rohan.travels', sub: '412K · macro' },
  { kind: 'text', text: 'ER', label: 'engagement', sub: '5.81%', tone: 'cyan' },
  { kind: 'ig', label: 'instagram', sub: 'connected', tone: 'accent' },
  { kind: 'avatar', text: 'AK', label: '@theananyakapoor', sub: '2.4M · mega' },
  { kind: 'text', text: 'UGC', label: 'creator', sub: 'any size' },
  { kind: 'play', label: 'reels', sub: '214K views', tone: 'cyan' },
  { kind: 'avatar', text: 'DN', label: '@dev.fit', sub: '56.9K · micro' },
  { kind: 'text', text: '₹15K', label: 'reel rate', sub: 'rate card' },
  { kind: 'heart', label: 'likes', sub: 'avg 4.1K' },
  { kind: 'avatar', text: 'MS', label: '@meher.glow', sub: '188K · macro' },
  { kind: 'text', text: 'MEGA', label: 'tier', sub: '1M+', tone: 'accent' },
  { kind: 'text', text: 'CSV', label: 'import', sub: '1-click', tone: 'cyan' },
]

function flyTile(t) {
  const face =
    t.kind === 'avatar'
      ? h('span', { class: 'story-ring' }, h('span', null, t.text))
      : t.kind === 'ig'
        ? instagramIcon()
        : t.kind === 'play'
          ? icon(Play)
          : t.kind === 'heart'
            ? icon(Heart)
            : h('span', null, t.text)
  return h(
    'div',
    { class: 'fly' },
    h('div', { class: cx('fly-tile', t.kind === 'avatar' && 'is-avatar', t.tone && `is-${t.tone}`) }, face),
    h('p', { class: 'fly-label' }, h('b', null, t.label), h('span', null, t.sub)),
  )
}

function flyField(onCleanup) {
  const field = h('div', { class: 'fly-field', 'aria-hidden': 'true' })
  const NEAR = 0.45
  const FAR = 3.2
  const SPEED = 0.16 // depth units per second
  const rand = (a, b) => a + Math.random() * (b - a)
  // Keep tiles out of the middle so they never sit on top of the headline.
  const spawn = (p, z) => {
    do {
      p.x = rand(-1.3, 1.3)
      p.y = rand(-0.95, 0.95)
    } while (Math.abs(p.x) < 0.5 && Math.abs(p.y) < 0.42)
    p.z = z
  }
  const parts = Array.from({ length: 38 }, (_, i) => {
    const p = { el: flyTile(TILES[i % TILES.length]) }
    field.append(p.el)
    spawn(p, NEAR + ((i * 0.618) % 1) * (FAR - NEAR))
    return p
  })

  let w = 0
  let ht = 0
  let mx = 0
  let my = 0
  let tx = 0
  let ty = 0
  // The text block, relative to the field centre: tiles passing behind it fade out.
  const text = { x: 0, y: 0, rx: 1, ry: 1 }
  const measure = () => {
    w = field.clientWidth
    ht = field.clientHeight
    const box = field.parentElement?.querySelector('.fly-copy')
    if (!box) return
    const f = field.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    text.x = b.left + b.width / 2 - (f.left + w / 2)
    text.y = b.top + b.height / 2 - (f.top + ht / 2)
    text.rx = b.width / 2 + 40
    text.ry = b.height / 2 + 30
  }
  const draw = () => {
    mx += (tx - mx) * 0.06
    my += (ty - my) * 0.06
    for (const p of parts) {
      const f = 1 / p.z
      const x = p.x * f * w * 0.32 + mx * f * 16
      const y = p.y * f * ht * 0.34 + my * f * 16
      const fade = Math.max(0, Math.min(1, (FAR - p.z) / 0.6, (p.z - NEAR) / 0.35))
      const d = ((x - text.x) / text.rx) ** 2 + ((y - text.y) / text.ry) ** 2
      const clear = 0.1 + 0.9 * Math.max(0, Math.min(1, (d - 0.8) / 0.5))
      p.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${(f * 0.55).toFixed(3)})`
      p.el.style.opacity = (fade * clear * Math.min(1, 0.2 + f * 0.5)).toFixed(3)
      p.el.style.zIndex = String(Math.round(f * 100))
    }
  }

  requestAnimationFrame(() => {
    measure()
    draw()
  })
  if (prefersReducedMotion()) return field

  let raf = 0
  let last = 0
  let running = false
  const tick = (now) => {
    const dt = Math.min(0.05, (now - (last || now)) / 1000)
    last = now
    for (const p of parts) {
      p.z -= SPEED * dt
      if (p.z < NEAR) spawn(p, FAR)
    }
    draw()
    raf = requestAnimationFrame(tick)
  }
  const start = () => {
    if (running) return
    running = true
    last = 0
    raf = requestAnimationFrame(tick)
  }
  const stop = () => {
    running = false
    cancelAnimationFrame(raf)
  }
  const onMove = (e) => {
    tx = (e.clientX / window.innerWidth - 0.5) * 2
    ty = (e.clientY / window.innerHeight - 0.5) * 2
  }
  // Only animate while the hero is on screen.
  const io = new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : stop()))
  io.observe(field)
  window.addEventListener('resize', measure)
  window.addEventListener('pointermove', onMove, { passive: true })
  onCleanup(() => {
    stop()
    io.disconnect()
    window.removeEventListener('resize', measure)
    window.removeEventListener('pointermove', onMove)
  })
  return field
}

const STORIES = ['KM', 'RI', 'AK', 'DN', 'MS']

function hero(onCleanup) {
  return h(
    'section',
    { class: 'hero is-fly' },
    h('div', { class: 'hero-glow' }),
    flyField(onCleanup),
    h(
      'div',
      { class: 'fly-center' },
      h(
        'div',
        { class: 'fly-copy' },
      h('a', { class: 'fly-badge', href: '#product' }, 'Instagram metrics, refreshed daily', h('span', { class: 'fly-bars', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'))),
      h('h1', null, 'Build the influencer database', h('br'), h('span', { class: 'gradient-text' }, 'your agency actually owns.')),
      h(
        'p',
        { class: 'hero-lead' },
        "Every creator you've ever worked with, in one table: follower counts that update themselves, tiers that sort themselves, rate cards, contacts and campaign history.",
      ),
      h(
        'div',
        { class: 'hero-ctas' },
        button({ href: '/register', size: 'lg', iconRight: ArrowRight }, 'Start free for 14 days'),
        button({ href: '#product', size: 'lg', variant: 'secondary', icon: Play }, 'See it in action'),
      ),
      h(
        'div',
        { class: 'hero-creators' },
        h('div', { class: 'story-row', 'aria-hidden': 'true' }, STORIES.map((c) => h('span', { class: 'story-ring' }, h('span', null, c)))),
        h('p', null, h('b', null, 'Followers, engagement and reels'), h('br'), 'pulled straight from Instagram'),
      ),
      ),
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

/* ------------------------------------------------------------------ features (bento) */
/* Each feature carries a small decorative visual of the product behind it. */
const vizSync = () =>
  h(
    'div',
    { class: 'viz viz-sync', 'aria-hidden': 'true' },
    [
      ['kiara.style', '84.2K', '+1.2K'],
      ['rohan.travels', '412K', '+3.8K'],
      ['dev.fit', '56.9K', '+640'],
    ].map(([handle, count, delta]) =>
      h(
        'div',
        { class: 'viz-sync-row' },
        h('span', { class: 'mock-avatar' }),
        h('p', { class: 'grow truncate heading' }, `@${handle}`),
        h('p', { class: 'heading medium' }, count),
        h('p', { class: 'lime' }, delta),
        h('span', { class: 'mock-ok' }, icon(CircleCheck), 'Synced'),
      ),
    ),
  )

const vizTiers = () =>
  h(
    'div',
    { class: 'viz viz-tiers', 'aria-hidden': 'true' },
    [
      ['micro', '10K–100K', 38],
      ['macro', '100K–1M', 68],
      ['mega', '1M+', 100],
    ].map(([tier, range, w]) =>
      h('div', { class: 'viz-tier' }, tierBadge(tier), h('div', { class: 'viz-bar' }, h('span', { class: `viz-fill fill-${tier}`, style: { width: `${w}%` } })), h('p', null, range)),
    ),
  )

const vizRates = () =>
  h(
    'div',
    { class: 'viz viz-rates', 'aria-hidden': 'true' },
    [
      ['Reel', '₹15,000'],
      ['Story', '₹6,000'],
      ['Post', '₹10,000'],
    ].map(([k, v]) => h('div', { class: 'viz-rate' }, h('p', { class: 'muted' }, k), h('p', { class: 'heading medium' }, v))),
  )

const vizPipeline = () =>
  h(
    'div',
    { class: 'viz viz-pipe', 'aria-hidden': 'true' },
    h(
      'div',
      { class: 'viz-pipe-cols' },
      [
        ['Contacted', 12],
        ['Confirmed', 8],
        ['Paid', 5],
      ].map(([k, n]) => h('div', null, h('p', { class: 'muted' }, k), h('p', { class: 'heading' }, String(n)))),
    ),
    h('div', { class: 'viz-bar' }, h('span', { class: 'viz-fill', style: { width: '64%' } })),
    h('p', { class: 'muted' }, '₹3.2L of ₹5L budget committed'),
  )

const vizCsv = () =>
  h(
    'div',
    { class: 'viz viz-map', 'aria-hidden': 'true' },
    [
      ['Insta Handle', 'handle'],
      ['Followers', 'followers'],
      ['Reel Rate', 'price_reel'],
    ].map(([from, to]) => h('div', { class: 'viz-map-row' }, h('span', null, from), icon(ArrowRight, 'icon-xs lime'), h('span', { class: 'mono lime' }, to))),
  )

const vizTeam = () =>
  h(
    'div',
    { class: 'viz viz-team', 'aria-hidden': 'true' },
    h('div', { class: 'avatar-stack' }, ['A', 'R', 'M', 'D', 'K'].map((c) => h('span', null, c))),
    h('div', { class: 'pill-group' }, ['Owner', 'Admin', 'Member'].map((r) => h('span', { class: 'chip' }, r))),
  )

const FEATURES = [
  {
    icon: RefreshCw,
    title: 'Auto Instagram sync',
    body: 'Followers, following, posts, engagement and recent reels refresh every day through the Instagram Graph API. Hit "Sync latest" before a pitch and the numbers are current.',
    viz: vizSync,
    span: 'span-4',
  },
  {
    icon: Layers,
    title: 'Tier categories',
    body: 'Micro, Macro and Mega are calculated from follower count on every save and sync. Flag UGC creators separately, at any size.',
    viz: vizTiers,
    span: 'span-2',
  },
  {
    icon: IndianRupee,
    title: 'Price tracking',
    body: 'Keep reel, story and post rates next to the metrics, and stop digging through WhatsApp for last quarter’s quote.',
    viz: vizRates,
    span: 'span-2',
  },
  {
    icon: Megaphone,
    title: 'Campaign tagging',
    body: 'Shortlist creators into campaigns and move them from contacted to confirmed to paid. Fees roll up against the budget.',
    viz: vizPipeline,
    span: 'span-2',
  },
  {
    icon: FileSpreadsheet,
    title: 'CSV import & export',
    body: 'Bring your existing sheet: we suggest the column mapping and preview it before anything is saved.',
    viz: vizCsv,
    span: 'span-2',
  },
  {
    icon: Users,
    title: 'Team workspaces',
    body: 'One workspace per team or client, with owner, admin and member roles. Data never leaks across workspaces, and everyone works from the same source of truth.',
    viz: vizTeam,
    span: 'span-6 is-wide',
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
      { class: 'bento' },
      FEATURES.map((f, i) =>
        h(
          'article',
          { class: cx('bento-card reveal', f.span), style: { '--d': `${(i % 3) * 80}ms` } },
          h('div', { class: 'bento-copy' }, h('div', { class: 'icon-tile' }, icon(f.icon, 'icon-lg')), h('h3', null, f.title), h('p', null, f.body)),
          f.viz(),
        ),
      ),
    ),
  )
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

function footer() {
  const cols = [
    ['Product', ['Features', 'Pricing', 'Changelog', 'Roadmap']],
    ['Company', ['About', 'Careers', 'Contact']],
    ['Legal', ['Privacy', 'Terms', 'Data processing']],
  ]
  return h(
    'footer',
    { class: 'footer' },
    h(
      'div',
      { class: 'container footer-grid' },
      h('div', null, logo(), h('p', { class: 'mt-4 text-sm muted', style: { maxWidth: '320px' } }, 'The influencer database for marketing agencies. Made in India for teams everywhere.')),
      cols.map(([title, links]) =>
        h(
          'div',
          null,
          h('p', { class: 'text-sm semibold heading' }, title),
          h('ul', null, links.map((l) => h('li', null, h('a', { href: l === 'Features' ? '#features' : l === 'Pricing' ? '#pricing' : '#' }, l)))),
        ),
      ),
    ),
    h('div', { class: 'container' }, h('p', { class: 'footer-word', 'aria-hidden': 'true' }, 'CREATRIX')),
    h(
      'div',
      { class: 'footer-base' },
      h(
        'div',
        { class: 'container footer-base-inner' },
        h('p', null, `© ${new Date().getFullYear()} CREATRIX. Instagram is a trademark of Meta Platforms, Inc.`),
        h(
          'p',
          null,
          'Designed by ',
          h('a', { href: 'https://farsanaa.in', target: '_blank', rel: 'noopener noreferrer', class: 'footer-credit' }, 'Farsana'),
        ),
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
    h('main', null, hero(onCleanup), logoStrip(), productShowcase(onCleanup), features(), howItWorks(), pricing(), faq(), finalCta()),
    footer(),
  )
  root.replaceChildren(page)
  revealOnScroll(page, onCleanup)
}
