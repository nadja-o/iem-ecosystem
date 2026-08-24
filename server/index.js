import express from 'express'
import cookieParser from 'cookie-parser'
import cron from 'node-cron'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { existsSync } from 'fs'
import { router } from './routes.js'
import { expireOld, log } from './db.js'
import { runScrape } from './scraper/index.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '4mb' }))
app.use(cookieParser())

// security headers
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff')
  res.set('X-Frame-Options', 'DENY')
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  next()
})

// naive per-IP rate limit for public write endpoints
const hits = new Map()
app.use('/api/submissions', (req, res, next) => {
  const k = req.ip
  const nowT = Date.now()
  const arr = (hits.get(k) || []).filter(t => nowT - t < 3600_000)
  if (arr.length >= 10) return res.status(429).json({ error: 'Too many submissions. Try again later.' })
  arr.push(nowT); hits.set(k, arr)
  next()
})

app.use('/api', router)

// serve the built client
const dist = join(__dirname, '..', 'client', 'dist')
if (existsSync(dist)) {
  // Cache hashed assets, but never cache HTML so the SPA fallback is always fresh
  // (prevents a stale 404 or old page being served for routes like /admin).
  app.use(express.static(dist, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) res.set('Cache-Control', 'no-store')
    }
  }))
  app.get('*', (req, res) => {
    res.set('Cache-Control', 'no-store')
    res.sendFile(join(dist, 'index.html'))
  })
}

// daily expiry + scrape
expireOld()
const cronExpr = process.env.SCRAPE_CRON || '0 6 * * *'
cron.schedule(cronExpr, () => {
  runScrape({ trigger: 'cron' }).catch(e => log('system', 'scrape crashed', e.message))
})

const port = process.env.PORT || 3000
app.listen(port, () => console.log(`IEM Ecosystem running on :${port} (scrape cron: ${cronExpr})`))
