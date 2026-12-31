/**
 * Dashboard store on Supabase — the same `Ctx` as the demo store
 * (src/admin/data/store.tsx), so the owner and barber screens are unchanged.
 *
 * Reads: one RLS-scoped snapshot (snapshot.ts), refreshed after every change,
 * every 30 s while the page is visible and when the tab becomes visible again.
 * Writes: the database functions for everything with rules (status, cash,
 * closing, availability days, booking by phone, rescheduling, reviews,
 * own profile) and plain table writes where row-level security is the only
 * rule (owner-only: services, hours, breaks, time off, weekly rules, barbers,
 * customers, settings). The screens' own checks stay as a convenience; the
 * database decides.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { StoreContext, type Ctx, type Refusal, type Result, type Session } from '../admin/data/store'
import type { DemoData } from '../admin/data/types'
import { validateDetails, toMin } from '../demo/bookings'
import { isPhone } from '../demo/auth'
import { getSupabase, shopTimeToIso, toDbError } from '../lib/supabase'
import { useAdminT } from '../admin/i18n'
import { loadSnapshot } from './snapshot'

const forbidden: Result = { ok: false, reason: 'forbidden' }
const invalid: Result = { ok: false, reason: 'invalid' }
const isTime = (t: string) => /^\d{2}:\d{2}$/.test(t)
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d)

/** refusal tokens the dashboard has its own message for */
const KNOWN = new Set<Refusal>([
  'not_yours', 'not_in_workflow', 'cancel_after_start', 'not_started', 'not_found', 'slot_taken', 'outside_hours', 'no_services',
  'not_completed', 'paid', 'already_paid', 'not_started_pay', 'day_closed', 'already_closed', 'future_day', 'amount', 'note_required', 'rule_conflict',
])
/** database tokens shown with a related message */
const ALIAS: Record<string, Refusal> = { closed: 'outside_hours', barber_off: 'outside_hours', too_soon: 'outside_hours', beyond_window: 'outside_hours', already_cancelled: 'not_in_workflow' }

/** A database / network error → the dashboard's Result. */
export function toResult(e: unknown): Result {
  const { token, detail } = toDbError(e)
  if (token === 'forbidden') return { ok: false, reason: 'forbidden', ...(detail && KNOWN.has(detail as Refusal) ? { detail: detail as Refusal } : {}) }
  if (token === 'network' || token === 'session_expired' || token === 'unknown') return { ok: false, reason: token === 'session_expired' ? 'forbidden' : 'invalid', detail: token }
  if (token === 'last_owner' || token === 'own_role') return forbidden
  const d = KNOWN.has(token as Refusal) ? (token as Refusal) : ALIAS[token]
  return d ? { ok: false, reason: 'invalid', detail: d } : invalid
}

const cleanDays = (w: number[]) => {
  const days = [...new Set(w)].filter((x) => Number.isInteger(x) && x >= 0 && x <= 6).sort()
  return days.length && days.length === new Set(w).size ? days : null
}

type Answer = { data?: unknown; error: unknown }

