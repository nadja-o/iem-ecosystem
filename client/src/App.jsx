import React from 'react'
import { Routes, Route, Link, useNavigate, useLocation } from 'react-router-dom'
import Listings from './pages/Listings.jsx'
import Submit from './pages/Submit.jsx'
import Admin from './pages/Admin.jsx'

export default function App() {
  const nav = useNavigate()
  const loc = useLocation()
  const tab = loc.pathname === '/deadlines' ? 'deadlines' : 'events'
  const isPublic = !loc.pathname.startsWith('/admin')
  return (
    <>
      <header className="site-header">
        <div className="inner">
          <div className="brand">
            <span className="name">IEM <span>Ecosystem</span></span>
            <span className="tagline">Startup events & programme deadlines for aspiring founders in London</span>
          </div>
          {isPublic && (
            <div className="header-actions">
              <div className="tabs" role="tablist">
                <button role="tab" aria-selected={tab === 'events'} className={tab === 'events' ? 'on' : ''} onClick={() => nav('/')}>Events</button>
                <button role="tab" aria-selected={tab === 'deadlines'} className={tab === 'deadlines' ? 'on' : ''} onClick={() => nav('/deadlines')}>Programmes & deadlines</button>
              </div>
              <Link className="btn light" to="/submit">+ Submit an event</Link>
            </div>
          )}
        </div>
      </header>
      <Routes>
        <Route path="/" element={<Listings tab="events" />} />
        <Route path="/deadlines" element={<Listings tab="deadlines" />} />
        <Route path="/submit" element={<Submit />} />
        <Route path="/admin/*" element={<Admin />} />
      </Routes>
      <footer className="site-footer">
        <p className="disclaimer">Listings here are a guide only. Always confirm the dates, deadlines, and details on the organiser's own page before you rely on them or apply. IEM Ecosystem cannot be held responsible for errors, last-minute changes, or missed deadlines.</p>
        <p className="disclaimer">Unless a listing is clearly marked as an IEM or Imperial event, the events shown here are run by third parties and are not organised, endorsed, or checked by IEM or Imperial College London. It is your responsibility to verify each event's details and organiser, and to look after your own safety when attending.</p>
        IEM Ecosystem · curated for the MSc IEM community · <Link to="/submit">submit an event</Link> · <Link to="/admin">admin</Link>
      </footer>
    </>
  )
}
