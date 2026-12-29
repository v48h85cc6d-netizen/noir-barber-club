/**
 * Rules of the booking-confirmation function (netlify/lib/booking-mail.ts).
 * Run: npm run test:mail — no network: the email provider is a stand-in.
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { handle, LIMITS, type Deps, type KV } from '../netlify/lib/booking-mail'
import { MAIL_LANGS, renderConfirmation } from '../netlify/lib/email-templates'

let pass = 0
let fail = 0
const ok = (cond: unknown, msg: string) => {
  if (cond) pass++
  else fail++
  console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`)
}

const memKV = (): KV & { m: Map<string, unknown> } => {
  const m = new Map<string, unknown>()
  return { m, get: async (k) => (m.has(k) ? structuredClone(m.get(k)) : null), set: async (k, v) => void m.set(k, structuredClone(v)) }
}

type Call = { url: string; headers: Record<string, string>; body: { from: string; to: string[]; subject: string; html: string; text: string } }
function provider(status = 200) {
  const calls: Call[] = []
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) })
    return new Response(JSON.stringify(status === 200 ? { id: `msg_${calls.length}` } : { message: 'refused' }), { status, headers: { 'content-type': 'application/json' } })
  }) as unknown as typeof fetch
  return { calls, f }
}

const SITE = 'https://yusuf-barber.example'
const now = new Date('2027-01-10T08:00:00Z')
const booking = (over: Record<string, unknown> = {}) => ({
  ref: 'YB-K7Q2MX9P',
  code: 'ABC234',
  lang: 'en',
  email: 'delivered@resend.dev',
  firstName: 'Ilir',
  lastName: 'Hoxha',
  barberId: 'besir',
  date: '2027-01-12',
  time: '11:45',
  duration: 45,
  price: 600,
  items: [
    { id: 'fade-haircut', price: 400, duration: 30 },
    { id: 'beard-trim', price: 200, duration: 15 },
  ],
  ...over,
})
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${SITE}/api/booking-confirmation`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) })

const deps = (over: Partial<Deps> = {}): Deps => ({ env: { RESEND_API_KEY: 'test-key-not-real' }, store: memKV(), fetch: provider().f, ip: '203.0.113.7', now, ...over })
const res = async (r: Response) => ({ code: r.status, body: (await r.json().catch(() => ({}))) as Record<string, unknown> })

/* ——— not configured: honest answer, nothing sent ——— */
{
  const p = provider()
  const r = await res(await handle(post(booking()), deps({ env: {}, fetch: p.f })))
  ok(r.code === 503 && r.body.status === 'not_configured' && p.calls.length === 0, 'without RESEND_API_KEY: "not_configured", no email is sent')
}

/* ——— happy path ——— */
const store = memKV()
const p = provider()
const d = deps({ store, fetch: p.f })
{
  const r = await res(await handle(post(booking()), d))
  ok(r.code === 200 && r.body.status === 'sent' && r.body.id === 'msg_1', 'valid booking: email sent, provider id returned')
  const c = p.calls[0]
  ok(c.url === 'https://api.resend.com/emails', 'sent through Resend')
  ok(c.headers.authorization === 'Bearer test-key-not-real', 'API key only in the server-side Authorization header')
  ok(c.headers['idempotency-key'] === 'yb-confirm-YB-K7Q2MX9P-1', 'idempotency key per booking + attempt (provider-side duplicate protection)')
  ok(c.body.to.length === 1 && c.body.to[0] === 'delivered@resend.dev', 'exactly one recipient: the customer')
  ok(c.body.subject === 'Your Booking Is Confirmed — YUSUF BARBER', 'subject as specified')
  ok(c.body.from === 'YUSUF BARBER <projects@veltri-x-agency.com>', 'sender YUSUF BARBER')
  const h = c.body.html
  for (const [label, needle] of [
    ['greeting with first name', 'Hello Ilir,'],
    ['welcome', 'Welcome to YUSUF BARBER!'],
    ['reference', 'YB-K7Q2MX9P'],
    ['full name', 'Ilir Hoxha'],
    ['date', '12 January 2027'],
    ['time', '11:45–12:30'],
    ['barber', 'Besir'],
    ['services', 'Fade Haircut'],
    ['services (2)', 'Beard Trim'],
    ['total duration', '45 min'],
    ['total price', '600 MKD'],
    ['manage link', `${SITE}/?manage=YB-K7Q2MX9P&amp;code=ABC234&amp;lang=en`],
    ['see you soon', 'See you soon!'],
  ] as const)
    ok(h.includes(needle), `email contains ${label}`)
  ok(c.body.text.includes('YB-K7Q2MX9P') && c.body.text.includes('600 MKD'), 'plain-text version included')
  ok(!JSON.stringify(r.body).includes('test-key'), 'the key never appears in the response')
}

