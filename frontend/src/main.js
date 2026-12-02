/**
 * CREATRIX frontend entry: plain HTML/CSS/JS + three.js.
 * Sets up routes, auth guards and the dashboard shell.
 */
import './styles/tokens.css'
import './styles/base.css'
import './styles/ui.css'
import './styles/landing.css'
import './styles/app.css'

import { auth } from './lib/auth.js'
import { h } from './lib/dom.js'
import { navigate, refresh, route, start } from './lib/router.js'
import { logoMark } from './ui/core.js'
import { closeAllOverlays } from './ui/overlays.js'

import { LoginPage, NotFoundPage, RegisterPage } from './pages/auth.js'
import CampaignsPage from './pages/campaigns.js'
import HomePage from './pages/home.js'
import InfluencersPage from './pages/influencers.js'
import ReportsPage from './pages/reports.js'
import SettingsPage from './pages/settings.js'
import { createShell } from './pages/shell.js'
import SyncHistoryPage from './pages/sync-history.js'

const root = document.getElementById('app')

route('/', HomePage)
route('/login', LoginPage, { guest: true })
route('/register', RegisterPage, { guest: true })
route('/app', null, { auth: true, redirect: '/app/influencers' })
route('/app/influencers', InfluencersPage, { auth: true, layout: 'app' })
route('/app/campaigns', CampaignsPage, { auth: true, layout: 'app' })
route('/app/campaigns/:campaignId', CampaignsPage, { auth: true, layout: 'app' })
route('/app/reports', ReportsPage, { auth: true, layout: 'app' })
route('/app/sync-history', SyncHistoryPage, { auth: true, layout: 'app' })
route('/app/settings', SettingsPage, { auth: true, layout: 'app' })

let shell = null

function dropShell() {
  shell?.destroy()
  shell = null
}

function renderRoute(matched, ctx) {
  closeAllOverlays()
  const { pathname, search } = window.location

  if (!matched) {
    dropShell()
    return NotFoundPage(root, ctx)
  }
  const { options, page } = matched

  // Guards
  if (options.auth && !auth.user) return { redirect: '/login', state: { from: pathname + search } }
  if (options.guest && auth.user) return { redirect: '/app/influencers' }
  if (options.redirect) return { redirect: options.redirect }

  if (options.layout === 'app') {
    if (!shell) {
      shell = createShell()
      root.replaceChildren(shell.el)
    }
    shell.setPath(pathname)
    shell.outlet.replaceChildren()
    return page(shell.outlet, ctx)
  }

  dropShell()
  return page(root, ctx)
}

auth.subscribe((reason) => {
  if (reason === 'logout') {
    dropShell()
    if (window.location.pathname.startsWith('/app')) navigate('/login', { replace: true })
  } else if (reason === 'workspace') {
    // Remount the page so all data refetches for the new workspace.
    shell?.refresh()
    refresh()
  } else if (reason === 'user') {
    shell?.refresh()
  }
})

// Full-screen loader while the session is restored.
root.replaceChildren(h('div', { class: 'loader-screen' }, h('div', { class: 'pulse' }, logoMark(40))))
auth.init().then(() => start(renderRoute))
