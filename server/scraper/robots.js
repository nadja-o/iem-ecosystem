// Minimal robots.txt respect: checks Disallow rules for User-agent: * before fetching a path.
const cache = new Map() // origin -> { rules: [paths], ts }
const TTL = 24 * 3600 * 1000

export async function allowedByRobots(url) {
  try {
    const u = new URL(url)
    const origin = u.origin
    let entry = cache.get(origin)
    if (!entry || Date.now() - entry.ts > TTL) {
      let rules = []
      try {
        const res = await fetch(`${origin}/robots.txt`, { signal: AbortSignal.timeout(8000) })
        if (res.ok) {
          const text = await res.text()
          let applies = false
          for (const line of text.split('\n')) {
            const l = line.trim()
            if (/^user-agent:/i.test(l)) applies = /:\s*\*/.test(l)
            else if (applies && /^disallow:/i.test(l)) {
              const p = l.split(':')[1]?.trim()
              if (p) rules.push(p)
            }
          }
        }
      } catch { /* no robots.txt reachable -> assume allowed */ }
      entry = { rules, ts: Date.now() }
      cache.set(origin, entry)
    }
    return !entry.rules.some(r => u.pathname.startsWith(r))
  } catch { return false }
}
