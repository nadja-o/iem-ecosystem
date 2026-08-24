async function req(path, opts = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data
}
export const api = {
  listings: () => req('/listings'),
  meta: () => req('/meta'),
  submit: body => req('/submissions', { method: 'POST', body }),
  login: body => req('/admin/login', { method: 'POST', body }),
  logout: () => req('/admin/logout', { method: 'POST' }),
  me: () => req('/admin/me'),
  adminListings: () => req('/admin/listings'),
  addListing: body => req('/admin/listings', { method: 'POST', body }),
  patchListing: (id, body) => req(`/admin/listings/${id}`, { method: 'PATCH', body }),
  deleteListing: id => req(`/admin/listings/${id}`, { method: 'DELETE' }),
  importPreview: csv => req('/admin/import/preview', { method: 'POST', body: { csv } }),
  importCommit: (rows, as_pending) => req('/admin/import/commit', { method: 'POST', body: { rows, as_pending } }),
  sources: () => req('/admin/sources'),
  addSource: body => req('/admin/sources', { method: 'POST', body }),
  patchSource: (id, body) => req(`/admin/sources/${id}`, { method: 'PATCH', body }),
  deleteSource: id => req(`/admin/sources/${id}`, { method: 'DELETE' }),
  scrape: body => req('/admin/scrape/run', { method: 'POST', body }),
  health: () => req('/admin/health'),
  log: () => req('/admin/log')
}

export const CATEGORIES = ['IEM events', 'Imperial events', 'London ecosystem', 'Programmes and deadlines']
export const TYPE_TAGS = [
  'hackathon', 'founder networking', 'pub night or social', 'pitch event',
  'VC or investor panel', 'accelerator or Demo Day', 'fireside chat', 'workshop',
  'industry-specific: climate tech', 'industry-specific: fintech', 'industry-specific: healthtech',
  'industry-specific: other', 'other'
]

export const fmtDate = iso => iso ? new Date(iso + (iso.length === 10 ? 'T12:00' : '')).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : ''
export const fmtDateFull = iso => iso ? new Date(iso + (iso.length === 10 ? 'T12:00' : '')).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : ''
export const daysUntil = iso => Math.ceil((new Date(iso + 'T23:59') - new Date()) / 86400000)
