/**
 * Dashboard shell: collapsible sidebar (off-canvas on mobile), topbar with
 * global search, workspace switcher and account menu.
 *
 * createShell() builds it once; shell.outlet is where pages render and
 * shell.setPath(pathname) updates the active links.
 */
import {
  ChartNoAxesColumn,
  Check,
  ChevronsUpDown,
  LifeBuoy,
  LogOut,
  Megaphone,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Users,
  X,
} from 'lucide'
import { errorMessage } from '../lib/api.js'
import { auth } from '../lib/auth.js'
import { cx, h, icon } from '../lib/dom.js'
import { initials } from '../lib/format.js'
import { navigate, query } from '../lib/router.js'
import { button, field, input, inputOf, logo, setLoading } from '../ui/core.js'
import { menuItem, openModal, popover, toast } from '../ui/overlays.js'

const NAV = [
  { to: '/app/influencers', label: 'Influencers', icon: Users },
  { to: '/app/campaigns', label: 'Campaigns', icon: Megaphone },
  { to: '/app/reports', label: 'Reports', icon: ChartNoAxesColumn },
  { to: '/app/sync-history', label: 'Sync history', icon: RefreshCw },
]
const ACCOUNT_NAV = [{ to: '/app/settings', label: 'Settings', icon: Settings }]
const COLLAPSE_KEY = 'creatrix.sidebar.collapsed'

