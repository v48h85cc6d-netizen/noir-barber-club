import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { readDb, resetDb, shortId, updateDb, useDb, withBookingLock } from '../../demo/db'
import { at, checkTime, clientName, findOrCreateClient, fromKey, toMin, totals, validateDetails, type CustomerDetails } from '../../demo/bookings'
import { isPhone } from '../../demo/auth'
import type { Appointment, AppointmentStatus, BarberId, BarberRecord, Block, BookingSource, AvailabilityRule, DailyClosing, DemoData, Hours, Role, ServiceRecord, Settings } from './types'
import { dayFigures } from './select'
import { ruleState } from '../../demo/bookings'

/**
 * DEMO STORE — reads and writes the shared demo database (localStorage, see
 * src/demo/db.ts), so customer bookings from the website appear here and
 * changes survive a reload in this browser. Every action re-checks the role
 * against the stored account, mirroring the row-level security Phase 2 will
 * enforce in Supabase (supabase/migrations, docs/supabase). Hiding buttons is never the
 * only protection.
 */
export interface Session {
  /** where the data lives: this browser (demo) or the Supabase database */
  mode: 'demo' | 'supabase'
  userId: string
  name: string
  role: Role
  barberId: BarberId
}

export type Refusal = StatusRefusal | 'not_found' | 'no_profile' | 'slot_taken' | 'outside_hours' | 'no_services' | 'details' | 'not_completed' | 'paid' | 'already_paid' | 'not_started_pay' | 'day_closed' | 'already_closed' | 'future_day' | 'amount' | 'note_required' | 'rule_conflict' | LiveRefusal
/** only with the Supabase database: the request did not reach it, the session ended, or an unexpected error */
export type LiveRefusal = 'network' | 'session_expired' | 'unknown'
export type Result = { ok: true } | { ok: false; reason: 'forbidden' | 'invalid'; detail?: Refusal }
/** The demo answers at once; the database asynchronously. Screens await either. */
export type MaybeAsync<T> = T | Promise<T>

/**
 * The only status changes staff make by hand. There is no Start, Finish or
 * Completed step: recording the cash marks the visit done (see recordPayment).
 *  - cancelled: before the booked start time (Yusuf: any time while unpaid)
 *  - no_show:   after the booked start time, while no cash is recorded
 *  - confirmed: undo a no-show (and, for Yusuf, re-open a cancelled booking)
 */
export const BARBER_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  booked: ['cancelled', 'no_show'],
  confirmed: ['cancelled', 'no_show'],
  arrived: ['cancelled', 'no_show'],
  in_chair: ['cancelled', 'no_show'],
  completed: ['no_show'],
  no_show: ['confirmed'],
  cancelled: [],
}
const OWNER_EXTRA: Partial<Record<AppointmentStatus, AppointmentStatus[]>> = { cancelled: ['confirmed'] }

/** Why a status change is refused (each has its own message). */
export type StatusRefusal = 'not_yours' | 'not_in_workflow' | 'cancel_after_start' | 'not_started' | 'not_today'

/**
 * The single source of truth for a status change by staff. Returns null when
 * allowed. `owner` relaxes only: cancelling after the start time and
 * re-opening a cancelled booking.
 */
export function barberStatusCheck(a: Appointment, to: AppointmentStatus, barberId: BarberId | undefined, now = new Date(), owner = false): StatusRefusal | null {
  if (!owner && (!barberId || a.barberId !== barberId)) return 'not_yours'
  const allowed = [...BARBER_TRANSITIONS[a.status], ...(owner ? (OWNER_EXTRA[a.status] ?? []) : [])]
  if (!allowed.includes(to)) return 'not_in_workflow'
  const started = new Date(a.start).getTime() <= now.getTime()
  if (to === 'cancelled' && started && !owner) return 'cancel_after_start'
  if (to === 'no_show' && !started) return 'not_started'
  return null
}

/** The acting account, re-read from the data on every call (never trusted from the screen). */
function actor(data: DemoData, session: Pick<Session, 'userId' | 'role'>) {
  const account = data.accounts.find((x) => x.id === session.userId)
  if (!account || !account.active || account.role !== session.role) return null
  const profile = data.barbers.find((b) => b.id === account.barberId && b.active)
  return { account, profile }
}

