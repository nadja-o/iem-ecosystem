import React, { useEffect, useState } from 'react'
import { api, CATEGORIES, TYPE_TAGS, fmtDateFull } from '../api.js'

/* ---------- shared listing form (queue edit + manual add) ---------- */
function ListingForm({ initial, onSave, saveLabel = 'Save' }) {
  const [f, setF] = useState({
    kind: 'event', title: '', organiser: '', category: 'London ecosystem', type_tags: [], description: '',
    date_start: '', time_start: '', time_end: '', venue: '', area: '', online_or_hybrid: 'In person',
    cost: 'Free', registration_link: '', deadline_date: '', programme_dates: '', remote_allowed: null, eligibility: '',
    ...initial,
    date_start: initial?.date_start || '', deadline_date: initial?.deadline_date || ''
  })
  const [err, setErr] = useState(null)
  const set = (k, v) => setF({ ...f, [k]: v })
  const toggleTag = t => set('type_tags', f.type_tags.includes(t) ? f.type_tags.filter(x => x !== t) : [...f.type_tags, t])
  return (
    <form onSubmit={async e => { e.preventDefault(); setErr(null); try { await onSave({ ...f, date_start: f.date_start || null, deadline_date: f.deadline_date || null }) } catch (e) { setErr(e.message) } }}>
      <div className="grid2">
        <label className="f">Kind
          <select value={f.kind} onChange={e => set('kind', e.target.value)}><option value="event">Event</option><option value="deadline">Deadline / opportunity</option></select>
        </label>
        <label className="f">Category
          <select value={f.category} onChange={e => set('category', e.target.value)}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select>
        </label>
      </div>
      <label className="f">Title *<input required value={f.title} onChange={e => set('title', e.target.value)} /></label>
      <label className="f">Organiser<input value={f.organiser} onChange={e => set('organiser', e.target.value)} /></label>
      <div className="chip-row" style={{ marginBottom: 12 }}>
        {TYPE_TAGS.map(t => <button type="button" key={t} className={`chip ${f.type_tags.includes(t) ? 'on' : ''}`} onClick={() => toggleTag(t)}>{t}</button>)}
      </div>
      <label className="f">Description<textarea rows="2" value={f.description} onChange={e => set('description', e.target.value)} /></label>
      {f.kind === 'event' ? (
        <div className="grid2">
          <label className="f">Date *<input type="date" value={f.date_start} onChange={e => set('date_start', e.target.value)} /></label>
          <label className="f">Start to end time
            <span style={{ display: 'flex', gap: 6 }}>
              <input type="time" value={f.time_start || ''} onChange={e => set('time_start', e.target.value)} />
              <input type="time" value={f.time_end || ''} onChange={e => set('time_end', e.target.value)} />
            </span>
          </label>
          <label className="f">Venue<input value={f.venue} onChange={e => set('venue', e.target.value)} /></label>
          <label className="f">Area<input value={f.area} onChange={e => set('area', e.target.value)} /></label>
          <label className="f">Format
            <select value={f.online_or_hybrid} onChange={e => set('online_or_hybrid', e.target.value)}><option>In person</option><option>Hybrid</option><option>Online</option></select>
          </label>
          <label className="f">Cost<input value={f.cost} onChange={e => set('cost', e.target.value)} /></label>
        </div>
      ) : (
        <div className="grid2">
          <label className="f">Application deadline *<input type="date" value={f.deadline_date} onChange={e => set('deadline_date', e.target.value)} /></label>
          <label className="f">Programme dates<input value={f.programme_dates || ''} onChange={e => set('programme_dates', e.target.value)} /></label>
          <label className="f">Remote allowed
            <select value={f.remote_allowed == null ? '' : f.remote_allowed ? 'yes' : 'no'} onChange={e => set('remote_allowed', e.target.value === '' ? null : e.target.value === 'yes')}>
              <option value="">Unknown</option><option value="yes">Yes</option><option value="no">No</option>
            </select>
          </label>
          <label className="f">Eligibility note<input value={f.eligibility || ''} onChange={e => set('eligibility', e.target.value)} /></label>
        </div>
      )}
      <label className="f">Registration / application link *<input required type="url" value={f.registration_link} onChange={e => set('registration_link', e.target.value)} /></label>
      {err && <div className="error" style={{ marginBottom: 10 }}>{err}</div>}
      <button className="btn" type="submit">{saveLabel}</button>
    </form>
  )
}

