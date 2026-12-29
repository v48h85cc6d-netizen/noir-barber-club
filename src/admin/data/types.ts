/**
 * Yusuf Barber data model (Phase 1, browser demo).
 * Mirrors the planned Supabase tables (docs/PHASE2_SUPABASE.md and
 * docs/phase2-schema.sql), so the demo store can later be swapped for the
 * real database without touching the screens.
 */
import type { ServiceId } from '../../data/content'

export type Role = 'owner' | 'barber'
/** 'yusuf' (owner) and 'besir' (employee) */
export type BarberId = string

/**
 * DEMO staff login (localStorage only). Passwords are stored as a salted
 * SHA-256 digest, which is still NOT secure: anyone with the browser can read
 * and change this data. Phase 2 replaces this table with Supabase Auth.
 */
export interface DemoAccount {
  id: string
  role: Role
  /** stored lower-case */
  email: string
  name: string
  phone: string
  passwordHash: string
  createdAt: string
  active: boolean
  /** the barber profile this login belongs to */
  barberId: BarberId
  builtIn?: boolean
}

export interface Hours {
  start: string // "HH:MM"
  end: string
}

/** A weekly recurring break, e.g. lunch every weekday. */
export interface BreakRule {
  id: string
  /** 0 = Sunday … 6 = Saturday */
  day: number
  start: string
  end: string
}

/**
 * A blocked period. Without start/end it blocks the whole day(s) from…to;
 * with start/end it blocks that time window on each of those days.
 * Dates are local "yyyy-mm-dd".
 */
export interface Block {
  id: string
  from: string
  to: string
  start?: string
  end?: string
  reason: string
}

export interface BarberRecord {
  id: BarberId
  name: string
  role: Role
  years: number
  image: string
  instagram: string
  phone: string
  bio: string
  specialty: string
  active: boolean
  /** 0 = Sunday … 6 = Saturday; null = not working */
  hours: Record<number, Hours | null>
  breaks: BreakRule[]
  blocks: Block[]
  /** Yusuf's ON/OFF rules for this barber (days off). Only the owner changes them. */
  availability?: AvailabilityRule[]
}

export type AppointmentStatus = 'booked' | 'confirmed' | 'arrived' | 'in_chair' | 'completed' | 'no_show' | 'cancelled'
export type BookingSource = 'online' | 'phone' | 'walk_in'

/** One service inside an appointment, with the price and duration at booking time. */
export interface AppointmentItem {
  serviceId: ServiceId
  price: number
  duration: number
}

/** Cash received at the shop. The only payment method. */
export interface Payment {
  amount: number
  at: string
  byName: string
  byRole: Role
}

export interface Appointment {
  id: string
  /** internal booking number for the shop, e.g. "YB-7K3QXM2P" (customers never need it) */
  ref: string
  clientId: string
  barberId: BarberId
  items: AppointmentItem[]
  start: string // ISO
  /** total minutes of all items */
  duration: number
  /** total price of all items (MKD) */
  price: number
  status: AppointmentStatus
  source: BookingSource
  note?: string
  /** SHA-256 of an internal manage code (not shown to customers any more) */
  manageHash?: string
  payment?: Payment
  createdAt: string
  updatedAt: string
  cancelled?: { by: 'customer' | Role; name: string; at: string }
  /** language the customer booked in (confirmation email language) */
  lang?: string
  /** confirmation email: delivery status as reported by the server function */
  mail?: MailStatus
}

export interface Client {
  id: string
  firstName: string
  lastName: string
  /** as typed; matching uses the digits only */
  phone: string
  /** for booking confirmations (optional for bookings made by the shop) */
  email?: string
  since: string
  notes: string
}

export type ServiceCategory = 'haircuts' | 'beard' | 'care'

export interface ServiceRecord {
  id: ServiceId
  category: ServiceCategory
  /** null = not configured yet: the service cannot be booked */
  duration: number | null
  price: number
  active: boolean
}

export interface AuditEntry {
  id: string
  at: string
  actor: string
  role: Role | 'customer'
  action: string
  target: string
}

export interface Settings {
  bookingWindowDays: number
  /** customers may cancel online until this many hours before the start (0 = until it starts) */
  cancellationHours: number
  bufferMinutes: number
}

