import { chromium } from 'playwright-core'
import { mkdirSync } from 'fs'

const out = new URL('../shots', import.meta.url).pathname
mkdirSync(out, { recursive: true })
const base = 'http://localhost:3000'
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] })

async function run(name, viewport) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))

  await page.goto(base + '/'); await page.waitForTimeout(900)
  await page.screenshot({ path: `${out}/${name}-events.png`, fullPage: true })

  await page.goto(base + '/deadlines'); await page.waitForTimeout(700)
  await page.screenshot({ path: `${out}/${name}-deadlines.png`, fullPage: true })

  await page.goto(base + '/submit'); await page.waitForTimeout(500)
  await page.screenshot({ path: `${out}/${name}-submit.png`, fullPage: name === 'desktop' })

  // admin flow
  await page.goto(base + '/admin'); await page.waitForTimeout(500)
  await page.fill('input[type=email]', 'admin@iem-ecosystem.example')
  await page.fill('input[type=password]', 'change-me-please')
  await page.screenshot({ path: `${out}/${name}-admin-login.png` })
  await page.click('button:has-text("Sign in")'); await page.waitForTimeout(900)
  await page.screenshot({ path: `${out}/${name}-admin-queue.png`, fullPage: true })
  await page.click('button:has-text("Sources & health")'); await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/${name}-admin-sources.png`, fullPage: true })
  await page.click('button:has-text("CSV import")'); await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/${name}-admin-import.png` })
  await ctx.close()
  return errors
}

const m = await run('mobile', { width: 390, height: 844 })
const d = await run('desktop', { width: 1280, height: 800 })
console.log('mobile JS errors:', m.length ? m : 'none')
console.log('desktop JS errors:', d.length ? d : 'none')
await browser.close()
