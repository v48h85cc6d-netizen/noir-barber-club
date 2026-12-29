/**
 * DEMO DATA. Every customer, phone number and amount here is fictional,
 * generated so the dashboards can be reviewed. Nothing is real business data.
 * Seeded, so the same sample appears on every load (relative to today's date).
 * Yusuf can remove it in Settings ("Start with empty data").
 */
import { barbers as publicBarbers, services as publicServices } from '../../data/content'
import { hours as shopHours } from '../../data/site'
import type { Appointment, AppointmentItem, AppointmentStatus, AuditEntry, BarberRecord, Client, DemoAccount, DemoData, ServiceRecord } from './types'

function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const FIRST = ['Arben', 'Luka', 'Mehmet', 'Driton', 'Stefan', 'Emre', 'Blerim', 'Nikola', 'Burak', 'Valon', 'Marko', 'Kerem', 'Ilir', 'Petar', 'Ahmet', 'Agon', 'Filip', 'Omer', 'Besnik', 'Darko', 'Can', 'Erion', 'Goran', 'Yusuf', 'Flamur', 'Aleksandar', 'Selim', 'Labinot', 'Viktor', 'Murat']
const LAST = ['Krasniqi', 'Petrovski', 'Yilmaz', 'Berisha', 'Stojanovski', 'Demir', 'Hoxha', 'Nikolovski', 'Kaya', 'Gashi', 'Ristovski', 'Celik', 'Shala', 'Jovanovski', 'Arslan', 'Morina', 'Trajkovski', 'Aydin', 'Rexhepi', 'Dimitrov']

const day = (offset: number, base = new Date()) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset)
const at = (d: Date, min: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(min / 60), min % 60)
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Stored-data version; bump when the shape changes so old browser data is re-seeded. */
export const DATA_VERSION = 5

/** Built-in demo logins (the passwords were given by the business, stored here only as digests). */
export const DEMO_OWNER_EMAIL = 'owner@gmail.com'
export const DEMO_BARBER_EMAIL = 'barber@gmail.com'
export const OWNER_BARBER_ID = 'yusuf'
export const DEMO_BARBER_ID = 'besir'

/** Combinations used for the sample appointments (only services that have a duration). */
const COMBOS: string[][] = [['fade-haircut'], ['fade-haircut'], ['classic-haircut'], ['classic-haircut'], ['fade-haircut', 'beard-trim'], ['classic-haircut', 'beard-trim'], ['beard-trim'], ['fade-haircut', 'hair-wash'], ['classic-haircut', 'beard-trim', 'hair-wash']]

