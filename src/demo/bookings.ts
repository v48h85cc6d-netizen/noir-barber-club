/**
 * DEMO BOOKING SERVICE — availability, booking, finding and cancelling
 * bookings against the local demo database. Customers have no accounts: they
 * book with first name, last name and phone, and manage the booking with its
 * reference plus either their phone number or the private manage code.
 *
 * Every rule is re-checked inside the write, while holding a lock shared by
 * all tabs (withBookingLock), so a time that was taken meanwhile is refused,
 * never double booked. Phase 2 repeats these checks in the database
 * (exclusion constraint on barber + time range, see supabase/migrations/006_indexes_and_constraints.sql).
 */
import { isLive } from '../lib/supabase'
import { cancelLive, createBookingLive, findMyAppointmentsLive } from '../supabase/public'
import type { Appointment, AppointmentItem, AppointmentStatus, AvailabilityRule, BarberRecord, Client, DemoData, ServiceRecord } from '../admin/data/types'
import { readDb, shortId, updateDb, withBookingLock } from './db'
import { isPhone } from './auth'
import { sha256 } from './sha256'

export interface Slot {
  time: string
  available: boolean
}

export const toKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const fromKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
export const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
export const at = (date: Date, time: string) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), Math.floor(toMin(time) / 60), toMin(time) % 60)

/** Minimum notice for online bookings made today. */
export const LEAD_MINUTES = 30
/** Start times are offered every 15 minutes. */
export const SLOT_STEP = 15
/** Every status except cancelled keeps the time reserved. */
export const BLOCKING: AppointmentStatus[] = ['booked', 'confirmed', 'arrived', 'in_chair', 'completed', 'no_show']
/** Statuses a customer may still cancel themselves. */
export const CUSTOMER_CANCELLABLE: AppointmentStatus[] = ['booked', 'confirmed']

export const activeBarbers = (d: DemoData) => d.barbers.filter((b) => b.active)
export const activeServices = (d: DemoData) => d.services.filter((s) => s.active)
/** Only active services with a configured duration can be booked. */
export const isBookable = (s: ServiceRecord) => s.active && typeof s.duration === 'number' && s.duration > 0

/** Price and duration of a selection, in the order of the menu. */
export function totals(d: DemoData, serviceIds: readonly string[]) {
  const picked = d.services.filter((s) => serviceIds.includes(s.id))
  const items: AppointmentItem[] = picked.filter(isBookable).map((s) => ({ serviceId: s.id, price: s.price, duration: s.duration! }))
  return {
    items,
    price: items.reduce((a, x) => a + x.price, 0),
    duration: items.reduce((a, x) => a + x.duration, 0),
    /** selected but not bookable (inactive or no duration) */
    unbookable: picked.filter((s) => !isBookable(s)).map((s) => s.id),
  }
}

