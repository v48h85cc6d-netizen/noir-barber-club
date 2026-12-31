/**
 * The website's public operations on Supabase (no account; anon key only).
 *
 * Everything goes through the database functions in supabase/migrations
 * (010 booking, 009 availability, 012 reviews), which check the input, the
 * opening hours, the global "No bookings" days, the barber's ON/OFF days,
 * overlaps and the rate limits on the server. Customers' records are never
 * read directly: the anon role has no access to customers or appointments.
 *
 * Small caches (catalog, calendar, reviews) keep the page quick; every write
 * clears the affected cache so the next read is fresh.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { AppointmentStatus } from '../admin/data/types'
import type { BookingError, BookingRequest, CancelResult, CustomerView, LookupResult, Person } from '../demo/bookings'
import type { PublicReview, ReviewError } from '../demo/reviews'
import { getSupabase, isLive, isoToShop, shopTimeToIso, toDbError } from '../lib/supabase'

const rpc = async <T>(name: string, args: Record<string, unknown> = {}): Promise<T> => {
  const sb: SupabaseClient = await getSupabase()
  const { data, error } = await sb.rpc(name, args)
  if (error) throw error
  return data as T
}

/** a tiny cached value with subscribers, for useSyncExternalStore */
function cache<T>(load: () => Promise<T>, ttlMs: number) {
  let value: T | undefined
  let at = 0
  let pending: Promise<T> | null = null
  const subs = new Set<() => void>()
  const get = () => {
    if (Date.now() - at > ttlMs && !pending) void refresh().catch(() => undefined)
    return value
  }
  function refresh() {
    pending ??= load()
      .then((v) => {
        value = v
        at = Date.now()
        subs.forEach((cb) => cb())
        return v
      })
      .catch((e) => {
        // retry after 15 s instead of on every render
        at = Date.now() - ttlMs + 15_000
        throw e
      })
      .finally(() => {
        pending = null
      })
    return pending
  }
  return {
    get,
    refresh,
    invalidate: () => {
      at = 0
      void refresh().catch(() => undefined)
    },
    subscribe: (cb: () => void) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
  }
}

/* ———————————————————————— catalog: active barbers and services ———————————————————————— */

export interface LiveCatalog {
  barbers: { id: string; name: string; years: number; specialty: string; sortOrder: number }[]
  services: { id: string; category: string; duration: number | null; price: number; active: boolean }[]
}

const catalog = cache<LiveCatalog>(async () => {
  const sb = await getSupabase()
  // the anon role may read only these columns, and only active rows (RLS)
  const [b, s] = await Promise.all([
    sb.from('barbers').select('id, display_name, years_experience, specialty, sort_order').eq('active', true).order('sort_order'),
    sb.from('services').select('id, category, duration_minutes, price_mkd, active, sort_order').eq('active', true).order('sort_order'),
  ])
  if (b.error) throw b.error
  if (s.error) throw s.error
  return {
    barbers: (b.data ?? []).map((x) => ({ id: x.id, name: x.display_name, years: x.years_experience, specialty: x.specialty ?? '', sortOrder: x.sort_order })),
    services: (s.data ?? []).map((x) => ({ id: x.id, category: x.category, duration: x.duration_minutes, price: x.price_mkd, active: x.active })),
  }
}, 5 * 60_000)

/** Active barbers and services from the database (undefined until loaded; always undefined in the demo). */
export function useLiveCatalog(): LiveCatalog | undefined {
  const get = () => (isLive ? catalog.get() : undefined)
  return useSyncExternalStore(catalog.subscribe, get, get)
}
export const prefetchCatalog = () => isLive && void catalog.refresh().catch(() => undefined)

/* ———————————————————————— calendar and free times ———————————————————————— */

export type DayReason = 'closed' | 'barber_off' | 'not_working' | null
export type DayMap = Record<string, DayReason>

const dayCaches = new Map<string, ReturnType<typeof cache<DayMap>>>()
function daysOf(barberId: string) {
  let c = dayCaches.get(barberId)
  if (!c) {
    c = cache<DayMap>(async () => {
      const rows = await rpc<{ day: string; bookable: boolean; reason: string | null }[]>('get_bookable_days', { p_barber: barberId })
      return Object.fromEntries(rows.map((r) => [r.day, (r.bookable ? null : r.reason) as DayReason]))
    }, 60_000)
    dayCaches.set(barberId, c)
  }
  return c
}