export function createDemoData(now = new Date(), opts: { empty?: boolean } = {}): DemoData {
  const r = rng(20261229)
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)]

  const weekHours: Record<number, { start: string; end: string } | null> = Object.fromEntries(
    Array.from({ length: 7 }, (_, d) => [d, shopHours[d] ? { start: shopHours[d]!.open, end: shopHours[d]!.close } : null]),
  )

  const barbers: BarberRecord[] = publicBarbers.map((b) => ({
    id: b.id,
    name: b.name,
    role: b.id === OWNER_BARBER_ID ? 'owner' : 'barber',
    years: b.years,
    image: b.image,
    instagram: b.instagram,
    phone: '',
    bio: '',
    specialty: '',
    active: true,
    hours: structuredClone(weekHours),
    breaks: [],
    blocks: [],
    availability: [],
  }))

  const services: ServiceRecord[] = publicServices.map((s) => ({ id: s.id, category: s.category, duration: s.duration, price: s.price, active: true }))

  const accounts: DemoAccount[] = [
    {
      id: 'u-yusuf',
      role: 'owner',
      email: DEMO_OWNER_EMAIL,
      name: 'Yusuf',
      phone: '',
      passwordHash: '77da7ed146bb434d7a39ba6b5ea7600fcc273145f81cbe8041572b48bd9baacf',
      createdAt: day(-400, now).toISOString(),
      active: true,
      barberId: OWNER_BARBER_ID,
      builtIn: true,
    },
    {
      id: 'u-besir',
      role: 'barber',
      email: DEMO_BARBER_EMAIL,
      name: 'Besir',
      phone: '',
      passwordHash: 'a11a6e6920065e75378af30928de08c43573583f7e8feded5bb02fac38f89df7',
      createdAt: day(-300, now).toISOString(),
      active: true,
      barberId: DEMO_BARBER_ID,
      builtIn: true,
    },
  ]

  const base: DemoData = {
    version: DATA_VERSION,
    seededAt: now.toISOString(),
    accounts,
    barbers,
    clients: [],
    appointments: [],
    services,
    audit: [],
    reviews: [],
    closings: [],
    bookingRules: [],
    settings: { bookingWindowDays: 21, cancellationHours: 0, bufferMinutes: 0 },
  }
  if (opts.empty) return { ...base, empty: true }

  const clients: Client[] = Array.from({ length: 70 }, (_, i) => ({
    id: `c${String(i + 1).padStart(3, '0')}`,
    firstName: FIRST[i % FIRST.length],
    lastName: LAST[(i * 7 + Math.floor(i / FIRST.length)) % LAST.length],
    phone: `+389 7${i % 9} ${String(100 + ((i * 37) % 900))} ${String(100 + ((i * 53) % 900))}`,
    since: day(-Math.floor(10 + r() * 300), now).toISOString(),
    notes: '',
  }))

  const svc = (id: string) => services.find((s) => s.id === id)!
  const appointments: Appointment[] = []
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  const ref = () => `YB-${Array.from({ length: 8 }, () => chars[Math.floor(r() * chars.length)]).join('')}`
  let n = 0
  for (let offset = -28; offset <= 14; offset++) {
    const d = day(offset, now)
    for (const b of barbers) {
      const h = b.hours[d.getDay()]
      if (!h) continue
      let m = toMin(h.start)
      const end = toMin(h.end)
      const fill = offset > 0 ? Math.max(0.1, 0.45 - offset * 0.03) : 0.62
      while (m + 30 <= end) {
        const combo = pick(COMBOS)
        const items: AppointmentItem[] = combo.map((id) => ({ serviceId: svc(id).id, price: svc(id).price, duration: svc(id).duration! }))
        const duration = items.reduce((s, x) => s + x.duration, 0)
        if (m + duration > end) break
        if (r() < fill) {
          const start = at(d, m)
          const endAt = new Date(start.getTime() + duration * 60000)
          const client = clients[Math.floor(r() * clients.length)]
          let status: AppointmentStatus
          if (endAt < now) {
            const x = r()
            status = x < 0.04 ? 'no_show' : x < 0.1 ? 'cancelled' : 'completed'
          } else if (start <= now) status = 'confirmed'
          else if (offset === 0 && start.getTime() - now.getTime() < 40 * 60000) status = 'confirmed'
          else status = r() < 0.5 ? 'confirmed' : 'booked'
          const price = items.reduce((s, x) => s + x.price, 0)
          const createdAt = new Date(start.getTime() - (1 + Math.floor(r() * 6)) * 86400000).toISOString()
          const byOwner = b.id === OWNER_BARBER_ID
          // most completed appointments were paid in cash; a few from today and yesterday are still open for the daily closing
          const paid = status === 'completed' && (offset < -1 || r() < 0.75)
          // nobody presses "completed" any more: an appointment without cash stays as booked (shown as unpaid once over)
          if (status === 'completed' && !paid) status = 'confirmed'
          const src = r()
          appointments.push({
            id: `a${++n}`,
            ref: ref(),
            clientId: client.id,
            barberId: b.id,
            items,
            start: start.toISOString(),
            duration,
            price,
            status,
            source: src < 0.65 ? 'online' : src < 0.9 ? 'phone' : 'walk_in',
            createdAt,
            updatedAt: createdAt,
            ...(paid ? { payment: { amount: price, at: new Date(endAt.getTime() + 2 * 60000).toISOString(), byName: b.name, byRole: byOwner ? 'owner' : 'barber' } } : {}),
            ...(status === 'cancelled' ? { cancelled: { by: r() < 0.6 ? 'customer' : byOwner ? 'owner' : 'barber', name: r() < 0.6 ? `${client.firstName} ${client.lastName}` : b.name, at: new Date(start.getTime() - 5 * 3600000).toISOString() } } : {}),
          } as Appointment)
          m += duration + (r() < 0.35 ? 15 : 0)
          // keep the grid on 5-minute steps
          m = Math.ceil(m / 5) * 5
        } else m += 30
      }
    }
  }
  // the cancelled record uses the right role label
  for (const a of appointments) if (a.cancelled && a.cancelled.by !== 'customer') a.cancelled.name = barbers.find((b) => b.id === (a.cancelled!.by === 'owner' ? OWNER_BARBER_ID : a.barberId))!.name

  const audit: AuditEntry[] = [
    { id: 'l1', at: at(day(-2, now), 9 * 60 + 15).toISOString(), actor: 'Yusuf', role: 'owner', action: 'service.update', target: 'Fade Haircut' },
    { id: 'l2', at: at(day(-5, now), 11 * 60 + 30).toISOString(), actor: 'Yusuf', role: 'owner', action: 'barber.block', target: `Besir · ${key(day(-5, now))}` },
  ]

  return { ...base, clients, appointments: appointments.sort((a, b) => a.start.localeCompare(b.start)), audit }
}
