import { Router } from 'express'
import { db, uid, now, today, log, dedupeKey, expireOld, getSetting, setSetting } from './db.js'
import { requireAdmin, loginHandler, logoutHandler } from './auth.js'
import { validateListing, parseCSV, CSV_COLUMNS, csvRowToListing, isUrl, TYPE_TAGS } from './lib/validate.js'
import { runScrape } from './scraper/index.js'

export const router = Router()

const parseListing = r => ({ ...r, type_tags: JSON.parse(r.type_tags || '[]'), submitter_email: undefined })

/* ================= PUBLIC ================= */

// Published upcoming listings (default view). ?include=expired for archive.
router.get('/listings', (req, res) => {
  expireOld()
  const rows = db.prepare(`SELECT * FROM listings WHERE status = 'published'
    ORDER BY (CASE WHEN kind='event' THEN date_start ELSE deadline_date END) IS NULL,
             (CASE WHEN kind='event' THEN date_start ELSE deadline_date END) ASC`).all()
  res.json({ listings: rows.map(parseListing), today: today() })
})

router.get('/meta', (req, res) => {
  res.json({ type_tags: TYPE_TAGS, categories: ['IEM events', 'Imperial events', 'London ecosystem', 'Programmes and deadlines'] })
})

// Community submission -> always pending review
router.post('/submissions', (req, res) => {
  const b = req.body || {}
  if (!b.submitter_email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.submitter_email)) {
    return res.status(400).json({ error: 'A valid submitter email is required (not shown publicly).' })
  }
  const { ok, errors, listing } = validateListing(b)
  if (!ok) return res.status(400).json({ error: errors.join('; ') })
  const key = dedupeKey(listing.title, listing.date_start || listing.deadline_date)
  db.prepare(`INSERT INTO listings (id, kind, title, organiser, category, type_tags, description, date_start, time_start, time_end,
      venue, area, online_or_hybrid, cost, registration_link, deadline_date, programme_dates, remote_allowed, eligibility,
      source, source_url, submitter_email, date_added, status, confidence, dedupe_key)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(uid(), listing.kind, listing.title, listing.organiser || '', listing.category, JSON.stringify(listing.type_tags),
      listing.description || '', listing.date_start || null, listing.time_start || null, listing.time_end || null,
      listing.venue || '', listing.area || '', listing.online_or_hybrid || 'In person', listing.cost || 'Free',
      listing.registration_link, listing.deadline_date || null, listing.programme_dates || '',
      listing.remote_allowed == null ? null : (listing.remote_allowed ? 1 : 0), listing.eligibility || '',
      'community-submitted', '', b.submitter_email, now(), 'pending review', null, key)
  log('public', 'submission received', listing.title)
  res.json({ ok: true, message: 'Thanks! Your event is pending review by the IEM team.' })
})

/* ================= ADMIN ================= */
router.post('/admin/login', loginHandler)
router.post('/admin/logout', logoutHandler)
router.get('/admin/me', requireAdmin, (req, res) => res.json({ email: req.admin }))

// All listings incl. pending/hidden/expired (with submitter email visible to admin)
router.get('/admin/listings', requireAdmin, (req, res) => {
  expireOld()
  const rows = db.prepare(`SELECT * FROM listings ORDER BY date_added DESC`).all()
  res.json({ listings: rows.map(r => ({ ...r, type_tags: JSON.parse(r.type_tags || '[]') })), today: today() })
})

// Manual entry (auto-publishes)
router.post('/admin/listings', requireAdmin, (req, res) => {
  const { ok, errors, listing } = validateListing(req.body || {})
  if (!ok) return res.status(400).json({ error: errors.join('; ') })
  const key = dedupeKey(listing.title, listing.date_start || listing.deadline_date)
  const dup = db.prepare('SELECT id, title FROM listings WHERE dedupe_key = ?').get(key)
  if (dup && !req.body.force) return res.status(409).json({ error: `Possible duplicate of "${dup.title}". Send force=true to add anyway.` })
  const id = uid()
  db.prepare(`INSERT INTO listings (id, kind, title, organiser, category, type_tags, description, date_start, time_start, time_end,
      venue, area, online_or_hybrid, cost, registration_link, deadline_date, programme_dates, remote_allowed, eligibility,
      source, source_url, date_added, status, confidence, dedupe_key)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(id, listing.kind, listing.title, listing.organiser || '', listing.category, JSON.stringify(listing.type_tags),
      listing.description || '', listing.date_start || null, listing.time_start || null, listing.time_end || null,
      listing.venue || '', listing.area || '', listing.online_or_hybrid || 'In person', listing.cost || 'Free',
      listing.registration_link, listing.deadline_date || null, listing.programme_dates || '',
      listing.remote_allowed == null ? null : (listing.remote_allowed ? 1 : 0), listing.eligibility || '',
      'manual', req.body.source_url || '', now(), 'published', 1, key)
  log(req.admin, 'manual add', listing.title)
  res.json({ ok: true, id })
})

