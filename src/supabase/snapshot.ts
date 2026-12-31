/**
 * Loads what the signed-in staff member may see from Supabase and maps it to
 * the dashboard's data shape (src/admin/data/types.ts), so every screen and
 * selector works unchanged on the real database.
 *
 * Nothing is filtered for security here: row-level security decides which
 * rows come back (Besir: his own appointments, customers, payments and
 * profile; no closings, no shop rules, no audit log, no other barber's
 * reviews). The few client-side filters only mirror the demo's layout.
 */
import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js'
import { barbers as siteBarbers, type ServiceId } from '../data/content'
import type { Appointment, AuditEntry, AvailabilityRule, BarberRecord, Client, DailyClosing, DemoAccount, DemoData, Hours, Review, ServiceRecord } from '../admin/data/types'
import type { Session } from '../admin/data/store'

/** how far back the dashboards load appointments (reports and history) */
export const HISTORY_DAYS = 400
const PAGE = 1000 // Supabase's default API row limit per request

type Row = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v))
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0))
const hhmm = (v: unknown) => str(v).slice(0, 5)
const role = (r: unknown) => (r === 'owner' ? 'owner' : 'barber') as 'owner' | 'barber'

async function must<T>(p: PromiseLike<{ data: T | null; error: PostgrestError | null }>): Promise<T> {
  const { data, error } = await p
  if (error) throw error
  return (data ?? ([] as unknown)) as T
}

/** Reads every row of a query, page by page (the API returns at most 1000 rows per request). */
async function all(build: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: PostgrestError | null }>) {
  const out: Row[] = []
  for (let from = 0; ; from += PAGE) {
    const rows = await must(build(from, from + PAGE - 1))
    out.push(...rows)
    if (rows.length < PAGE) return out
  }
}

function rule(r: Row, names: Map<string, string>): AvailabilityRule {
  return {
    id: str(r.id),
    type: r.rule_type === 'weekly' ? 'weekly' : 'date',
    ...(r.rule_date ? { date: str(r.rule_date) } : {}),
    ...(Array.isArray(r.weekdays) ? { weekdays: (r.weekdays as number[]).map(Number) } : {}),
    effect: r.effect === 'on' ? 'on' : 'off',
    enabled: !!r.enabled,
    note: str(r.note),
    createdAt: str(r.created_at),
    createdBy: names.get(str(r.created_by)) ?? '',
    updatedAt: str(r.updated_at),
    updatedBy: names.get(str(r.updated_by)) ?? '',
  }
}

function appointment(r: Row): Appointment {
  const items = ((r.appointment_services as Row[] | null) ?? [])
    .sort((a, b) => num(a.position) - num(b.position))
    .map((x) => ({ serviceId: str(x.service_id) as ServiceId, price: num(x.price_mkd), duration: num(x.duration_minutes) }))
  const paid = ((r.payments as Row[] | null) ?? []).find((p) => !p.voided_at)
  const kind = str(r.cancelled_by_kind)
  return {
    id: str(r.id),
    ref: str(r.reference),
    clientId: str(r.customer_id),
    barberId: str(r.barber_id),
    items,
    start: new Date(str(r.starts_at)).toISOString(),
    duration: num(r.duration_minutes),
    price: num(r.total_price_mkd),
    status: r.status as Appointment['status'],
    source: r.source as Appointment['source'],
    ...(str(r.note) ? { note: str(r.note) } : {}),
    ...(paid ? { payment: { amount: num(paid.amount_mkd), at: str(paid.received_at), byName: str(paid.recorded_by_name), byRole: role(paid.recorded_by_role) } } : {}),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
    ...(r.cancelled_at ? { cancelled: { by: kind === 'customer' ? 'customer' : role(kind), name: str(r.cancelled_by_name), at: str(r.cancelled_at) } } : {}),
    ...(r.lang ? { lang: str(r.lang) } : {}),
  }
}

