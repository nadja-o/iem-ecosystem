import React, { useEffect, useMemo, useRef, useState } from 'react'
import { api, CATEGORIES, TYPE_TAGS, fmtDate, fmtDateFull, daysUntil } from '../api.js'

function MultiSelect({ label, options, selected, onToggle, onClear }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    const handler = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])
  const summary = selected.length === 0 ? `${label}: All` : `${label}: ${selected.length} selected`
  return (
    <div className="ms" ref={ref}>
      <button type="button" className="ms-toggle" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <span>{summary}</span><span className="ms-caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="ms-panel" role="listbox" aria-label={label}>
          {options.map(o => (
            <label key={o} className="ms-option">
              <input type="checkbox" checked={selected.includes(o)} onChange={() => onToggle(o)} />
              <span>{o}</span>
            </label>
          ))}
          {selected.length > 0 && <button type="button" className="ms-clear" onClick={onClear}>Clear selection</button>}
        </div>
      )}
    </div>
  )
}

function Card({ l }) {
  const isDeadline = l.kind === 'deadline'
  const keyDate = isDeadline ? l.deadline_date : l.date_start
  const d = keyDate ? daysUntil(keyDate) : null
  const closingSoon = isDeadline && d != null && d <= 7
  const thisWeek = !isDeadline && d != null && d <= 7
  return (
    <article className={`card ${closingSoon ? 'closing' : ''}`}>
      <div className="top">
        <h3>{l.title}</h3>
        <div style={{ display: 'flex', gap: 4, flexDirection: 'column', alignItems: 'flex-end' }}>
          {closingSoon && <span className="badge closing">Closing soon · {d <= 0 ? 'today' : `${d}d left`}</span>}
          {thisWeek && <span className="badge week">This week</span>}
        </div>
      </div>
      <div className="meta">
        {isDeadline
          ? <span>⏳ <b>{l.deadline_date ? `Apply by ${fmtDateFull(l.deadline_date)}` : 'Rolling / always open'}</b></span>
          : <span>📅 <b>{fmtDateFull(l.date_start)}</b>{l.time_start ? ` · ${l.time_start}${l.time_end ? ` to ${l.time_end}` : ''}` : ''}</span>}
        {isDeadline
          ? <span>{l.remote_allowed ? '🌍 Remote allowed' : '📍 In person'}{l.programme_dates ? ` · ${l.programme_dates.slice(0, 60)}${l.programme_dates.length > 60 ? '…' : ''}` : ''}</span>
          : <span>📍 {l.online_or_hybrid === 'Online' ? 'Online' : `${l.venue || 'London'}${l.area ? `, ${l.area}` : ''}${l.online_or_hybrid === 'Hybrid' ? ' · Hybrid' : ''}`}</span>}
        {!isDeadline && <span>{/^free/i.test(l.cost) ? '🟢 ' : '💳 '}{l.cost}</span>}
      </div>
      <p className="desc">{l.description}</p>
      {isDeadline && l.eligibility && <p className="desc muted">Eligibility: {l.eligibility}</p>}
      <div className="foot">
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          <span className="badge grey">{l.category}</span>
          {l.type_tags.slice(0, 3).map(t => <span key={t} className="tag">{t}</span>)}
        </div>
        <a className="btn" href={l.registration_link} target="_blank" rel="noopener noreferrer">
          {isDeadline ? 'Apply' : 'Register'} ↗
        </a>
      </div>
      <div className="muted" style={{ fontSize: '.7rem' }}>
        {l.organiser && <>By {l.organiser} · </>}source: {l.source}{l.source === 'auto-scraped' ? ' (auto-listed, check details with the organiser)' : ''}
      </div>
    </article>
  )
}

export default function Listings({ tab }) {
  const [data, setData] = useState(null)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('All')
  const [types, setTypes] = useState([])
  const [cost, setCost] = useState('All')
  const [format, setFormat] = useState('All')
  const [area, setArea] = useState('All')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [err, setErr] = useState(null)

  useEffect(() => { api.listings().then(setData).catch(e => setErr(e.message)) }, [])

  const listings = data?.listings || []
  const areas = useMemo(() => ['All', ...new Set(listings.filter(l => l.kind === 'event' && l.area).map(l => l.area))], [listings])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return listings.filter(l => {
      if (tab === 'events' && l.kind !== 'event') return false
      if (tab === 'deadlines' && l.kind !== 'deadline') return false
      if (cat !== 'All' && l.category !== cat) return false
      if (types.length && !types.some(t => l.type_tags.includes(t))) return false
      if (cost === 'Free' && !/^free/i.test(l.cost)) return false
      if (cost === 'Paid' && /^free/i.test(l.cost)) return false
      if (format === 'In person' && l.online_or_hybrid !== 'In person') return false
      if (format === 'Online / Hybrid' && l.online_or_hybrid === 'In person') return false
      if (area !== 'All' && l.area !== area) return false
      const keyDate = l.kind === 'event' ? l.date_start : l.deadline_date
      if (from && keyDate && keyDate < from) return false
      if (to && keyDate && keyDate > to) return false
      if (needle && !`${l.title} ${l.description} ${l.organiser} ${l.venue} ${l.area} ${l.type_tags.join(' ')}`.toLowerCase().includes(needle)) return false
      return true
    })
  }, [listings, tab, q, cat, types, cost, format, area, from, to])

  const toggleType = t => setTypes(x => x.includes(t) ? x.filter(y => y !== t) : [...x, t])

  return (
    <main className="wrap">
      <div className="filters">
        <div className="row">
          <input className="search" placeholder={`Search ${tab === 'events' ? 'events' : 'programmes'}…`} value={q} onChange={e => setQ(e.target.value)} aria-label="Keyword search" />
          <select value={cat} onChange={e => setCat(e.target.value)} aria-label="Category">
            <option>All</option>{CATEGORIES.map(c => <option key={c}>{c}</option>)}
          </select>
          <select value={cost} onChange={e => setCost(e.target.value)} aria-label="Cost"><option>All</option><option>Free</option><option>Paid</option></select>
          {tab === 'events' && <select value={format} onChange={e => setFormat(e.target.value)} aria-label="Format"><option>All</option><option>In person</option><option>Online / Hybrid</option></select>}
          {tab === 'events' && <select value={area} onChange={e => setArea(e.target.value)} aria-label="London area">{areas.map(a => <option key={a}>{a}</option>)}</select>}
          <MultiSelect label="Type" options={TYPE_TAGS} selected={types} onToggle={toggleType} onClear={() => setTypes([])} />
          <input type="date" value={from} onChange={e => setFrom(e.target.value)} aria-label="From date" />
          <input type="date" value={to} onChange={e => setTo(e.target.value)} aria-label="To date" />
        </div>
      </div>

      {err && <div className="error">Couldn't load listings: {err}</div>}
      {data && <p className="count">{filtered.length} upcoming {tab === 'events' ? (filtered.length === 1 ? 'event' : 'events') : (filtered.length === 1 ? 'opportunity' : 'opportunities')} · sorted by {tab === 'events' ? 'date' : 'deadline'} · past items expire automatically</p>}
      {data && filtered.length === 0 && <div className="empty">Nothing matches those filters. Try widening them, or <a href="/submit">submit an event</a>.</div>}
      <div className="cards">
        {filtered.map(l => <Card key={l.id} l={l} />)}
      </div>
    </main>
  )
}