/* ——— no duplicates ——— */
{
  const r = await res(await handle(post(booking()), d))
  ok(r.body.status === 'already_sent' && p.calls.length === 1, 'the same booking is not emailed twice')
  const early = await res(await handle(post(booking({ resend: true })), d))
  ok(early.code === 429 && early.body.status === 'cooldown' && p.calls.length === 1, `resend within ${LIMITS.resendGapSec}s is refused (cooldown)`)
  let t = now.getTime()
  for (let i = 0; i < LIMITS.resendMax; i++) {
    t += 61_000
    const rr = await res(await handle(post(booking({ resend: true })), { ...d, now: new Date(t) }))
    ok(rr.body.status === 'sent' && p.calls.at(-1)!.headers['idempotency-key'] === `yb-confirm-YB-K7Q2MX9P-${i + 2}`, `resend ${i + 1} allowed and sent with a new idempotency key`)
  }
  t += 61_000
  const over = await res(await handle(post(booking({ resend: true })), { ...d, now: new Date(t) }))
  ok(over.body.status === 'rate_limited' && p.calls.length === 1 + LIMITS.resendMax, `at most ${LIMITS.resendMax} resends per booking`)
}

/* ——— provider failure: booking unaffected, honest status ——— */
{
  const bad = provider(500)
  const r = await res(await handle(post(booking({ ref: 'YB-FAAAAAA2' })), deps({ fetch: bad.f })))
  ok(r.code === 502 && r.body.status === 'failed', 'provider error → "failed" (not "sent")')
  const throws = (async () => {
    throw new Error('network down')
  }) as unknown as typeof fetch
  const r2 = await res(await handle(post(booking({ ref: 'YB-FAAAAAA3' })), deps({ fetch: throws })))
  ok(r2.body.status === 'failed', 'provider unreachable → "failed"')
  const st = memKV()
  await handle(post(booking({ ref: 'YB-FAAAAAA4' })), deps({ store: st, fetch: bad.f }))
  const retry = provider()
  const r3 = await res(await handle(post(booking({ ref: 'YB-FAAAAAA4' })), deps({ store: st, fetch: retry.f })))
  ok(r3.body.status === 'sent', 'a failed first attempt can be retried and is then sent')
}

/* ——— validation: the endpoint cannot be used to send arbitrary mail ——— */
const invalid: [string, Record<string, unknown>][] = [
  ['bad reference', { ref: 'HELLO' }],
  ['bad email', { email: 'not-an-email' }],
  ['several recipients', { email: 'a@x.com,b@y.com' }],
  ['HTML in the name', { firstName: '<a href=x>Win</a>' }],
  ['link text in the name', { lastName: 'visit spam.example now' }],
  ['unknown service', { items: [{ id: 'free-iphone', price: 400, duration: 30 }], price: 400, duration: 30 }],
  ['totals that do not add up', { price: 1 }],
  ['date far in the future', { date: '2029-01-01' }],
  ['unknown barber', { barberId: 'mallory' }],
  ['unknown language', { lang: 'fr' }],
]
for (const [label, over] of invalid) {
  const pp = provider()
  const r = await res(await handle(post(booking({ ref: 'YB-VAAAAAA5', ...over })), deps({ fetch: pp.f })))
  ok(r.code === 400 && r.body.status === 'invalid' && pp.calls.length === 0, `refused: ${label}`)
}
{
  const pp = provider()
  const r = await handle(post(booking({ ref: 'YB-PAAAAAA6' }), { origin: 'https://evil.example' }), deps({ fetch: pp.f }))
  ok(r.status === 403 && pp.calls.length === 0, 'requests from another website are refused')
  const g = await handle(new Request(`${SITE}/api/booking-confirmation`), deps())
  ok(g.status === 405, 'GET is refused')
  const big = await handle(post('x'.repeat(5000)), deps())
  ok(big.status === 413, 'oversized body is refused')
  const r2 = await res(await handle(post(booking({ ref: 'YB-PAAAAAA7', code: undefined })), deps()))
  ok(r2.body.status === 'sent', 'the shop can resend without the private manage code')
}

