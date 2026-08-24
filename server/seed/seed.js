// Seeds the database with researched real listings (server/seed/research.json)
// plus the programme's own IEM entries and the default source list.
// Run: npm run seed   (idempotent: skips existing dedupe keys)
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { db, uid, now, dedupeKey, log } from '../db.js'
import { validateListing } from '../lib/validate.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const research = JSON.parse(readFileSync(join(__dirname, 'research.json'), 'utf8'))

const insert = db.prepare(`INSERT INTO listings (id, kind, title, organiser, category, type_tags, description, date_start, time_start, time_end,
  venue, area, online_or_hybrid, cost, registration_link, deadline_date, programme_dates, remote_allowed, eligibility,
  source, source_url, date_added, status, confidence, dedupe_key)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)

let added = 0, queued = 0, skipped = 0
function addListing(raw, { source = 'auto-scraped', forceStatus = null } = {}) {
  const { ok, listing } = validateListing(raw)
  const key = dedupeKey(listing.title, listing.date_start || listing.deadline_date)
  if (db.prepare('SELECT 1 FROM listings WHERE dedupe_key = ?').get(key)) { skipped++; return }
  const conf = raw.confidence ?? null
  // publish only when valid + reasonably confident; everything else demos the review queue
  const status = forceStatus || ((ok && (conf == null || conf >= 0.6)) ? 'published' : 'pending review')
  insert.run(uid(), listing.kind, listing.title, listing.organiser || '', listing.category, JSON.stringify(listing.type_tags),
    listing.description || '', listing.date_start || null, listing.time_start || null, listing.time_end || null,
    listing.venue || '', listing.area || '', listing.online_or_hybrid || 'In person', listing.cost || 'Free',
    listing.registration_link || raw.source_url, listing.deadline_date || null, listing.programme_dates || '',
    listing.remote_allowed == null ? null : (listing.remote_allowed ? 1 : 0), listing.eligibility || '',
    source, raw.source_url || '', now(), status, conf, key)
  status === 'published' ? added++ : queued++
}

// --- researched events (London ecosystem unless stated) ---
for (const e of research.events) {
  addListing({ ...e, kind: 'event', category: 'London ecosystem', cost: (e.cost || 'Free').replace(/\s*\(.*\)$/, m => m.includes('paid tiers') ? ' (paid tiers)' : '') })
}
// --- researched deadlines ---
for (const d of research.deadlines) {
  addListing({ ...d, kind: 'deadline', category: 'Programmes and deadlines' })
}

// --- IEM programme's own entries (manual; the team edits these) ---
addListing({
  kind: 'event', title: 'MSc IEM Welcome & Ecosystem Kick-off', organiser: 'MSc IEM programme team',
  category: 'IEM events', type_tags: ['founder networking'],
  description: 'Meet the programme team, the Entrepreneur-in-Residence and your cohort, and get a tour of the IEM entrepreneurship ecosystem. [Placeholder date — programme team to confirm.]',
  date_start: '2026-09-28', time_start: '10:00', venue: 'Imperial Business School', area: 'South Kensington',
  online_or_hybrid: 'In person', cost: 'Free', registration_link: 'https://www.imperial.ac.uk/business-school/',
  confidence: 1
}, { source: 'manual' })
addListing({
  kind: 'event', title: 'IEM Weekend Hackathon', organiser: 'MSc IEM programme team',
  category: 'IEM events', type_tags: ['hackathon', 'pitch event'],
  description: 'Form a team on Friday night, find product-market fit over the weekend, pitch to judges on Sunday. Mentors and coaches on the floor throughout. [Placeholder date — programme team to confirm.]',
  date_start: '2026-11-20', time_start: '18:00', venue: 'Imperial Business School', area: 'South Kensington',
  online_or_hybrid: 'In person', cost: 'Free', registration_link: 'https://www.imperial.ac.uk/business-school/',
  confidence: 1
}, { source: 'manual' })

// --- default source list (editable in Admin -> Sources) ---
const sources = [
  ['eventbrite', 'Eventbrite: London founder & startup search', { keywords: ['startup', 'founder', 'pitch', 'venture capital'], location: 'London', organisers: [], organiser_names: {} }],
  ['luma', 'Luma: London tech calendar', { url: 'https://luma.com/discover/london/tech', name: 'Luma London tech' }],
  ['webpage', 'Imperial Enterprise Lab events', { url: 'https://www.imperialenterpriselab.com/events/', name: 'Imperial Enterprise Lab', default_category: 'Imperial events' }],
  ['instagram', 'Instagram @imperial_ie_club', { handle: 'imperial_ie_club', default_category: 'Imperial events' }],
  ['instagram', 'Instagram @imperialentrepreneurs', { handle: 'imperialentrepreneurs', default_category: 'Imperial events' }],
  ['tiktok', 'TikTok (add handles to follow)', { handle: '' }],
  ['linkedin', 'LinkedIn (add company pages to follow)', { handle: '' }],
  ['deadline-page', 'WE Innovate (Imperial Enterprise Lab)', { url: 'https://www.imperialenterpriselab.com/programmes/we-innovate/', name: 'WE Innovate' }],
  ['deadline-page', 'Venture Catalyst Challenge (VCC)', { url: 'https://www.imperialenterpriselab.com/programmes/vcc/', name: 'VCC' }],
  ['deadline-page', 'EWOR Fellowship', { url: 'https://www.ewor.com/apply', name: 'EWOR' }],
  ['deadline-page', 'Undaunted Greenhouse', { url: 'https://undaunted-hq.org/programmes/the-greenhouse/', name: 'Undaunted Greenhouse' }]
]
const insSrc = db.prepare('INSERT INTO sources (id, type, name, config, enabled) VALUES (?,?,?,?,1)')
const haveSources = db.prepare('SELECT COUNT(*) n FROM sources').get().n
if (haveSources === 0) for (const [type, name, config] of sources) insSrc.run(uid('src'), type, name, JSON.stringify(config))

log('system', 'seed', `${added} published, ${queued} queued for review, ${skipped} skipped (already present)`)
console.log(`Seed complete: ${added} published, ${queued} pending review, ${skipped} skipped; sources: ${haveSources === 0 ? sources.length : 'kept existing'}`)