/** Bookable days from today, as far ahead as the owner allows. */
export function bookingDays(d: DemoData, from = new Date()) {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  return Array.from({ length: d.settings.bookingWindowDays }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
}

type Interval = [number, number]

function subtract(list: Interval[], cut: Interval): Interval[] {
  const out: Interval[] = []
  for (const [s, e] of list) {
    if (cut[1] <= s || cut[0] >= e) out.push([s, e])
    else {
      if (cut[0] > s) out.push([s, cut[0]])
      if (cut[1] < e) out.push([cut[1], e])
    }
  }
  return out
}

/**
 * ON/OFF of a date under a list of rules: a one-time rule for that date wins;
 * otherwise an enabled recurring rule for that weekday makes it OFF; otherwise ON.
 */
export function ruleState(rules: readonly AvailabilityRule[] | undefined, date: Date): { off: boolean; rule?: AvailabilityRule; weekly?: AvailabilityRule } {
  const k = toKey(date)
  const list = (rules ?? []).filter((r) => r.enabled)
  const weekly = list.find((r) => r.type === 'weekly' && r.weekdays?.includes(date.getDay()))
  const one = list.find((r) => r.type === 'date' && r.date === k)
  if (one) return { off: one.effect === 'off', rule: one, weekly }
  return { off: !!weekly, rule: weekly, weekly }
}
/** Yusuf marked this barber OFF on that date. */
export const barberOff = (b: Pick<BarberRecord, 'availability'>, date: Date) => ruleState(b.availability, date).off
/** Yusuf set "No bookings" for that date: customers cannot book online (existing appointments stay). */
export const bookingsClosed = (d: Pick<DemoData, 'bookingRules'>, date: Date) => ruleState(d.bookingRules, date).off
/** Can a customer book this barber (or, with null, anybody) online on that date? */
export const customerCanBook = (d: DemoData, barberId: string | null, date: Date) => !bookingsClosed(d, date) && worksOn(d, barberId, date)

/** Whole-day blocks (holiday, sick day …) covering this date. */
export const blockedAllDay = (b: BarberRecord, date: Date) => {
  const k = toKey(date)
  return b.blocks.some((x) => !x.start && x.from <= k && k <= x.to)
}

/**
 * The barber's bookable time on a date, in minutes after midnight:
 * working hours minus weekly breaks minus blocked times. [] when off.
 */
export function workWindows(b: BarberRecord, date: Date): Interval[] {
  const h = b.hours[date.getDay()]
  if (!b.active || !h || blockedAllDay(b, date) || barberOff(b, date)) return []
  let list: Interval[] = [[toMin(h.start), toMin(h.end)]]
  for (const br of b.breaks) if (br.day === date.getDay()) list = subtract(list, [toMin(br.start), toMin(br.end)])
  const k = toKey(date)
  for (const x of b.blocks) if (x.start && x.end && x.from <= k && k <= x.to) list = subtract(list, [toMin(x.start), toMin(x.end)])
  return list.filter(([s, e]) => e > s)
}

/** Does this barber (or, with null, any barber) work on that date? */
export function worksOn(d: DemoData, barberId: string | null, date: Date) {
  const list = barberId ? activeBarbers(d).filter((b) => b.id === barberId) : activeBarbers(d)
  return list.some((b) => workWindows(b, date).length > 0)
}

/** Is anybody working that day at all (the shop is open)? */
export const shopOpen = (d: DemoData, date: Date) => worksOn(d, null, date)

/** Is the barber's chair taken anywhere in [start, start + duration)? */
export function busy(d: DemoData, barberId: string, start: Date, duration: number, ignoreId?: string) {
  const buffer = d.settings.bufferMinutes * 60_000
  const s = start.getTime()
  const e = s + duration * 60_000
  return d.appointments.some((a) => {
    if (a.barberId !== barberId || a.id === ignoreId || !BLOCKING.includes(a.status)) return false
    const as = new Date(a.start).getTime()
    const ae = as + a.duration * 60_000
    return s < ae + buffer && as < e + buffer
  })
}

const fits = (windows: Interval[], m: number, duration: number) => windows.some(([s, e]) => m >= s && m + duration <= e)

/** Start times for a barber on a date. Times that cannot hold the whole duration are not offered at all. */
export function slotsForBarber(d: DemoData, b: BarberRecord, date: Date, duration: number, now = new Date(), opts: { ignoreId?: string; staff?: boolean } = {}): Slot[] {
  const windows = workWindows(b, date)
  if (!windows.length || duration <= 0) return []
  const earliest = opts.staff ? -Infinity : now.getTime() + LEAD_MINUTES * 60_000
  const out: Slot[] = []
  const open = Math.min(...windows.map((w) => w[0]))
  const close = Math.max(...windows.map((w) => w[1]))
  for (let m = Math.ceil(open / SLOT_STEP) * SLOT_STEP; m + duration <= close; m += SLOT_STEP) {
    if (!fits(windows, m, duration)) continue
    const start = at(date, toTime(m))
    out.push({ time: toTime(m), available: start.getTime() >= earliest && !busy(d, b.id, start, duration, opts.ignoreId) })
  }
  return out
}

export function getSlots(d: DemoData, barberId: string, date: Date, duration: number, now = new Date()): Slot[] {
  const b = activeBarbers(d).find((x) => x.id === barberId)
  // global "No bookings" closes online booking for every barber
  return b && !bookingsClosed(d, date) ? slotsForBarber(d, b, date, duration, now) : []
}

/**
 * Can this barber take [time, time + duration) on that date? Used by online
 * booking and by the dashboard (staff may book at any free time inside the
 * working hours, also today without notice).
 */
export function checkTime(d: DemoData, barberId: string, date: Date, time: string, duration: number, now = new Date(), opts: { ignoreId?: string; staff?: boolean } = {}): 'ok' | 'outside_hours' | 'slot_taken' | 'too_soon' {
  const b = activeBarbers(d).find((x) => x.id === barberId)
  if (!b || !/^\d{2}:\d{2}$/.test(time)) return 'outside_hours'
  const m = toMin(time)
  if (!fits(workWindows(b, date), m, duration)) return 'outside_hours'
  const start = at(date, time)
  if (!opts.staff && start.getTime() < now.getTime() + LEAD_MINUTES * 60_000) return 'too_soon'
  if (busy(d, b.id, start, duration, opts.ignoreId)) return 'slot_taken'
  return 'ok'
}

/** Earliest free start (any barber, 30 min) from now, for the homepage. */
export function nextFreeChair(now = new Date()) {
  const d = readDb()
  for (let i = 0; i < 8; i++) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)
    if (bookingsClosed(d, date)) continue
    const times = activeBarbers(d)
      .flatMap((b) => slotsForBarber(d, b, date, 30, now))
      .filter((s) => s.available)
      .map((s) => s.time)
      .sort()
    if (times.length) return { offset: i, date, time: times[0] }
  }
  return null
}

