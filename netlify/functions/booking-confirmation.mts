import { getStore } from '@netlify/blobs'
import type { Config, Context } from '@netlify/functions'
import { handle, type KV } from '../lib/booking-mail'

/** POST /api/booking-confirmation — sends (or resends) a booking confirmation email. */
export default async (req: Request, context: Context) => {
  let store: KV | null = null
  try {
    const s = getStore({ name: 'booking-mail', consistency: 'strong' })
    store = {
      get: (k) => s.get(k, { type: 'json' }),
      set: (k, v) => s.setJSON(k, v).then(() => undefined),
    }
  } catch {
    store = null // Blobs unavailable: Resend idempotency keys still prevent duplicates
  }
  return handle(req, {
    env: { RESEND_API_KEY: Netlify.env.get('RESEND_API_KEY'), EMAIL_FROM: Netlify.env.get('EMAIL_FROM'), EMAIL_FROM_NAME: Netlify.env.get('EMAIL_FROM_NAME') },
    store,
    fetch,
    ip: context.ip ?? 'unknown',
    now: new Date(),
  })
}

export const config: Config = { path: '/api/booking-confirmation' }