const StatusBadge = ({ s }) => (
  <span className={`badge ${s === 'pending review' ? 'pending' : s === 'expired' ? 'expired' : s === 'hidden' ? 'hidden-b' : ''}`}>{s}</span>
)

/* ---------- review queue ---------- */
function Queue({ reload, listings }) {
  const [editing, setEditing] = useState(null)
  const pending = listings.filter(l => l.status === 'pending review')
  if (!pending.length) return <div className="empty">Review queue is empty 🎉</div>
  return (
    <>
      <p className="muted">Community submissions and low-confidence auto-scraped items land here. Approve publishes immediately; fix missing fields first if approval fails validation.</p>
      {pending.map(l => (
        <div className="panel" key={l.id}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <h3>{l.title}</h3>
            <div style={{ display: 'flex', gap: 6 }}>
              <span className="badge grey">{l.source}</span>
              {l.confidence != null && <span className="badge">{Math.round(l.confidence * 100)}% confidence</span>}
            </div>
          </div>
          <p className="muted" style={{ margin: '4px 0' }}>
            {l.kind} · {l.category} · {l.kind === 'event' ? (l.date_start ? fmtDateFull(l.date_start) : '⚠ no date') : (l.deadline_date ? `apply by ${fmtDateFull(l.deadline_date)}` : '⚠ no deadline date')} ·{' '}
            {l.registration_link ? <a href={l.registration_link} target="_blank" rel="noreferrer">registration link ↗</a> : '⚠ missing link'}
            {l.submitter_email ? ` · submitted by ${l.submitter_email}` : ''}
          </p>
          <p className="desc" style={{ fontSize: '.85rem' }}>{l.description}</p>
          {editing === l.id
            ? <ListingForm initial={l} saveLabel="Save changes" onSave={async f => { await api.patchListing(l.id, f); setEditing(null); reload() }} />
            : (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn small" onClick={async () => { try { await api.patchListing(l.id, { status: 'published' }); reload() } catch (e) { alert(e.message) } }}>✓ Approve & publish</button>
                <button className="btn ghost small" onClick={() => setEditing(l.id)}>Edit</button>
                <button className="btn danger small" onClick={async () => { await api.deleteListing(l.id); reload() }}>✕ Reject</button>
              </div>
            )}
        </div>
      ))}
    </>
  )
}