/* ———————————————————————— customers ———————————————————————— */

/** Digits only; "00" international prefix and the "(0)" trunk zero written after a country code are dropped. */
export const phoneDigits = (p: string) => {
  let x = p.replace(/\(\s*0\s*\)/g, '').replace(/\D/g, '')
  if (x.startsWith('00')) x = x.slice(2)
  return x
}
/**
 * Same phone, written with or without the country code / leading zero, spaces,
 * dashes or brackets: "+389 70 555 111" = "0038970555111" = "070 555 111".
 * The shorter number must still have at least 8 digits, so a few trailing
 * digits never match on their own.
 */
export function samePhone(a: string, b: string) {
  const x = phoneDigits(a).replace(/^0+/, '')
  const y = phoneDigits(b).replace(/^0+/, '')
  if (x.length < 6 || y.length < 6) return false
  if (x === y) return true
  const [long, short] = x.length > y.length ? [x, y] : [y, x]
  return short.length >= 8 && long.length - short.length <= 3 && long.endsWith(short)
}

export const NAME_MAX = 40
export type DetailsField = 'firstName' | 'lastName' | 'phone' | 'email'
export interface CustomerDetails {
  firstName: string
  lastName: string
  phone: string
  /** optional, only for the shop's own records — online bookings never ask for it */
  email?: string
}
export const EMAIL_MAX = 120
export const isCustomerEmail = (e: string) => e.trim().length <= EMAIL_MAX && /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:.]{2,}$/.test(e.trim())
export function validateDetails(c: CustomerDetails): Partial<Record<DetailsField, 'required' | 'invalid'>> {
  const out: Partial<Record<DetailsField, 'required' | 'invalid'>> = {}
  // letters only, and nothing that looks like a web address (the same rule as the email function)
  const name = (v: string) => /^[\p{L}][\p{L}\p{M}' .-]*$/u.test(v.trim()) && v.trim().length <= NAME_MAX && !/\p{L}\.\p{L}{2,}/u.test(v) && v.trim().split(/\s+/).length <= 4
  if (!c.firstName.trim()) out.firstName = 'required'
  else if (!name(c.firstName)) out.firstName = 'invalid'
  if (!c.lastName.trim()) out.lastName = 'required'
  else if (!name(c.lastName)) out.lastName = 'invalid'
  if (!c.phone.trim()) out.phone = 'required'
  else if (!isPhone(c.phone)) out.phone = 'invalid'
  const email = c.email?.trim() ?? ''
  if (email && !isCustomerEmail(email)) out.email = 'invalid'
  return out
}

/** The same person: same phone and the same first and last name (a shared family phone keeps separate records). */
export function findOrCreateClient(d: DemoData, c: CustomerDetails, stamp: string): Client {
  const norm = (v: string) => v.trim().toLocaleLowerCase()
  const found = d.clients.find((x) => samePhone(x.phone, c.phone) && norm(x.firstName) === norm(c.firstName) && norm(x.lastName) === norm(c.lastName))
  const email = c.email?.trim().toLowerCase()
  if (found) {
    if (email) found.email = email // the latest address the customer gave
    return found
  }
  const client: Client = { id: shortId('cl-', 8).toLowerCase(), firstName: c.firstName.trim(), lastName: c.lastName.trim(), phone: c.phone.trim(), ...(email ? { email } : {}), since: stamp, notes: '' }
  d.clients.push(client)
  return client
}

export const clientName = (c: Pick<Client, 'firstName' | 'lastName'> | undefined) => (c ? `${c.firstName} ${c.lastName}`.trim() : '')

/* ———————————————————————— online booking ———————————————————————— */

export interface BookingRequest extends CustomerDetails {
  serviceIds: string[]
  barberId: string
  date: string // yyyy-mm-dd
  time: string // HH:MM
  note?: string
  /** language the customer is using */
  lang?: string
}

export type BookingError = 'invalid_details' | 'no_services' | 'service_unavailable' | 'invalid' | 'outside_window' | 'no_bookings' | 'too_soon' | 'slot_taken'
export type BookingResult = { ok: true; appointment: Pick<Appointment, 'id' | 'ref'> & Partial<Appointment>; manageCode: string } | { ok: false; error: BookingError | 'rate_limited' | 'network' }

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
function randomCode(len: number) {
  const buf = new Uint32Array(len)
  crypto.getRandomValues(buf)
  return Array.from(buf, (n) => CODE_CHARS[n % CODE_CHARS.length]).join('')
}
export const normRef = (ref: string) => ref.trim().toUpperCase().replace(/\s+/g, '')
export const manageHash = (ref: string, code: string) => sha256(`yb-manage:${normRef(ref)}:${code.trim().toUpperCase()}`)

function newRef(d: DemoData) {
  let ref = `YB-${randomCode(8)}`
  while (d.appointments.some((a) => a.ref === ref)) ref = `YB-${randomCode(8)}`
  return ref
}

/** Book online. Re-checks everything inside the locked write. */
export function createBooking(req: BookingRequest, now = new Date()): Promise<BookingResult> {
  if (isLive) {
    // the database re-checks everything (hours, rules, overlaps, rate limits) in one transaction
    const person = { firstName: req.firstName, lastName: req.lastName, phone: req.phone }
    if (Object.keys(validateDetails(person)).length) return Promise.resolve({ ok: false, error: 'invalid_details' })
    if (!req.serviceIds.length) return Promise.resolve({ ok: false, error: 'no_services' })
    return createBookingLive(req).then((r) => (r.ok ? { ok: true, appointment: { id: '', ref: '', start: r.start, duration: r.duration, price: r.price }, manageCode: '' } : r))
  }
  return withBookingLock(() => createBookingNow(req, now))
}

function createBookingNow(req: BookingRequest, now: Date): BookingResult {
  // name, surname and phone only: no email is needed (and none is stored from online bookings)
  const person = { firstName: req.firstName, lastName: req.lastName, phone: req.phone }
  if (Object.keys(validateDetails(person)).length) return { ok: false, error: 'invalid_details' }
  if (!req.serviceIds.length) return { ok: false, error: 'no_services' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(req.date) || !/^\d{2}:\d{2}$/.test(req.time)) return { ok: false, error: 'invalid' }

  return updateDb<BookingResult>((d) => {
    const sum = totals(d, req.serviceIds)
    if (sum.unbookable.length || sum.items.length !== new Set(req.serviceIds).size) return { ok: false, error: 'service_unavailable' }
    if (!activeBarbers(d).some((b) => b.id === req.barberId)) return { ok: false, error: 'invalid' }
    if (!bookingDays(d, now).map(toKey).includes(req.date)) return { ok: false, error: 'outside_window' }
    const date = fromKey(req.date)
    // re-checked here, inside the locked write: a request sent past the calendar is refused too
    if (bookingsClosed(d, date)) return { ok: false, error: 'no_bookings' }
    const verdict = checkTime(d, req.barberId, date, req.time, sum.duration, now)
    if (verdict === 'outside_hours') return { ok: false, error: 'invalid' }
    if (verdict !== 'ok') return { ok: false, error: verdict }

    const stamp = now.toISOString()
    const client = findOrCreateClient(d, person, stamp)
    const ref = newRef(d)
    const code = randomCode(6)
    const appointment: Appointment = {
      id: `ab-${ref.slice(3).toLowerCase()}`,
      ref,
      clientId: client.id,
      barberId: req.barberId,
      items: sum.items,
      start: at(date, req.time).toISOString(),
      duration: sum.duration,
      price: sum.price,
      status: 'booked',
      source: 'online',
      ...(req.note?.trim() ? { note: req.note.trim().slice(0, 300) } : {}),
      manageHash: manageHash(ref, code),
      ...(req.lang ? { lang: req.lang } : {}),
      createdAt: stamp,
      updatedAt: stamp,
    }
    d.appointments.push(appointment)
    d.appointments.sort((a, b) => a.start.localeCompare(b.start))
    d.audit.unshift({ id: shortId('l-'), at: stamp, actor: clientName(client), role: 'customer', action: 'booking.create', target: `${ref} · ${d.barbers.find((b) => b.id === req.barberId)?.name}` })
    return { ok: true, appointment, manageCode: code }
  })
}

/* ———————————————————————— my appointments (no account, no code) ———————————————————————— */

/** The customer's own details: first name, last name and the phone number used for booking. */
export interface Person {
  firstName: string
  lastName: string
  phone: string
}

/** Proof that the visitor owns a booking: their name + phone, or (internally) the private manage code. */
export type Proof = { person: Person } | { code: string }

/** Names compared without case, accents or extra spaces ("Çelik" = "celik"). */
export const normName = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('en')

/** All three must match: first name, last name and phone (with or without country code / spaces). */
export function personMatches(c: Pick<Client, 'firstName' | 'lastName' | 'phone'> | undefined, p: Person) {
  return !!c && samePhone(c.phone, p.phone) && normName(c.firstName) === normName(p.firstName) && normName(c.lastName) === normName(p.lastName)
}

/** What a customer may see of their booking — nothing about other people. */
export interface CustomerView {
  /** internal id */
  id: string
  /** internal booking number (never needed by the customer) */
  ref: string
  status: AppointmentStatus
  start: string
  duration: number
  price: number
  items: AppointmentItem[]
  barberId: string
  barberName: string
  firstName: string
  lastName: string
  canCancel: boolean
  cancelledBy?: 'customer' | 'owner' | 'barber'
}

/** The appointment with this id, only if the proof matches its customer; otherwise null. */
export function verifyProof(d: DemoData, id: string, proof: Proof): Appointment | null {
  const a = d.appointments.find((x) => x.id === id)
  if (!a) return null
  if ('code' in proof) return a.manageHash && a.manageHash === manageHash(a.ref, proof.code) ? a : null
  return personMatches(d.clients.find((x) => x.id === a.clientId), proof.person) ? a : null
}

export function customerCanCancel(a: Appointment, d: DemoData, now = new Date()) {
  if (!CUSTOMER_CANCELLABLE.includes(a.status)) return false
  const start = new Date(a.start).getTime()
  return start > now.getTime() && start - now.getTime() >= d.settings.cancellationHours * 3_600_000
}

function view(d: DemoData, a: Appointment, now: Date): CustomerView {
  const c = d.clients.find((x) => x.id === a.clientId)
  return {
    id: a.id,
    ref: a.ref,
    status: a.status,
    start: a.start,
    duration: a.duration,
    price: a.price,
    items: a.items,
    barberId: a.barberId,
    barberName: d.barbers.find((b) => b.id === a.barberId)?.name ?? '',
    firstName: c?.firstName ?? '',
    lastName: c?.lastName ?? '',
    canCancel: customerCanCancel(a, d, now),
    ...(a.cancelled ? { cancelledBy: a.cancelled.by } : {}),
  }
}

/* —— search limit (demo: per browser; Phase 2: per IP on the server) —— */
export const LOOKUP_LIMIT = 8
export const LOOKUP_WINDOW_MS = 10 * 60_000
const LOOKUPS = 'yb.lookups'
function recentLookups(now: number): number[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(LOOKUPS) ?? '[]') as number[]
    return Array.isArray(list) ? list.filter((t) => typeof t === 'number' && now - t < LOOKUP_WINDOW_MS) : []
  } catch {
    return []
  }
}
function noteLookup(list: number[], now: number) {
  try {
    window.localStorage.setItem(LOOKUPS, JSON.stringify([...list, now]))
  } catch {
    /* storage blocked */
  }
}

