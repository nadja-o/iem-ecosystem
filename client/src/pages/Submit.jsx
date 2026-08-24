import React, { useState } from 'react'
import { api, CATEGORIES, TYPE_TAGS } from '../api.js'

export default function Submit() {
  const [f, setF] = useState({
    title: '', organiser: '', category: 'London ecosystem', type_tags: [], description: '',
    date_start: '', time_start: '', time_end: '', venue: '', area: '', online_or_hybrid: 'In person',
    cost: 'Free', registration_link: '', deadline_date: '', submitter_email: ''
  })
  const [done, setDone] = useState(false)
  const [err, setErr] = useState(null)
  const set = (k, v) => setF({ ...f, [k]: v })
  const toggleTag = t => set('type_tags', f.type_tags.includes(t) ? f.type_tags.filter(x => x !== t) : [...f.type_tags, t])

  const submit = async e => {
    e.preventDefault()
    setErr(null)
    try {
      await api.submit({ ...f, deadline_date: f.deadline_date || null, date_start: f.date_start || null })
      setDone(true)
    } catch (e) { setErr(e.message) }
  }

  if (done) return (
    <main className="wrap">
      <div className="panel">
        <h2>Thanks, pending review ✓</h2>
        <p>Your listing has been sent to the IEM Ecosystem team. It will appear on the site once approved. Nothing is auto-published.</p>
        <a className="btn" href="/">Back to events</a>
      </div>
    </main>
  )

  return (
    <main className="wrap" style={{ maxWidth: 720 }}>
      <div className="panel">
        <h1>Submit an event</h1>
        <p className="muted">Running something for founders or aspiring founders in London? Add it here. The IEM Ecosystem team reviews every submission before it's published.</p>
        <form onSubmit={submit}>
          <label className="f">Event title *<input required value={f.title} onChange={e => set('title', e.target.value)} /></label>
          <div className="grid2">
            <label className="f">Organiser / host *<input required value={f.organiser} onChange={e => set('organiser', e.target.value)} /></label>
            <label className="f">Category *
              <select value={f.category} onChange={e => set('category', e.target.value)}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select>
            </label>
          </div>
          <label className="f">Type tags (pick all that apply)</label>
          <div className="chip-row" style={{ marginBottom: 12 }}>
            {TYPE_TAGS.map(t => <button type="button" key={t} className={`chip ${f.type_tags.includes(t) ? 'on' : ''}`} onClick={() => toggleTag(t)}>{t}</button>)}
          </div>
          <div className="grid2">
            <label className="f">Event date<input type="date" value={f.date_start} onChange={e => set('date_start', e.target.value)} /></label>
            <label className="f">…or application deadline<input type="date" value={f.deadline_date} onChange={e => set('deadline_date', e.target.value)} /></label>
            <label className="f">Start time<input type="time" value={f.time_start} onChange={e => set('time_start', e.target.value)} /></label>
            <label className="f">End time<input type="time" value={f.time_end} onChange={e => set('time_end', e.target.value)} /></label>
            <label className="f">Venue<input value={f.venue} onChange={e => set('venue', e.target.value)} placeholder="e.g. Sessions Arts Club" /></label>
            <label className="f">London area<input value={f.area} onChange={e => set('area', e.target.value)} placeholder="e.g. Shoreditch" /></label>
            <label className="f">Format
              <select value={f.online_or_hybrid} onChange={e => set('online_or_hybrid', e.target.value)}><option>In person</option><option>Hybrid</option><option>Online</option></select>
            </label>
            <label className="f">Cost<input value={f.cost} onChange={e => set('cost', e.target.value)} placeholder="Free, or Paid £10" /></label>
          </div>
          <label className="f">Short description (1 to 3 sentences) *<textarea required rows="3" value={f.description} onChange={e => set('description', e.target.value)} /></label>
          <label className="f">Registration link * <span className="muted">(the organiser's own sign-up page)</span>
            <input required type="url" value={f.registration_link} onChange={e => set('registration_link', e.target.value)} placeholder="https://…" />
          </label>
          <label className="f">Your email * <span className="muted">(never shown publicly, only for questions about this listing)</span>
            <input required type="email" value={f.submitter_email} onChange={e => set('submitter_email', e.target.value)} />
          </label>
          {err && <div className="error" style={{ marginBottom: 10 }}>{err}</div>}
          <button className="btn" type="submit">Submit for review</button>
        </form>
      </div>
    </main>
  )
}
