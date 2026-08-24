// Scraper pipeline: adapters -> normalise -> relevance filter -> dedupe -> confidence -> publish/queue
import { db, uid, now, today, log, dedupeKey, getSetting, expireOld } from '../db.js'
import { ADAPTERS, NotConfiguredError } from './adapters.js'
import { validateListing } from '../lib/validate.js'
import { relevanceCheck } from '../lib/validate.js'

function scoreConfidence(item) {
  // base (source reliability) x extraction certainty x field completeness
  let score = (item.base_confidence ?? 0.5) * (item.structured.extraction_confidence ?? 0.6)
  const s = item.structured
  let completeness = 1
  if (!s.registration_link) completeness -= 0.4
  if (!s.date_start && !s.deadline_date) completeness -= 0.4
  if (!s.venue && !s.area && s.kind === 'event' && s.online_or_hybrid === 'In person') completeness -= 0.15
  if (!s.description) completeness -= 0.1
  return Math.max(0, Math.min(1, score * Math.max(0.2, completeness)))
}

export async function runScrape({ trigger = 'cron', onlySourceId = null } = {}) {
  expireOld()
  const threshold = parseFloat(getSetting('auto_publish_threshold') || process.env.AUTO_PUBLISH_THRESHOLD || '0.8')
  const includeKw = JSON.parse(getSetting('include_keywords') || '[]')
  const excludeKw = JSON.parse(getSetting('exclude_keywords') || '[]')
  const sources = db.prepare('SELECT * FROM sources WHERE enabled = 1' + (onlySourceId ? ' AND id = ?' : ''))
    .all(...(onlySourceId ? [onlySourceId] : []))
  const summary = []
  let anyFailure = false

  for (const source of sources) {
    const run = { ts: now(), source_id: source.id, source_name: source.name, found: 0, added: 0, queued: 0, error: null }
    try {
      const adapter = ADAPTERS[source.type]
      if (!adapter) throw new Error(`No adapter for type ${source.type}`)
      const items = await adapter(source)
      run.found = items.length

      for (const item of items) {
        const s = item.structured
        // relevance filter (applies to everything ingested automatically)
        const blob = `${s.title} ${s.description} ${(s.type_tags || []).join(' ')}`
        const rel = relevanceCheck(blob, includeKw, excludeKw)
        if (!rel.relevant) continue

        // skip past items
        const t = today()
        if (s.kind === 'event' && s.date_start && s.date_start < t) continue
        if (s.kind === 'deadline' && s.deadline_date && s.deadline_date < t) continue

        const { ok, listing } = validateListing({
          ...s,
          category: s.category || (s.kind === 'deadline' ? 'Programmes and deadlines' : (JSON.parse(source.config || '{}').default_category || 'London ecosystem')),
          registration_link: s.registration_link || item.source_url
        })
        const conf = scoreConfidence(item)
        const key = dedupeKey(listing.title, listing.date_start || listing.deadline_date)

        // dedupe across sources: same normalised title + date = same listing
        const existing = db.prepare('SELECT id, confidence FROM listings WHERE dedupe_key = ?').get(key)
        if (existing) {
          if (conf > (existing.confidence ?? 0)) db.prepare('UPDATE listings SET confidence = ?, source_url = ? WHERE id = ?').run(conf, item.source_url || '', existing.id)
          continue
        }

        const status = (ok && conf >= threshold) ? 'published' : 'pending review'
        db.prepare(`INSERT INTO listings (id, kind, title, organiser, category, type_tags, description, date_start, time_start, time_end,
            venue, area, online_or_hybrid, cost, registration_link, deadline_date, programme_dates, remote_allowed, eligibility,
            source, source_url, date_added, status, confidence, dedupe_key)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
          .run(uid(), listing.kind, listing.title, listing.organiser || '', listing.category, JSON.stringify(listing.type_tags),
            listing.description || '', listing.date_start || null, listing.time_start || null, listing.time_end || null,
            listing.venue || '', listing.area || '', listing.online_or_hybrid || 'In person', listing.cost || 'Free',
            listing.registration_link, listing.deadline_date || null, listing.programme_dates || '',
            listing.remote_allowed == null ? null : (listing.remote_allowed ? 1 : 0), listing.eligibility || '',
            'auto-scraped', item.source_url || '', now(), status, conf, key)
        if (status === 'published') run.added++; else run.queued++
      }
      db.prepare('UPDATE sources SET last_run = ?, last_status = ?, last_items = ?, last_error = NULL WHERE id = ?')
        .run(now(), 'ok', run.found, source.id)
    } catch (e) {
      run.error = e instanceof NotConfiguredError ? `needs configuration: ${e.message}` : String(e.message)
      const status = e instanceof NotConfiguredError ? 'needs API key' : 'error'
      if (status === 'error') anyFailure = true
      db.prepare('UPDATE sources SET last_run = ?, last_status = ?, last_error = ? WHERE id = ?')
        .run(now(), status, run.error, source.id)
    }
    db.prepare('INSERT INTO scraper_runs (ts, source_id, source_name, found, added, queued, error) VALUES (?,?,?,?,?,?,?)')
      .run(run.ts, run.source_id, run.source_name, run.found, run.added, run.queued, run.error)
    summary.push(run)
  }

  log('system', `scrape (${trigger})`, summary.map(r => `${r.source_name}: ${r.error ? 'ERR' : `${r.added} published, ${r.queued} queued`}`).join('; '))
  if (anyFailure) notifyAdmin(summary.filter(r => r.error))
  return summary
}

function notifyAdmin(failures) {
  // Email alert stub: wire to your transactional email provider on deploy.
  // Failures are always visible in Admin -> Sources & health regardless.
  console.error(`[admin-alert to ${process.env.ADMIN_NOTIFY_EMAIL || 'unset'}] source failures:`,
    failures.map(f => `${f.source_name}: ${f.error}`).join(' | '))
}