/**
 * Authorization for ANY appointment status change. Yusuf (owner) may change
 * appointments of both barbers; Besir only his own. Both follow the rules
 * above; a paid appointment is locked (the payment has to be undone first).
 */
export function authorizeStatusChange(data: DemoData, session: Pick<Session, 'userId' | 'role'>, appointmentId: string, to: AppointmentStatus, now = new Date()): Result {
  const a = data.appointments.find((x) => x.id === appointmentId)
  if (!a) return { ok: false, reason: 'invalid', detail: 'not_found' }
  const who = actor(data, session)
  if (!who) return { ok: false, reason: 'forbidden' }
  const owner = who.account.role === 'owner'
  if (!owner && !who.profile) return { ok: false, reason: 'forbidden', detail: 'no_profile' }
  if (a.status === to) return { ok: true }
  if (a.payment) return { ok: false, reason: 'invalid', detail: 'paid' }
  const refusal = barberStatusCheck(a, to, who.profile?.id, now, owner)
  return refusal ? { ok: false, reason: refusal === 'not_yours' ? 'forbidden' : 'invalid', detail: refusal } : { ok: true }
}

const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** The latest confirmed closing of a business day, if any. */
export function closingFor(data: Pick<DemoData, 'closings'>, date: Date | string) {
  const key = typeof date === 'string' ? date : dateKey(date)
  return (data.closings ?? []).filter((c) => c.date === key).sort((x, y) => y.revision - x.revision)[0]
}

/**
 * Who may record the cash for an appointment: the owner for both barbers, a
 * barber for his own. Only once the appointment has started, never twice,
 * never for a cancelled or no-show booking. After Yusuf has closed a day only
 * he can still change that day's payments (shown on the closing page).
 */
export function authorizePayment(data: DemoData, session: Pick<Session, 'userId' | 'role'>, appointmentId: string, now = new Date()): Result {
  const a = data.appointments.find((x) => x.id === appointmentId)
  if (!a) return { ok: false, reason: 'invalid', detail: 'not_found' }
  const who = actor(data, session)
  if (!who) return { ok: false, reason: 'forbidden' }
  const owner = who.account.role === 'owner'
  if (!owner && (!who.profile || a.barberId !== who.profile.id)) return { ok: false, reason: 'forbidden', detail: 'not_yours' }
  if (a.payment) return { ok: false, reason: 'invalid', detail: 'already_paid' }
  if (a.status === 'cancelled' || a.status === 'no_show') return { ok: false, reason: 'invalid', detail: 'not_completed' }
  if (new Date(a.start).getTime() > now.getTime()) return { ok: false, reason: 'invalid', detail: 'not_started_pay' }
  if (!owner && closingFor(data, new Date(a.start))) return { ok: false, reason: 'forbidden', detail: 'day_closed' }
  return { ok: true }
}

/** The daily cash closing: the owner only (role re-read from the account). */
export function authorizeClosing(data: DemoData, session: Pick<Session, 'userId' | 'role'>): Result {
  const who = actor(data, session)
  if (!who || who.account.role !== 'owner') return { ok: false, reason: 'forbidden' }
  return { ok: true }
}

/** Booking availability and barber ON/OFF: the owner only (role re-read from the account). */
export const authorizeAvailability = authorizeClosing

/** Whose availability: the whole shop (customer bookings) or one barber (ON/OFF). */
export type AvailabilityScope = 'shop' | BarberId
export const rulesOf = (d: Pick<DemoData, 'bookingRules' | 'barbers'>, scope: AvailabilityScope) =>
  scope === 'shop' ? (d.bookingRules ?? []) : (d.barbers.find((b) => b.id === scope)?.availability ?? [])

/** A recurring rule may not share a weekday with another enabled recurring rule of the same scope (no duplicates / conflicts). */
export function weeklyConflict(rules: readonly AvailabilityRule[], weekdays: number[], ignoreId?: string) {
  return rules.some((r) => r.type === 'weekly' && r.enabled && r.id !== ignoreId && r.weekdays?.some((w) => weekdays.includes(w)))
}

/**
 * Set one date ON (available) or OFF. Keeps at most one one-time rule per date:
 * when the wanted state is what the recurring rules already give, the one-time
 * rule is removed instead of stacking another.
 */
