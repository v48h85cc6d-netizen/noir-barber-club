import type { Appointment, BarberRecord, DemoData } from './types'
import { workWindows } from '../../demo/bookings'

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
export const hhmm = (iso: string | Date) => {
  const d = typeof iso === 'string' ? new Date(iso) : iso
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
export const endOf = (a: Appointment) => new Date(new Date(a.start).getTime() + a.duration * 60000)
export const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

/** Monday-based start of week. */
export const startOfWeek = (d: Date) => addDays(startOfDay(d), -((d.getDay() + 6) % 7))
export const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)

export type Period = 'day' | 'week' | 'month'
/** [from, to) of the day, week (Mon–Sun) or calendar month containing `d`. */
export function periodRange(period: Period, d: Date): [Date, Date] {
  if (period === 'day') return [startOfDay(d), addDays(startOfDay(d), 1)]
  if (period === 'week') return [startOfWeek(d), addDays(startOfWeek(d), 7)]
  const m = startOfMonth(d)
  return [m, new Date(m.getFullYear(), m.getMonth() + 1, 1)]
}
export function shiftPeriod(period: Period, d: Date, n: number) {
  if (period === 'day') return addDays(d, n)
  if (period === 'week') return addDays(d, 7 * n)
  return new Date(d.getFullYear(), d.getMonth() + n, 1)
}

export function inRange(list: Appointment[], from: Date, to: Date) {
  const a = from.getTime()
  const b = to.getTime()
  return list.filter((x) => {
    const t = new Date(x.start).getTime()
    return t >= a && t < b
  })
}

export const isLive = (a: Appointment) => a.status !== 'cancelled'
/** Waiting to happen: booked or confirmed. */
export const isPending = (a: Appointment) => a.status === 'booked' || a.status === 'confirmed'
/** Collected revenue: ONLY completed appointments with the cash recorded. Cancelled and unpaid never count. */
export const isCollected = (a: Appointment) => a.status === 'completed' && !!a.payment
export const revenueOf = (list: Appointment[]) => list.filter(isCollected).reduce((s, a) => s + a.payment!.amount, 0)
/** Completed, but the cash has not been recorded yet. */
export const isUnpaid = (a: Appointment) => a.status === 'completed' && !a.payment

/** Minutes a barber can be booked on a date (0 when off). */
export function workMinutes(b: BarberRecord, d: Date) {
  return workWindows(b, d).reduce((s, [a, e]) => s + (e - a), 0)
}

/** Headline numbers for a list of appointments (already scoped to what the viewer may see). */
export function summary(list: Appointment[]) {
  return {
    total: list.length,
    live: list.filter(isLive).length,
    completed: list.filter((a) => a.status === 'completed').length,
    pending: list.filter(isPending).length,
    cancelled: list.filter((a) => a.status === 'cancelled').length,
    noShow: list.filter((a) => a.status === 'no_show').length,
    unpaid: list.filter(isUnpaid).length,
    revenue: revenueOf(list),
    customers: new Set(list.filter((a) => a.status === 'completed').map((a) => a.clientId)).size,
  }
}

export const pctChange = (now: number, prev: number) => (prev ? ((now - prev) / prev) * 100 : null)

export function greetingPart(d = new Date()): 'morning' | 'afternoon' | 'evening' {
  const h = d.getHours()
  return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'
}

export type { DemoData }
