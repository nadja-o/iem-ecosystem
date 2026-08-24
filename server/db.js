import Database from 'better-sqlite3'
import { mkdirSync } from 'fs'
import { dirname } from 'path'

const DB_PATH = process.env.DB_PATH || './data/iem.db'
mkdirSync(dirname(DB_PATH), { recursive: true })

export const db = new Database(DB_PATH)
db.pragma('journal_mode = WAL')

db.exec(`
CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('event','deadline')),
  title TEXT NOT NULL,
  organiser TEXT DEFAULT '',
  category TEXT NOT NULL CHECK (category IN ('IEM events','Imperial events','London ecosystem','Programmes and deadlines')),
  type_tags TEXT DEFAULT '[]',           -- JSON array
  description TEXT DEFAULT '',
  date_start TEXT, time_start TEXT, time_end TEXT,
  venue TEXT DEFAULT '', area TEXT DEFAULT '',
  online_or_hybrid TEXT DEFAULT 'In person',
  cost TEXT DEFAULT 'Free',
  registration_link TEXT NOT NULL,
  deadline_date TEXT, programme_dates TEXT DEFAULT '', remote_allowed INTEGER, eligibility TEXT DEFAULT '',
  source TEXT DEFAULT 'manual' CHECK (source IN ('auto-scraped','manual','community-submitted')),
  source_url TEXT DEFAULT '',
  submitter_email TEXT DEFAULT '',       -- never exposed publicly
  date_added TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','pending review','hidden','expired')),
  confidence REAL,
  dedupe_key TEXT
);
CREATE INDEX IF NOT EXISTS idx_listings_status ON listings(status);
CREATE INDEX IF NOT EXISTS idx_listings_dedupe ON listings(dedupe_key);

CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('eventbrite','luma','linkedin','instagram','tiktok','webpage','deadline-page')),
  name TEXT NOT NULL,
  config TEXT DEFAULT '{}',              -- JSON: url/handle/organiser/keywords etc.
  enabled INTEGER DEFAULT 1,
  last_run TEXT, last_status TEXT, last_items INTEGER DEFAULT 0, last_error TEXT
);

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS scraper_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL, source_id TEXT, source_name TEXT,
  found INTEGER DEFAULT 0, added INTEGER DEFAULT 0, queued INTEGER DEFAULT 0, error TEXT
);
`)

// default settings
const defaults = {
  include_keywords: JSON.stringify(['startup', 'founder', 'entrepreneur', 'venture', 'pitch', 'vc', 'investor', 'accelerator', 'incubator', 'hackathon', 'demo day', 'seed', 'angel', 'fundrais']),
  exclude_keywords: JSON.stringify(['career fair', 'careers fair', 'graduate scheme', 'recruitment fair', 'phd defence', 'inaugural lecture']),
  auto_publish_threshold: process.env.AUTO_PUBLISH_THRESHOLD || '0.8'
}
const insSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)')
for (const [k, v] of Object.entries(defaults)) insSetting.run(k, v)

export const now = () => new Date().toISOString().slice(0, 16).replace('T', ' ')
export const today = () => new Date().toISOString().slice(0, 10)
export const uid = (p = 'l') => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`

export function log(actor, action, detail = '') {
  db.prepare('INSERT INTO activity_log (ts, actor, action, detail) VALUES (?,?,?,?)').run(now(), actor, action, String(detail).slice(0, 500))
}

export function getSetting(key) {
  const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(key)
  return r ? r.value : null
}
export function setSetting(key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value)
}

// A listing's dedupe identity: normalised title + (event date | deadline date)
export function dedupeKey(title, date) {
  return `${(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '')}|${date || ''}`
}

// Expire past events and passed deadlines
export function expireOld() {
  const t = today()
  const r1 = db.prepare(`UPDATE listings SET status='expired' WHERE status='published' AND kind='event' AND date_start IS NOT NULL AND date_start < ?`).run(t)
  const r2 = db.prepare(`UPDATE listings SET status='expired' WHERE status='published' AND kind='deadline' AND deadline_date IS NOT NULL AND deadline_date < ?`).run(t)
  const n = r1.changes + r2.changes
  if (n > 0) log('system', 'auto-expire', `${n} listing(s) expired`)
  return n
}
