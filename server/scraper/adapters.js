// Source adapters. Each returns an array of "raw items": { text, context, base_confidence, source_url }
// which then pass through the AI extraction + relevance filter + dedupe pipeline.
// Adapters throw NotConfiguredError when their API key is missing, so the source
// shows "needs API key" in the admin health view instead of failing silently.

import { allowedByRobots } from './robots.js'
import { aiExtract } from './extract.js'

export class NotConfiguredError extends Error {}

async function httpGet(url) {
  if (!(await allowedByRobots(url))) throw new Error(`robots.txt disallows ${url}`)
  const res = await fetch(url, {
    headers: { 'user-agent': 'IEM-Ecosystem-Bot/1.0 (+student events hub; respectful crawler)' },
    signal: AbortSignal.timeout(20000)
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return res.text()
}

const stripHtml = html => html
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, '\n')
  .replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ')
  .replace(/\n{3,}/g, '\n\n').trim()

/* ---------- Eventbrite (official API preferred) ---------- */
async function eventbrite(source) {
  const token = process.env.EVENTBRITE_TOKEN
  if (!token) throw new NotConfiguredError('EVENTBRITE_TOKEN not set')
  const cfg = JSON.parse(source.config || '{}')
  const items = []
  // by organiser id(s)
  for (const org of cfg.organisers || []) {
    const res = await fetch(`https://www.eventbriteapi.com/v3/organizers/${org}/events/?status=live&expand=venue`, {
      headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000)
    })
    if (!res.ok) throw new Error(`Eventbrite organiser ${org}: HTTP ${res.status}`)
    const data = await res.json()
    for (const e of data.events || []) {
      items.push({
        structured: {
          kind: 'event', title: e.name?.text, organiser: cfg.organiser_names?.[org] || 'Eventbrite organiser',
          description: (e.summary || e.description?.text || '').slice(0, 300),
          date_start: e.start?.local?.slice(0, 10), time_start: e.start?.local?.slice(11, 16), time_end: e.end?.local?.slice(11, 16),
          venue: e.venue?.name || '', area: e.venue?.address?.city || 'London',
          online_or_hybrid: e.online_event ? 'Online' : 'In person',
          cost: e.is_free ? 'Free' : 'Paid',
          registration_link: e.url, extraction_confidence: 0.95
        },
        source_url: e.url, base_confidence: 0.85
      })
    }
  }
  return items
}

/* ---------- Luma (public calendars; ICS or page) ---------- */
function parseICS(ics) {
  const events = []
  for (const block of ics.split('BEGIN:VEVENT').slice(1)) {
    const get = k => (block.match(new RegExp(`${k}[^:]*:(.+)`)) || [])[1]?.trim()
    const dt = get('DTSTART')
    events.push({
      title: get('SUMMARY'), description: (get('DESCRIPTION') || '').slice(0, 300),
      date_start: dt ? `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}` : null,
      time_start: dt && dt.includes('T') ? `${dt.slice(9, 11)}:${dt.slice(11, 13)}` : null,
      venue: get('LOCATION') || '', registration_link: get('URL')
    })
  }
  return events
}

async function luma(source) {
  const cfg = JSON.parse(source.config || '{}')
  const url = cfg.url
  if (!url) throw new Error('Luma source has no url configured')
  const body = await httpGet(url)
  if (url.endsWith('.ics') || body.startsWith('BEGIN:VCALENDAR')) {
    return parseICS(body).filter(e => e.title).map(e => ({
      structured: { kind: 'event', organiser: cfg.name || 'Luma calendar', online_or_hybrid: 'In person', cost: 'Free', area: 'London', extraction_confidence: 0.8, type_tags: [], ...e },
      source_url: url, base_confidence: 0.75
    }))
  }
  // HTML page -> AI extraction
  const extracted = await aiExtract(stripHtml(body), `Luma calendar: ${cfg.name || url}`)
  return extracted.map(s => ({ structured: s, source_url: url, base_confidence: 0.7 }))
}

/* ---------- Social sources via scraping provider (best-effort) ---------- */
async function social(source) {
  const key = process.env.SCRAPING_API_KEY
  if (!key) throw new NotConfiguredError(`SCRAPING_API_KEY not set (needed for ${source.type})`)
  const cfg = JSON.parse(source.config || '{}')
  const provider = process.env.SCRAPING_API_PROVIDER || 'brightdata'
  // Provider-agnostic hook: implement the call for your chosen provider here.
  // Bright Data / Apify both expose "get recent posts for handle" endpoints; the
  // response captions are passed to the AI extraction step below.
  const captions = await fetchSocialPosts(provider, key, source.type, cfg.handle)
  const out = []
  for (const cap of captions) {
    const extracted = await aiExtract(cap.text, `${source.type} post by @${cfg.handle}`)
    extracted.forEach(s => out.push({ structured: s, source_url: cap.url || `https://${source.type}.com/${cfg.handle}`, base_confidence: 0.5 }))
  }
  return out
}

async function fetchSocialPosts(provider, key, platform, handle) {
  // PLACEHOLDER: wire to your scraping provider. Returning [] keeps the source
  // healthy-but-empty until the integration is completed for your account.
  throw new NotConfiguredError(`${platform} adapter: complete fetchSocialPosts() for provider "${provider}" (see README)`)
}

/* ---------- Generic webpage (departments, societies, Enterprise Lab) ---------- */
async function webpage(source) {
  const cfg = JSON.parse(source.config || '{}')
  const body = await httpGet(cfg.url)
  const extracted = await aiExtract(stripHtml(body), cfg.name || cfg.url)
  return extracted.map(s => ({ structured: s, source_url: cfg.url, base_confidence: 0.6 }))
}

/* ---------- Deadline/programme pages ---------- */
async function deadlinePage(source) {
  const cfg = JSON.parse(source.config || '{}')
  const body = await httpGet(cfg.url)
  const extracted = await aiExtract(stripHtml(body), `Programme/accelerator page: ${cfg.name || cfg.url}. Extract as kind=deadline.`)
  return extracted.map(s => ({ structured: { ...s, kind: 'deadline' }, source_url: cfg.url, base_confidence: 0.65 }))
}

export const ADAPTERS = {
  eventbrite,
  luma,
  linkedin: social,
  instagram: social,
  tiktok: social,
  webpage,
  'deadline-page': deadlinePage
}
