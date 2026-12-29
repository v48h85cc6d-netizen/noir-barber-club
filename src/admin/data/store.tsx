import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { readDb, resetDb, shortId, updateDb, useDb, withBookingLock } from '../../demo/db'
import { at, checkTime, clientName, findOrCreateClient, fromKey, toMin, totals, validateDetails, type CustomerDetails } from '../../demo/bookings'
import { isPhone } from '../../demo/auth'
import type { Appointment, AppointmentStatus, BarberId, BarberRecord, Block, BookingSource, DemoData, Hours, Role, ServiceRecord, Settings } from './types'

/**
 * DEMO STORE — reads and writes the shared demo database (localStorage, see
 * src/demo/db.ts), so customer bookings from the website appear here and
 * changes survive a reload in this browser. Every action re-checks the role
 * against the stored account, mirroring the row-level security Phase 2 will
 * enforce in Supabase (docs/phase2-schema.sql). Hiding buttons is never the
 * only protection.
 */
export interface Session {
  mode: 'demo'
  userId: string
  name: string
  role: Role
  barberId: BarberId
}

export type Refusal = StatusRefusal | 'not_found' | 'no_profile' | 'slot_taken' | 'outside_hours' | 'no_services' | 'details' | 'not_completed' | 'paid'
export type Result = { ok: true } | { ok: false; reason: 'forbidden' | 'invalid'; detail?: Refusal }

/** Status changes a barber may make on their own appointments (the workflow). */
export const BARBER_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  booked: ['confirmed', 'arrived', 'cancelled', 'no_show'],
  confirmed: ['arrived', 'in_chair', 'completed', 'cancelled', 'no_show'],
  arrived: ['in_chair', 'completed', 'no_show'],
  in_chair: ['completed'],
  completed: [],
  no_show: ['arrived'],
  cancelled: [],
}

/** Why a barber's status change is refused (each has its own message). */
export type StatusRefusal = 'not_yours' | 'not_in_workflow' | 'cancel_after_start' | 'not_started' | 'not_today'

/**
 * The single source of truth for a BARBER changing an appointment's status:
 *  - only appointments assigned to the barber
 *  - only moves in BARBER_TRANSITIONS
 *  - cancelled: only before the booked start time
 *  - arrived / in the chair: on the day of the appointment
 *  - no-show, or completed WITHOUT having started: only after the booked start time
 *  - in the chair → completed: always
 * Returns null when allowed.
 */