export function createShell() {
  let collapsed = localStorage.getItem(COLLAPSE_KEY) === '1'
  let path = window.location.pathname
  const desktop = h('aside', { class: 'sidebar' })
  let mobileMenu = null

  /* ---------------- sidebar ---------------- */
  function sidebarContent(isMobile) {
    const narrow = collapsed && !isMobile
    const link = ({ to, label, icon: ic }) =>
      h(
        'a',
        {
          href: to,
          class: cx('side-link', path.startsWith(to) && 'is-active'),
          title: narrow ? label : null,
          onClick: isMobile ? closeMobile : null,
        },
        icon(ic),
        narrow ? null : label,
      )
    return h(
      'div',
      { class: cx('side-inner', narrow && 'is-narrow') },
      h(
        'div',
        { class: 'side-head' },
        logo({ to: '/app/influencers', compact: narrow }),
        isMobile ? h('button', { class: 'subtle hover-heading', 'aria-label': 'Close menu', onClick: closeMobile }, icon(X, 'icon-lg')) : null,
      ),
      h(
        'nav',
        { class: 'side-nav' },
        narrow ? null : h('p', { class: 'overline side-label' }, 'Workspace'),
        NAV.map(link),
        narrow ? h('div', { class: 'side-sep' }) : h('p', { class: 'overline side-label mt' }, 'Manage'),
        ACCOUNT_NAV.map(link),
      ),
      h(
        'div',
        { class: 'side-foot' },
        h('a', { href: 'mailto:support@creatrix.app', class: 'side-link' }, icon(LifeBuoy), narrow ? null : 'Help & support'),
        isMobile
          ? null
          : h(
              'button',
              { class: 'side-link', 'aria-label': collapsed ? 'Expand sidebar' : 'Collapse sidebar', onClick: toggleCollapsed },
              icon(collapsed ? PanelLeftOpen : PanelLeftClose),
              narrow ? null : 'Collapse',
            ),
      ),
    )
  }

  function paintSidebar() {
    desktop.classList.toggle('is-collapsed', collapsed)
    desktop.replaceChildren(sidebarContent(false))
    if (mobileMenu) mobileMenu.querySelector('aside').replaceChildren(sidebarContent(true))
  }

  function toggleCollapsed() {
    collapsed = !collapsed
    localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0')
    paintSidebar()
  }

  function openMobile() {
    if (mobileMenu) return
    mobileMenu = h('div', { class: 'mobile-menu' }, h('div', { class: 'backdrop', onClick: closeMobile }), h('aside', null, sidebarContent(true)))
    document.body.append(mobileMenu)
  }
  function closeMobile() {
    mobileMenu?.remove()
    mobileMenu = null
  }

  /* ---------------- topbar: global search ---------------- */
  // Searches influencers: sends the query to /app/influencers?search=…
  const searchInput = input({ icon: Search, placeholder: 'Search creators by handle, name, city or tag…', 'aria-label': 'Global search' })
  const searchForm = h('form', { role: 'search' }, searchInput)
  searchForm.addEventListener('submit', (e) => {
    e.preventDefault()
    const q = inputOf(searchInput).value.trim()
    navigate(q ? `/app/influencers?search=${encodeURIComponent(q)}` : '/app/influencers')
  })

  /* ---------------- topbar: workspace switcher ---------------- */
  const wsLabel = h('span', { class: 'ws-name truncate' })
  const wsInitials = h('span', { class: 'ws-initials' })
  const wsButton = h('button', { class: 'ws-btn' }, wsInitials, wsLabel, icon(ChevronsUpDown, 'icon-sm subtle'))
  const wsMenu = popover(wsButton, (close) => [
    h('p', { class: 'overline menu-title' }, 'Workspaces'),
    (auth.user?.workspaces || []).map((ws) => {
      const current = ws.id === auth.workspace?.id
      return menuItem(
        {
          icon: current ? Check : null,
          active: current,
          onClick: () => {
            close()
            if (!current) auth.switchWorkspace(ws)
          },
        },
        h('span', { style: current ? null : { paddingLeft: '26px' } }, ws.name),
        h('span', { class: 'text-2xs subtle capitalize', style: { marginLeft: '8px' } }, ws.role),
      )
    }),
    h('div', { class: 'menu-sep' }),
    menuItem(
      {
        icon: Plus,
        onClick: () => {
          close()
          createWorkspaceModal()
        },
      },
      'New workspace',
    ),
  ])

  /* ---------------- topbar: account menu ---------------- */
  const userButton = h('button', { class: 'user-btn', 'aria-label': 'Account menu' })
  const userMenu = popover(userButton, () => [
    h(
      'div',
      { style: { padding: '8px 10px' } },
      h('p', { class: 'truncate text-sm medium heading' }, auth.user?.full_name || 'Your account'),
      h('p', { class: 'truncate text-xs muted' }, auth.user?.email || ''),
    ),
    h('div', { class: 'menu-sep' }),
    menuItem(
      {
        icon: LogOut,
        danger: true,
        onClick: () => {
          auth.logout()
          navigate('/login')
        },
      },
      'Log out',
    ),
  ])

  function paintTopbar() {
    wsLabel.textContent = auth.workspace?.name || ''
    wsInitials.textContent = initials(auth.workspace?.name || '')
    userButton.textContent = initials(auth.user?.full_name || '', auth.user?.email || '')
  }

  const topbar = h(
    'header',
    { class: 'topbar' },
    h('button', { class: 'icon-btn menu-btn', 'aria-label': 'Open menu', onClick: openMobile }, icon(Menu, 'icon-lg')),
    searchForm,
    h('div', { class: 'row gap-2 ml-auto' }, wsMenu, userMenu),
  )

  /* ---------------- layout ---------------- */
  const tabs = h('nav', { class: 'segmented section-tabs', 'aria-label': 'Sections' })
  const outlet = h('div')
  const el = h('div', { class: 'shell' }, desktop, h('div', { class: 'shell-main' }, topbar, h('main', { class: 'shell-content' }, tabs, outlet)))

  function setPath(pathname) {
    path = pathname
    closeMobile()
    paintSidebar()
    const showTabs = path.startsWith('/app/influencers') || path.startsWith('/app/campaigns')
    tabs.classList.toggle('hidden', !showTabs)
    tabs.replaceChildren(
      ...[
        ['/app/influencers', 'Influencers'],
        ['/app/campaigns', 'Campaigns'],
      ].map(([to, label]) => h('a', { href: to, class: cx('seg-btn', path.startsWith(to) && 'is-active') }, label)),
    )
    // Keep the global search box in sync with the table's own search.
    if (path.startsWith('/app/influencers')) inputOf(searchInput).value = query().get('search') || ''
  }

  paintTopbar()
  setPath(path)

  return {
    el,
    outlet,
    setPath,
    refresh: paintTopbar,
    destroy: closeMobile,
  }
}

function createWorkspaceModal() {
  const name = field({ label: 'Workspace name' }, input({ placeholder: 'e.g. Client: Lumiere Skin', autofocus: true }))
  const nameInput = name._control
  const cancel = button({ variant: 'secondary' }, 'Cancel')
  const create = button({ type: 'submit', disabled: true }, 'Create')
  const form = h('form', { class: 'stack-md' }, name, h('div', { class: 'form-actions' }, cancel, create))
  const m = openModal({
    title: 'Create a workspace',
    description: 'Workspaces keep creators, campaigns and syncs fully separate, e.g. one per client or team.',
    size: 'sm',
    content: form,
  })
  cancel.addEventListener('click', m.close)
  nameInput.addEventListener('input', () => (create.disabled = nameInput.value.trim().length < 2))
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (nameInput.value.trim().length < 2) return
    setLoading(create, true)
    try {
      await auth.createWorkspace(nameInput.value)
      toast.success(`Workspace "${nameInput.value}" created`)
      m.close()
    } catch (err) {
      toast.error(errorMessage(err))
      setLoading(create, false)
    }
  })
}
