/**
 * fetch() client for the CREATRIX API.
 *  - Adds the JWT access token and the active workspace header to every call.
 *  - On a 401, refreshes the access token once and retries the request.
 *  - If refreshing fails, clears the session and fires "creatrix:logout".
 *
 * Errors carry `error.response = { status, data }` so errorMessage() and
 * fieldErrors() can read DRF responses.
 */

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000/api').replace(/\/$/, '')
// Free Render instances sleep; waking one can take a minute or more.
const TIMEOUT_MS = 90000

const TOKENS_KEY = 'creatrix.tokens'
const WORKSPACE_KEY = 'creatrix.workspace'

export const session = {
  getTokens: () => {
    try {
      return JSON.parse(localStorage.getItem(TOKENS_KEY) || 'null')
    } catch {
      return null
    }
  },
  setTokens: (tokens) => localStorage.setItem(TOKENS_KEY, JSON.stringify(tokens)),
  getWorkspaceId: () => localStorage.getItem(WORKSPACE_KEY),
  setWorkspaceId: (id) => localStorage.setItem(WORKSPACE_KEY, id),
  clear: () => {
    localStorage.removeItem(TOKENS_KEY)
    localStorage.removeItem(WORKSPACE_KEY)
  },
}

class ApiError extends Error {
  constructor(message, response) {
    super(message)
    this.response = response
  }
}

function buildUrl(path, params) {
  const url = new URL(API_URL + path)
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v)
  }
  return url.toString()
}

async function send(method, path, { params, body, responseType = 'json' } = {}) {
  const headers = {}
  const tokens = session.getTokens()
  if (tokens?.access) headers.Authorization = `Bearer ${tokens.access}`
  const workspaceId = session.getWorkspaceId()
  if (workspaceId) headers['X-Workspace-ID'] = workspaceId

  let payload
  if (body instanceof FormData) payload = body
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  let res
  try {
    res = await fetch(buildUrl(path, params), { method, headers, body: payload, signal: controller.signal })
  } catch (err) {
    throw new ApiError(err.name === 'AbortError' ? 'The server took too long to respond. Please try again.' : 'Network Error')
  } finally {
    clearTimeout(timer)
  }

  if (res.ok && responseType === 'blob') {
    return { data: await res.blob(), headers: res.headers, status: res.status }
  }
  const text = await res.text()
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }
  if (!res.ok) throw new ApiError(`Request failed with status ${res.status}`, { status: res.status, data })
  return { data, headers: res.headers, status: res.status }
}

let refreshPromise = null

async function refreshAccessToken() {
  const tokens = session.getTokens()
  if (!tokens?.refresh) throw new Error('No refresh token')
  const res = await fetch(`${API_URL}/auth/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh: tokens.refresh }),
  })
  if (!res.ok) throw new Error('Refresh failed')
  const data = await res.json()
  session.setTokens({ access: data.access, refresh: data.refresh || tokens.refresh })
  return data.access
}

async function request(method, path, options) {
  try {
    return await send(method, path, options)
  } catch (error) {
    const isAuthCall = path.includes('/auth/login') || path.includes('/auth/refresh')
    if (error.response?.status !== 401 || isAuthCall || !session.getTokens()) throw error
    try {
      // Share one refresh between parallel failing requests.
      refreshPromise = refreshPromise || refreshAccessToken()
      await refreshPromise
    } catch {
      session.clear()
      window.dispatchEvent(new Event('creatrix:logout'))
      throw error
    } finally {
      refreshPromise = null
    }
    return send(method, path, options)
  }
}

const api = {
  get: (path, params, options) => request('GET', path, { params, ...options }),
  post: (path, body) => request('POST', path, { body }),
  patch: (path, body) => request('PATCH', path, { body }),
  delete: (path) => request('DELETE', path),
}
export default api

/** Turn an API error into a readable message. */
export function errorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error?.response) {
    return error?.message === 'Network Error' ? 'Cannot reach the server. Is the backend running?' : error?.message || fallback
  }
  if (error.response.status === 429) return 'Too many attempts. Please wait a minute and try again.'
  if (error.response.status >= 500 && !error.response.data?.detail) return 'Server error. Check that the backend and its database are running.'
  return error.response.data?.detail || fallback
}

/** Field errors from a DRF validation response, flattened to strings. */
export function fieldErrors(error) {
  const errors = error?.response?.data?.errors
  if (!errors || typeof errors !== 'object') return {}
  return Object.fromEntries(
    Object.entries(errors).map(([key, value]) => {
      if (Array.isArray(value)) return [key, String(value[0])]
      if (value && typeof value === 'object') return [key, String(Object.values(value).flat()[0])]
      return [key, String(value)]
    }),
  )
}

/** Save a Blob as a file. */
export function saveBlob(blob, name) {
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

/** Download a file response (CSV export) with auth headers. */
export async function downloadFile(path, params, fallbackName = 'export.csv') {
  const response = await api.get(path, params, { responseType: 'blob' })
  const disposition = response.headers.get('content-disposition') || ''
  const name = disposition.match(/filename="?([^"]+)"?/)?.[1] || fallbackName
  saveBlob(response.data, name)
}
