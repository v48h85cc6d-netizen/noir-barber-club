/**
 * Verified barber reviews — demo "backend" (browser storage, like bookings.ts).
 *
 * Rules, checked again inside the write (not only in the form):
 * - the visitor proves the booking with its reference + the phone number used
 *   (or the private manage code), exactly like "My booking";
 * - only a COMPLETED appointment can be reviewed (not booked, confirmed, in
 *   progress, cancelled or no-show);
 * - the review is for the barber of that appointment, and barber and customer
 *   are taken from the appointment, never from the request;
 * - one review per appointment;
 * - new reviews wait for the owner's approval; only approved reviews are public
 *   and only they count towards the averages.
 *
 * Phase 2: the same checks run in the database (Supabase RPC `submit_review`,
 * unique appointment_id, RLS) — see docs/PHASE2_SUPABASE.md.
 */
import type { AppointmentStatus, DemoData, Review, ReviewCategory } from '../admin/data/types'
import { REVIEW_CATEGORIES } from '../admin/data/types'
import { readDb, shortId, updateDb, useDb, withBookingLock } from './db'
import { verifyProof, type Proof } from './bookings'

export const REVIEW_MIN = 10
export const REVIEW_MAX = 1000

export type ReviewError = 'not_found' | 'not_completed' | 'cancelled' | 'wrong_barber' | 'already_reviewed' | 'invalid'

/** What the form may show about the verified booking (the customer's own data only). */
export interface ReviewableBooking {
  ref: string
  barberId: string
  barberName: string
  start: string
  serviceIds: string[]
  firstName: string
}

export type Eligibility = { ok: true; booking: ReviewableBooking } | { ok: false; error: ReviewError; barberId?: string; barberName?: string }

const NOT_DONE: AppointmentStatus[] = ['booked', 'confirmed', 'arrived', 'in_chair', 'no_show']

function eligibility(d: DemoData, ref: string, proof: Proof, barberId: string): Eligibility {
  const a = verifyProof(d, ref, proof)
  // same answer for an unknown reference and a wrong phone/code
  if (!a) return { ok: false, error: 'not_found' }
  const barberName = d.barbers.find((b) => b.id === a.barberId)?.name ?? ''
  if (a.status === 'cancelled') return { ok: false, error: 'cancelled' }
  if (NOT_DONE.includes(a.status)) return { ok: false, error: 'not_completed' }
  if (a.barberId !== barberId) return { ok: false, error: 'wrong_barber', barberId: a.barberId, barberName }
  if ((d.reviews ?? []).some((r) => r.appointmentId === a.id)) return { ok: false, error: 'already_reviewed' }
  const c = d.clients.find((x) => x.id === a.clientId)
  return { ok: true, booking: { ref: a.ref, barberId: a.barberId, barberName, start: a.start, serviceIds: a.items.map((i) => i.serviceId), firstName: c?.firstName ?? '' } }
}

/** Step 1 of the form: may this booking be reviewed for this barber? */
export function checkReviewEligibility(ref: string, proof: Proof, barberId: string): Eligibility {
  return eligibility(readDb(), ref, proof, barberId)
}

export interface ReviewInput {
  ref: string
  proof: Proof
  barberId: string
  rating: number
  categories?: Partial<Record<ReviewCategory, number>>
  comment: string
  lang?: string
}

const isStar = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 5
/** printable text only: no control characters, single spaces at line level */
export const cleanComment = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

export function validateReview(input: Pick<ReviewInput, 'rating' | 'categories' | 'comment'>): 'rating' | 'categories' | 'comment' | null {
  if (!isStar(input.rating)) return 'rating'
  const cats = input.categories ?? {}
  if (Object.entries(cats).some(([k, v]) => !(REVIEW_CATEGORIES as readonly string[]).includes(k) || (v !== undefined && !isStar(v)))) return 'categories'
  const c = cleanComment(input.comment ?? '')
  if (c.length < REVIEW_MIN || c.length > REVIEW_MAX) return 'comment'
  return null
}

export type SubmitResult = { ok: true; review: Review } | { ok: false; error: ReviewError; field?: 'rating' | 'categories' | 'comment'; barberId?: string; barberName?: string }

