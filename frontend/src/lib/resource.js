/**
 * GET a URL and keep { data, loading, error } for it.
 *
 *   const list = resource({ url: '/influencers/', params: () => filters, onChange: paint })
 *   list.load()               // shows loading state
 *   list.load({ silent: true }) // refetch in the background
 *
 * Responses from older requests are ignored, so fast filter changes are safe.
 */
import api, { errorMessage } from './api.js'

export function resource({ url, params = () => ({}), onChange }) {
  const r = { data: null, loading: false, error: '' }
  let requestId = 0
  r.load = async ({ silent = false } = {}) => {
    const id = ++requestId
    r.error = ''
    if (!silent) {
      r.loading = true
      onChange?.(r)
    }
    try {
      const res = await api.get(typeof url === 'function' ? url() : url, params())
      if (id === requestId) r.data = res.data
    } catch (err) {
      if (id === requestId) r.error = errorMessage(err)
    } finally {
      if (id === requestId) {
        r.loading = false
        onChange?.(r)
      }
    }
  }
  return r
}
