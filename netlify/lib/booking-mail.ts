/**
 * Server-side booking confirmation email (Netlify Function → Resend).
 *
 * Runs only on the server: the Resend API key is read from the function's
 * environment and never reaches the browser, a response or a log line.
 *
 * Phase 1 has no shared database, so the server cannot look the booking up
 * itself. To keep the endpoint from being used to send arbitrary mail it:
 *  - accepts only POST with a JSON body ≤ 4 KB and, if an Origin header is
 *    present, only from this site's own origin;
 *  - validates every field strictly (reference format, known services, names
 *    of letters only, realistic dates/prices) and builds the whole email from
 *    its own template — no free text from the request is rendered except the
 *    customer's escaped first/last name;
 *  - sends ONE confirmation per booking reference (recorded in Netlify Blobs
 *    + Resend Idempotency-Key), resends only on request, at most 3 times,
 *    60 s apart;
 *  - rate-limits per IP and per recipient address.
 * Phase 2: the function receives only the booking id and reads the booking
 * from Supabase with the service role, so none of the details are trusted from
 * the browser.
 */
import { MAIL_LANGS, renderConfirmation, type MailLang } from './email-templates'

export interface KV {
  get(key: string): Promise<unknown>
  set(key: string, value: unknown): Promise<void>
}

export interface Deps {
  env: Record<string, string | undefined>
  store: KV | null
  fetch: typeof fetch
  ip: string
  now: Date
}

export type MailResponse =
  | { status: 'sent'; id: string; count: number }
  | { status: 'already_sent'; count: number }
  | { status: 'not_configured' }
  | { status: 'failed' }
  | { status: 'invalid'; field: string }
  | { status: 'cooldown'; retryAfter: number }
  | { status: 'rate_limited' }

const SERVICE_IDS = new Set(['fade-haircut', 'classic-haircut', 'beard-trim', 'hair-wash', 'face-mask', 'waxing'])
const BARBERS: Record<string, string> = { yusuf: 'Yusuf', besir: 'Besir' }
export const LIMITS = { maxBody: 4096, resendMax: 3, resendGapSec: 60, perIpHour: 20, perRecipientHour: 6 }

const json = (body: MailResponse, status: number) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

const NAME_CHARS = /^[\p{L}][\p{L}\p{M}' .-]{0,39}$/u
/** letters only — and nothing that looks like a web address ("spam.example") */
const isName = (v: string) => NAME_CHARS.test(v) && !/\p{L}\.\p{L}{2,}/u.test(v) && v.split(/\s+/).length <= 4
const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:.]{2,}$/
const REF = /^YB-[A-HJ-NP-Z2-9]{8}$/
const CODE = /^[A-HJ-NP-Z2-9]{6}$/
const int = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max

interface Payload {
  ref: string
  code?: string
  lang: MailLang
  email: string
  firstName: string
  lastName: string
  barberId: string
  date: string
  time: string
  duration: number
  price: number
  items: { id: string; price: number; duration: number }[]
  resend: boolean
}

export function validate(b: Record<string, unknown>, now: Date): { ok: true; p: Payload } | { ok: false; field: string } {
  const bad = (field: string) => ({ ok: false as const, field })
  if (typeof b.ref !== 'string' || !REF.test(b.ref)) return bad('ref')
  // the private manage code is optional (the shop resends without it; the link then asks for the phone)
  if (b.code !== undefined && b.code !== '' && (typeof b.code !== 'string' || !CODE.test(b.code))) return bad('code')
  if (typeof b.lang !== 'string' || !(MAIL_LANGS as readonly string[]).includes(b.lang)) return bad('lang')
  if (typeof b.email !== 'string' || b.email.length > 120 || !EMAIL.test(b.email.trim())) return bad('email')
  if (typeof b.firstName !== 'string' || !isName(b.firstName.trim())) return bad('firstName')
  if (typeof b.lastName !== 'string' || !isName(b.lastName.trim())) return bad('lastName')
  if (typeof b.barberId !== 'string' || !BARBERS[b.barberId]) return bad('barberId')
  if (typeof b.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)) return bad('time')
  if (typeof b.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return bad('date')
  const day = Date.parse(`${b.date}T00:00:00Z`)
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  // a booking is at most a few weeks ahead (window is configurable up to 60 days); allow yesterday for time zones
  if (!Number.isFinite(day) || day < today - 86_400_000 || day > today + 62 * 86_400_000) return bad('date')
  if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > 6) return bad('items')
  const items: Payload['items'] = []
  for (const i of b.items as Record<string, unknown>[]) {
    if (!i || typeof i.id !== 'string' || !SERVICE_IDS.has(i.id) || !int(i.price, 1, 99_999) || !int(i.duration, 5, 480)) return bad('items')
    if (items.some((x) => x.id === i.id)) return bad('items')
    items.push({ id: i.id, price: i.price as number, duration: i.duration as number })
  }
  const sumP = items.reduce((s, i) => s + i.price, 0)
  const sumD = items.reduce((s, i) => s + i.duration, 0)
  if (!int(b.price, 1, 600_000) || b.price !== sumP) return bad('price')
  if (!int(b.duration, 5, 480) || b.duration !== sumD) return bad('duration')
  return {
    ok: true,
    p: {
      ref: b.ref,
      ...(typeof b.code === 'string' && b.code ? { code: b.code } : {}),
      lang: b.lang as MailLang,
      email: b.email.trim().toLowerCase(),
      firstName: b.firstName.trim(),
      lastName: b.lastName.trim(),
      barberId: b.barberId,
      date: b.date,
      time: b.time,
      duration: sumD,
      price: sumP,
      items,
      resend: b.resend === true,
    },
  }
}

