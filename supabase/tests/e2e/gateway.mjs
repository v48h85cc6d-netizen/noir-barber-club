// LOCAL TEST ONLY — never deploy. A tiny stand-in for a Supabase project's API gateway so the
// real website build can be tested in Supabase mode without a Supabase project:
//   /rest/v1/*  → PostgREST (the real API server Supabase uses) on the local test database
//   /auth/v1/*  → a minimal mock of Supabase Auth (password sign-in, refresh, user, logout)
// Users and their passwords come from the environment (random per test run, see stack.sh);
// nothing here is a real credential. Usage: node gateway.mjs  (env: see stack.sh)
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import http from 'node:http'

const PORT = Number(process.env.GATEWAY_PORT ?? 54321)
const REST = process.env.REST_URL ?? 'http://127.0.0.1:54329'
const SECRET = process.env.JWT_SECRET ?? ''
const ACCESS_TTL = Number(process.env.ACCESS_TTL ?? 3600)
/** [{ id, email, password }] */
const USERS = JSON.parse(process.env.E2E_USERS ?? '[]')
if (SECRET.length < 32) throw new Error('JWT_SECRET (32+ chars) is required')

const b64 = (b) => Buffer.from(b).toString('base64url')
export function sign(payload, secret = SECRET) {
  const head = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = b64(JSON.stringify(payload))
  return `${head}.${body}.${createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url')}`
}
function verify(token) {
  const [h, p, s] = String(token).split('.')
  if (!h || !p || !s) return null
  const want = createHmac('sha256', SECRET).update(`${h}.${p}`).digest()
  const got = Buffer.from(s, 'base64url')
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null
  const claims = JSON.parse(Buffer.from(p, 'base64url').toString())
  return claims.exp && claims.exp * 1000 < Date.now() ? null : claims
}

export const anonKey = () => sign({ iss: 'supabase-local-test', role: 'anon', iat: 1700000000, exp: 4102444800 })

if (process.argv[2] === '--anon-key') {
  process.stdout.write(anonKey())
  process.exit(0)
}

const ANON = anonKey()
const refreshTokens = new Map() // token → { userId, sessionId }
const revoked = new Set() // session ids ended by logout

const userJson = (u, now = new Date().toISOString()) => ({
  id: u.id,
  aud: 'authenticated',
  role: 'authenticated',
  email: u.email,
  email_confirmed_at: '2026-01-01T00:00:00Z',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: {},
  identities: [],
  created_at: '2026-01-01T00:00:00Z',
  updated_at: now,
  last_sign_in_at: now,
})

function session(u, sessionId = randomUUID()) {
  const now = Math.floor(Date.now() / 1000)
  const access = sign({ aud: 'authenticated', exp: now + ACCESS_TTL, iat: now, iss: `http://127.0.0.1:${PORT}/auth/v1`, sub: u.id, email: u.email, role: 'authenticated', session_id: sessionId, is_anonymous: false })
  const refresh = randomBytes(24).toString('base64url')
  refreshTokens.set(refresh, { userId: u.id, sessionId })
  return { access_token: access, token_type: 'bearer', expires_in: ACCESS_TTL, expires_at: now + ACCESS_TTL, refresh_token: refresh, user: userJson(u) }
}

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'content-type': 'application/json', ...headers })
  res.end(body === undefined ? '' : JSON.stringify(body))
}
const authError = (res, status, code, msg) => send(res, status, { code: status, error_code: code, msg, error: code, error_description: msg })
const readBody = (req) =>
  new Promise((resolve) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => resolve(Buffer.concat(chunks)))
  })

async function auth(req, res, url) {
  const path = url.pathname.replace(/^\/auth\/v1/, '')
  const body = req.method === 'POST' ? JSON.parse((await readBody(req)).toString() || '{}') : {}
  if (path === '/token' && url.searchParams.get('grant_type') === 'password') {
    const u = USERS.find((x) => x.email === String(body.email ?? '').toLowerCase())
    if (!u || u.password !== body.password) return authError(res, 400, 'invalid_credentials', 'Invalid login credentials')
    return send(res, 200, session(u))
  }
  if (path === '/token' && url.searchParams.get('grant_type') === 'refresh_token') {
    const r = refreshTokens.get(body.refresh_token)
    if (!r || revoked.has(r.sessionId)) return authError(res, 400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found')
    refreshTokens.delete(body.refresh_token)
    return send(res, 200, session(USERS.find((x) => x.id === r.userId), r.sessionId))
  }
  const claims = verify((req.headers.authorization ?? '').replace(/^Bearer /i, ''))
  if (path === '/user' && req.method === 'GET') {
    if (!claims || claims.role !== 'authenticated' || revoked.has(claims.session_id)) return authError(res, 403, 'bad_jwt', 'invalid JWT')
    return send(res, 200, userJson(USERS.find((x) => x.id === claims.sub)))
  }
  if (path === '/logout') {
    if (claims?.session_id) revoked.add(claims.session_id)
    res.writeHead(204)
    return res.end()
  }
  return authError(res, 404, 'not_found', `mock auth: ${req.method} ${path} is not implemented`)
}

async function rest(req, res, url) {
  const token = (req.headers.authorization ?? '').replace(/^Bearer /i, '') || ANON
  const claims = verify(token)
  // like Supabase: a revoked session's token is no longer accepted
  if (claims?.session_id && revoked.has(claims.session_id)) return send(res, 401, { code: 'PGRST301', message: 'JWT expired' })
  const headers = { ...req.headers, authorization: `Bearer ${token}`, 'x-forwarded-for': req.headers['x-test-ip'] ?? req.socket.remoteAddress ?? '127.0.0.1' }
  delete headers.host
  delete headers['content-length']
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await readBody(req)
  const r = await fetch(`${REST}${url.pathname.replace(/^\/rest\/v1/, '')}${url.search}`, { method: req.method, headers, body })
  const out = Buffer.from(await r.arrayBuffer())
  const pass = {}
  for (const h of ['content-type', 'content-range', 'preference-applied']) if (r.headers.get(h)) pass[h] = r.headers.get(h)
  res.writeHead(r.status, pass)
  res.end(out)
}

http
  .createServer(async (req, res) => {
    res.setHeader('access-control-allow-origin', req.headers.origin ?? '*')
    res.setHeader('access-control-allow-credentials', 'true')
    res.setHeader('access-control-allow-headers', 'authorization, apikey, content-type, x-client-info, prefer, accept, accept-profile, content-profile, range, x-supabase-api-version, x-test-ip')
    res.setHeader('access-control-allow-methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS')
    res.setHeader('access-control-expose-headers', 'content-range, x-supabase-api-version')
    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      return res.end()
    }
    const url = new URL(req.url, `http://${req.headers.host}`)
    // like Supabase's gateway: every request must carry the project's public key
    if (req.headers.apikey !== ANON) return send(res, 401, { message: 'Invalid API key' })
    try {
      if (url.pathname.startsWith('/auth/v1/')) return await auth(req, res, url)
      if (url.pathname.startsWith('/rest/v1/')) return await rest(req, res, url)
      return send(res, 404, { message: 'not found' })
    } catch (e) {
      return send(res, 502, { message: String(e?.message ?? e) })
    }
  })
  .listen(PORT, '127.0.0.1', () => console.log(`gateway on http://127.0.0.1:${PORT}`))