// Edit / approve / reject / hide / re-open
router.patch('/admin/listings/:id', requireAdmin, (req, res) => {
  const existing = db.prepare('SELECT * FROM listings WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Not found' })
  const merged = { ...existing, type_tags: JSON.parse(existing.type_tags || '[]'), ...req.body }
  if (req.body.status && !['published', 'pending review', 'hidden', 'expired'].includes(req.body.status)) {
    return res.status(400).json({ error: 'Bad status' })
  }
  const { ok, errors, listing } = validateListing(merged)
  if (!ok && merged.status === 'published') return res.status(400).json({ error: 'Cannot publish: ' + errors.join('; ') })
  db.prepare(`UPDATE listings SET title=?, organiser=?, category=?, type_tags=?, description=?, date_start=?, time_start=?, time_end=?,
      venue=?, area=?, online_or_hybrid=?, cost=?, registration_link=?, deadline_date=?, programme_dates=?, remote_allowed=?, eligibility=?,
      status=?, kind=?, dedupe_key=? WHERE id=?`)
    .run(listing.title, listing.organiser || '', listing.category, JSON.stringify(listing.type_tags), listing.description || '',
      listing.date_start || null, listing.time_start || null, listing.time_end || null, listing.venue || '', listing.area || '',
      listing.online_or_hybrid || 'In person', listing.cost || 'Free', listing.registration_link,
      listing.deadline_date || null, listing.programme_dates || '',
      listing.remote_allowed == null ? null : (listing.remote_allowed ? 1 : 0), listing.eligibility || '',
      merged.status || existing.status, listing.kind,
      dedupeKey(listing.title, listing.date_start || listing.deadline_date), req.params.id)
  log(req.admin, `listing ${req.body.status ? `-> ${req.body.status}` : 'edited'}`, listing.title)
  res.json({ ok: true })
})

router.delete('/admin/listings/:id', requireAdmin, (req, res) => {
  const row = db.prepare('SELECT title FROM listings WHERE id = ?').get(req.params.id)
  db.prepare('DELETE FROM listings WHERE id = ?').run(req.params.id)
  log(req.admin, 'listing deleted', row?.title || req.params.id)
  res.json({ ok: true })
})

/* ---- CSV import (exact columns; preview then commit) ---- */
router.post('/admin/import/preview', requireAdmin, (req, res) => {
  const text = req.body?.csv || ''
  const rows = parseCSV(text)
  if (rows.length < 2) return res.status(400).json({ error: 'CSV needs a header row plus at least one data row.' })
  const header = rows[0].map(h => h.trim().toLowerCase())
  const missing = CSV_COLUMNS.filter(c => !header.includes(c))
  if (missing.length) return res.status(400).json({ error: `Header is missing required column(s): ${missing.join(', ')}. Expected exactly: ${CSV_COLUMNS.join(', ')}` })
  const preview = rows.slice(1).map((row, i) => {
    const raw = csvRowToListing(header, row)
    const { ok, errors, listing } = validateListing(raw)
    const key = dedupeKey(listing.title, listing.date_start || listing.deadline_date)
    const dup = db.prepare('SELECT title FROM listings WHERE dedupe_key = ?').get(key)
    return { row: i + 2, listing, ok, errors, duplicate: dup ? dup.title : null }
  })
  res.json({ preview, valid: preview.filter(p => p.ok && !p.duplicate).length, invalid: preview.filter(p => !p.ok).length, duplicates: preview.filter(p => p.duplicate).length })
})

