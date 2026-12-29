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
const { authorizePayment, authorizeStatusChange, barberStatusCheck, scopeForBarber } = await import('../src/admin/data/store')
const { revenueOf } = await import('../src/admin/data/select')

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

const future = (barberId: string) => d.appointments.find((a) => a.barberId === barberId && a.status === 'booked' && new Date(a.start) > now)!
const completed = (barberId: string) => d.appointments.find((a) => a.barberId === barberId && a.status === 'completed')!

/* ——— status changes ——— */
ok(authorizeStatusChange(d, owner, future('besir').id, 'cancelled').ok, 'Yusuf may cancel Besir’s appointment')
ok(authorizeStatusChange(d, owner, future('yusuf').id, 'cancelled').ok, 'Yusuf may cancel his own appointment')
ok(authorizeStatusChange(d, besir, future('besir').id, 'cancelled').ok, 'Besir may cancel his own future appointment')
const foreign = authorizeStatusChange(d, besir, future('yusuf').id, 'cancelled')
ok(!foreign.ok && foreign.reason === 'forbidden', 'Besir may NOT cancel or change Yusuf’s appointment')
ok(!authorizeStatusChange(d, besir, future('yusuf').id, 'completed').ok, 'Besir may NOT complete Yusuf’s appointment')
const past = { ...future('besir'), status: 'confirmed' as const, start: new Date(now.getTime() - 3600_000).toISOString() }
ok(barberStatusCheck(past, 'cancelled', 'besir', now) === 'cancel_after_start', 'Besir cannot cancel an appointment that has already started')
ok(!authorizeStatusChange(d, { userId: 'u-nobody', role: 'owner' }, future('besir').id, 'cancelled').ok, 'an unknown account is refused')
ok(!authorizeStatusChange(d, { userId: 'u-besir', role: 'owner' }, future('yusuf').id, 'cancelled').ok, 'Besir claiming the owner role is refused (role re-read from the account)')

/* ——— cash ——— */
ok(authorizePayment(d, besir, completed('besir').id).ok, 'Besir may record cash for his own completed appointment')
ok(!authorizePayment(d, besir, completed('yusuf').id).ok, 'Besir may NOT record cash for Yusuf’s appointment')
ok(authorizePayment(d, owner, completed('besir').id).ok, 'Yusuf may record cash for Besir’s appointment')
const notDone = authorizePayment(d, owner, future('yusuf').id)
ok(!notDone.ok && notDone.detail === 'not_completed', 'cash can only be recorded for a completed appointment')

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