/** a readable one-line target for the activity log */
function auditTarget(r: Row) {
  const d = (r.details ?? {}) as Record<string, unknown>
  const id = str(r.entity_id)
  const parts = [d.reference, /^[0-9a-f-]{36}$/.test(id) ? '' : id, d.to, d.amount_mkd != null ? `${d.amount_mkd} MKD` : '', d.barber].map(str).filter(Boolean)
  return parts.length ? parts.join(' · ') : str(r.entity)
}

export async function loadSnapshot(sb: SupabaseClient, session: Session): Promise<DemoData> {
  const owner = session.role === 'owner'
  const since = new Date(Date.now() - HISTORY_DAYS * 86_400_000).toISOString()
  const sinceDay = since.slice(0, 10)

  const [settings, barbers, hours, breaks, timeOff, barberRules, shopRules, services, staff, customers, appts, closings, reviews, audit] = await Promise.all([
    must(sb.from('business_settings').select('booking_window_days, cancellation_hours, buffer_minutes').eq('id', 1).maybeSingle()) as Promise<Row | null>,
    must(sb.from('barbers').select('*').order('sort_order')) as Promise<Row[]>,
    must(sb.from('barber_working_hours').select('*')) as Promise<Row[]>,
    must(sb.from('barber_breaks').select('*')) as Promise<Row[]>,
    all((a, b) => sb.from('barber_time_off').select('*').gte('to_date', sinceDay).order('from_date').range(a, b)),
    all((a, b) => sb.from('barber_availability').select('*').order('created_at').range(a, b)),
    // owner only (RLS returns no rows to staff)
    owner ? all((a, b) => sb.from('booking_restrictions').select('*').order('created_at').range(a, b)) : Promise.resolve([] as Row[]),
    must(sb.from('services').select('id, category, duration_minutes, price_mkd, active, sort_order').order('sort_order')) as Promise<Row[]>,
    must(sb.from('staff_profiles').select('user_id, username, email, role, barber_id, active, created_at')) as Promise<Row[]>,
    all((a, b) => sb.from('customers').select('id, first_name, last_name, phone, email, notes, created_at').order('created_at').order('id').range(a, b)),
    all((a, b) => sb.from('appointments').select('*, appointment_services(*), payments(*)').gte('starts_at', since).order('starts_at').order('id').range(a, b)),
    owner ? all((a, b) => sb.from('daily_cash_closings').select('*').order('business_date').range(a, b)) : Promise.resolve([] as Row[]),
    owner
      ? all((a, b) => sb.from('reviews').select('id, barber_id, author_name, rating, category_ratings, comment, lang, status, comment_hidden, created_at, moderated_at, moderated_by').order('created_at', { ascending: false }).range(a, b))
      : (must(sb.rpc('get_my_reviews')) as Promise<Row[]>),
    owner ? (must(sb.from('audit_log').select('*').order('at', { ascending: false }).limit(300)) as Promise<Row[]>) : Promise.resolve([] as Row[]),
  ])

  const names = new Map<string, string>()
  for (const s of staff) names.set(str(s.user_id), str(s.username))
  const staffByBarber = new Map(staff.filter((s) => s.barber_id).map((s) => [str(s.barber_id), s]))

  const barberList: BarberRecord[] = barbers
    // staff work only with their own profile (as in the demo)
    .filter((b) => owner || b.id === session.barberId)
    .map((b) => {
      const id = str(b.id)
      const h: Record<number, Hours | null> = { 0: null, 1: null, 2: null, 3: null, 4: null, 5: null, 6: null }
      for (const x of hours.filter((x) => x.barber_id === id)) h[num(x.weekday)] = { start: hhmm(x.starts), end: hhmm(x.ends) }
      return {
        id,
        name: str(b.display_name),
        role: role(staffByBarber.get(id)?.role ?? 'staff'),
        years: num(b.years_experience),
        // photos are the website's own images (uploads to the barber-photos bucket are a later step)
        image: siteBarbers.find((x) => x.id === id)?.image ?? '',
        instagram: str(b.instagram),
        phone: str(b.phone),
        bio: str(b.bio),
        specialty: str(b.specialty),
        active: !!b.active,
        hours: h,
        breaks: breaks.filter((x) => x.barber_id === id).map((x) => ({ id: str(x.id), day: num(x.weekday), start: hhmm(x.starts), end: hhmm(x.ends) })),
        blocks: timeOff
          .filter((x) => x.barber_id === id)
          .map((x) => ({ id: str(x.id), from: str(x.from_date), to: str(x.to_date), ...(x.starts ? { start: hhmm(x.starts), end: hhmm(x.ends) } : {}), reason: str(x.reason) })),
        availability: barberRules.filter((x) => x.barber_id === id).map((x) => rule(x, names)),
      }
    })

  const accounts: DemoAccount[] = staff.map((s) => {
    const b = barbers.find((x) => x.id === s.barber_id)
    return {
      id: str(s.user_id),
      role: role(s.role),
      email: str(s.email),
      name: b ? str(b.display_name) : str(s.username),
      phone: b ? str(b.phone) : '',
      // passwords live only in Supabase Auth
      passwordHash: '',
      createdAt: str(s.created_at),
      active: !!s.active,
      barberId: str(s.barber_id),
    }
  })

  const clients: Client[] = customers.map((c) => ({
    id: str(c.id),
    firstName: str(c.first_name),
    lastName: str(c.last_name),
    phone: str(c.phone),
    ...(c.email ? { email: str(c.email) } : {}),
    since: str(c.created_at),
    notes: str(c.notes),
  }))

  const serviceList: ServiceRecord[] = services.map((s) => ({
    id: str(s.id) as ServiceId,
    category: s.category as ServiceRecord['category'],
    duration: s.duration_minutes == null ? null : num(s.duration_minutes),
    price: num(s.price_mkd),
    active: !!s.active,
  }))

  const reviewList: Review[] = reviews.map((r) => ({
    id: str(r.id),
    source: 'customer',
    barberId: owner ? str(r.barber_id) : session.barberId,
    authorName: str(r.author_name),
    rating: num(r.rating),
    categories: (r.category_ratings ?? {}) as Review['categories'],
    comment: str(r.comment),
    ...(r.lang ? { lang: str(r.lang) } : {}),
    createdAt: str(r.created_at),
    // get_my_reviews returns approved reviews only
    status: (owner ? r.status : 'approved') as Review['status'],
    commentHidden: !!r.comment_hidden,
    ...(r.moderated_at ? { moderatedAt: str(r.moderated_at), moderatedBy: names.get(str(r.moderated_by)) ?? '' } : {}),
  }))

  const closingList: DailyClosing[] = closings.map((c) => ({
    id: str(c.id),
    date: str(c.business_date),
    revision: num(c.revision),
    ...(c.supersedes ? { supersedes: str(c.supersedes) } : {}),
    expected: num(c.expected_mkd),
    actual: num(c.actual_mkd),
    difference: num(c.difference_mkd),
    revenue: (c.revenue_by_barber ?? {}) as Record<string, number>,
    total: num(c.expected_mkd),
    paidCount: num(c.paid_count),
    unpaidCount: num(c.unpaid_count),
    cancelledCount: num(c.cancelled_count),
    noShowCount: num(c.no_show_count),
    notes: str(c.notes),
    confirmedBy: { userId: str(c.confirmed_by), name: str(c.confirmed_by_name) },
    confirmedAt: str(c.confirmed_at),
  }))

  const auditList: AuditEntry[] = audit.map((a) => ({
    id: str(a.id),
    at: str(a.at),
    actor: str(a.actor_name),
    role: a.actor_role === 'owner' ? 'owner' : a.actor_role === 'staff' ? 'barber' : 'customer',
    action: str(a.action),
    target: auditTarget(a),
  }))

  return {
    version: 0,
    seededAt: '',
    accounts,
    barbers: barberList,
    clients,
    appointments: appts.map(appointment),
    services: serviceList,
    audit: auditList,
    settings: {
      bookingWindowDays: num(settings?.booking_window_days ?? 21),
      cancellationHours: num(settings?.cancellation_hours ?? 0),
      bufferMinutes: num(settings?.buffer_minutes ?? 0),
    },
    reviews: reviewList,
    closings: closingList,
    bookingRules: shopRules.map((x) => rule(x, names)),
  }
}
