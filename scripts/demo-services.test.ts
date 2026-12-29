/**
 * Rule checks for the DEMO booking services (no browser needed).
 * Run: npm run test:demo
 * localStorage is replaced by an in-memory stand-in.
 */
class MemStorage {
  private m = new Map<string, string>()
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v))
  }
  removeItem(k: string) {
    this.m.delete(k)
  }
  clear() {
    this.m.clear()
  }
}
const target = new EventTarget()
Object.assign(globalThis, {
  window: Object.assign(globalThis, {
    localStorage: new MemStorage(),
    sessionStorage: new MemStorage(),
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
  }),
})

const { auth } = await import('../src/demo/auth')
const { readDb, resetDb, updateDb } = await import('../src/demo/db')
const B = await import('../src/demo/bookings')
const { summary, revenueOf } = await import('../src/admin/data/select')

let pass = 0
let fail = 0
const ok = (cond: unknown, msg: string) => {
  if (cond) pass++
  else fail++
  console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`)
}

/* ——— a fixed day: next Monday, "now" is 07:00 that morning ——— */
const base = new Date()
const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() + ((8 - base.getDay()) % 7 || 7))
const now = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate(), 7, 0)
const day = B.toKey(monday)
const sunday = B.toKey(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6))
// online bookings ask only for first name, last name and phone (no email)
const guest = { firstName: 'Ilir', lastName: 'Hoxha', phone: '+389 70 555 111' }

resetDb({ empty: true })

/* ——— staff logins (customers have none) ——— */
ok(auth.signIn('owner@gmail.com', 'Owner112233', 'owner').ok, 'Yusuf signs in with the owner login')
ok(auth.getSession()?.barberId === 'yusuf', 'the owner account is Yusuf')
auth.signOut()
const bs = auth.signIn('barber@gmail.com', 'Barber@gmail.com', 'barber')
ok(bs.ok && bs.value.barberId === 'besir', 'Besir signs in with the barber login')
auth.signOut()
ok(!auth.signIn('barber@gmail.com', 'Barber@gmail.com', 'owner').ok, 'barber credentials do not open the owner login')
ok(!auth.signIn('owner@gmail.com', 'wrong', 'owner').ok, 'wrong password is refused')

/* ——— Remember me / sessions ——— */
const ls = window.localStorage
const ss = window.sessionStorage
auth.signInStaff('owner@gmail.com', 'Owner112233', { remember: false })
ok(ss.getItem('yb.demo.session') && !ls.getItem('yb.demo.session'), 'without Remember me the session is browser-session only (sessionStorage)')
const plain = auth.getSession()!
ok(!plain.remember && Date.parse(plain.expiresAt) - Date.now() <= 12 * 3600_000 + 1000, 'a normal session expires after 12 hours without use')
auth.signInStaff('owner@gmail.com', 'Owner112233', { remember: true })
ok(ls.getItem('yb.demo.session') && !ss.getItem('yb.demo.session'), 'with Remember me the session survives a browser restart (localStorage), the other copy is removed')
const rem = auth.getSession()!
ok(rem.remember && rem.role === 'owner' && Math.round((Date.parse(rem.expiresAt) - Date.now()) / 86_400_000) === 30, 'remembered session: owner, 30 days')
const stored = `${ls.getItem('yb.demo.session')}${ss.getItem('yb.demo.session')}`
ok(!stored.includes('Owner112233') && !stored.includes(readDb().accounts.find((a) => a.id === 'u-yusuf')!.passwordHash), 'the session record holds no password and no password digest')
ok(!/"role"/.test(ls.getItem('yb.demo.session')!), 'the role is not stored in the session: it is re-read from the account')
// "browser restart": a fresh sessionStorage, localStorage kept
;(ss as unknown as { clear(): void }).clear()
ok(auth.getSession()?.accountId === 'u-yusuf', 'after a browser restart Yusuf is still signed in')
// expiry is respected
const raw = JSON.parse(ls.getItem('yb.demo.session')!)
ls.setItem('yb.demo.session', JSON.stringify({ ...raw, expiresAt: new Date(Date.now() - 1000).toISOString() }))
ok(auth.getSession() === null, 'an expired remembered session is not accepted')
auth.signInStaff('barber@gmail.com', 'Barber@gmail.com', { remember: true })
ok(auth.getSession()?.role === 'barber' && auth.getSession()?.barberId === 'besir', 'Besir’s remembered session restores the barber dashboard')
updateDb((d) => {
  d.accounts.find((a) => a.id === 'u-besir')!.active = false
})
ok(auth.getSession() === null, 'a deactivated account loses its remembered session at once')
updateDb((d) => {
  d.accounts.find((a) => a.id === 'u-besir')!.active = true
})
auth.signOut()
ok(auth.getSession() === null && !ls.getItem('yb.demo.session') && !ss.getItem('yb.demo.session'), 'Logout ends a remembered session and clears both storages')
// a browser-session copy in another tab is dropped after sign-out elsewhere
ss.setItem('yb.demo.session', JSON.stringify({ ...raw, accountId: 'u-yusuf', signedInAt: new Date(Date.now() - 5000).toISOString(), expiresAt: new Date(Date.now() + 3600_000).toISOString(), remember: false }))
ok(auth.getSession() === null, 'a session started before a Logout is no longer valid (other tabs)')
ss.removeItem('yb.demo.session')

/* ——— catalogue ——— */
const d0 = readDb()
ok(d0.barbers.length === 2 && d0.barbers.map((b) => b.name).join() === 'Yusuf,Besir', 'exactly two barbers: Yusuf and Besir')
const price = Object.fromEntries(d0.services.map((s) => [s.id, [s.price, s.duration]]))
ok(
  JSON.stringify(price) ===
    JSON.stringify({ 'fade-haircut': [400, 30], 'classic-haircut': [350, 25], 'beard-trim': [200, 15], 'hair-wash': [100, 5], 'face-mask': [300, null], waxing: [250, null] }),
  'services, prices (MKD) and durations as specified; face mask and waxing have no duration',
)
ok(!B.isBookable(d0.services.find((s) => s.id === 'face-mask')!), 'a service without duration is not bookable')

/* ——— totals ——— */
const tot = B.totals(d0, ['fade-haircut', 'beard-trim', 'hair-wash'])
ok(tot.price === 700 && tot.duration === 50, 'fade + beard + wash = 700 MKD and 50 min')
ok(B.totals(d0, ['classic-haircut', 'face-mask']).unbookable.includes('face-mask'), 'a total with face mask reports it as unbookable')

/* ——— hours ——— */
ok(B.getSlots(d0, 'yusuf', B.fromKey(sunday), 30, now).length === 0, 'Sunday: closed, no times')
const mon = B.getSlots(d0, 'yusuf', monday, 30, now)
ok(mon[0]?.time === '09:00' && mon.at(-1)?.time === '19:30', 'Monday 30-min times run 09:00 … 19:30 (ends by 20:00)')
ok(!B.getSlots(d0, 'yusuf', monday, 50, now).some((s) => s.time === '19:15'), 'a 50-min booking cannot start at 19:15 (would end after 20:00)')

/* ——— booking ——— */
const r1 = await B.createBooking({ ...guest, serviceIds: ['fade-haircut', 'beard-trim'], barberId: 'yusuf', date: day, time: '10:00' }, now)
ok(r1.ok, 'guest books fade + beard with Yusuf at 10:00 (no account)')
if (!r1.ok) throw new Error('booking failed')
ok(/^YB-[A-Z2-9]{8}$/.test(r1.appointment.ref), `unique reference ${r1.appointment.ref}`)
ok(r1.appointment.price === 600 && r1.appointment.duration === 45, 'stored total 600 MKD, 45 min')
ok(readDb().clients.some((c) => c.firstName === 'Ilir' && c.lastName === 'Hoxha' && c.phone === guest.phone && !c.email), 'the customer is recorded with name and phone, without email')

const slots = B.getSlots(readDb(), 'yusuf', monday, 30, now)
ok(!slots.find((s) => s.time === '10:00')?.available && !slots.find((s) => s.time === '10:30')?.available, 'the 10:00–10:45 interval is no longer offered')
ok(slots.find((s) => s.time === '09:30')?.available, '09:30 (ends 10:00) is still free')
ok(!slots.find((s) => s.time === '09:45')?.available, '09:45 for 30 min would overlap and is not offered')
ok(B.getSlots(readDb(), 'besir', monday, 30, now).find((s) => s.time === '10:00')?.available, 'Besir’s own diary is independent: 10:00 still free for him')

const dbl = await B.createBooking({ ...guest, firstName: 'Arben', phone: '+389 71 000 222', serviceIds: ['classic-haircut'], barberId: 'yusuf', date: day, time: '10:15' }, now)
ok(!dbl.ok && dbl.error === 'slot_taken', 'an overlapping booking is refused (slot_taken)')

const race = await Promise.all([
  B.createBooking({ ...guest, firstName: 'Samir', phone: '+389 72 111 333', serviceIds: ['classic-haircut'], barberId: 'besir', date: day, time: '12:00' }, now),
  B.createBooking({ ...guest, firstName: 'Mehmet', phone: '+389 72 444 555', serviceIds: ['fade-haircut'], barberId: 'besir', date: day, time: '12:00' }, now),
])
ok(race.filter((r) => r.ok).length === 1 && race.some((r) => !r.ok && r.error === 'slot_taken'), 'two simultaneous bookings for the same time: exactly one wins')

const unb = await B.createBooking({ ...guest, serviceIds: ['face-mask'], barberId: 'yusuf', date: day, time: '15:00' }, now)
ok(!unb.ok && unb.error === 'service_unavailable', 'a service without duration cannot be booked online')
const sun = await B.createBooking({ ...guest, serviceIds: ['beard-trim'], barberId: 'yusuf', date: sunday, time: '10:00' }, now)
ok(!sun.ok, 'booking on Sunday is refused')
const late = await B.createBooking({ ...guest, serviceIds: ['hair-wash'], barberId: 'yusuf', date: day, time: '07:15' }, now)
ok(!late.ok, 'booking outside working hours is refused')
ok(Object.keys(B.validateDetails(guest)).length === 0, 'name + phone are enough: no email is required')
const withMail = await B.createBooking({ ...guest, email: 'someone@example.com', serviceIds: ['hair-wash'], barberId: 'yusuf', date: day, time: '16:00' }, now)
ok(withMail.ok && !readDb().clients.find((c) => c.id === withMail.appointment.clientId)?.email, 'an email sent along by an old client is ignored (never stored, never validated)')
if (withMail.ok) await B.cancelByCustomer(withMail.appointment.id, { person: guest }, now)
const bad = await B.createBooking({ firstName: '', lastName: 'X', phone: '12', serviceIds: ['hair-wash'], barberId: 'yusuf', date: day, time: '16:00' }, now)
ok(!bad.ok && bad.error === 'invalid_details', 'missing name / invalid phone is refused')

/* ——— breaks and blocks ——— */
updateDb((d) => {
  d.barbers.find((b) => b.id === 'besir')!.breaks.push({ id: 'br1', day: monday.getDay(), start: '13:00', end: '14:00' })
})
ok(!B.getSlots(readDb(), 'besir', monday, 30, now).some((s) => s.time >= '12:45' && s.time < '14:00'), 'a weekly break (13:00–14:00) removes those times, also 12:45 for 30 min')
updateDb((d) => {
  d.barbers.find((b) => b.id === 'yusuf')!.blocks.push({ id: 'bl1', from: day, to: day, reason: 'holiday' })
})
ok(!B.worksOn(readDb(), 'yusuf', monday) && B.getSlots(readDb(), 'yusuf', monday, 30, now).length === 0, 'a whole-day block closes Yusuf’s day')
updateDb((d) => {
  d.barbers.find((b) => b.id === 'yusuf')!.blocks = []
})

/* ——— "My appointments": first name + last name + phone (no reference, no code, no email) ——— */
const mine = (p: B.Person, at = now) => {
  const r = B.findMyAppointments(p, at)
  if (!r.ok) throw new Error(`lookup refused: ${r.error}`)
  return r.appointments
}
const resetLookups = () => window.localStorage.removeItem('yb.lookups')
const id1 = r1.appointment.id
const found = mine(guest)
ok(found.some((a) => a.id === id1), 'first name + last name + phone find the appointment (no reference asked)')
ok(found.every((a) => a.firstName === 'Ilir' && a.lastName === 'Hoxha'), 'only Ilir Hoxha’s own appointments are returned')
const v1 = found.find((a) => a.id === id1)!
ok(v1.barberName === 'Yusuf' && v1.duration === 45 && v1.price === 600 && v1.items.length === 2 && v1.status === 'booked' && v1.canCancel, 'the view has barber, services, duration, price, status and the cancel right')
ok(!('clientId' in v1) && !('phone' in v1) && !('manageHash' in v1) && !('email' in v1), 'the view holds no phone, client id, email or secret')
for (const phone of ['+38970555111', '0038970555111', '070 555 111', '070-555-111', '(070) 555 111', '+389 (0)70 555 111']) {
  resetLookups()
  ok(mine({ ...guest, phone }).some((a) => a.id === id1), `phone format "${phone}" finds the same appointment`)
}
resetLookups()
ok(!B.samePhone('+389 70 555 111', '555111') && !B.samePhone('+389 70 555 111', '+44 70 555 111 0'), 'a few trailing digits or a different number never match')
ok(mine({ firstName: '  ilir ', lastName: 'HOXHA', phone: guest.phone }).some((a) => a.id === id1), 'names are matched without case or extra spaces')
ok(mine({ firstName: 'Ilír', lastName: 'Hoxhá', phone: guest.phone }).some((a) => a.id === id1), 'names are matched with or without accents')
ok(mine({ ...guest, phone: '+389 70 999 999' }).length === 0, 'a wrong phone finds nothing')
ok(mine({ ...guest, lastName: 'Krasniqi' }).length === 0, 'a wrong last name finds nothing (the phone alone is not enough)')
ok(mine({ ...guest, firstName: 'Arben' }).length === 0, 'a wrong first name finds nothing')
resetLookups()
ok(mine({ firstName: 'Luka', lastName: 'Hoxha', phone: '+389 75 123 123' }).length === 0, 'an unknown customer gets the same empty answer (nothing revealed)')
const otherPerson = mine({ firstName: 'Samir', lastName: 'Hoxha', phone: '+389 72 111 333' }).concat(mine({ firstName: 'Mehmet', lastName: 'Hoxha', phone: '+389 72 444 555' }))
ok(otherPerson.length === 1 && !otherPerson.some((a) => a.id === id1), 'another customer sees only their own appointment, never Ilir’s')
const missing = B.findMyAppointments({ firstName: 'Ilir', lastName: '', phone: guest.phone }, now)
ok(!missing.ok && missing.error === 'invalid', 'all three fields are required')
ok(!B.findMyAppointments({ ...guest, phone: '12' }, now).ok, 'an invalid phone is refused before searching')

// abuse protection: at most LOOKUP_LIMIT searches per 10 minutes
resetLookups()
for (let i = 0; i < B.LOOKUP_LIMIT; i++) B.findMyAppointments({ firstName: 'Test', lastName: 'Person', phone: `+389 70 000 ${String(100 + i)}` }, now)
const limited = B.findMyAppointments(guest, now)
ok(!limited.ok && limited.error === 'rate_limited', `search ${B.LOOKUP_LIMIT + 1} within 10 minutes is refused (no phone number guessing)`)
ok(B.findMyAppointments(guest, new Date(now.getTime() + B.LOOKUP_WINDOW_MS + 1000)).ok, 'searching works again after 10 minutes')
ok(B.findMyAppointments(guest, now, { live: true }).ok, 'refreshing a list that was already found is not counted as a search')
resetLookups()

// cancelling: only one's own appointment, only within the rules
const wrong = await B.cancelByCustomer(id1, { person: { ...guest, phone: '+389 70 000 000' } }, now)
ok(!wrong.ok && wrong.error === 'not_found', 'cancelling with a wrong phone is refused')
const stranger = await B.cancelByCustomer(id1, { person: { firstName: 'Samir', lastName: 'Hoxha', phone: '+389 72 111 333' } }, now)
ok(!stranger.ok && stranger.error === 'not_found', 'another customer cannot cancel Ilir’s appointment, even knowing its id')
ok(readDb().appointments.find((a) => a.id === id1)!.status === 'booked', 'Ilir’s appointment is untouched after the refused attempts')
const c = await B.cancelByCustomer(id1, { person: { firstName: 'ilir', lastName: 'hoxha', phone: '070 555 111' } }, now)
ok(c.ok && c.view.status === 'cancelled', 'the customer cancels with first name + last name + phone')
const ca = readDb().appointments.find((a) => a.id === id1)!
ok(ca.cancelled?.by === 'customer' && !!ca.cancelled.at, 'who cancelled and when is recorded')
ok(mine(guest).find((a) => a.id === id1)?.status === 'cancelled', 'the cancelled appointment stays in the customer’s list as cancelled')
ok(B.getSlots(readDb(), 'yusuf', monday, 45, now).find((s) => s.time === '10:00')?.available, 'the cancelled interval is free again at once')
const again = await B.createBooking({ ...guest, firstName: 'Luka', phone: '+389 75 123 123', serviceIds: ['fade-haircut', 'beard-trim'], barberId: 'yusuf', date: day, time: '10:00' }, now)
ok(again.ok, 'someone else can book the released time')
const twice = await B.cancelByCustomer(id1, { person: guest }, now)
ok(!twice.ok && twice.error === 'already_cancelled', 'cancelling twice is refused')
const luka = { firstName: 'Luka', lastName: 'Hoxha', phone: '+389 75 123 123' }
const lukaId = again.ok ? again.appointment.id : ''
const shortly = new Date(new Date(again.ok ? again.appointment.start : 0).getTime() - (readDb().settings.cancellationHours * 3_600_000 - 60_000))
if (readDb().settings.cancellationHours > 0) {
  const close = await B.cancelByCustomer(lukaId, { person: luka }, shortly)
  ok(!close.ok && close.error === 'too_late', `within ${readDb().settings.cancellationHours} h of the start, online cancelling is refused (cancellation rule)`)
}
const started = await B.cancelByCustomer(lukaId, { person: luka }, new Date(monday.getFullYear(), monday.getMonth(), monday.getDate(), 10, 5))
ok(!started.ok && started.error === 'too_late', 'after the start the customer can no longer cancel online')
ok(B.findBooking(lukaId, { person: luka }, now)?.canCancel === true && B.findBooking(lukaId, { person: guest }, now) === null, 'a single appointment is shown only to its own customer')
ok(B.findBooking(lukaId, { code: again.ok ? again.manageCode : '' }, now) !== null, 'the internal manage code still identifies the booking (not needed by customers)')

/* ——— revenue: only completed AND paid ——— */
const ids = readDb().appointments.map((a) => a.id)
updateDb((d) => {
  const [a, b2, c2] = d.appointments.filter((x) => x.status === 'booked')
  a.status = 'completed'
  a.payment = { amount: a.price, at: now.toISOString(), byName: 'Yusuf', byRole: 'owner' }
  b2.status = 'completed' // completed, not paid
  if (c2) c2.status = 'cancelled'
})
const list = readDb().appointments.filter((a) => ids.includes(a.id))
const paidAmount = list.find((a) => a.payment)!.payment!.amount
ok(revenueOf(list) === paidAmount, `revenue counts only the completed + paid appointment (${paidAmount} MKD)`)
const s = summary(list)
ok(s.unpaid === 1 && s.paid === 1, 'summary: 1 paid, 1 unpaid (old "completed" without cash counts as unpaid)')

/* ——— booking availability & barber ON/OFF ——— */
{
  const S = await import('../src/admin/data/store')
  const k = B.toKey(monday)
  const stamp = now.toISOString()
  const free = (id: string) => B.getSlots(readDb(), id, monday, 30, now).filter((x) => x.available).length
  const setBarber = (id: string, off: boolean) => updateDb((d) => { const b = d.barbers.find((x) => x.id === id)!; b.availability = S.withDayState(b.availability ?? [], k, off, 'Yusuf', stamp) })
  const setShop = (off: boolean) => updateDb((d) => { d.bookingRules = S.withDayState(d.bookingRules ?? [], k, off, 'Yusuf', stamp) })
  const snap = () => JSON.stringify(readDb().appointments.map((a) => [a.id, a.status, a.start, a.barberId]))
  const before = snap()
  ok(free('yusuf') > 0 && free('besir') > 0, 'normal day: both barbers have free times')
  setBarber('yusuf', true)
  ok(free('yusuf') === 0 && free('besir') > 0, 'A: Yusuf OFF, Besir ON → only Besir can be booked')
  ok(!B.customerCanBook(readDb(), 'yusuf', monday) && B.customerCanBook(readDb(), 'besir', monday), 'A: the calendar disables the date for Yusuf only')
  const byp = await B.createBooking({ ...guest, firstName: 'Direkt', phone: '+389 70 123 001', serviceIds: ['classic-haircut'], barberId: 'yusuf', date: k, time: '10:00' }, now)
  ok(!byp.ok, 'a direct request for an OFF barber is refused (not only hidden in the calendar)')
  setBarber('yusuf', false)
  setBarber('besir', true)
  ok(free('yusuf') > 0 && free('besir') === 0, 'B / E: Yusuf back ON is bookable again; Besir OFF')
  setBarber('yusuf', true)
  ok(free('yusuf') === 0 && free('besir') === 0 && !B.customerCanBook(readDb(), null, monday), 'C: both OFF → nobody can be booked')
  setBarber('yusuf', false)
  setBarber('besir', false)
  ok(readDb().barbers.every((b) => (b.availability ?? []).length === 0), 'switching back ON leaves no duplicate or leftover rules')
  setShop(true)
  ok(free('yusuf') === 0 && free('besir') === 0, 'D: “No bookings” → no customer times for either barber (both are ON)')
  ok(B.workWindows(readDb().barbers[0], monday).length > 0, 'D: “No bookings” does not mark the barbers OFF')
  const shopByp = await B.createBooking({ ...guest, firstName: 'Direkt', phone: '+389 70 123 002', serviceIds: ['classic-haircut'], barberId: 'besir', date: k, time: '11:00' }, now)
  ok(!shopByp.ok && shopByp.error === 'no_bookings', 'D: a direct booking request on a “No bookings” date is refused')
  setShop(false)
  ok(free('yusuf') > 0, 'bookings restored')
  // recurring
  updateDb((d) => { d.bookingRules = [{ id: 'w1', type: 'weekly', weekdays: [1, 2], effect: 'off', enabled: true, note: '', createdAt: stamp, createdBy: 'Yusuf', updatedAt: stamp, updatedBy: 'Yusuf' }] })
  const tue = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 1)
  const wed = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 2)
  const nextMon = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7)
  ok(B.bookingsClosed(readDb(), monday) && B.bookingsClosed(readDb(), tue) && B.bookingsClosed(readDb(), nextMon) && !B.bookingsClosed(readDb(), wed), 'recurring Mon + Tue: every Monday and Tuesday closed, Wednesday open')
  setShop(false)
  ok(!B.bookingsClosed(readDb(), monday) && B.bookingsClosed(readDb(), nextMon), 'one Monday re-opened by exception; the next Monday stays closed')
  ok(S.weeklyConflict(readDb().bookingRules!, [2, 3]), 'a second recurring rule for Tuesday is a conflict (no duplicate rules)')
  updateDb((d) => { d.bookingRules![0].enabled = false })
  ok(!B.bookingsClosed(readDb(), tue), 'a paused recurring rule closes nothing')
  updateDb((d) => { d.bookingRules = [] })
  ok(snap() === before, 'no appointment was cancelled or removed by any availability change')
  // permissions
  const dd = readDb()
  ok(S.authorizeAvailability(dd, { userId: 'u-yusuf', role: 'owner' }).ok, 'Yusuf may change availability')
  ok(!S.authorizeAvailability(dd, { userId: 'u-besir', role: 'barber' }).ok, 'Besir may NOT change his own, Yusuf’s or the shop’s availability')
  ok(!S.authorizeAvailability(dd, { userId: 'u-besir', role: 'owner' }).ok, 'Besir claiming the owner role is refused')
  const scoped = S.scopeForBarber(dd, 'besir', 'u-besir')
  ok(scoped.barbers.length === 1 && (scoped.bookingRules ?? []).length === 0, 'Besir receives only his own availability (read-only), not Yusuf’s')
}

/* ——— customer reviews ——— */
const R = await import('../src/demo/reviews')
const { scopeForBarber, authorizeReviewModeration } = await import('../src/admin/data/store')
resetDb({ empty: true })
ok(readDb().reviews.length === 0, 'no reviews exist by default (none are invented)')
ok(R.reviewStats([]).average === null && R.reviewStats([]).count === 0, 'with no reviews there is no average (null, not a made-up number)')
// customer reviews: no booking reference or code; anti-spam checks inside the write
const T0 = now.getTime()
const rvStarted = T0 - 20_000
const rvIn = (o: Record<string, unknown> = {}) => ({ barberId: 'yusuf', name: 'Ilir H.', rating: 5, comment: 'Great fade, very precise work.', startedAt: rvStarted, ...o }) as Parameters<typeof R.submitReview>[0]
const tryRv = (o: Record<string, unknown>, dev = 'dv-test-1') => R.submitReview(rvIn(o), now, dev)
ok((await tryRv({ rating: 0 })).ok === false, 'a rating of 0 stars is refused')
ok((await tryRv({ rating: 6 })).ok === false, 'a rating of 6 stars is refused')
ok((await tryRv({ rating: 4.5 })).ok === false, 'half stars are refused')
ok((await tryRv({ name: '' })).ok === false && (await tryRv({ name: 'A' })).ok === false, 'a missing or one-letter name is refused')
ok((await tryRv({ name: 'x'.repeat(41) })).ok === false, 'a name longer than 40 characters is refused')
ok((await tryRv({ name: '<script>' })).ok === false && (await tryRv({ name: '12345' })).ok === false, 'a name with symbols or digits is refused')
ok((await tryRv({ comment: 'x'.repeat(1001) })).ok === false, 'a comment longer than 1000 characters is refused')
let rvSr = await tryRv({ comment: 'Cheap watches at www.spam-shop.com' })
ok(!rvSr.ok && rvSr.error === 'links', 'links in the comment are refused')
ok(((await tryRv({ comment: 'Call me on 070 123 456' })) as { error?: string }).error === 'links', 'phone numbers in the comment are refused (private data)')
ok(((await tryRv({ comment: 'write to me@mail.com' })) as { error?: string }).error === 'links', 'e-mail addresses in the comment are refused (private data)')
ok(((await tryRv({ barberId: 'someone' })) as { field?: string }).field === 'barber', 'an unknown barber is refused')
ok(((await tryRv({ website: 'http://bot' })) as { error?: string }).error === 'invalid', 'the honeypot field filled in (bot) is refused')
ok(((await tryRv({ startedAt: T0 - 500 })) as { error?: string }).error === 'too_fast', 'a form sent within 3 seconds of opening (bot) is refused')
ok(readDb().reviews.length === 0, 'nothing was stored by the refused attempts')
rvSr = await tryRv({ lang: 'sq', comment: '' })
ok(rvSr.ok, 'a review without booking code and without a comment is accepted')
const rvStored = readDb().reviews[0]
ok(rvStored.barberId === 'yusuf' && rvStored.authorName === 'Ilir H.' && rvStored.rating === 5 && !rvStored.appointmentId && rvStored.source === 'customer', 'saved for Yusuf with the name and stars entered, marked as a customer review (not verified)')
ok(rvStored.status === 'pending', 'a new review waits for approval')
ok(R.publicReviews(readDb()).length === 0, 'a pending review is not public')
rvSr = await tryRv({ rating: 1 })
ok(!rvSr.ok && rvSr.error === 'duplicate' && readDb().reviews.length === 1, 'a second review of the same barber from the same device within 24 h is refused')
rvSr = await tryRv({ rating: 1 }, 'dv-other')
ok(!rvSr.ok && rvSr.error === 'duplicate', 'the same name reviewing the same barber again within 24 h is refused (other device)')
rvSr = await tryRv({ barberId: 'besir', name: 'Arta B.', rating: 4, comment: 'Clean beard trim, friendly.' })
ok(rvSr.ok && readDb().reviews[0].barberId === 'besir', 'the same device can review the other barber (Besir)')
const rvBoth = await Promise.all([1, 2].map(() => tryRv({ name: 'Dren K.', barberId: 'besir' }, 'dv-race')))
ok(rvBoth.filter((x) => x.ok).length === 1, 'two simultaneous identical submissions → only one is saved')
await tryRv({ name: 'Mira P.' }, 'dv-flood')
await tryRv({ name: 'Mira P.', barberId: 'besir' }, 'dv-flood')
updateDb((d) => {
  // a third review from that device an hour ago would be allowed; within the hour the 4th is refused
  d.reviews.push({ ...d.reviews[0], id: 'flood3', barberId: 'yusuf', authorName: 'Someone', deviceId: 'dv-flood', createdAt: new Date(T0 - 60_000).toISOString() })
})
rvSr = await tryRv({ name: 'Other Name', barberId: 'yusuf' }, 'dv-flood')
ok(!rvSr.ok && rvSr.error === 'rate_limited', 'more than 3 reviews per hour from one device are refused (mass submissions)')
updateDb((d) => {
  // keep only the first Yusuf review for the checks below
  d.reviews = d.reviews.filter((r) => r.id === rvStored.id)
  d.reviews[0].categories = { quality: 5, overall: 4 }
})

// moderation rights
const rvOwnerS = { userId: readDb().accounts.find((a) => a.role === 'owner')!.id, role: 'owner' as const }
const rvBarberS = { userId: readDb().accounts.find((a) => a.role === 'barber')!.id, role: 'barber' as const }
ok(authorizeReviewModeration(readDb(), rvOwnerS, rvStored.id).ok, 'Yusuf may moderate reviews')
ok(!authorizeReviewModeration(readDb(), rvBarberS, rvStored.id).ok, 'Besir may not approve, reject or delete reviews')
ok(!authorizeReviewModeration(readDb(), { ...rvBarberS, role: 'owner' }, rvStored.id).ok, 'a barber pretending to be owner is refused (role read from the account)')

// approve → public, stats
updateDb((d) => {
  d.reviews[0].status = 'approved'
})
ok(R.publicReviews(readDb(), 'yusuf').length === 1 && R.publicReviews(readDb(), 'besir').length === 0, 'an approved review shows for Yusuf only')
const rvPub = R.publicReviews(readDb())[0] as unknown as Record<string, unknown>
ok(!('clientId' in rvPub) && !('appointmentId' in rvPub) && !('deviceId' in rvPub) && rvPub.verified === false, 'the public view has no customer id, appointment or device id; it is not labelled verified')
// more approved reviews to check the average: 5, 4, 2 → 3.7; a rejected 1 does not count
updateDb((d) => {
  const mk = (rating: number, status: 'approved' | 'rejected' | 'pending', id: string) => ({ ...d.reviews[0], id, appointmentId: `x-${id}`, rating, status, categories: {} })
  d.reviews.push(mk(4, 'approved', 'r2'), mk(2, 'approved', 'r3'), mk(1, 'rejected', 'r4'), mk(1, 'pending', 'r5'))
})
const rvSt = R.reviewStats(R.publicReviews(readDb(), 'yusuf'))
ok(rvSt.count === 3 && rvSt.average === 3.7, `average from approved reviews only: (5+4+2)/3 = ${rvSt.average}`)
ok(rvSt.distribution.join(',') === '1,1,0,1,0', 'star distribution 5→1 is correct')
ok(rvSt.categories.quality?.average === 5 && rvSt.categories.overall?.average === 4 && !rvSt.categories.communication, 'category averages use only the ratings given')
updateDb((d) => {
  d.reviews[0].commentHidden = true
})
ok(R.publicReviews(readDb(), 'yusuf').find((r) => r.id === rvStored.id)?.comment === '', 'a hidden text is not public, the stars still count')

// Besir sees only his own published reviews
updateDb((d) => {
  d.reviews.push({ ...d.reviews[0], id: 'b1', barberId: 'besir', appointmentId: 'x-b1', status: 'approved' }, { ...d.reviews[0], id: 'b2', barberId: 'besir', appointmentId: 'x-b2', status: 'pending' })
})
const rvScoped = scopeForBarber(readDb(), 'besir', rvBarberS.userId)
ok(rvScoped.reviews.length === 1 && rvScoped.reviews.every((r) => r.barberId === 'besir' && r.status === 'approved'), "Besir's dashboard data holds only his own approved reviews")
ok(rvScoped.reviews.every((r) => !('deviceId' in r)), 'Besir does not receive the anti-spam device ids')

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