export type LookupResult = { ok: true; appointments: CustomerView[] } | { ok: false; error: 'invalid' | 'rate_limited' | 'network' }

/**
 * "My appointments": every appointment of the customer whose first name, last
 * name AND phone match (no reference, no code, no email). A wrong name, a wrong
 * phone or an unknown customer all give the same empty answer, so the search
 * does not reveal whether a phone number is known. At most LOOKUP_LIMIT
 * searches per 10 minutes.
 */
export function findMyAppointments(p: Person, now?: Date, opts?: { live?: boolean }): LookupResult | Promise<LookupResult>
export function findMyAppointments(p: Person, now = new Date(), opts: { live?: boolean } = {}): LookupResult | Promise<LookupResult> {
  const person = { firstName: p.firstName ?? '', lastName: p.lastName ?? '', phone: p.phone ?? '' }
  const bad = validateDetails(person)
  if (bad.firstName || bad.lastName || bad.phone) return { ok: false, error: 'invalid' }
  // the database limits the searches per network address and per phone number
  if (isLive) return findMyAppointmentsLive(person)
  const t = now.getTime()
  // a live refresh of a list already found (same details) is not a new search
  if (!opts.live) {
    const recent = recentLookups(t)
    if (recent.length >= LOOKUP_LIMIT) return { ok: false, error: 'rate_limited' }
    noteLookup(recent, t)
  }
  const d = readDb()
  const ids = new Set(d.clients.filter((c) => personMatches(c, person)).map((c) => c.id))
  const list = d.appointments.filter((a) => ids.has(a.clientId)).map((a) => view(d, a, now))
  return { ok: true, appointments: list }
}

