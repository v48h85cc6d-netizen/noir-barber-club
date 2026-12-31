/**
 * Supabase connection — the single place that knows whether the website runs
 * on the real database or on the browser demo.
 *
 * Mode is decided at build time from two PUBLIC values (Netlify / .env.local):
 *   VITE_SUPABASE_URL       https://<project-ref>.supabase.co
 *   VITE_SUPABASE_ANON_KEY  the publishable key (sb_publishable_…) or the legacy anon key
 * Both set → 'supabase'. Missing → 'demo' (today's behaviour, nothing changes).
 *
 * Never put a service-role / secret key here: everything in VITE_* ends up in
 * the public bundle. Security comes from row-level security and the database
 * functions (supabase/migrations).
 *
 * The client library is loaded on demand, so demo builds and pages that never
 * talk to the database do not download it.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

// (import.meta.env is undefined outside Vite, e.g. in the node test scripts: demo mode)
const env = ((import.meta as { env?: Record<string, string | undefined> }).env ?? {}) as Record<string, string | undefined>
const url = env.VITE_SUPABASE_URL?.trim() ?? ''
const key = env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''

/** Only a real https project URL counts (placeholders from .env.example are ignored). */
const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(url)
export const backendMode: 'supabase' | 'demo' = configured && key.length > 20 && !/your-/.test(key) ? 'supabase' : 'demo'
export const isLive = backendMode === 'supabase'

/** The shop's time zone: every date and time in the database is a business date/time here. */
export const SHOP_TZ = 'Europe/Skopje'

/* ———————————————————————— "Remember me" storage ———————————————————————— */

/** Set by /login before signing in: '1' keeps the session across browser restarts. */
export const REMEMBER_KEY = 'yb.remember'
const remembered = () => {
  try {
    return window.localStorage.getItem(REMEMBER_KEY) === '1'
  } catch {
    return false
  }
}
export function setRemember(on: boolean) {
  try {
    if (on) window.localStorage.setItem(REMEMBER_KEY, '1')
    else window.localStorage.removeItem(REMEMBER_KEY)
  } catch {
    /* storage blocked: the session lasts for this tab */
  }
}

/**
 * Supabase Auth keeps its session where this adapter says:
 * remembered → localStorage (survives restarts), otherwise sessionStorage
 * (ends with the browser session). Only the Supabase tokens are stored —
 * never a password or a password hash.
 */
const memory = new Map<string, string>()
const authStorage = {
  getItem(k: string) {
    try {
      return window.localStorage.getItem(k) ?? window.sessionStorage.getItem(k)
    } catch {
      return memory.get(k) ?? null
    }
  },
  setItem(k: string, v: string) {
    try {
      const keep = remembered()
      ;(keep ? window.localStorage : window.sessionStorage).setItem(k, v)
      ;(keep ? window.sessionStorage : window.localStorage).removeItem(k)
    } catch {
      memory.set(k, v)
    }
  },
  removeItem(k: string) {
    try {
      window.localStorage.removeItem(k)
      window.sessionStorage.removeItem(k)
    } catch {
      /* ignore */
    }
    memory.delete(k)
  },
}

let clientPromise: Promise<SupabaseClient> | null = null

/** The shared client (created once). Throws in demo mode — callers check `isLive` first. */
export function getSupabase(): Promise<SupabaseClient> {
  if (!isLive) return Promise.reject(new Error('Supabase is not configured (demo mode)'))
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(url, key, {
      auth: { storage: authStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'yb.auth' },
      global: { headers: { 'x-client-info': 'yusuf-barber-web' } },
    }),
  )
  return clientPromise
}

/** Public URL of a file in a public storage bucket (barber photos). */
export const storageUrl = (bucket: string, path: string) => `${url.replace(/\/$/, '')}/storage/v1/object/public/${bucket}/${path}`

/* ———————————————————————— errors ———————————————————————— */

/** What went wrong, as one token the screens translate. */
export interface DbError {
  /** our error token (slot_taken, forbidden, rate_limited …), 'network' or 'unknown' */
  token: string
  /** detail of a refusal, e.g. not_yours, day_closed */
  detail?: string
}

/** Turns a PostgREST / Auth / network error into our tokens. */
export function toDbError(e: unknown): DbError {
  const err = (e ?? {}) as { message?: string; code?: string; details?: string; status?: number; name?: string }
  const msg = String(err.message ?? '')
  if (err.name === 'TypeError' || /Failed to fetch|NetworkError|Load failed|fetch failed/i.test(msg)) return { token: 'network' }
  if (err.code === '23P01') return { token: 'slot_taken' }
  if (err.code === '42501' || /row-level security|permission denied/i.test(msg)) return { token: 'forbidden', detail: err.details || undefined }
  if (err.code === 'PGRST301' || err.code === 'PGRST302' || /JWT/i.test(msg)) return { token: 'session_expired' }
  if (/^[a-z_]{3,40}$/.test(msg)) return { token: msg, detail: err.details || undefined }
  return { token: 'unknown' }
}

/* ———————————————————————— time zone ———————————————————————— */

/** Minutes the shop's zone is ahead of UTC at that instant. */
function zoneOffset(instant: Date, tz = SHOP_TZ) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(instant)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
  return Math.round((asUtc - instant.getTime()) / 60_000)
}

/** "2027-01-04" + "10:30" in the shop's zone → ISO instant. */
export function shopTimeToIso(dateKey: string, time: string, tz = SHOP_TZ) {
  const [y, m, d] = dateKey.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  const guess = Date.UTC(y, m - 1, d, hh, mm)
  let off = zoneOffset(new Date(guess), tz)
  // second pass: correct across a daylight-saving change
  off = zoneOffset(new Date(guess - off * 60_000), tz)
  return new Date(guess - off * 60_000).toISOString()
}

/** An instant → { date: "yyyy-mm-dd", time: "HH:MM" } in the shop's zone. */
export function isoToShop(iso: string, tz = SHOP_TZ) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso))
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` }
}