/* ---------- all listings ---------- */
function AllListings({ listings, reload }) {
  const [editing, setEditing] = useState(null)
  return (
    <>
      {editing && (
        <div className="panel">
          <h3>Editing: {editing.title}</h3>
          <ListingForm initial={editing} saveLabel="Save changes" onSave={async f => { await api.patchListing(editing.id, f); setEditing(null); reload() }} />
          <button className="btn ghost small" style={{ marginTop: 8 }} onClick={() => setEditing(null)}>Cancel</button>
        </div>
      )}
      <div className="panel table-wrap">
        <table className="data">
          <thead><tr><th>Title</th><th>Kind</th><th>Date / deadline</th><th>Status</th><th>Source</th><th /></tr></thead>
          <tbody>
            {listings.map(l => (
              <tr key={l.id}>
                <td><b>{l.title}</b><div className="muted">{l.category}</div></td>
                <td>{l.kind}</td>
                <td>{l.kind === 'event' ? l.date_start : l.deadline_date}</td>
                <td><StatusBadge s={l.status} /></td>
                <td>{l.source}</td>
                <td>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    <button className="btn ghost small" onClick={() => { setEditing(l); window.scrollTo(0, 0) }}>Edit</button>
                    {l.status === 'published' && <button className="btn ghost small" onClick={async () => { await api.patchListing(l.id, { status: 'hidden' }); reload() }}>Hide</button>}
                    {l.status === 'hidden' && <button className="btn ghost small" onClick={async () => { try { await api.patchListing(l.id, { status: 'published' }); reload() } catch (e) { alert(e.message) } }}>Unhide</button>}
                    {l.status === 'expired' && <button className="btn ghost small" onClick={async () => { try { await api.patchListing(l.id, { status: 'published' }); reload() } catch (e) { alert(e.message) } }}>Re-open</button>}
                    <button className="btn danger small" onClick={async () => { if (confirm('Delete permanently?')) { await api.deleteListing(l.id); reload() } }}>✕</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

/* ---------- CSV import ---------- */
const CSV_TEMPLATE = 'title,category,type_tags,description,organiser,date_start,time_start,time_end,location,online_or_hybrid,cost,deadline_date,programme_dates,remote_allowed,eligibility,registration_link,source'
function Import({ reload }) {
  const [preview, setPreview] = useState(null)
  const [asPending, setAsPending] = useState(false)
  const [result, setResult] = useState(null)
  const [err, setErr] = useState(null)
  const onFile = e => {
    const file = e.target.files?.[0]
    if (!file) return
    const r = new FileReader()
    r.onload = async () => {
      setErr(null); setResult(null)
      try { setPreview(await api.importPreview(String(r.result))) } catch (e) { setErr(e.message); setPreview(null) }
    }
    r.readAsText(file)
  }
  return (
    <div className="panel">
      <h3>Bulk CSV import</h3>
      <p className="muted">For the weekly curation batch. Header row required with exactly these columns:</p>
      <p style={{ fontSize: '.72rem', background: 'var(--light-grey)', padding: 8, borderRadius: 8, overflowX: 'auto' }}><code>{CSV_TEMPLATE}</code></p>
      <p className="muted">Required per row: title, category, registration_link, and a date_start or deadline_date. <code>location</code> can be "Venue | Area". <code>type_tags</code> separated by <code>;</code>. Duplicates (same title + date) are skipped.</p>
      <input type="file" accept=".csv,text/csv" onChange={onFile} />
      {err && <div className="error" style={{ marginTop: 10 }}>{err}</div>}
      {preview && (
        <>
          <p style={{ marginTop: 12 }}><b>{preview.valid}</b> ready to import · <b>{preview.invalid}</b> with errors · <b>{preview.duplicates}</b> duplicates (skipped)</p>
          <div className="table-wrap" style={{ maxHeight: 300, overflowY: 'auto' }}>
            <table className="data">
              <thead><tr><th>Row</th><th>Title</th><th>Date/deadline</th><th>Check</th></tr></thead>
              <tbody>
                {preview.preview.map(p => (
                  <tr key={p.row}>
                    <td>{p.row}</td><td>{p.listing.title || '-'}</td>
                    <td>{p.listing.date_start || p.listing.deadline_date || '-'}</td>
                    <td>{p.duplicate ? <span className="badge pending">duplicate of "{p.duplicate}"</span> : p.ok ? <span className="badge">ok</span> : <span className="badge hidden-b">{p.errors.join('; ')}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '10px 0', fontSize: '.85rem' }}>
            <input type="checkbox" checked={asPending} onChange={e => setAsPending(e.target.checked)} style={{ width: 'auto' }} />
            Import as "pending review" instead of publishing immediately
          </label>
          <button className="btn" onClick={async () => {
            const rows = preview.preview.filter(p => p.ok && !p.duplicate).map(p => p.listing)
            const res = await api.importCommit(rows, asPending)
            setResult(res); setPreview(null); reload()
          }}>Confirm import ({preview.valid} rows{asPending ? ' as pending' : ''})</button>
        </>
      )}
      {result && <div className="notice" style={{ marginTop: 10 }}>✓ Imported {result.added} listing(s), skipped {result.skipped}.</div>}
    </div>
  )
}

/* ---------- sources & health ---------- */
function Sources() {
  const [data, setData] = useState(null)
  const [health, setHealth] = useState(null)
  const [nf, setNf] = useState({ type: 'instagram', name: '', url_or_handle: '' })
  const [running, setRunning] = useState(false)
  const load = () => { api.sources().then(setData); api.health().then(setHealth) }
  useEffect(load, [])
  if (!data || !health) return <p className="muted">Loading…</p>
  const add = async e => {
    e.preventDefault()
    const config = ['instagram', 'tiktok', 'linkedin'].includes(nf.type) ? { handle: nf.url_or_handle } : { url: nf.url_or_handle, name: nf.name }
    await api.addSource({ type: nf.type, name: nf.name || nf.url_or_handle, config })
    setNf({ ...nf, name: '', url_or_handle: '' }); load()
  }
  return (
    <>
      <div className="panel">
        <h3>API keys <span className="muted">(set as environment variables; sources stay dormant until configured)</span></h3>
        <p style={{ fontSize: '.85rem' }}>
          Eventbrite: {health.keys.eventbrite ? '✅ configured' : '⚪ not set'} ·{' '}
          Scraping provider (LinkedIn/Instagram/TikTok): {health.keys.scraping_api ? '✅ configured' : '⚪ not set'} ·{' '}
          AI extraction: {health.keys.ai_extraction ? '✅ configured' : '⚪ not set (heuristic fallback in use)'}
        </p>
        <button className="btn small" disabled={running} onClick={async () => { setRunning(true); try { await api.scrape({}) } finally { setRunning(false); load() } }}>
          {running ? 'Running…' : '▶ Run scrape now'}
        </button>
      </div>
      <div className="panel">
        <h3>Sources</h3>
        <form onSubmit={add} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <select value={nf.type} onChange={e => setNf({ ...nf, type: e.target.value })}>
            {['eventbrite', 'luma', 'linkedin', 'instagram', 'tiktok', 'webpage', 'deadline-page'].map(t => <option key={t}>{t}</option>)}
          </select>
          <input placeholder="Name" value={nf.name} onChange={e => setNf({ ...nf, name: e.target.value })} />
          <input placeholder="URL or @handle" required value={nf.url_or_handle} onChange={e => setNf({ ...nf, url_or_handle: e.target.value })} style={{ flex: 1, minWidth: 160 }} />
          <button className="btn small" type="submit">+ Add source</button>
        </form>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Source</th><th>Type</th><th>Last run</th><th>Status</th><th>Items</th><th /></tr></thead>
            <tbody>
              {data.sources.map(s => (
                <tr key={s.id}>
                  <td><b>{s.name}</b><div className="muted">{s.config.url || (s.config.handle ? '@' + s.config.handle : '')}</div></td>
                  <td>{s.type}</td>
                  <td className="muted">{s.last_run || 'never'}</td>
                  <td>{s.last_status === 'ok' ? <span className="badge">ok</span> : s.last_status === 'needs API key' ? <span className="badge pending">needs API key</span> : s.last_status === 'error' ? <span className="badge hidden-b" title={s.last_error}>error</span> : <span className="badge grey">{s.enabled ? 'not yet run' : 'disabled'}</span>}
                    {s.last_error && <div className="muted" style={{ maxWidth: 240 }}>{s.last_error}</div>}</td>
                  <td>{s.last_items ?? 0}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button className="btn ghost small" onClick={async () => { await api.patchSource(s.id, { enabled: !s.enabled }); load() }}>{s.enabled ? 'Disable' : 'Enable'}</button>
                      <button className="btn danger small" onClick={async () => { await api.deleteSource(s.id); load() }}>✕</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="panel">
        <h3>Recent scraper runs</h3>
        <div className="table-wrap" style={{ maxHeight: 260, overflowY: 'auto' }}>
          <table className="data">
            <thead><tr><th>When</th><th>Source</th><th>Found</th><th>Published</th><th>Queued</th><th>Error</th></tr></thead>
            <tbody>
              {health.runs.length === 0 && <tr><td colSpan="6" className="muted">No runs yet. Press "Run scrape now".</td></tr>}
              {health.runs.map(r => <tr key={r.id}><td className="muted">{r.ts}</td><td>{r.source_name}</td><td>{r.found}</td><td>{r.added}</td><td>{r.queued}</td><td className="muted">{r.error || ''}</td></tr>)}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}

function ActivityLog() {
  const [rows, setRows] = useState([])
  useEffect(() => { api.log().then(d => setRows(d.log)) }, [])
  return (
    <div className="panel table-wrap">
      <table className="data">
        <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.id}><td className="muted">{r.ts}</td><td>{r.actor}</td><td>{r.action}</td><td className="muted">{r.detail}</td></tr>)}</tbody>
      </table>
    </div>
  )
}

/* ---------- shell ---------- */
export default function Admin() {
  const [me, setMe] = useState(undefined)
  const [creds, setCreds] = useState({ email: '', password: '' })
  const [err, setErr] = useState(null)
  const [tab, setTab] = useState('queue')
  const [listings, setListings] = useState([])
  const reload = () => api.adminListings().then(d => setListings(d.listings)).catch(() => {})

  useEffect(() => { api.me().then(setMe).catch(() => setMe(null)) }, [])
  useEffect(() => { if (me) reload() }, [me])

  if (me === undefined) return <main className="wrap"><p className="muted">Loading…</p></main>
  if (me === null) return (
    <main className="wrap" style={{ maxWidth: 420 }}>
      <div className="panel">
        <h1>Admin login</h1>
        <form onSubmit={async e => {
          e.preventDefault(); setErr(null)
          try { setMe(await api.login(creds)) } catch (e) { setErr(e.message) }
        }}>
          <label className="f">Email<input type="email" required value={creds.email} onChange={e => setCreds({ ...creds, email: e.target.value })} /></label>
          <label className="f">Password<input type="password" required value={creds.password} onChange={e => setCreds({ ...creds, password: e.target.value })} /></label>
          {err && <div className="error" style={{ marginBottom: 10 }}>{err}</div>}
          <button className="btn" type="submit">Sign in</button>
        </form>
        <p className="muted" style={{ marginTop: 10 }}>Credentials are set via ADMIN_EMAIL / ADMIN_PASSWORD environment variables.</p>
      </div>
    </main>
  )

  const pending = listings.filter(l => l.status === 'pending review').length
  const published = listings.filter(l => l.status === 'published').length
  const TABS = [['queue', `Review queue${pending ? ` (${pending})` : ''}`], ['listings', 'All listings'], ['add', 'Add listing'], ['import', 'CSV import'], ['sources', 'Sources & health'], ['log', 'Activity log']]
  return (
    <main className="wrap">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <h1>Admin dashboard</h1>
        <button className="btn ghost small" onClick={async () => { await api.logout(); setMe(null) }}>Sign out ({me.email})</button>
      </div>
      <div className="statgrid" style={{ marginTop: 10 }}>
        <div className="stat"><div className="n">{published}</div><div className="l">published</div></div>
        <div className="stat"><div className="n">{pending}</div><div className="l">pending review</div></div>
        <div className="stat"><div className="n">{listings.filter(l => l.status === 'expired').length}</div><div className="l">expired</div></div>
        <div className="stat"><div className="n">{listings.filter(l => l.source === 'community-submitted').length}</div><div className="l">community submissions</div></div>
      </div>
      <div className="admin-nav">
        {TABS.map(([id, label]) => <button key={id} className={`chip ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      {tab === 'queue' && <Queue listings={listings} reload={reload} />}
      {tab === 'listings' && <AllListings listings={listings} reload={reload} />}
      {tab === 'add' && <div className="panel"><h3>Add a listing (publishes immediately)</h3><ListingForm saveLabel="Add & publish" onSave={async f => { await api.addListing(f); setTab('listings'); reload() }} /></div>}
      {tab === 'import' && <Import reload={reload} />}
      {tab === 'sources' && <Sources />}
      {tab === 'log' && <ActivityLog />}
    </main>
  )
}
