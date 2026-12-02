/** Display helpers. */

export function compactNumber(value) {
  if (value === null || value === undefined) return '—'
  if (value < 1000) return String(value)
  const units = [
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'K'],
  ]
  for (const [size, suffix] of units) {
    if (value >= size) {
      const n = value / size
      return `${n >= 100 ? Math.round(n) : n.toFixed(1).replace(/\.0$/, '')}${suffix}`
    }
  }
  return String(value)
}

export function fullNumber(value) {
  if (value === null || value === undefined) return '—'
  return new Intl.NumberFormat('en-IN').format(value)
}

export function percent(value) {
  if (value === null || value === undefined) return '—'
  return `${Number(value).toFixed(2)}%`
}

export function money(value, currency = 'INR') {
  if (value === null || value === undefined || value === '') return '—'
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value)
  } catch {
    return `${currency} ${fullNumber(value)}`
  }
}

export function compactMoney(value, currency = 'INR') {
  if (value === null || value === undefined) return '—'
  const symbol = currency === 'INR' ? '₹' : currency === 'USD' ? '$' : `${currency} `
  return `${symbol}${compactNumber(value)}`
}

export function timeAgo(iso) {
  if (!iso) return 'never'
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (seconds < 45) return 'just now'
  const steps = [
    [60, 'm', 60],
    [3600, 'h', 24],
    [86400, 'd', 30],
    [2592000, 'mo', 12],
  ]
  for (const [unit, label, max] of steps) {
    const n = Math.round(seconds / unit)
    if (n < max) return `${Math.max(1, n)}${label} ago`
  }
  return `${Math.round(seconds / 31536000)}y ago`
}

export function formatDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function initials(name = '', handle = '') {
  const source = name.trim() || handle
  const parts = source.split(/[\s._]+/).filter(Boolean)
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?'
}