export interface DemoData {
  /** schema version, bumped when the stored shape changes */
  version: number
  seededAt: string
  /** true when the sample appointments were removed ("start empty") */
  empty?: boolean
  accounts: DemoAccount[]
  barbers: BarberRecord[]
  clients: Client[]
  appointments: Appointment[]
  services: ServiceRecord[]
  audit: AuditEntry[]
  settings: Settings
  /** customer reviews of the barbers (verified: one per completed appointment) */
  reviews: Review[]
  closings: DailyClosing[]
  /** Global booking availability: dates on which customers cannot book online (owner only) */
  bookingRules?: AvailabilityRule[]
}

export type ReviewStatus = 'pending' | 'approved' | 'rejected'
export const REVIEW_CATEGORIES = ['quality', 'professionalism', 'communication', 'overall'] as const
export type ReviewCategory = (typeof REVIEW_CATEGORIES)[number]

/**
 * A customer review of one barber. Customers submit it directly (no booking
 * code), so it is a customer-submitted review, not a verified one; reviews
 * saved before that change may still be linked to a completed appointment.
 * Only approved reviews are public; averages use approved reviews only.
 */
export interface Review {
  id: string
  /** 'customer' = submitted directly on the website; older reviews came from a completed appointment */
  source?: 'customer' | 'appointment'
  /** only older, appointment-linked reviews */
  appointmentId?: string
  barberId: BarberId
  clientId?: string
  /** shown publicly: the name the customer entered */
  authorName: string
  /** 1–5 stars */
  rating: number
  /** optional 1–5 ratings per category */
  categories: Partial<Record<ReviewCategory, number>>
  comment: string
  /** language the review was written in */
  lang?: string
  createdAt: string
  status: ReviewStatus
  /** the owner hid the text (the stars still count) */
  commentHidden?: boolean
  moderatedAt?: string
  moderatedBy?: string
  /** random browser id used for the submission limits; never shown or exported */
  deviceId?: string
}

/**
 * Confirmation-email state of an appointment.
 * sent = accepted by the email provider · failed = provider refused / network error ·
 * not_configured = no email service on this deployment (nothing was sent).
 */
export type MailState = 'sending' | 'sent' | 'failed' | 'not_configured'
export interface MailStatus {
  to: string
  status: MailState
  at: string
  /** number of confirmation emails accepted by the provider for this booking */
  sent: number
  /** provider message id of the last accepted email */
  id?: string
}

/**
 * Yusuf's confirmed end-of-day cash count. Never edited after saving: a
 * correction is a NEW record (revision + 1) that points at the one it
 * supersedes, so the history is kept. Payment records are never changed by a
 * closing.
 */
export interface DailyClosing {
  id: string
  /** Business date, YYYY-MM-DD (local). */
  date: string
  revision: number
  supersedes?: string
  /** Sum of the recorded cash payments of that day, at confirmation time. */
  expected: number
  /** Cash physically counted by Yusuf. */
  actual: number
  /** actual − expected */
  difference: number
  /** Revenue per barber id (recorded cash only). */
  revenue: Record<string, number>
  total: number
  paidCount: number
  unpaidCount: number
  cancelledCount: number
  noShowCount: number
  notes: string
  confirmedBy: { userId: string; name: string }
  confirmedAt: string
}

/**
 * One availability rule, for the whole shop (“No bookings”) or for one
 * barber (“OFF”). A one-time rule is for one date; a recurring rule for
 * weekdays until it is changed or removed. A one-time rule with effect “on”
 * re-opens a single date that a recurring rule closes.
 */
export interface AvailabilityRule {
  id: string
  type: 'date' | 'weekly'
  /** YYYY-MM-DD (business-local date) for type 'date' */
  date?: string
  /** 0 = Sunday … 6 = Saturday for type 'weekly' */
  weekdays?: number[]
  /** 'off' = no bookings / barber off; 'on' = available (only for one-time exceptions) */
  effect: 'off' | 'on'
  enabled: boolean
  note: string
  createdAt: string
  createdBy: string
  updatedAt: string
  updatedBy: string
}