export function withDayState(rules: readonly AvailabilityRule[], key: string, off: boolean, who: string, stamp: string, note = ''): AvailabilityRule[] {
  const [y, m, dd] = key.split('-').map(Number)
  const date = new Date(y, m - 1, dd)
  const rest = rules.filter((r) => !(r.type === 'date' && r.date === key))
  const existing = rules.find((r) => r.type === 'date' && r.date === key)
  if (ruleState(rest, date).off === off) return rest
  const effect = off ? 'off' : 'on'
  if (existing) return [...rest, { ...existing, effect, enabled: true, note: note || existing.note, updatedAt: stamp, updatedBy: who }]
  return [...rest, { id: shortId('av-'), type: 'date', date: key, effect, enabled: true, note, createdAt: stamp, createdBy: who, updatedAt: stamp, updatedBy: who }]
}

/** The moves a barber may make right now on an appointment of their own. */
export function barberOptions(a: Appointment, now = new Date(), owner = false): AppointmentStatus[] {
  if (a.payment) return []
  return [...BARBER_TRANSITIONS[a.status], ...(owner ? (OWNER_EXTRA[a.status] ?? []) : [])].filter((to) => barberStatusCheck(a, to, a.barberId, now, owner) === null)
}

/**
 * What a barber receives: his own appointments and their customers, his own
 * profile, and the service list. No other barber's appointments, payments or
 * revenue, no staff logins and no audit log — so the owner's and the total
 * business figures cannot be computed on his screen at all.
 */
export function scopeForBarber(raw: DemoData, barberId: BarberId, userId: string): DemoData {
  const mine = raw.appointments.filter((a) => a.barberId === barberId)
  const clientIds = new Set(mine.map((a) => a.clientId))
  return {
    ...raw,
    accounts: raw.accounts.filter((a) => a.id === userId),
    barbers: raw.barbers.filter((b) => b.id === barberId),
    appointments: mine,
    clients: raw.clients.filter((c) => clientIds.has(c.id)),
    audit: [],
    // only his own reviews, and only the published ones (moderation is the owner's)
    reviews: (raw.reviews ?? []).filter((r) => r.barberId === barberId && r.status === 'approved').map(({ deviceId: _d, ...r }) => r),
    // the owner's cash count and daily closings are never sent to a barber
    closings: [],
    // nor the shop-wide booking rules (his own ON/OFF rules come with his own profile)
    bookingRules: [],
  }
}

export type ReviewAction = 'approve' | 'reject' | 'hide_comment' | 'show_comment' | 'delete'

/** Only the owner moderates reviews (approve, reject, hide the text, delete). */
export function authorizeReviewModeration(data: DemoData, session: Pick<Session, 'userId' | 'role'>, reviewId: string): Result {
  if (actor(data, session)?.account.role !== 'owner') return { ok: false, reason: 'forbidden' }
  if (!(data.reviews ?? []).some((r) => r.id === reviewId)) return { ok: false, reason: 'invalid', detail: 'not_found' }
  return { ok: true }
}

/** Fields a barber may edit on his own profile. */
export type ProfilePatch = Partial<Pick<BarberRecord, 'bio' | 'specialty' | 'instagram' | 'phone'>>
/** Fields the owner may edit on a barber. */
export type BarberPatch = Partial<Pick<BarberRecord, 'name' | 'phone' | 'specialty' | 'bio' | 'years'>>

export interface AppointmentInput {
  /** an existing customer, or new details */
  clientId?: string
  customer?: CustomerDetails
  barberId: BarberId
  serviceIds: string[]
  date: string
  time: string
  note?: string
  source: BookingSource
}

