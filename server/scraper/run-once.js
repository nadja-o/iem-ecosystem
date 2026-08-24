// Manual one-off scrape from the command line: `npm run scrape`
import { runScrape } from './index.js'
const summary = await runScrape({ trigger: 'manual-cli' })
console.table(summary.map(r => ({ source: r.source_name, found: r.found, published: r.added, queued: r.queued, error: r.error || '' })))
process.exit(0)
