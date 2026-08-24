const CATEGORIES = ['IEM events', 'Imperial events', 'London ecosystem', 'Programmes and deadlines']
export const TYPE_TAGS = [
  'hackathon', 'networking', 'pub night or social', 'pitch event',
  'panel event', 'demo day', 'fireside chat', 'workshop', 'other'
]

// Map older or alternative tag names onto the current set so seed data,
// CSV imports, and the scraper keep sensible tags instead of being dropped.
const TAG_ALIASES = {
  'founder networking': 'networking',
  'vc or investor panel': 'panel event',
  'investor panel': 'panel event',
  'vc panel': 'panel event',
  'accelerator or demo day': 'demo day',
  'accelerator': 'demo day',
  'demo day': 'demo day',
  'industry-specific: climate tech': 'other',
  'industry-specific: fintech': 'other',
  'industry-specific: healthtech': 'other',
  'industry-specific: other': 'other'
}
const normalizeTag = t => {
  const s = String(t || '').trim()
  const mapped = TAG_ALIASES[s.toLowerCase()] || s
  return TYPE_TAGS.includes(mapped) ? mapped : null
}

export const isUrl = u => { try { const x = new URL(u); return x.protocol === 'http:' || x.protocol === 'https:' } catch { return false } }
export const isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !isNaN(Date.parse(d))

// Validate one listing-shaped object; returns { ok, errors: [], listing }
export function validateListing(raw) {
  const errors = []
  const l = { ...raw }
  if (!l.title || !String(l.title).trim()) errors.push('title is required')
  if (!CATEGORIES.includes(l.category)) errors.push(`category must be one of: ${CATEGORIES.join(' | ')}`)
  if (!l.registration_link || !isUrl(l.registration_link)) errors.push('registration_link is required and must be a valid http(s) URL')
  const hasEventDate = isDate(l.date_start)
  const hasDeadline = isDate(l.deadline_date)
  // Infer kind: the Programmes and deadlines category is always a deadline; otherwise use whichever date is present.
  if (!l.kind) {
    if (l.category === 'Programmes and deadlines') l.kind = 'deadline'
    else if (hasEventDate) l.kind = 'event'
    else if (hasDeadline) l.kind = 'deadline'
    else l.kind = 'event'
  }
  if (l.kind === 'event') {
    if (!hasEventDate) errors.push('events need a valid date_start (YYYY-MM-DD)')
    l.rolling = 0
  } else {
    // Deadlines may be rolling or always open. A fixed deadline_date is optional;
    // anything without a valid date is treated as a rolling deadline that never expires.
    if (hasDeadline) { l.rolling = 0 }
    else { l.deadline_date = null; l.rolling = 1 }
  }
  const rawTags = Array.isArray(l.type_tags)
    ? l.type_tags
    : (typeof l.type_tags === 'string' ? l.type_tags.split(/[;|]/) : [])
  l.type_tags = [...new Set(rawTags.map(normalizeTag).filter(Boolean))]
  if (l.type_tags.length === 0) l.type_tags = ['other']
  return { ok: errors.length === 0, errors, listing: l }
}

// The audience/relevance filter for anything ingested automatically
export function relevanceCheck(text, includeKw, excludeKw) {
  const t = (text || '').toLowerCase()
  if (excludeKw.some(k => t.includes(k))) return { relevant: false, reason: 'matched exclude keyword' }
  if (!includeKw.some(k => t.includes(k))) return { relevant: false, reason: 'no founder/startup keyword matched' }
  return { relevant: true }
}

// Small CSV parser with quoted-field support
export function parseCSV(text) {
  const rows = []
  let row = [], cur = '', inQ = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQ) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++ }
      else if (ch === '"') inQ = false
      else cur += ch
    } else if (ch === '"') inQ = true
    else if (ch === ',') { row.push(cur); cur = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cur); cur = ''
      if (row.some(c => c.trim() !== '')) rows.push(row)
      row = []
    } else cur += ch
  }
  row.push(cur)
  if (row.some(c => c.trim() !== '')) rows.push(row)
  return rows
}

// Exact CSV columns required by the weekly curation workflow
export const CSV_COLUMNS = ['title', 'category', 'type_tags', 'description', 'organiser', 'date_start', 'time_start', 'time_end', 'location', 'online_or_hybrid', 'cost', 'deadline_date', 'programme_dates', 'remote_allowed', 'eligibility', 'registration_link', 'source']

export function csvRowToListing(header, row) {
  const get = k => { const i = header.indexOf(k); return i >= 0 ? (row[i] || '').trim() : '' }
  const location = get('location')
  const [venue, area] = location.includes('|') ? location.split('|').map(s => s.trim()) : [location, '']
  return {
    title: get('title'), category: get('category'), type_tags: get('type_tags'),
    description: get('description'), organiser: get('organiser'),
    date_start: get('date_start') || null, time_start: get('time_start') || null, time_end: get('time_end') || null,
    venue, area,
    online_or_hybrid: get('online_or_hybrid') || 'In person',
    cost: get('cost') || 'Free',
    deadline_date: get('deadline_date') || null,
    programme_dates: get('programme_dates'),
    remote_allowed: /^(yes|true|1)$/i.test(get('remote_allowed')) ? 1 : (get('remote_allowed') ? 0 : null),
    eligibility: get('eligibility'),
    registration_link: get('registration_link'),
    source: ['auto-scraped', 'manual', 'community-submitted'].includes(get('source')) ? get('source') : 'manual'
  }
}