export function SupabaseStoreProvider({ session, children }: { session: Session; children: ReactNode }) {
  const [data, setData] = useState<DemoData | null>(null)
  const [failed, setFailed] = useState(false)
  const inflight = useRef<Promise<void> | null>(null)
  const again = useRef(false)

  /** Reloads the snapshot; a reload asked for while one runs is done right after it. */
  const reload = useCallback((): Promise<void> => {
    if (inflight.current) {
      again.current = true
      return inflight.current
    }
    const run = (async () => {
      try {
        const sb = await getSupabase()
        do {
          again.current = false
          const next = await loadSnapshot(sb, session)
          setData(next)
          setFailed(false)
        } while (again.current)
      } catch {
        setFailed(true)
      } finally {
        inflight.current = null
      }
    })()
    inflight.current = run
    return run
  }, [session])

  useEffect(() => {
    void reload()
    const tick = window.setInterval(() => document.visibilityState === 'visible' && void reload(), 30_000)
    const onVisible = () => document.visibilityState === 'visible' && void reload()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(tick)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [reload])

  if (!data) return <LoadState failed={failed} onRetry={() => void reload()} />

  const isOwner = session.role === 'owner'

  /** Runs one database call; on success the data is reloaded before the screen hears "ok". */
  const call = async (fn: (sb: SupabaseClient) => PromiseLike<Answer>, opts: { rows?: boolean } = {}): Promise<Result & { data?: unknown }> => {
    try {
      const sb = await getSupabase()
      const { data: out, error } = await fn(sb)
      if (error) return toResult(error)
      // a write that row-level security filtered out changes no row and returns none
      if (opts.rows && Array.isArray(out) && out.length === 0) return forbidden
      await reload()
      return { ok: true, data: out }
    } catch (e) {
      return toResult(e)
    }
  }
  const rpc = (name: string, args: Record<string, unknown>) => call((sb) => sb.rpc(name, args))
  const ownerOnly = (fn: () => Promise<Result>): Promise<Result> => (isOwner ? fn() : Promise.resolve(forbidden))

  const value: Ctx = {
    session,
    data,
    setStatus: (id, status) => rpc('set_appointment_status', { p_appointment: id, p_status: status }),
    recordPayment: (id, amount) => {
      if (!(Number.isInteger(amount) && amount > 0 && amount < 1_000_000)) return { ok: false, reason: 'invalid', detail: 'amount' }
      return rpc('record_cash_payment', { p_appointment: id, p_amount_mkd: amount })
    },
    // the database keeps the voided payment with a reason (payments are never deleted)
    clearPayment: (id) => ownerOnly(() => rpc('void_cash_payment', { p_appointment: id, p_reason: 'Undone in the owner dashboard' })),
    createAppointment: async (input) => {
      if (!isOwner) return forbidden
      if (!input.clientId && !input.customer) return { ok: false, reason: 'invalid', detail: 'details' }
      if (input.customer && Object.keys(validateDetails(input.customer)).length) return { ok: false, reason: 'invalid', detail: 'details' }
      if (!input.serviceIds.length) return { ok: false, reason: 'invalid', detail: 'no_services' }
      if (!isDate(input.date) || !isTime(input.time)) return invalid
      const r = await rpc('staff_create_appointment', {
        p_barber: input.barberId,
        p_service_ids: input.serviceIds,
        p_start: shopTimeToIso(input.date, input.time),
        p_source: input.source,
        p_customer_id: input.clientId ?? null,
        p_first_name: input.customer?.firstName.trim() ?? null,
        p_last_name: input.customer?.lastName.trim() ?? null,
        p_phone: input.customer?.phone.trim() ?? null,
        p_note: input.note?.trim().slice(0, 300) ?? '',
      })
      return r.ok ? { ok: true, id: String(r.data) } : r
    },
    updateAppointment: (id, input) =>
      ownerOnly(() => {
        if (!input.serviceIds.length) return Promise.resolve<Result>({ ok: false, reason: 'invalid', detail: 'no_services' })
        if (!isDate(input.date) || !isTime(input.time)) return Promise.resolve(invalid)
        return rpc('reschedule_appointment', { p_appointment: id, p_barber: input.barberId, p_service_ids: input.serviceIds, p_start: shopTimeToIso(input.date, input.time), p_note: input.note === undefined ? null : input.note.trim().slice(0, 300) })
      }),
    updateClient: (id, patch) =>
      ownerOnly(() => {
        if (Object.keys(validateDetails(patch)).length) return Promise.resolve<Result>({ ok: false, reason: 'invalid', detail: 'details' })
        // the email column is not written: online bookings no longer collect emails
        return call((sb) => sb.from('customers').update({ first_name: patch.firstName.trim(), last_name: patch.lastName.trim(), phone: patch.phone.trim(), notes: patch.notes.slice(0, 400) }).eq('id', id).select('id'), { rows: true })
      }),
    updateService: (id, patch) =>
      ownerOnly(() => {
        if (patch.price !== undefined && !(Number.isInteger(patch.price) && patch.price > 0 && patch.price < 100_000)) return Promise.resolve(invalid)
        if (patch.duration !== undefined && patch.duration !== null && !(Number.isInteger(patch.duration) && patch.duration >= 5 && patch.duration <= 480)) return Promise.resolve(invalid)
        const row: Record<string, unknown> = {}
        if (patch.price !== undefined) row.price_mkd = patch.price
        if (patch.duration !== undefined) row.duration_minutes = patch.duration
        if (patch.active !== undefined) row.active = patch.active
        return call((sb) => sb.from('services').update(row).eq('id', id).select('id'), { rows: true })
      }),
    setBarberHours: (id, day, hours) =>
      ownerOnly(() => {
        if (hours && (!isTime(hours.start) || !isTime(hours.end) || toMin(hours.end) <= toMin(hours.start))) return Promise.resolve(invalid)
        return hours
          ? call((sb) => sb.from('barber_working_hours').upsert({ barber_id: id, weekday: day, starts: hours.start, ends: hours.end }, { onConflict: 'barber_id,weekday' }).select('barber_id'), { rows: true })
          : call((sb) => sb.from('barber_working_hours').delete().eq('barber_id', id).eq('weekday', day))
      }),
    addBreak: (id, day, start, end) =>
      ownerOnly(() => {
        if (!(day >= 0 && day <= 6) || !isTime(start) || !isTime(end) || toMin(end) <= toMin(start)) return Promise.resolve(invalid)
        return call((sb) => sb.from('barber_breaks').insert({ barber_id: id, weekday: day, starts: start, ends: end }))
      }),
    removeBreak: (_id, breakId) => ownerOnly(() => call((sb) => sb.from('barber_breaks').delete().eq('id', breakId).select('id'), { rows: true })),
    addBlock: (id, block) =>
      ownerOnly(() => {
        if (!isDate(block.from) || !isDate(block.to) || block.to < block.from) return Promise.resolve(invalid)
        const partial = !!(block.start || block.end)
        if (partial && (!block.start || !block.end || !isTime(block.start) || !isTime(block.end) || toMin(block.end) <= toMin(block.start))) return Promise.resolve(invalid)
        return call((sb) => sb.from('barber_time_off').insert({ barber_id: id, from_date: block.from, to_date: block.to, starts: partial ? block.start : null, ends: partial ? block.end : null, reason: block.reason.trim().slice(0, 60) }))
      }),
    removeBlock: (_id, blockId) => ownerOnly(() => call((sb) => sb.from('barber_time_off').delete().eq('id', blockId).select('id'), { rows: true })),
    updateProfile: (id, patch) => {
      if (patch.phone && !isPhone(patch.phone)) return invalid
      if (!isOwner && id !== session.barberId) return forbidden
      const fields = { bio: patch.bio, specialty: patch.specialty, instagram: patch.instagram, phone: patch.phone }
      // the barber edits his own profile through a function that allows only these four fields
      if (!isOwner) return rpc('update_my_barber_profile', { p_bio: fields.bio ?? null, p_specialty: fields.specialty ?? null, p_instagram: fields.instagram ?? null, p_phone: fields.phone ?? null })
      const row = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined))
      return call((sb) => sb.from('barbers').update(row).eq('id', id).select('id'), { rows: true })
    },
    updateBarber: (id, patch) =>
      ownerOnly(() => {
        const b = data.barbers.find((x) => x.id === id)
        if (!b) return Promise.resolve(invalid)
        const next = { ...b, ...patch }
        if (next.name.trim().length < 2 || (next.phone && !isPhone(next.phone)) || !(next.years >= 0 && next.years < 70)) return Promise.resolve(invalid)
        return call((sb) => sb.from('barbers').update({ display_name: next.name.trim(), phone: next.phone.trim(), specialty: next.specialty, bio: next.bio, years_experience: next.years }).eq('id', id).select('id'), { rows: true })
      }),
    updateSettings: (patch) =>
      ownerOnly(() => {
        const s = { ...data.settings, ...patch }
        if (!(s.bookingWindowDays >= 1 && s.bookingWindowDays <= 120) || !(s.cancellationHours >= 0 && s.cancellationHours <= 72) || !(s.bufferMinutes >= 0 && s.bufferMinutes <= 30)) return Promise.resolve(invalid)
        return call((sb) => sb.from('business_settings').update({ booking_window_days: s.bookingWindowDays, cancellation_hours: s.cancellationHours, buffer_minutes: s.bufferMinutes }).eq('id', 1).select('id'), { rows: true })
      }),
    // there is no "reset" on the real database
    resetDemo: () => forbidden,
    moderateReview: (id, action) => ownerOnly(() => rpc('moderate_review', { p_review: id, p_action: action, p_note: '' })),
    confirmClosing: (input) =>
      ownerOnly(() => {
        if (!isDate(input.date)) return Promise.resolve(invalid)
        if (!(Number.isInteger(input.actual) && input.actual >= 0 && input.actual < 100_000_000)) return Promise.resolve<Result>({ ok: false, reason: 'invalid', detail: 'amount' })
        // every figure is recomputed from the payments inside the database
        return rpc('confirm_daily_closing', { p_date: input.date, p_actual_mkd: input.actual, p_notes: input.notes.replace(/\s+$/g, '').slice(0, 1000), p_correction: !!input.correction })
      }),
    setDayAvailability: (scope, date, off, note = '') =>
      ownerOnly(() => {
        if (!isDate(date)) return Promise.resolve(invalid)
        const n = note.trim().slice(0, 120)
        return scope === 'shop' ? rpc('set_booking_day', { p_date: date, p_closed: off, p_note: n }) : rpc('set_barber_day', { p_barber: scope, p_date: date, p_off: off, p_note: n })
      }),
    addWeeklyRule: (scope, weekdays, note) =>
      ownerOnly(() => {
        const days = cleanDays(weekdays)
        if (!days) return Promise.resolve(invalid)
        const row = { rule_type: 'weekly', weekdays: days, effect: 'off', enabled: true, note: note.trim().slice(0, 120) }
        // a second enabled weekly rule on the same weekday is refused by the database (rule_conflict)
        return scope === 'shop' ? call((sb) => sb.from('booking_restrictions').insert(row)) : call((sb) => sb.from('barber_availability').insert({ ...row, barber_id: scope }))
      }),
    updateRule: (scope, id, patch) =>
      ownerOnly(() => {
        const row: Record<string, unknown> = {}
        if (patch.weekdays) {
          const days = cleanDays(patch.weekdays)
          if (!days) return Promise.resolve(invalid)
          row.weekdays = days
        }
        if (patch.note !== undefined) row.note = patch.note.trim().slice(0, 120)
        if (patch.enabled !== undefined) row.enabled = patch.enabled
        return call((sb) => sb.from(scope === 'shop' ? 'booking_restrictions' : 'barber_availability').update(row).eq('id', id).select('id'), { rows: true })
      }),
    deleteRule: (scope, id) => ownerOnly(() => call((sb) => sb.from(scope === 'shop' ? 'booking_restrictions' : 'barber_availability').delete().eq('id', id).select('id'), { rows: true })),
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

/** First load: a quiet spinner, or the error with a retry (nothing private is shown before the data arrives). */
function LoadState({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  const { t } = useAdminT()
  return (
    <div className="grid min-h-svh place-items-center px-6" aria-busy={!failed} data-testid="store-loading">
      {failed ? (
        <div role="alert" className="max-w-sm text-center">
          <p className="text-sm text-paper/70">{t.live.loadError}</p>
          <button type="button" onClick={onRetry} className="mt-4 h-10 rounded-full bg-paper px-5 text-sm font-medium text-ink">
            {t.live.retry}
          </button>
        </div>
      ) : (
        <p className="flex items-center gap-2 text-sm text-paper/55">
          <Loader2 className="size-4 animate-spin" /> {t.live.loading}
        </p>
      )}
    </div>
  )
}