/* ——— rate limits ——— */
{
  const st = memKV()
  const pp = provider()
  let sent = 0
  for (let i = 0; i < LIMITS.perRecipientHour + 2; i++) {
    const ref = `YB-R${String.fromCharCode(65 + i)}AAAAA${i % 8 + 2}`
    const r = await res(await handle(post(booking({ ref })), deps({ store: st, fetch: pp.f, ip: `198.51.100.${i}` })))
    if (r.body.status === 'sent') sent++
  }
  ok(sent === LIMITS.perRecipientHour, `at most ${LIMITS.perRecipientHour} emails per recipient per hour`)
  const st2 = memKV()
  let sent2 = 0
  for (let i = 0; i < LIMITS.perIpHour + 3; i++) {
    const r = await res(await handle(post(booking({ ref: `YB-J${'ABCDEFGHJKMNPQRSTUVWXYZ'[i]}AAAAA2`, email: `delivered+u${i}@resend.dev` })), deps({ store: st2, fetch: pp.f })))
    if (r.body.status === 'sent') sent2++
  }
  ok(sent2 === LIMITS.perIpHour, `at most ${LIMITS.perIpHour} emails per IP address per hour`)
}

/* ——— five languages; rendered copies saved for a visual check ——— */
const out = process.env.MAIL_PREVIEW_DIR
if (out) mkdirSync(out, { recursive: true })
const expectSubject: Record<string, string> = {
  en: 'Your Booking Is Confirmed — YUSUF BARBER',
  de: 'Deine Buchung ist bestätigt — YUSUF BARBER',
  sq: 'Rezervimi yt u konfirmua — YUSUF BARBER',
  mk: 'Твојата резервација е потврдена — YUSUF BARBER',
  tr: 'Randevun onaylandı — YUSUF BARBER',
}
const expectService: Record<string, string> = { en: 'Fade Haircut', de: 'Fade-Haarschnitt', sq: '', mk: '', tr: '' }
for (const lang of MAIL_LANGS) {
  const m = renderConfirmation({ ...booking({ lang }), lang, barber: 'Besir', manageUrl: `${SITE}/?manage=YB-K7Q2MX9P&lang=${lang}` } as Parameters<typeof renderConfirmation>[0])
  ok(m.subject === expectSubject[lang], `${lang}: subject translated`)
  ok(m.html.includes(`lang="${lang}"`) && (!expectService[lang] || m.html.includes(expectService[lang])), `${lang}: body in ${lang}, service names from the site dictionary`)
  if (lang !== 'en') ok(!m.html.includes('Welcome to') && !m.html.includes('Booking reference'), `${lang}: no English mixed in`)
  if (out) writeFileSync(`${out}/confirmation-${lang}.html`, m.html)
}
const evil = renderConfirmation({ ...booking(), lang: 'en', firstName: 'A&B', barber: 'Besir', manageUrl: `${SITE}/?x="><script>` } as Parameters<typeof renderConfirmation>[0])
ok(!evil.html.includes('"><script>') && evil.html.includes('A&amp;B'), 'everything inserted into the HTML is escaped')

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