export interface Ctx {
  session: Session
  /** Data already scoped to what this role may see. */
  data: DemoData
  setStatus: (id: string, status: AppointmentStatus) => MaybeAsync<Result>
  recordPayment: (id: string, amount: number) => MaybeAsync<Result>
  clearPayment: (id: string) => MaybeAsync<Result>
  createAppointment: (input: AppointmentInput) => Promise<Result & { id?: string }>
  updateAppointment: (id: string, input: Omit<AppointmentInput, 'source' | 'customer' | 'clientId'>) => Promise<Result>
  updateClient: (id: string, patch: { firstName: string; lastName: string; phone: string; email?: string; notes: string }) => MaybeAsync<Result>
  updateService: (id: ServiceRecord['id'], patch: Partial<Pick<ServiceRecord, 'price' | 'duration' | 'active'>>) => MaybeAsync<Result>
  setBarberHours: (id: BarberId, day: number, hours: Hours | null) => MaybeAsync<Result>
  addBreak: (id: BarberId, day: number, start: string, end: string) => MaybeAsync<Result>
  removeBreak: (id: BarberId, breakId: string) => MaybeAsync<Result>
  addBlock: (id: BarberId, block: Omit<Block, 'id'>) => MaybeAsync<Result>
  removeBlock: (id: BarberId, blockId: string) => MaybeAsync<Result>
  updateProfile: (id: BarberId, patch: ProfilePatch) => MaybeAsync<Result>
  updateBarber: (id: BarberId, patch: BarberPatch) => MaybeAsync<Result>
  updateSettings: (patch: Partial<Settings>) => MaybeAsync<Result>
  resetDemo: (empty: boolean) => MaybeAsync<Result>
  moderateReview: (id: string, action: ReviewAction) => MaybeAsync<Result>
  confirmClosing: (input: ClosingInput) => MaybeAsync<Result>
  setDayAvailability: (scope: AvailabilityScope, date: string, off: boolean, note?: string) => MaybeAsync<Result>
  addWeeklyRule: (scope: AvailabilityScope, weekdays: number[], note: string) => MaybeAsync<Result>
  updateRule: (scope: AvailabilityScope, id: string, patch: { weekdays?: number[]; note?: string; enabled?: boolean }) => MaybeAsync<Result>
  deleteRule: (scope: AvailabilityScope, id: string) => MaybeAsync<Result>
}

/** What Yusuf enters; every figure is recomputed from the records on save. */
export interface ClosingInput {
  date: string
  actual: number
  notes: string
  /** A day that is already closed can only get a correction, with a note. */
  correction?: boolean
}

export const StoreContext = createContext<Ctx | null>(null)
const forbidden: Result = { ok: false, reason: 'forbidden' }
const invalid: Result = { ok: false, reason: 'invalid' }
const ok: Result = { ok: true }
const isTime = (t: string) => /^\d{2}:\d{2}$/.test(t)
const validScope = (d: DemoData, scope: AvailabilityScope) => scope === 'shop' || d.barbers.some((b) => b.id === scope)
const cleanDays = (w: number[]) => {
  const days = [...new Set(w)].filter((x) => Number.isInteger(x) && x >= 0 && x <= 6).sort()
  return days.length && days.length === new Set(w).size ? days : null
}
function setRules(d: DemoData, scope: AvailabilityScope, rules: AvailabilityRule[]) {
  if (scope === 'shop') d.bookingRules = rules
  else d.barbers.find((b) => b.id === scope)!.availability = rules
}

