/**
 * Permission rules of the dashboards (no browser needed).
 * Run: npm run test:permissions
 * Checks the same functions the dashboard store uses for every action.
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

const { readDb, resetDb } = await import('../src/demo/db')
const { authorizeClosing, authorizePayment, authorizeStatusChange, barberOptions, barberStatusCheck, scopeForBarber } = await import('../src/admin/data/store')
const { apptState, cashDifference, dayFigures, revenueOf } = await import('../src/admin/data/select')

let pass = 0
let fail = 0
const ok = (cond: unknown, msg: string) => {
  if (cond) pass++
  else fail++
  console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`)
}

resetDb() // sample data: ~6 weeks of appointments for both barbers
const d = readDb()
const owner = { userId: 'u-yusuf', role: 'owner' as const }
const besir = { userId: 'u-besir', role: 'barber' as const }
const now = new Date()
// The sample data depends on the clock: an open (started, unpaid) appointment per barber exists
// only by chance. Add one for each barber that has none, so the test never depends on the time of day.
for (const barberId of ['yusuf', 'besir']) {
  const open = d.appointments.some((a) => a.barberId === barberId && !a.payment && a.status !== 'cancelled' && a.status !== 'no_show' && new Date(a.start) < now)
  if (open) continue
  const tpl = d.appointments.find((a) => a.barberId === barberId)!
  d.appointments.push({ ...tpl, id: `t-open-${barberId}`, ref: `YB-TOPEN${barberId === 'yusuf' ? 'YS' : 'BS'}`, start: new Date(now.getTime() - 30 * 60000).toISOString(), status: 'confirmed', payment: undefined, cancelled: undefined })
}

const future = (barberId: string) => d.appointments.find((a) => a.barberId === barberId && a.status === 'booked' && new Date(a.start) > now)!
const completed = (barberId: string) => d.appointments.find((a) => a.barberId === barberId && a.status === 'completed')!
// over (or started) and no cash yet: what the barber records the cash for
const due = (barberId: string) => d.appointments.find((a) => a.barberId === barberId && !a.payment && a.status !== 'cancelled' && a.status !== 'no_show' && new Date(a.start) < now)!

/* ——— status changes ——— */
ok(authorizeStatusChange(d, owner, future('besir').id, 'cancelled').ok, 'Yusuf may cancel Besir’s appointment')
ok(authorizeStatusChange(d, owner, future('yusuf').id, 'cancelled').ok, 'Yusuf may cancel his own appointment')
ok(authorizeStatusChange(d, besir, future('besir').id, 'cancelled').ok, 'Besir may cancel his own future appointment')
const foreign = authorizeStatusChange(d, besir, future('yusuf').id, 'cancelled')
ok(!foreign.ok && foreign.reason === 'forbidden', 'Besir may NOT cancel or change Yusuf’s appointment')
ok(!authorizeStatusChange(d, besir, future('yusuf').id, 'completed').ok, 'Besir may NOT complete Yusuf’s appointment')
/* ——— no Start / Finish / Completed buttons ——— */
for (const to of ['arrived', 'in_chair', 'completed'] as const) {
  ok(!authorizeStatusChange(d, besir, due('besir').id, to).ok, `Besir cannot set “${to}” by hand (workflow removed)`)
  ok(!authorizeStatusChange(d, owner, due('besir').id, to).ok, `Yusuf cannot set “${to}” by hand either`)
}
ok(barberOptions(future('besir'), now).join() === 'cancelled', 'a future booking offers only Cancel')
ok(barberOptions(due('besir'), now).join() === 'no_show', 'a started, unpaid booking offers only No-show (cash is recorded separately)')
ok(barberOptions(completed('besir'), now).length === 0, 'a paid appointment offers no status buttons')
ok(apptState(future('besir'), now) === 'scheduled', 'a future booking is “scheduled”')
ok(apptState(completed('besir'), now) === 'paid', 'an appointment with cash recorded is “paid”')
const overNoCash = d.appointments.find((a) => !a.payment && a.status !== 'cancelled' && a.status !== 'no_show' && new Date(a.start).getTime() + a.duration * 60000 < now.getTime())
ok(!overNoCash || apptState(overNoCash, now) === 'unpaid', 'an appointment whose time is over without cash is “unpaid” (not assumed paid)')
ok(!d.appointments.some((a) => a.status === 'arrived' || a.status === 'in_chair'), 'the sample data has no manual Start / In-chair states')
const past = { ...future('besir'), status: 'confirmed' as const, start: new Date(now.getTime() - 3600_000).toISOString() }
ok(barberStatusCheck(past, 'cancelled', 'besir', now) === 'cancel_after_start', 'Besir cannot cancel an appointment that has already started')
ok(!authorizeStatusChange(d, { userId: 'u-nobody', role: 'owner' }, future('besir').id, 'cancelled').ok, 'an unknown account is refused')
ok(!authorizeStatusChange(d, { userId: 'u-besir', role: 'owner' }, future('yusuf').id, 'cancelled').ok, 'Besir claiming the owner role is refused (role re-read from the account)')