/** Save a review (pending approval). Everything is checked again inside the write lock. */
export function submitReview(input: ReviewInput, now = new Date()): Promise<SubmitResult> {
  const field = validateReview(input)
  if (field) return Promise.resolve({ ok: false, error: 'invalid', field })
  return withBookingLock(() =>
    updateDb<SubmitResult>((d) => {
      if (!Array.isArray(d.reviews)) d.reviews = []
      const e = eligibility(d, input.ref, input.proof, input.barberId)
      if (!e.ok) return { ok: false, error: e.error, barberId: e.barberId, barberName: e.barberName }
      const a = verifyProof(d, input.ref, input.proof)!
      const c = d.clients.find((x) => x.id === a.clientId)
      const categories: Partial<Record<ReviewCategory, number>> = {}
      for (const k of REVIEW_CATEGORIES) if (isStar(input.categories?.[k])) categories[k] = input.categories![k]
      const stamp = now.toISOString()
      const review: Review = {
        id: shortId('rv-', 10).toLowerCase(),
        appointmentId: a.id,
        barberId: a.barberId,
        clientId: a.clientId,
        authorName: c ? `${c.firstName.trim()}${c.lastName.trim() ? ` ${c.lastName.trim()[0].toUpperCase()}.` : ''}` : '',
        rating: input.rating,
        categories,
        comment: cleanComment(input.comment),
        ...(input.lang ? { lang: input.lang } : {}),
        createdAt: stamp,
        status: 'pending',
      }
      d.reviews.unshift(review)
      d.audit.unshift({ id: shortId('l-'), at: stamp, actor: review.authorName, role: 'customer', action: 'review.create', target: `${a.ref} · ${d.barbers.find((b) => b.id === a.barberId)?.name ?? ''} · ${review.rating}★` })
      return { ok: true, review }
    }),
  )
}

/* ———————————————————————— public view and statistics ———————————————————————— */

/** What anyone may see of an approved review (no customer id, no appointment). */
export interface PublicReview {
  id: string
  barberId: string
  authorName: string
  rating: number
  categories: Partial<Record<ReviewCategory, number>>
  /** empty when the owner hid the text */
  comment: string
  createdAt: string
}

export function publicReviews(d: DemoData, barberId?: string): PublicReview[] {
  return (d.reviews ?? [])
    .filter((r) => r.status === 'approved' && (!barberId || r.barberId === barberId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((r) => ({ id: r.id, barberId: r.barberId, authorName: r.authorName, rating: r.rating, categories: r.categories, comment: r.commentHidden ? '' : r.comment, createdAt: r.createdAt }))
}

export interface ReviewStats {
  count: number
  /** null when there are no reviews (never a made-up number) */
  average: number | null
  /** number of reviews with 5, 4, 3, 2, 1 stars */
  distribution: [number, number, number, number, number]
  categories: Partial<Record<ReviewCategory, { average: number; count: number }>>
}

const round1 = (n: number) => Math.round(n * 10) / 10

/** Statistics of the given reviews (pass approved reviews for public figures). */
export function reviewStats(list: Pick<Review, 'rating' | 'categories'>[]): ReviewStats {
  const distribution: ReviewStats['distribution'] = [0, 0, 0, 0, 0]
  for (const r of list) distribution[5 - r.rating]++
  const categories: ReviewStats['categories'] = {}
  for (const k of REVIEW_CATEGORIES) {
    const vals = list.map((r) => r.categories?.[k]).filter((v): v is number => typeof v === 'number')
    if (vals.length) categories[k] = { average: round1(vals.reduce((s, v) => s + v, 0) / vals.length), count: vals.length }
  }
  return {
    count: list.length,
    average: list.length ? round1(list.reduce((s, r) => s + r.rating, 0) / list.length) : null,
    distribution,
    categories,
  }
}

/** Live public reviews and statistics for the website. */
export function usePublicReviews(barberId?: string) {
  const d = useDb()
  const list = publicReviews(d, barberId)
  return { list, stats: reviewStats(list) }
}