/** The bookable days (the shop's booking window) of each barber: date key → null (bookable) or the reason. */
export function useLiveDays(barberIds: string[]): Record<string, DayMap | undefined> {
  const key = barberIds.join(',')
  const [, force] = useState(0)
  useEffect(() => {
    if (!isLive) return
    const offs = barberIds.map((id) => daysOf(id).subscribe(() => force((n) => n + 1)))
    barberIds.forEach((id) => daysOf(id).get())
    return () => offs.forEach((off) => off())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return Object.fromEntries(barberIds.map((id) => [id, isLive ? daysOf(id).get() : undefined]))
}

/** Free start times ("HH:MM", shop time) of one barber on one date for the chosen services. */
export async function fetchSlots(barberId: string, date: string, serviceIds: string[]): Promise<string[]> {
  const rows = await rpc<{ slot_start: string }[]>('get_available_slots', { p_barber: barberId, p_date: date, p_service_ids: serviceIds })
  return rows.map((r) => isoToShop(r.slot_start).time)
}

/** Live free times for the date step: refreshed every 30 s and after a failed booking. */
export function useLiveSlots(barberId: string | null, date: string | null, serviceIds: string[], refreshKey = 0) {
  const [state, setState] = useState<{ key: string; times: string[] | null; error: boolean }>({ key: '', times: null, error: false })
  const key = barberId && date && serviceIds.length ? `${barberId}|${date}|${serviceIds.join(',')}` : ''
  useEffect(() => {
    if (!isLive || !key) return
    let alive = true
    const load = () =>
      fetchSlots(barberId!, date!, serviceIds)
        .then((times) => alive && setState({ key, times, error: false }))
        .catch(() => alive && setState((s) => ({ key, times: s.key === key ? s.times : [], error: true })))
    void load()
    const timer = window.setInterval(() => document.visibilityState === 'visible' && void load(), 30_000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, refreshKey])
  return state.key === key ? state : { key, times: null, error: false }
}

/* ———————————————————————— booking ———————————————————————— */

export type LiveBookingResult = { ok: true; start: string; duration: number; price: number } | { ok: false; error: BookingError | 'rate_limited' | 'network' }

const BOOKING_ERRORS: Record<string, BookingError | 'rate_limited' | 'network'> = {
  slot_taken: 'slot_taken',
  too_soon: 'too_soon',
  beyond_window: 'outside_window',
  closed: 'no_bookings',
  barber_off: 'invalid',
  outside_hours: 'invalid',
  no_services: 'service_unavailable',
  invalid: 'invalid_details',
  rate_limited: 'rate_limited',
  network: 'network',
}

export async function createBookingLive(req: BookingRequest): Promise<LiveBookingResult> {
  try {
    const rows = await rpc<{ starts_at: string; duration_minutes: number; total_price_mkd: number }[]>('create_booking', {
      p_barber: req.barberId,
      p_service_ids: req.serviceIds,
      // the date and time the customer picked are the shop's local time
      p_start: shopTimeToIso(req.date, req.time),
      p_first_name: req.firstName.trim(),
      p_last_name: req.lastName.trim(),
      p_phone: req.phone.trim(),
      p_lang: req.lang ?? null,
    })
    const row = rows[0]
    daysOf(req.barberId).invalidate()
    nextChair.invalidate()
    return { ok: true, start: row.starts_at, duration: row.duration_minutes, price: row.total_price_mkd }
  } catch (e) {
    return { ok: false, error: BOOKING_ERRORS[toDbError(e).token] ?? 'invalid' }
  }
}

/* ———————————————————————— "My appointments" (name + phone) ———————————————————————— */

interface FoundRow {
  id: string
  starts_at: string
  ends_at: string
  barber_id: string
  barber_name: string
  services: { service_id: string; price_mkd: number; duration_minutes: number }[] | null
  total_price_mkd: number
  status: AppointmentStatus
  can_cancel: boolean
}

const toView = (r: FoundRow, p: Person): CustomerView => ({
  id: r.id,
  ref: '',
  status: r.status,
  start: new Date(r.starts_at).toISOString(),
  duration: Math.round((Date.parse(r.ends_at) - Date.parse(r.starts_at)) / 60_000),
  price: r.total_price_mkd,
  items: (r.services ?? []).map((x) => ({ serviceId: x.service_id as CustomerView['items'][number]['serviceId'], price: x.price_mkd, duration: x.duration_minutes })),
  barberId: r.barber_id,
  barberName: r.barber_name,
  // the database never returns the customer's stored name: the details just typed are shown
  firstName: p.firstName.trim(),
  lastName: p.lastName.trim(),
  canCancel: r.can_cancel,
})

export async function findMyAppointmentsLive(p: Person): Promise<LookupResult | { ok: false; error: 'network' }> {
  try {
    const rows = await rpc<FoundRow[]>('find_my_appointments', { p_first_name: p.firstName.trim(), p_last_name: p.lastName.trim(), p_phone: p.phone.trim() })
    return { ok: true, appointments: rows.map((r) => toView(r, p)) }
  } catch (e) {
    const t = toDbError(e).token
    return { ok: false, error: t === 'rate_limited' ? 'rate_limited' : t === 'network' ? 'network' : 'invalid' }
  }
}

export async function cancelLive(view: CustomerView, p: Person): Promise<CancelResult | { ok: false; error: 'network' | 'rate_limited' }> {
  try {
    const answer = await rpc<string>('cancel_my_appointment', { p_appointment: view.id, p_first_name: p.firstName.trim(), p_last_name: p.lastName.trim(), p_phone: p.phone.trim() })
    if (answer === 'cancelled') {
      daysOf(view.barberId).invalidate()
      nextChair.invalidate()
      return { ok: true, view: { ...view, status: 'cancelled', canCancel: false, cancelledBy: 'customer' } }
    }
    return { ok: false, error: answer === 'already_cancelled' ? 'already_cancelled' : answer === 'too_late' || answer === 'not_cancellable' ? 'too_late' : 'not_found' }
  } catch (e) {
    const t = toDbError(e).token
    return { ok: false, error: t === 'rate_limited' ? 'rate_limited' : t === 'network' ? 'network' : 'not_found' }
  }
}

/* ———————————————————————— reviews ———————————————————————— */

export async function submitReviewLive(input: { barberId: string; name: string; rating: number; comment: string; lang?: string }): Promise<{ ok: true } | { ok: false; error: ReviewError | 'network' }> {
  try {
    const answer = await rpc<string>('submit_review', { p_barber: input.barberId, p_author_name: input.name, p_rating: input.rating, p_comment: input.comment, p_lang: input.lang ?? null, p_category_ratings: {} })
    if (answer === 'submitted') return { ok: true }
    return { ok: false, error: answer === 'links' ? 'links' : 'duplicate' }
  } catch (e) {
    const t = toDbError(e).token
    return { ok: false, error: t === 'rate_limited' ? 'rate_limited' : t === 'network' ? 'network' : 'invalid' }
  }
}

interface LiveReviews {
  list: PublicReview[]
  /** per barber id, and '' for all: count, average and the 5…1 star distribution */
  stats: Record<string, { count: number; average: number | null; distribution: [number, number, number, number, number] }>
}

const reviews = cache<LiveReviews>(async () => {
  const [rows, stats] = await Promise.all([
    rpc<{ id: string; barber_id: string; author_name: string; rating: number; category_ratings: Record<string, number> | null; comment: string; created_at: string; comment_hidden: boolean }[]>('get_public_reviews', { p_barber: null, p_limit: 200 }),
    rpc<{ barber_id: string; review_count: number; average_rating: number | string | null; distribution: Record<string, number> }[]>('get_review_stats'),
  ])
  const out: LiveReviews['stats'] = {}
  let all = 0
  let sum = 0
  const dAll: [number, number, number, number, number] = [0, 0, 0, 0, 0]
  for (const s of stats) {
    const count = Number(s.review_count)
    const dist = [5, 4, 3, 2, 1].map((k) => Number(s.distribution?.[k] ?? 0)) as [number, number, number, number, number]
    dist.forEach((n, i) => (dAll[i] += n))
    const avg = s.average_rating == null ? null : Math.round(Number(s.average_rating) * 10) / 10
    out[s.barber_id] = { count, average: count ? avg : null, distribution: dist }
    all += count
    sum += count && s.average_rating != null ? Number(s.average_rating) * count : 0
  }
  out[''] = { count: all, average: all ? Math.round((sum / all) * 10) / 10 : null, distribution: dAll }
  return {
    list: rows.map((r) => ({ id: r.id, barberId: r.barber_id, authorName: r.author_name, rating: r.rating, categories: r.category_ratings ?? {}, comment: r.comment, createdAt: r.created_at, hidden: r.comment_hidden, verified: false })),
    stats: out,
  }
}, 2 * 60_000)

export function useLiveReviews(): LiveReviews | undefined {
  const get = () => (isLive ? reviews.get() : undefined)
  return useSyncExternalStore(reviews.subscribe, get, get)
}

/* ———————————————————————— next free chair (homepage) ———————————————————————— */

export type NextChair = { offset: number; date: Date; time: string } | null

const nextChair = cache<NextChair>(async () => {
  const cat = await catalog.refresh()
  const bookable = cat.services.filter((s) => s.duration)
  if (!bookable.length || !cat.barbers.length) return null
  // the service closest to 30 minutes, as in the demo's "next free chair"
  const svc = [...bookable].sort((a, b) => Math.abs(a.duration! - 30) - Math.abs(b.duration! - 30))[0]
  const maps = await Promise.all(cat.barbers.map((b) => daysOf(b.id).refresh().then((m) => [b.id, m] as const)))
  const days = [...new Set(maps.flatMap(([, m]) => Object.keys(m)))].sort().slice(0, 8)
  const today = isoToShop(new Date().toISOString()).date
  for (const day of days) {
    const free = maps.filter(([, m]) => m[day] === null).map(([id]) => id)
    if (!free.length) continue
    const times = (await Promise.all(free.map((id) => fetchSlots(id, day, [svc.id]).catch(() => [] as string[])))).flat().sort()
    if (times.length) {
      const [y, m, d] = day.split('-').map(Number)
      const [ty, tm, td] = today.split('-').map(Number)
      return { offset: Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86_400_000), date: new Date(y, m - 1, d), time: times[0] }
    }
  }
  return null
}, 2 * 60_000)

export function useLiveNextChair(): NextChair | undefined {
  const get = () => (isLive ? nextChair.get() : undefined)
  return useSyncExternalStore(nextChair.subscribe, get, get)
}

/** invalidates the review cache (after a submission nothing changes publicly until approval) */
export const refreshReviews = () => reviews.invalidate()