export function barberStatusCheck(a: Appointment, to: AppointmentStatus, barberId: BarberId | undefined, now = new Date()): StatusRefusal | null {
  if (!barberId || a.barberId !== barberId) return 'not_yours'
  if (!BARBER_TRANSITIONS[a.status].includes(to)) return 'not_in_workflow'
  const started = new Date(a.start).getTime() <= now.getTime()
  const sameDay = new Date(a.start).toDateString() === now.toDateString()
  if (to === 'cancelled' && started) return 'cancel_after_start'
  if (to === 'completed' && a.status !== 'in_chair' && !started) return 'not_started'
  if (to === 'no_show' && !started) return 'not_started'
  if ((to === 'arrived' || to === 'in_chair') && !sameDay && !started) return 'not_today'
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
 * every appointment of both barbers; Besir only his own, following the
 * workflow rules above.
 */
export function authorizeStatusChange(data: DemoData, session: Pick<Session, 'userId' | 'role'>, appointmentId: string, to: AppointmentStatus, now = new Date()): Result {
  const a = data.appointments.find((x) => x.id === appointmentId)
  if (!a) return { ok: false, reason: 'invalid', detail: 'not_found' }
  const who = actor(data, session)
  if (!who) return { ok: false, reason: 'forbidden' }
  if (who.account.role === 'owner') return { ok: true }
  if (!who.profile) return { ok: false, reason: 'forbidden', detail: 'no_profile' }
  if (a.status === to) return { ok: true }
  const refusal = barberStatusCheck(a, to, who.profile.id, now)
  return refusal ? { ok: false, reason: refusal === 'not_yours' ? 'forbidden' : 'invalid', detail: refusal } : { ok: true }
}

/** Who may record the cash for an appointment: the owner for both barbers, a barber for his own. */
export function authorizePayment(data: DemoData, session: Pick<Session, 'userId' | 'role'>, appointmentId: string): Result {
  const a = data.appointments.find((x) => x.id === appointmentId)
  if (!a) return { ok: false, reason: 'invalid', detail: 'not_found' }
  const who = actor(data, session)
  if (!who) return { ok: false, reason: 'forbidden' }
  if (who.account.role !== 'owner' && (!who.profile || a.barberId !== who.profile.id)) return { ok: false, reason: 'forbidden', detail: 'not_yours' }
  if (a.status !== 'completed') return { ok: false, reason: 'invalid', detail: 'not_completed' }
  return { ok: true }
}

/** The moves a barber may make right now on an appointment of their own. */
export function barberOptions(a: Appointment, now = new Date()): AppointmentStatus[] {
  return BARBER_TRANSITIONS[a.status].filter((to) => barberStatusCheck(a, to, a.barberId, now) === null)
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
    reviews: (raw.reviews ?? []).filter((r) => r.barberId === barberId && r.status === 'approved'),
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

interface Ctx {
  session: Session
  /** Data already scoped to what this role may see. */
  data: DemoData
  setStatus: (id: string, status: AppointmentStatus) => Result
  recordPayment: (id: string, amount: number) => Result
  clearPayment: (id: string) => Result
  createAppointment: (input: AppointmentInput) => Promise<Result & { id?: string }>
  updateAppointment: (id: string, input: Omit<AppointmentInput, 'source' | 'customer' | 'clientId'>) => Promise<Result>
  updateClient: (id: string, patch: { firstName: string; lastName: string; phone: string; email?: string; notes: string }) => Result
  updateService: (id: ServiceRecord['id'], patch: Partial<Pick<ServiceRecord, 'price' | 'duration' | 'active'>>) => Result
  setBarberHours: (id: BarberId, day: number, hours: Hours | null) => Result
  addBreak: (id: BarberId, day: number, start: string, end: string) => Result
  removeBreak: (id: BarberId, breakId: string) => Result
  addBlock: (id: BarberId, block: Omit<Block, 'id'>) => Result
  removeBlock: (id: BarberId, blockId: string) => Result
  updateProfile: (id: BarberId, patch: ProfilePatch) => Result
  updateBarber: (id: BarberId, patch: BarberPatch) => Result
  updateSettings: (patch: Partial<Settings>) => Result
  resetDemo: (empty: boolean) => Result
  moderateReview: (id: string, action: ReviewAction) => Result
}

const StoreContext = createContext<Ctx | null>(null)
const forbidden: Result = { ok: false, reason: 'forbidden' }
const invalid: Result = { ok: false, reason: 'invalid' }
const ok: Result = { ok: true }
const isTime = (t: string) => /^\d{2}:\d{2}$/.test(t)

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
    recordPayment: (id, amount) => {
      const fresh = readDb()
      const verdict = authorizePayment(fresh, session, id)
      if (!verdict.ok) return verdict
      if (!(Number.isFinite(amount) && amount >= 0 && amount < 1_000_000)) return invalid
      const a = fresh.appointments.find((x) => x.id === id)!
      mutate('payment.cash', `${a.ref} · ${amount} MKD`, (d) => {
        const t = d.appointments.find((x) => x.id === id)!
        t.payment = { amount: Math.round(amount), at: new Date().toISOString(), byName: session.name, byRole: session.role }
        t.updatedAt = new Date().toISOString()
      })
      return ok
    },
    clearPayment: (id) => {
      if (!isOwner()) return forbidden
      const a = readDb().appointments.find((x) => x.id === id)
      if (!a?.payment) return invalid
      mutate('payment.undo', a.ref, (d) => {
        const t = d.appointments.find((x) => x.id === id)!
        delete t.payment
        t.updatedAt = new Date().toISOString()
      })
      return ok
    },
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