router.post('/admin/import/commit', requireAdmin, (req, res) => {
  const { rows = [], as_pending = false } = req.body || {}
  let added = 0, skipped = 0
  for (const r of rows) {
    const { ok, listing } = validateListing(r)
    if (!ok) { skipped++; continue }
    const key = dedupeKey(listing.title, listing.date_start || listing.deadline_date)
    if (db.prepare('SELECT 1 FROM listings WHERE dedupe_key = ?').get(key)) { skipped++; continue }
    db.prepare(`INSERT INTO listings (id, kind, title, organiser, category, type_tags, description, date_start, time_start, time_end,
        venue, area, online_or_hybrid, cost, registration_link, deadline_date, programme_dates, remote_allowed, eligibility,
        source, source_url, date_added, status, confidence, dedupe_key)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(uid(), listing.kind, listing.title, listing.organiser || '', listing.category, JSON.stringify(listing.type_tags),
        listing.description || '', listing.date_start || null, listing.time_start || null, listing.time_end || null,
        listing.venue || '', listing.area || '', listing.online_or_hybrid || 'In person', listing.cost || 'Free',
        listing.registration_link, listing.deadline_date || null, listing.programme_dates || '',
        listing.remote_allowed == null ? null : (listing.remote_allowed ? 1 : 0), listing.eligibility || '',
        listing.source || 'manual', '', now(), as_pending ? 'pending review' : 'published', 0.95, key)
    added++
  }
  log(req.admin, 'CSV import', `${added} added, ${skipped} skipped${as_pending ? ' (as pending)' : ''}`)
  res.json({ ok: true, added, skipped })
})

/* ---- Sources ---- */
router.get('/admin/sources', requireAdmin, (req, res) => {
  res.json({ sources: db.prepare('SELECT * FROM sources ORDER BY type, name').all().map(s => ({ ...s, config: JSON.parse(s.config || '{}') })) })
})
router.post('/admin/sources', requireAdmin, (req, res) => {
  const { type, name, config = {}, enabled = true } = req.body || {}
  if (!type || !name) return res.status(400).json({ error: 'type and name required' })
  const id = uid('src')
  db.prepare('INSERT INTO sources (id, type, name, config, enabled) VALUES (?,?,?,?,?)').run(id, type, name, JSON.stringify(config), enabled ? 1 : 0)
  log(req.admin, 'source added', `${type}: ${name}`)
  res.json({ ok: true, id })
})
router.patch('/admin/sources/:id', requireAdmin, (req, res) => {
  const s = db.prepare('SELECT * FROM sources WHERE id = ?').get(req.params.id)
  if (!s) return res.status(404).json({ error: 'Not found' })
  db.prepare('UPDATE sources SET name = ?, config = ?, enabled = ? WHERE id = ?')
    .run(req.body.name ?? s.name, JSON.stringify(req.body.config ?? JSON.parse(s.config || '{}')), req.body.enabled == null ? s.enabled : (req.body.enabled ? 1 : 0), req.params.id)
  log(req.admin, 'source updated', s.name)
  res.json({ ok: true })
})
router.delete('/admin/sources/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM sources WHERE id = ?').run(req.params.id)
  log(req.admin, 'source removed', req.params.id)
  res.json({ ok: true })
})

/* ---- Scraper, health, logs, settings ---- */
router.post('/admin/scrape/run', requireAdmin, async (req, res) => {
  const summary = await runScrape({ trigger: `manual (${req.admin})`, onlySourceId: req.body?.source_id || null })
  res.json({ ok: true, summary })
})
router.get('/admin/health', requireAdmin, (req, res) => {
  res.json({
    sources: db.prepare('SELECT id, type, name, enabled, last_run, last_status, last_items, last_error FROM sources ORDER BY type, name').all(),
    runs: db.prepare('SELECT * FROM scraper_runs ORDER BY id DESC LIMIT 50').all(),
    keys: {
      eventbrite: !!process.env.EVENTBRITE_TOKEN,
      scraping_api: !!process.env.SCRAPING_API_KEY,
      ai_extraction: !!process.env.ANTHROPIC_API_KEY
    }
  })
})
router.get('/admin/log', requireAdmin, (req, res) => {
  res.json({ log: db.prepare('SELECT * FROM activity_log ORDER BY id DESC LIMIT 200').all() })
})
router.get('/admin/settings', requireAdmin, (req, res) => {
  res.json({
    include_keywords: JSON.parse(getSetting('include_keywords') || '[]'),
    exclude_keywords: JSON.parse(getSetting('exclude_keywords') || '[]'),
    auto_publish_threshold: getSetting('auto_publish_threshold')
  })
})
router.patch('/admin/settings', requireAdmin, (req, res) => {
  const b = req.body || {}
  if (b.include_keywords) setSetting('include_keywords', JSON.stringify(b.include_keywords))
  if (b.exclude_keywords) setSetting('exclude_keywords', JSON.stringify(b.exclude_keywords))
  if (b.auto_publish_threshold) setSetting('auto_publish_threshold', String(b.auto_publish_threshold))
  log(req.admin, 'settings updated')
  res.json({ ok: true })
})
