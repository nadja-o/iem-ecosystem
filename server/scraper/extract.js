// AI extraction step: turn messy page text / captions into structured listing fields.
// Uses the Anthropic API when ANTHROPIC_API_KEY is set; otherwise falls back to a
// conservative heuristic extractor that yields low-confidence items for the review queue.

const AI_MODEL = process.env.AI_MODEL || 'claude-sonnet-4-5'

const SCHEMA_HINT = `Return ONLY a JSON array (no prose). Each element:
{
 "kind": "event"|"deadline",
 "title": str, "organiser": str, "description": "1-3 sentences",
 "type_tags": subset of ["hackathon","founder networking","pub night or social","pitch event","VC or investor panel","accelerator or Demo Day","fireside chat","workshop","industry-specific: climate tech","industry-specific: fintech","industry-specific: healthtech","industry-specific: other","other"],
 "date_start": "YYYY-MM-DD"|null, "time_start": "HH:MM"|null, "time_end": "HH:MM"|null,
 "venue": str, "area": "London area"|"", "online_or_hybrid": "In person"|"Online"|"Hybrid",
 "cost": "Free"|"Paid £X"|"Paid",
 "registration_link": absolute URL or null,
 "deadline_date": "YYYY-MM-DD"|null, "programme_dates": str, "remote_allowed": bool|null, "eligibility": str,
 "extraction_confidence": 0..1  // your certainty the fields are correct
}
Only include items genuinely relevant to startup founders / aspiring founders (hackathons, founder networking, pitch events, VC panels, accelerators, workshops, startup socials). Skip career fairs and unrelated academic seminars. Events must be in London or London-based hybrid; deadlines may be international if remote participation is allowed. Never invent dates or links — use null and lower confidence instead.`

export async function aiExtract(text, context = '') {
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) return heuristicExtract(text, context)
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: AI_MODEL, max_tokens: 4000,
        messages: [{
          role: 'user',
          content: `Extract startup-ecosystem event/deadline listings from the following content.\nContext: ${context}\nToday's date: ${new Date().toISOString().slice(0, 10)}\n\n${SCHEMA_HINT}\n\n=== CONTENT START ===\n${String(text).slice(0, 30000)}\n=== CONTENT END ===`
        }]
      })
    })
    if (!res.ok) throw new Error(`Anthropic API ${res.status}`)
    const data = await res.json()
    const out = data.content?.map(c => c.text || '').join('') || '[]'
    const jsonStart = out.indexOf('[')
    const items = JSON.parse(out.slice(jsonStart, out.lastIndexOf(']') + 1))
    return Array.isArray(items) ? items : []
  } catch (e) {
    // fall back rather than lose the item entirely
    const items = heuristicExtract(text, context)
    items.forEach(i => { i._ai_error = String(e.message) })
    return items
  }
}

// Very conservative fallback: finds a date and a link, emits one low-confidence item.
export function heuristicExtract(text, context = '') {
  const t = String(text)
  const dateMatch = t.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/) ||
    t.match(/\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/i)
  const linkMatch = t.match(/https?:\/\/[^\s"'<>)]+/)
  if (!dateMatch && !linkMatch) return []
  let iso = null
  if (dateMatch) {
    if (dateMatch[0].includes('-')) iso = dateMatch[0]
    else {
      const months = ['january','february','march','april','may','june','july','august','september','october','november','december']
      const m = months.indexOf(dateMatch[2].toLowerCase()) + 1
      iso = `${dateMatch[3]}-${String(m).padStart(2, '0')}-${String(dateMatch[1]).padStart(2, '0')}`
    }
  }
  const title = (t.split('\n').map(s => s.trim()).find(s => s.length > 8 && s.length < 120) || context || 'Untitled item').slice(0, 120)
  return [{
    kind: 'event', title, organiser: context, description: t.slice(0, 200).replace(/\s+/g, ' ').trim(),
    type_tags: ['other'], date_start: iso, time_start: null, time_end: null,
    venue: '', area: '', online_or_hybrid: 'In person', cost: 'Free',
    registration_link: linkMatch ? linkMatch[0] : null,
    deadline_date: null, programme_dates: '', remote_allowed: null, eligibility: '',
    extraction_confidence: 0.3
  }]
}
