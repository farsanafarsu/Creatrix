export const CATEGORIES = [
  { value: 'fashion', label: 'Fashion' },
  { value: 'fitness', label: 'Fitness' },
  { value: 'tech', label: 'Tech' },
  { value: 'food', label: 'Food' },
  { value: 'travel', label: 'Travel' },
  { value: 'beauty', label: 'Beauty' },
  { value: 'vlogger', label: 'Vlogger' },
  { value: 'celebrity', label: 'Celebrity' },
  { value: 'artist', label: 'Artist' },
  { value: 'lifestyle', label: 'Lifestyle' },
  { value: 'creator', label: 'Creator' },
  { value: 'model', label: 'Model' },
  { value: 'actor', label: 'Actor' },
  { value: 'dancer', label: 'Dancer' },
  { value: 'anchor', label: 'Anchor' },
  { value: 'singer', label: 'Singer' },
]

/**
 * One-click niche buttons above the influencer table. `param` is the filter they
 * set: UGC is a flag on the creator, the rest are categories.
 */
export const NICHES = [
  { param: 'ugc', value: '1', label: 'UGC' },
  { param: 'category', value: 'travel', label: 'Travel' },
  { param: 'category', value: 'actor', label: 'Actors' },
  { param: 'category', value: 'lifestyle', label: 'Lifestyle' },
  { param: 'category', value: 'vlogger', label: 'Vloggers' },
]

export const GENDERS = [
  { value: 'Female', label: 'Female' },
  { value: 'Male', label: 'Male' },
  { value: 'Other', label: 'Other' },
]

export const categoryLabel = (value) => CATEGORIES.find((c) => c.value === value)?.label || value

/** Fallback tiers; the real list (incl. Nano when enabled) comes from /influencers/meta/. */
export const DEFAULT_TIERS = [
  { value: 'nano', label: 'Nano', min: 0, max: 10000 },
  { value: 'micro', label: 'Micro', min: 10000, max: 100000 },
  { value: 'macro', label: 'Macro', min: 100000, max: 1000000 },
  { value: 'mega', label: 'Mega', min: 1000000, max: null },
]

export const STATUS_FILTERS = [
  { value: 'synced', label: 'Synced' },
  { value: 'attention', label: 'Needs attention' },
  { value: 'failed', label: 'Sync failed' },
  { value: 'never', label: 'Never synced' },
  { value: 'has_prices', label: 'Has prices' },
  { value: 'has_contact', label: 'Has contact' },
]

export const SORTS = [
  { value: 'followers', label: 'Most followers' },
  { value: 'engagement', label: 'Highest engagement' },
  { value: 'synced', label: 'Recently synced' },
  { value: 'newest', label: 'Recently added' },
  { value: 'name', label: 'Name A–Z' },
]

export const PLATFORMS = [
  { value: 'instagram', label: 'Instagram' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'tiktok', label: 'TikTok' },
]

export const CAMPAIGN_STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'completed', label: 'Completed' },
]

export const PIPELINE = [
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'posted', label: 'Posted' },
  { value: 'paid', label: 'Paid' },
]

export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED']
