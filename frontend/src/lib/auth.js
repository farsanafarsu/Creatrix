/**
 * Session state: the logged-in user, their workspaces and the active one.
 * Tokens + active workspace id are persisted in localStorage (see api.js).
 * Call auth.subscribe(fn) to react to changes.
 */
import api, { session } from './api.js'

const listeners = new Set()

export const auth = {
  user: null,
  workspace: null,
  ready: false,

  subscribe(fn) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },

  /** Restore the session on first load. Resolves once we know who is logged in. */
  async init() {
    if (session.getTokens()) {
      try {
        const { data } = await api.get('/auth/me/')
        applyUser(data, { silent: true })
      } catch {
        session.clear()
      }
    }
    this.ready = true
    window.addEventListener('creatrix:logout', () => {
      this.user = null
      this.workspace = null
      emit('logout')
    })
  },

  async login(email, password) {
    const { data } = await api.post('/auth/login/', { email, password })
    session.setTokens(data.tokens)
    applyUser(data.user)
    return data.user
  },

  async register(payload) {
    const { data } = await api.post('/auth/register/', payload)
    session.setTokens(data.tokens)
    applyUser(data.user)
    return data.user
  },

  logout() {
    session.clear()
    this.user = null
    this.workspace = null
    emit('logout')
  },

  switchWorkspace(ws) {
    session.setWorkspaceId(ws.id)
    this.workspace = ws
    emit('workspace')
  },

  async createWorkspace(name) {
    const { data } = await api.post('/auth/workspaces/', { name })
    this.user = { ...this.user, workspaces: [...(this.user?.workspaces || []), data] }
    this.switchWorkspace(data)
    return data
  },

  /** Re-read the user (after renaming yourself or the workspace). */
  async refreshUser() {
    const { data } = await api.get('/auth/me/')
    applyUser(data, { event: 'user' })
    return data
  },
}

function emit(reason) {
  listeners.forEach((fn) => fn(reason))
}

function applyUser(user, { silent = false, event = 'login' } = {}) {
  auth.user = user
  const saved = session.getWorkspaceId()
  const list = user?.workspaces || []
  const ws = list.find((w) => w.id === saved) || list[0] || null
  auth.workspace = ws
  if (ws) session.setWorkspaceId(ws.id)
  if (!silent) emit(event)
}
