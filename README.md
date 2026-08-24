# IEM Ecosystem

A regularly updated hub of London startup **events** and **application deadlines** for
aspiring founders — built for the MSc IEM cohort. Mobile-first, Imperial brand colours
(no Imperial marks), Fira Sans.

Full stack: **Node/Express + SQLite** backend (persistent database, admin auth, daily
scraper cron) with a **React (Vite)** front-end served by the same process.

## Quick start

```bash
npm install
npm run build      # builds the React client into client/dist
npm run seed       # loads researched real listings + the default source list
cp .env.example .env   # then edit: admin credentials, secrets, API keys
npm start          # http://localhost:3000  (admin at /admin)
```

Default demo credentials (placeholders — CHANGE in .env): `admin@iem-ecosystem.example` / `change-me-please`.

## What's inside

- **Public listings** at `/` (Events) and `/deadlines` (Programmes & deadlines):
  filters for category, type tags, date range, Free/Paid, in-person/online, London
  area, plus keyword search. "This week" and "Closing soon" badges (≤7 days).
  Every card's Register/Apply button opens the organiser's own page in a new tab.
  Past events and passed deadlines auto-expire out of the default view.
- **Public submission form** at `/submit` — always lands in the review queue,
  never auto-published. Submitter email stored but never shown publicly.
- **Admin dashboard** at `/admin`: review queue (approve / edit / reject) fed by
  community submissions and low-confidence scraped items; manual entry
  (auto-publishes); bulk CSV import with exact-column validation, preview,
  dedupe, and publish-or-pending choice (`sample-import.csv` shows the format);
  edit/hide/re-open any listing; source manager (add Instagram/TikTok handles,
  Luma calendars, Eventbrite organisers, programme URLs without code changes);
  activity log; per-source scraper health (last run, items, errors).
- **Scraping engine** (`server/scraper/`): daily cron (`SCRAPE_CRON`) plus
  "Run scrape now" in admin. Adapters for Eventbrite (official API), Luma
  (ICS/page), LinkedIn/Instagram/TikTok (via a scraping provider), generic web
  pages, and programme deadline pages. Respects robots.txt, prefers official
  APIs, normalises + dedupes across sources (same title + date = one listing),
  scores confidence, auto-publishes at/above `AUTO_PUBLISH_THRESHOLD` and queues
  the rest. Items with a missing/invalid registration link or unclear date always
  go to review. Failures are logged per source and trigger an admin alert hook.
- **AI extraction** (`server/scraper/extract.js`): converts messy pages and
  captions to structured listings via the Anthropic API when `ANTHROPIC_API_KEY`
  is set; otherwise a conservative heuristic fallback queues low-confidence items.
- **Relevance filter**: include/exclude keyword lists (editable via
  `/api/admin/settings`) drop career fairs and non-startup content before anything
  auto-ingested is stored.

## API keys (all optional to run; sources activate when set)

| Variable | Enables |
|---|---|
| `EVENTBRITE_TOKEN` | Eventbrite organiser/search ingestion |
| `SCRAPING_API_KEY` + `SCRAPING_API_PROVIDER` | LinkedIn / Instagram / TikTok (best-effort; complete `fetchSocialPosts()` in `server/scraper/adapters.js` for your provider) |
| `ANTHROPIC_API_KEY` | AI extraction (strongly recommended for webpage/deadline/social sources) |

Sources without their key show **"needs API key"** in Admin → Sources & health and
are skipped — nothing breaks.

## Deploying

Needs a small always-on Node host (the cron scraper and SQLite file rule out
purely static hosting): Railway, Render, or Fly all work on their basic tiers.

1. Push this repo to GitHub.
2. Create the service from the repo; build command `npm install && npm run build`,
   start command `npm start`.
3. Add the environment variables from `.env.example` (at minimum: real
   `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SESSION_SECRET`; set `NODE_ENV=production`).
4. Attach a persistent volume and point `DB_PATH` at it (e.g. `/data/iem.db`) so
   the database survives restarts. Run `npm run seed` once via the host's shell.
5. Optional: custom domain via the host's dashboard.

## Operations notes

- The seeded listings were researched in August 2026 and every auto-scraped card
  carries a "check details with the organiser" note; review the queue and refresh
  content before launch week.
- GDPR surface is small by design: submitter emails (hidden, deletable via admin)
  and the admin account. Add a short privacy note in the footer before launch.
- Weekly curation: export your sheet as CSV with the exact header in
  `sample-import.csv` → Admin → CSV import → preview → confirm.