/** One appointment, if the proof matches (re-read live after changes at the shop). */
export function findBooking(id: string, proof: Proof, now = new Date()): CustomerView | null {
  const d = readDb()
  const a = verifyProof(d, id, proof)
  return a ? view(d, a, now) : null
}

export type CancelResult = { ok: true; view: CustomerView } | { ok: false; error: 'not_found' | 'too_late' | 'already_cancelled' | 'rate_limited' | 'network' }

/** The customer cancels their own booking (name + phone checked again here). The time becomes free immediately. */
export function cancelByCustomer(id: string, proof: Proof, now = new Date(), current?: CustomerView): Promise<CancelResult> {
  // the database checks the name + phone again and refuses with the same answer for a wrong person
  if (isLive) return current && 'person' in proof ? cancelLive(current, proof.person) : Promise.resolve({ ok: false, error: 'not_found' })
  return withBookingLock(() =>
    updateDb<CancelResult>((d) => {
      const a = verifyProof(d, id, proof)
      if (!a) return { ok: false, error: 'not_found' }
      if (a.status === 'cancelled') return { ok: false, error: 'already_cancelled' }
      if (!customerCanCancel(a, d, now)) return { ok: false, error: 'too_late' }
      const c = d.clients.find((x) => x.id === a.clientId)
      const stamp = now.toISOString()
      a.status = 'cancelled'
      a.cancelled = { by: 'customer', name: clientName(c), at: stamp }
      a.updatedAt = stamp
      d.audit.unshift({ id: shortId('l-'), at: stamp, actor: clientName(c), role: 'customer', action: 'booking.cancel', target: a.ref })
      return { ok: true, view: view(d, a, now) }
    }),
  )
}