export function DemoStoreProvider({ session, children }: { session: Session; children: ReactNode }) {
  const raw = useDb()

  const data = useMemo<DemoData>(() => (session.role === 'owner' ? raw : scopeForBarber(raw, session.barberId, session.userId)), [raw, session])

  /** Role checked against the latest stored account on every call. */
  const role = (): Role | null => actor(readDb(), session)?.account.role ?? null
  const isOwner = () => role() === 'owner'
  const own = (barberId: BarberId) => {
    const r = role()
    return r === 'owner' || (r === 'barber' && barberId === session.barberId)
  }

  const audit = (d: DemoData, action: string, target: string) => d.audit.unshift({ id: shortId('l-'), at: new Date().toISOString(), actor: session.name, role: session.role, action, target })
  const mutate = (action: string, target: string, fn: (d: DemoData) => void) =>
    updateDb((next) => {
      fn(next)
      audit(next, action, target)
    })
  const barberById = (d: DemoData, id: BarberId) => d.barbers.find((b) => b.id === id)

  const value: Ctx = {
    session,
    data,
    setStatus: (id, status) => {
      const fresh = readDb()
      const verdict = authorizeStatusChange(fresh, session, id, status)
      if (!verdict.ok) return verdict
      const a = fresh.appointments.find((x) => x.id === id)!
      if (a.status === status) return ok
      // cash already recorded: undo the payment first, so no payment record is left on a non-completed appointment
      if (a.payment && status !== 'completed') return { ok: false, reason: 'invalid', detail: 'paid' }
      // re-opening a cancelled appointment must not collide with a booking made in the freed time
      if (a.status === 'cancelled' && status !== 'cancelled') {
        const v = checkTime(fresh, a.barberId, new Date(a.start), `${String(new Date(a.start).getHours()).padStart(2, '0')}:${String(new Date(a.start).getMinutes()).padStart(2, '0')}`, a.duration, new Date(), { ignoreId: a.id, staff: true })
        if (v === 'slot_taken') return { ok: false, reason: 'invalid', detail: 'slot_taken' }
      }
      mutate('appointment.status', `${a.ref} · ${status}`, (d) => {
        const t = d.appointments.find((x) => x.id === id)!
        const stamp = new Date().toISOString()
        t.status = status
        t.updatedAt = stamp
        if (status === 'cancelled') t.cancelled = { by: session.role, name: session.name, at: stamp }
        else delete t.cancelled
      })
      return ok
    },
    recordPayment: (id, amount) =>
      updateDb<Result>((d) => {
        // checked inside the write, so two taps (or two screens) can never record the cash twice
        const verdict = authorizePayment(d, session, id)
        if (!verdict.ok) return verdict
        if (!(Number.isInteger(amount) && amount > 0 && amount < 1_000_000)) return { ok: false, reason: 'invalid', detail: 'amount' }
        const t = d.appointments.find((x) => x.id === id)!
        const stamp = new Date().toISOString()
        // the cash IS the end of the visit: no separate Finish / Completed step
        t.payment = { amount, at: stamp, byName: session.name, byRole: session.role }
        t.status = 'completed'
        t.updatedAt = stamp
        audit(d, 'payment.cash', `${t.ref} · ${amount} MKD`)
        return ok
      }),
    clearPayment: (id) =>
      updateDb<Result>((d) => {
        if (!authorizeClosing(d, session).ok) return forbidden
        const t = d.appointments.find((x) => x.id === id)
        if (!t?.payment) return invalid
        const stamp = new Date().toISOString()
        audit(d, 'payment.undo', `${t.ref} · ${t.payment.amount} MKD`)
        delete t.payment
        // back to a booked appointment (shown as unpaid once its time is over)
        t.status = 'confirmed'
        t.updatedAt = stamp
        return ok
      }),
    createAppointment: (input) =>
      withBookingLock(() => {
        if (!isOwner()) return forbidden
        if (input.customer && Object.keys(validateDetails(input.customer)).length) return { ok: false, reason: 'invalid', detail: 'details' } as Result
        return updateDb<Result & { id?: string }>((d) => {
          if (!input.clientId && !input.customer) return { ok: false, reason: 'invalid', detail: 'details' }
          const sum = totals(d, input.serviceIds)
          if (!sum.items.length || sum.unbookable.length) return { ok: false, reason: 'invalid', detail: 'no_services' }
          if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return invalid
          const date = fromKey(input.date)
          const v = checkTime(d, input.barberId, date, input.time, sum.duration, new Date(), { staff: true })
          if (v !== 'ok') return { ok: false, reason: 'invalid', detail: v === 'slot_taken' ? 'slot_taken' : 'outside_hours' }
          const stamp = new Date().toISOString()
          const client = input.clientId ? d.clients.find((c) => c.id === input.clientId) : findOrCreateClient(d, input.customer!, stamp)
          if (!client) return invalid
          let ref = `YB-${shortId('', 8)}`
          while (d.appointments.some((a) => a.ref === ref)) ref = `YB-${shortId('', 8)}`
          const appt: Appointment = {
            id: `ab-${ref.slice(3).toLowerCase()}`,
            ref,
            clientId: client.id,
            barberId: input.barberId,
            items: sum.items,
            start: at(date, input.time).toISOString(),
            duration: sum.duration,
            price: sum.price,
            status: 'confirmed',
            source: input.source,
            ...(input.note?.trim() ? { note: input.note.trim().slice(0, 300) } : {}),
            createdAt: stamp,
            updatedAt: stamp,
          }
          d.appointments.push(appt)
          d.appointments.sort((a, b) => a.start.localeCompare(b.start))
          audit(d, 'appointment.create', `${ref} · ${clientName(client)} · ${barberById(d, input.barberId)?.name}`)
          return { ok: true, id: appt.id }
        })
      }),
    updateAppointment: (id, input) =>
      withBookingLock(() => {
        if (!isOwner()) return forbidden
        return updateDb<Result>((d) => {
          const a = d.appointments.find((x) => x.id === id)
          if (!a) return { ok: false, reason: 'invalid', detail: 'not_found' }
          if (a.status === 'cancelled' || a.status === 'completed') return invalid
          const sum = totals(d, input.serviceIds)
          if (!sum.items.length || sum.unbookable.length) return { ok: false, reason: 'invalid', detail: 'no_services' }
          const date = fromKey(input.date)
          const v = checkTime(d, input.barberId, date, input.time, sum.duration, new Date(), { staff: true, ignoreId: a.id })
          if (v !== 'ok') return { ok: false, reason: 'invalid', detail: v === 'slot_taken' ? 'slot_taken' : 'outside_hours' }
          Object.assign(a, { barberId: input.barberId, items: sum.items, duration: sum.duration, price: sum.price, start: at(date, input.time).toISOString(), updatedAt: new Date().toISOString() })
          if (input.note !== undefined) {
            if (input.note.trim()) a.note = input.note.trim().slice(0, 300)
            else delete a.note
          }
          audit(d, 'appointment.edit', `${a.ref} · ${input.date} ${input.time}`)
          return ok
        })
      }),
    updateClient: (id, patch) => {
      if (!isOwner()) return forbidden
      if (Object.keys(validateDetails(patch)).length) return { ok: false, reason: 'invalid', detail: 'details' }
      mutate('client.update', id, (d) => {
        const c = d.clients.find((x) => x.id === id)
        if (c) {
          Object.assign(c, { firstName: patch.firstName.trim(), lastName: patch.lastName.trim(), phone: patch.phone.trim(), notes: patch.notes.slice(0, 400) })
          const email = patch.email?.trim().toLowerCase()
          if (email) c.email = email
          else delete c.email
        }
      })
      return ok
    },
    updateService: (id, patch) => {
      if (!isOwner()) return forbidden
      if (patch.price !== undefined && !(Number.isInteger(patch.price) && patch.price > 0 && patch.price < 100_000)) return invalid
      if (patch.duration !== undefined && patch.duration !== null && !(Number.isInteger(patch.duration) && patch.duration >= 5 && patch.duration <= 480)) return invalid
      mutate('service.update', id, (d) => Object.assign(d.services.find((s) => s.id === id)!, patch))
      return ok
    },
    setBarberHours: (id, day, hours) => {
      if (!isOwner()) return forbidden
      if (hours && (!isTime(hours.start) || !isTime(hours.end) || toMin(hours.end) <= toMin(hours.start))) return invalid
      mutate('barber.hours', `${id} · day ${day}`, (d) => {
        barberById(d, id)!.hours[day] = hours
      })
      return ok
    },
    addBreak: (id, day, start, end) => {
      if (!isOwner()) return forbidden
      if (!(day >= 0 && day <= 6) || !isTime(start) || !isTime(end) || toMin(end) <= toMin(start)) return invalid
      mutate('barber.break', `${id} · day ${day} ${start}–${end}`, (d) => {
        barberById(d, id)!.breaks.push({ id: shortId('br-'), day, start, end })
      })
      return ok
    },
    removeBreak: (id, breakId) => {
      if (!isOwner()) return forbidden
      mutate('barber.break_remove', `${id} · ${breakId}`, (d) => {
        const b = barberById(d, id)!
        b.breaks = b.breaks.filter((x) => x.id !== breakId)
      })
      return ok
    },
    addBlock: (id, block) => {
      if (!isOwner()) return forbidden
      const date = /^\d{4}-\d{2}-\d{2}$/
      if (!date.test(block.from) || !date.test(block.to) || block.to < block.from) return invalid
      const partial = !!(block.start || block.end)
      if (partial && (!block.start || !block.end || !isTime(block.start) || !isTime(block.end) || toMin(block.end) <= toMin(block.start))) return invalid
      mutate('barber.block', `${id} · ${block.from}${block.to !== block.from ? `–${block.to}` : ''}${partial ? ` ${block.start}–${block.end}` : ''}`, (d) => {
        barberById(d, id)!.blocks.push({ id: shortId('bl-'), from: block.from, to: block.to, ...(partial ? { start: block.start, end: block.end } : {}), reason: block.reason.trim().slice(0, 60) })
      })
      return ok
    },
    removeBlock: (id, blockId) => {
      if (!isOwner()) return forbidden
      mutate('barber.block_remove', `${id} · ${blockId}`, (d) => {
        const b = barberById(d, id)!
        b.blocks = b.blocks.filter((x) => x.id !== blockId)
      })
      return ok
    },
    updateProfile: (id, patch) => {
      if (!own(id)) return forbidden
      if (patch.phone && !isPhone(patch.phone)) return invalid
      const allowed: ProfilePatch = { bio: patch.bio, specialty: patch.specialty, instagram: patch.instagram, phone: patch.phone }
      mutate('barber.profile', id, (d) => {
        const b = barberById(d, id)!
        for (const [k, v] of Object.entries(allowed)) if (v !== undefined) (b as unknown as Record<string, unknown>)[k] = v
      })
      return ok
    },
    updateBarber: (id, patch) => {
      if (!isOwner()) return forbidden
      const b = barberById(readDb(), id)
      if (!b) return invalid
      const next = { ...b, ...patch }
      if (next.name.trim().length < 2 || (next.phone && !isPhone(next.phone)) || !(next.years >= 0 && next.years < 70)) return invalid
      mutate('barber.update', id, (d) => {
        const t = barberById(d, id)!
        Object.assign(t, { name: next.name.trim(), phone: next.phone.trim(), specialty: next.specialty, bio: next.bio, years: next.years })
        const acc = d.accounts.find((x) => x.barberId === id)
        if (acc) acc.name = t.name
      })
      return ok
    },
    updateSettings: (patch) => {
      if (!isOwner()) return forbidden
      const s = { ...readDb().settings, ...patch }
      if (!(s.bookingWindowDays >= 1 && s.bookingWindowDays <= 120) || !(s.cancellationHours >= 0 && s.cancellationHours <= 72) || !(s.bufferMinutes >= 0 && s.bufferMinutes <= 30)) return invalid
      mutate('settings.update', Object.keys(patch).join(', '), (d) => Object.assign(d.settings, patch))
      return ok
    },
    setDayAvailability: (scope, date, off, note = '') =>
      updateDb<Result>((d) => {
        if (!authorizeAvailability(d, session).ok) return forbidden
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !validScope(d, scope)) return invalid
        // existing appointments are never cancelled or changed here (the screen warns about them)
        setRules(d, scope, withDayState(rulesOf(d, scope), date, off, session.name, new Date().toISOString(), note.trim().slice(0, 120)))
        audit(d, scope === 'shop' ? 'availability.shop' : 'availability.barber', `${scope} · ${date} · ${off ? 'off' : 'on'}`)
        return ok
      }),
    addWeeklyRule: (scope, weekdays, note) =>
      updateDb<Result>((d) => {
        if (!authorizeAvailability(d, session).ok) return forbidden
        const days = cleanDays(weekdays)
        if (!days || !validScope(d, scope)) return invalid
        const rules = rulesOf(d, scope)
        if (weeklyConflict(rules, days)) return { ok: false, reason: 'invalid', detail: 'rule_conflict' }
        const stamp = new Date().toISOString()
        setRules(d, scope, [...rules, { id: shortId('av-'), type: 'weekly', weekdays: days, effect: 'off', enabled: true, note: note.trim().slice(0, 120), createdAt: stamp, createdBy: session.name, updatedAt: stamp, updatedBy: session.name }])
        audit(d, 'availability.weekly', `${scope} · ${days.join(',')}`)
        return ok
      }),
    updateRule: (scope, id, patch) =>
      updateDb<Result>((d) => {
        if (!authorizeAvailability(d, session).ok) return forbidden
        if (!validScope(d, scope)) return invalid
        const rules = rulesOf(d, scope)
        const r = rules.find((x) => x.id === id)
        if (!r) return { ok: false, reason: 'invalid', detail: 'not_found' }
        const days = patch.weekdays ? cleanDays(patch.weekdays) : r.weekdays
        if (r.type === 'weekly' && !days) return invalid
        const enabled = patch.enabled ?? r.enabled
        if (r.type === 'weekly' && enabled && weeklyConflict(rules, days!, r.id)) return { ok: false, reason: 'invalid', detail: 'rule_conflict' }
        const next: AvailabilityRule = { ...r, ...(r.type === 'weekly' ? { weekdays: days ?? undefined } : {}), enabled, note: patch.note !== undefined ? patch.note.trim().slice(0, 120) : r.note, updatedAt: new Date().toISOString(), updatedBy: session.name }
        setRules(d, scope, rules.map((x) => (x.id === id ? next : x)))
        audit(d, 'availability.update', `${scope} · ${r.type === 'weekly' ? days!.join(',') : r.date} · ${enabled ? 'enabled' : 'disabled'}`)
        return ok
      }),
    deleteRule: (scope, id) =>
      updateDb<Result>((d) => {
        if (!authorizeAvailability(d, session).ok) return forbidden
        if (!validScope(d, scope)) return invalid
        const rules = rulesOf(d, scope)
        const r = rules.find((x) => x.id === id)
        if (!r) return { ok: false, reason: 'invalid', detail: 'not_found' }
        setRules(d, scope, rules.filter((x) => x.id !== id))
        audit(d, 'availability.delete', `${scope} · ${r.type === 'weekly' ? r.weekdays!.join(',') : r.date}`)
        return ok
      }),
    confirmClosing: (input) =>
      updateDb<Result>((d) => {
        if (!authorizeClosing(d, session).ok) return forbidden
        if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return invalid
        const date = fromKey(input.date)
        const today = new Date()
        if (date.getTime() > new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) return { ok: false, reason: 'invalid', detail: 'future_day' }
        if (!(Number.isInteger(input.actual) && input.actual >= 0 && input.actual < 100_000_000)) return { ok: false, reason: 'invalid', detail: 'amount' }
        const notes = input.notes.replace(/\s+$/g, '').slice(0, 1000)
        const prev = closingFor(d, input.date)
        // one closing per day; a later change is an explicit correction with a reason, and the earlier record stays
        if (prev && !input.correction) return { ok: false, reason: 'invalid', detail: 'already_closed' }
        if (prev && !notes.trim()) return { ok: false, reason: 'invalid', detail: 'note_required' }
        // every figure is recomputed from the payment records now — never taken from the screen
        const f = dayFigures(d, date)
        const record: DailyClosing = {
          id: shortId('c-'),
          date: input.date,
          revision: prev ? prev.revision + 1 : 1,
          ...(prev ? { supersedes: prev.id } : {}),
          expected: f.expected,
          actual: input.actual,
          difference: input.actual - f.expected,
          revenue: f.revenue,
          total: f.total,
          paidCount: f.paid,
          unpaidCount: f.unpaid,
          cancelledCount: f.cancelled,
          noShowCount: f.noShow,
          notes,
          confirmedBy: { userId: session.userId, name: session.name },
          confirmedAt: new Date().toISOString(),
        }
        d.closings = [...(d.closings ?? []), record]
        audit(d, prev ? 'closing.correct' : 'closing.confirm', `${input.date} · ${record.actual} / ${record.expected} MKD`)
        return ok
      }),
    moderateReview: (id, action) => {
      const verdict = authorizeReviewModeration(readDb(), session, id)
      if (!verdict.ok) return verdict
      if (!isOwner()) return forbidden
      const r = readDb().reviews.find((x) => x.id === id)!
      const name = readDb().barbers.find((b) => b.id === r.barberId)?.name ?? ''
      mutate(`review.${action}`, `${r.authorName} · ${name} · ${r.rating}★`, (d) => {
        const i = d.reviews.findIndex((x) => x.id === id)
        if (i < 0) return
        if (action === 'delete') return void d.reviews.splice(i, 1)
        const t = d.reviews[i]
        if (action === 'approve') t.status = 'approved'
        else if (action === 'reject') t.status = 'rejected'
        else t.commentHidden = action === 'hide_comment'
        t.moderatedAt = new Date().toISOString()
        t.moderatedBy = session.name
      })
      return ok
    },
    resetDemo: (empty) => {
      if (!isOwner()) return forbidden
      resetDb({ empty, keepSession: true })
      return ok
    },
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside DemoStoreProvider')
  return ctx
}
