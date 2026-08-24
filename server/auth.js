import crypto from 'crypto'

const SECRET = process.env.SESSION_SECRET || 'dev-secret-change-me'
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@iem-ecosystem.example'
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-me-please'

const sign = payload => {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('base64url')
  return `${body}.${mac}`
}
const verify = token => {
  if (!token) return null
  const [body, mac] = token.split('.')
  if (!body || !mac) return null
  const expect = crypto.createHmac('sha256', SECRET).update(body).digest('base64url')
  if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expect))) return null
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString())
  if (payload.exp < Date.now()) return null
  return payload
}

export function loginHandler(req, res) {
  const { email, password } = req.body || {}
  // constant-time-ish comparison
  const okEmail = crypto.timingSafeEqual(Buffer.from(String(email || '').padEnd(64)), Buffer.from(ADMIN_EMAIL.padEnd(64)))
  const okPass = crypto.timingSafeEqual(Buffer.from(String(password || '').padEnd(64)), Buffer.from(ADMIN_PASSWORD.padEnd(64)))
  if (!okEmail || !okPass) return res.status(401).json({ error: 'Invalid credentials' })
  const token = sign({ email: ADMIN_EMAIL, exp: Date.now() + 12 * 3600 * 1000 })
  res.cookie('iem_admin', token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 12 * 3600 * 1000 })
  res.json({ ok: true, email: ADMIN_EMAIL })
}

export function logoutHandler(req, res) {
  res.clearCookie('iem_admin')
  res.json({ ok: true })
}

export function requireAdmin(req, res, next) {
  const payload = verify(req.cookies?.iem_admin)
  if (!payload) return res.status(401).json({ error: 'Not authenticated' })
  req.admin = payload.email
  next()
}
