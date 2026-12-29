/**
 * Booking confirmation email — browser side.
 *
 * Called only AFTER a booking was saved. Posts the booking to the server
 * function (/api/booking-confirmation), which holds the email-provider key and
 * sends the email. The outcome is stored on the appointment (`mail`), so the
 * dashboards show it and the same booking is never sent twice by accident.
 * The browser never sees an API key.
 */
import type { MailStatus } from '../admin/data/types'
import { readDb, updateDb } from '../demo/db'

export const MAIL_ENDPOINT = '/api/booking-confirmation'

export type MailOutcome =
  | { kind: 'sent'; to: string }
  | { kind: 'already_sent'; to: string }
  | { kind: 'not_configured' }
  | { kind: 'failed' }
  | { kind: 'cooldown'; retryAfter: number }
  | { kind: 'rate_limited' }
  | { kind: 'no_email' }

const inFlight = new Map<string, Promise<MailOutcome>>()

function setMail(apptId: string, patch: (m: MailStatus | undefined) => MailStatus) {
  updateDb((d) => {
    const a = d.appointments.find((x) => x.id === apptId)
    if (a) a.mail = patch(a.mail)
  })
}

/**
 * Send the confirmation for a saved appointment. `resend` = the customer or the
 * shop asked for it again. Without `resend`, an email that was already sent is
 * not sent again.
 */
export function sendConfirmation(apptId: string, code: string | undefined, opts: { resend?: boolean; lang?: string } = {}): Promise<MailOutcome> {
  const key = `${apptId}:${opts.resend ? 'r' : 'f'}`
  const running = inFlight.get(key)
  if (running) return running
  const p = doSend(apptId, code, !!opts.resend, opts.lang).finally(() => inFlight.delete(key))
  inFlight.set(key, p)
  return p
}

async function doSend(apptId: string, code: string | undefined, resend: boolean, fallbackLang?: string): Promise<MailOutcome> {
  const d = readDb()
  const a = d.appointments.find((x) => x.id === apptId)
  const c = a && d.clients.find((x) => x.id === a.clientId)
  if (!a || !c?.email) return { kind: 'no_email' }
  if (!resend && a.mail?.status === 'sent') return { kind: 'already_sent', to: a.mail.to }

  const to = c.email
  const start = new Date(a.start)
  const pad = (n: number) => String(n).padStart(2, '0')
  const body = {
    ref: a.ref,
    ...(code ? { code } : {}),
    // the customer's booking language; shop-made bookings use the dashboard language
    lang: a.lang ?? fallbackLang ?? 'en',
    email: to,
    firstName: c.firstName,
    lastName: c.lastName,
    barberId: a.barberId,
    date: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`,
    time: `${pad(start.getHours())}:${pad(start.getMinutes())}`,
    duration: a.duration,
    price: a.price,
    items: a.items.map((i) => ({ id: i.serviceId, price: i.price, duration: i.duration })),
    resend,
  }
  const now = () => new Date().toISOString()
  setMail(apptId, (m) => ({ to, status: 'sending', at: now(), sent: m?.sent ?? 0, ...(m?.id ? { id: m.id } : {}) }))

  let res: { status?: string; id?: string; count?: number; retryAfter?: number } = {}
  try {
    const r = await fetch(MAIL_ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    // a host without the function (e.g. `npm run dev`) answers with HTML or 404: no email service here
    res = (r.headers.get('content-type') ?? '').includes('application/json') ? await r.json() : { status: r.status === 404 || r.status === 200 ? 'not_configured' : 'failed' }
  } catch {
    res = { status: 'failed' }
  }

  const finish = (state: MailStatus['status'], extra: Partial<MailStatus> = {}) =>
    setMail(apptId, (m) => ({ to, status: state, at: now(), sent: m?.sent ?? 0, ...(m?.id ? { id: m.id } : {}), ...extra }))

  switch (res.status) {
    case 'sent':
      finish('sent', { sent: res.count ?? 1, id: res.id })
      return { kind: 'sent', to }
    case 'already_sent':
      finish('sent', { sent: res.count ?? 1 })
      return { kind: 'already_sent', to }
    case 'not_configured':
      finish('not_configured')
      return { kind: 'not_configured' }
    case 'cooldown':
      finish(a.mail?.status === 'sent' || (a.mail?.sent ?? 0) > 0 ? 'sent' : 'failed')
      return { kind: 'cooldown', retryAfter: res.retryAfter ?? 60 }
    case 'rate_limited':
      finish((a.mail?.sent ?? 0) > 0 ? 'sent' : 'failed')
      return { kind: 'rate_limited' }
    default:
      finish((a.mail?.sent ?? 0) > 0 && resend ? 'sent' : 'failed')
      return { kind: 'failed' }
  }
}
