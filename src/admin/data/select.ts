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

/**
 * What an appointment IS for the shop, worked out from the record — nobody
 * presses Start, Finish or Completed:
 *  - paid:      the cash was recorded (the only thing that counts as revenue)
 *  - cancelled / no_show: set by staff
 *  - unpaid:    the appointment time is over (or it was marked completed in
 *               the old workflow) and no cash has been recorded
 *  - scheduled: still ahead or running now, no cash yet
 */
export type ApptState = 'scheduled' | 'paid' | 'unpaid' | 'cancelled' | 'no_show'
export function apptState(a: Appointment, now = new Date()): ApptState {
  if (a.status === 'cancelled') return 'cancelled'
  if (a.status === 'no_show') return 'no_show'
  if (a.payment) return 'paid'
  if (a.status === 'completed' || endOf(a).getTime() <= now.getTime()) return 'unpaid'
  return 'scheduled'
}
/** Booked and not yet over (no cash recorded). */
export const isPending = (a: Appointment) => apptState(a) === 'scheduled'
/** Collected revenue: ONLY recorded cash payments. Scheduled, unpaid, cancelled and no-show appointments never count. */
export const isCollected = (a: Appointment) => !!a.payment && a.status !== 'cancelled' && a.status !== 'no_show'
export const revenueOf = (list: Appointment[]) => list.filter(isCollected).reduce((s, a) => s + a.payment!.amount, 0)
/** The appointment time is over and no cash has been recorded. */
export const isUnpaid = (a: Appointment) => apptState(a) === 'unpaid'
/** Running right now (and not cancelled / no-show / paid). */
export const isRunning = (a: Appointment, now = new Date()) =>
  apptState(a, now) === 'scheduled' && new Date(a.start).getTime() <= now.getTime()

/** The figures of one business day, always computed from the appointment and payment records. */
export function dayFigures(data: Pick<DemoData, 'appointments' | 'barbers'>, date: Date, now = new Date()) {
  const day = data.appointments.filter((a) => sameDay(new Date(a.start), date))
  const revenue: Record<string, number> = {}
  for (const b of data.barbers) revenue[b.id] = revenueOf(day.filter((a) => a.barberId === b.id))
  const total = revenueOf(day)
  return {
    day,
    revenue,
    total,
    expected: total,
    paid: day.filter(isCollected).length,
    unpaid: day.filter((a) => apptState(a, now) === 'unpaid').length,
    scheduled: day.filter((a) => apptState(a, now) === 'scheduled').length,
    cancelled: day.filter((a) => a.status === 'cancelled').length,
    noShow: day.filter((a) => a.status === 'no_show').length,
  }
}

/** Difference of a cash count: actual − expected, and how to call it. */
export function cashDifference(expected: number, actual: number) {
  const difference = actual - expected
  return { difference, kind: difference === 0 ? ('balanced' as const) : difference > 0 ? ('extra' as const) : ('short' as const) }
}

/** Minutes a barber can be booked on a date (0 when off). */
export function workMinutes(b: BarberRecord, d: Date) {
  return workWindows(b, d).reduce((s, [a, e]) => s + (e - a), 0)
}

/** Headline numbers for a list of appointments (already scoped to what the viewer may see). */
export function summary(list: Appointment[], now = new Date()) {
  return {
    total: list.length,
    live: list.filter(isLive).length,
    paid: list.filter(isCollected).length,
    pending: list.filter((a) => apptState(a, now) === 'scheduled').length,
    cancelled: list.filter((a) => a.status === 'cancelled').length,
    noShow: list.filter((a) => a.status === 'no_show').length,
    unpaid: list.filter((a) => apptState(a, now) === 'unpaid').length,
    revenue: revenueOf(list),
    customers: new Set(list.filter(isCollected).map((a) => a.clientId)).size,
  }
}

export const pctChange = (now: number, prev: number) => (prev ? ((now - prev) / prev) * 100 : null)

export function greetingPart(d = new Date()): 'morning' | 'afternoon' | 'evening' {
  const h = d.getHours()
  return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'
}

export type { DemoData }