interface SentRecord {
  count: number
  last: string
  to: string
  id: string
}

const hourKey = (now: Date) => now.toISOString().slice(0, 13)
const enc = (s: string) => encodeURIComponent(s)

async function bump(store: KV | null, key: string, limit: number) {
  if (!store) return true
  const n = Number((await store.get(key)) ?? 0)
  if (n >= limit) return false
  await store.set(key, n + 1)
  return true
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: { allow: 'POST' } })
  const self = new URL(req.url)
  const origin = req.headers.get('origin')
  if (origin && origin !== self.origin) return new Response('Forbidden', { status: 403 })

  const raw = await req.text()
  if (raw.length > LIMITS.maxBody) return json({ status: 'invalid', field: 'body' }, 413)
  let body: Record<string, unknown>
  try {
    body = JSON.parse(raw)
  } catch {
    return json({ status: 'invalid', field: 'body' }, 400)
  }
  if (!body || typeof body !== 'object') return json({ status: 'invalid', field: 'body' }, 400)
  const v = validate(body, deps.now)
  if (!v.ok) return json({ status: 'invalid', field: v.field }, 400)
  const p = v.p

  // honest answer when this deployment has no email service
  const key = deps.env.RESEND_API_KEY
  if (!key) return json({ status: 'not_configured' }, 503)

  const store = deps.store
  const sentKey = `sent/${p.ref}`
  const prev = (store ? ((await store.get(sentKey)) as SentRecord | null) : null) ?? null
  if (prev && !p.resend) return json({ status: 'already_sent', count: prev.count }, 200)
  if (prev && p.resend) {
    const since = (deps.now.getTime() - Date.parse(prev.last)) / 1000
    if (since < LIMITS.resendGapSec) return json({ status: 'cooldown', retryAfter: Math.ceil(LIMITS.resendGapSec - since) }, 429)
    if (prev.count > LIMITS.resendMax) return json({ status: 'rate_limited' }, 429)
  }

  const hour = hourKey(deps.now)
  if (!(await bump(store, `ip/${enc(deps.ip)}/${hour}`, LIMITS.perIpHour))) return json({ status: 'rate_limited' }, 429)
  if (!(await bump(store, `to/${enc(p.email)}/${hour}`, LIMITS.perRecipientHour))) return json({ status: 'rate_limited' }, 429)

  const manageUrl = `${self.origin}/?manage=${enc(p.ref)}${p.code ? `&code=${enc(p.code)}` : ''}&lang=${p.lang}`
  const mail = renderConfirmation({ ...p, barber: BARBERS[p.barberId], manageUrl })
  const fromAddr = deps.env.EMAIL_FROM || 'projects@veltri-x-agency.com'
  const fromName = (deps.env.EMAIL_FROM_NAME || 'YUSUF BARBER').replace(/["<>\r\n]/g, '')
  const count = (prev?.count ?? 0) + 1

  let res: Response
  try {
    res = await deps.fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${key}`,
        'content-type': 'application/json',
        // the same booking + attempt is never delivered twice, even if this request is retried
        'idempotency-key': `yb-confirm-${p.ref}-${count}`,
      },
      body: JSON.stringify({
        from: `${fromName} <${fromAddr}>`,
        to: [p.email],
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        tags: [{ name: 'type', value: 'booking_confirmation' }],
      }),
    })
  } catch {
    console.error('booking-confirmation: provider unreachable', p.ref)
    return json({ status: 'failed' }, 502)
  }
  if (res.status === 409) return json({ status: 'already_sent', count: prev?.count ?? 1 }, 200) // same request still in flight
  if (!res.ok) {
    // log the provider's status only — never the key or the request
    console.error('booking-confirmation: provider refused', p.ref, res.status)
    return json({ status: 'failed' }, 502)
  }
  const out = (await res.json().catch(() => ({}))) as { id?: string }
  const record: SentRecord = { count, last: deps.now.toISOString(), to: p.email, id: out.id ?? '' }
  if (store) await store.set(sentKey, record)
  return json({ status: 'sent', id: record.id, count }, 200)
}