/* ——— cash ——— */
ok(authorizePayment(d, besir, due('besir').id).ok, 'Besir may record cash for his own started appointment')
ok(!authorizePayment(d, besir, due('yusuf').id).ok, 'Besir may NOT record cash for Yusuf’s appointment')
ok(authorizePayment(d, owner, due('besir').id).ok, 'Yusuf may record cash for Besir’s appointment')
const twice = authorizePayment(d, owner, completed('yusuf').id)
ok(!twice.ok && twice.detail === 'already_paid', 'cash can never be recorded twice for one appointment')
const early = authorizePayment(d, owner, future('yusuf').id)
ok(!early.ok && early.detail === 'not_started_pay', 'cash cannot be recorded before the appointment starts')
const cx = d.appointments.find((a) => a.status === 'cancelled')!
ok(!authorizePayment(d, owner, cx.id).ok, 'no cash on a cancelled appointment')

/* ——— daily closing ——— */
ok(authorizeClosing(d, owner).ok, 'Yusuf may confirm the daily closing')
ok(!authorizeClosing(d, besir).ok, 'Besir may NOT confirm the daily closing')
ok(!authorizeClosing(d, { userId: 'u-besir', role: 'owner' }).ok, 'Besir claiming the owner role cannot close the day')
const fig = dayFigures(d, new Date(now.getTime() - 86400000 * 3), now)
ok(fig.expected === fig.total && fig.total === Object.values(fig.revenue).reduce((x, y) => x + y, 0), `expected cash = Yusuf + Besir = total (${fig.total} MKD)`)
ok(fig.total === fig.day.filter((a) => a.payment && a.status !== 'cancelled').reduce((x, a) => x + a.payment!.amount, 0), 'expected cash is the sum of the recorded payments only')
ok(cashDifference(12500, 12500).difference === 0 && cashDifference(12500, 12500).kind === 'balanced', '12,500 counted of 12,500 → 0, balanced')
ok(cashDifference(12500, 12700).difference === 200 && cashDifference(12500, 12700).kind === 'extra', '12,700 counted of 12,500 → +200, extra cash')
ok(cashDifference(12500, 12300).difference === -200 && cashDifference(12500, 12300).kind === 'short', '12,300 counted of 12,500 → −200, shortage')
ok(scopeForBarber(d, 'besir', 'u-besir').closings.length === 0, 'Besir receives no daily closings')

/* ——— financial privacy: what Besir’s screen receives ——— */
const mine = scopeForBarber(d, 'besir', 'u-besir')
ok(mine.appointments.length > 0 && mine.appointments.every((a) => a.barberId === 'besir'), 'Besir receives only his own appointments')
ok(!mine.appointments.some((a) => a.barberId === 'yusuf'), 'not a single appointment (or payment) of Yusuf is in Besir’s data')
ok(mine.barbers.length === 1 && mine.barbers[0].id === 'besir', 'Besir receives only his own barber profile and schedule')
ok(mine.accounts.length === 1 && mine.accounts[0].id === 'u-besir', 'Besir receives no other login (no owner password digest)')
ok(mine.audit.length === 0, 'Besir receives no activity log')
const myClients = new Set(mine.appointments.map((a) => a.clientId))
ok(mine.clients.every((c) => myClients.has(c.id)), 'Besir receives only customers he has served or will serve')
const totalShop = revenueOf(d.appointments)
const yusufRev = revenueOf(d.appointments.filter((a) => a.barberId === 'yusuf'))
const besirRev = revenueOf(d.appointments.filter((a) => a.barberId === 'besir'))
ok(totalShop === yusufRev + besirRev && yusufRev > 0, `owner totals add up: ${yusufRev} + ${besirRev} = ${totalShop} MKD`)
ok(revenueOf(mine.appointments) === besirRev, 'every revenue figure Besir can compute is his own revenue')
ok(revenueOf(mine.appointments) !== totalShop, 'the shop total cannot be computed from Besir’s data')

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
