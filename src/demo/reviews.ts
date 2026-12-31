/**
 * Customer reviews of the barbers — demo "backend" (browser storage, like bookings.ts).
 *
 * No booking reference or code is needed: anyone can review Yusuf or Besir.
 * These are customer-submitted reviews (not checked against an appointment).
 * Rules, checked again inside the write (not only in the form):
 * - the barber must be one of the shop's barbers; the review belongs to that
 *   barber only;
 * - name 2–40 letters, rating a whole number 1–5, comment optional (max 1000),
 *   no links, e-mail addresses or phone numbers (spam / private data);
 * - anti-spam: hidden honeypot field, a minimum time to fill the form,
 *   at most 3 reviews per hour from one device, one review per barber per
 *   device and per name within 24 hours;
 * - new reviews wait for the owner's approval; only approved reviews are public
 *   and only they count towards the averages.
 *
 * Phase 2: the same checks run on the server (Supabase RPC `submit_review`
 * behind a rate-limited function, RLS) — see docs/PHASE2_SUPABASE.md. In this
 * demo the device limit can be bypassed by clearing the browser storage.
 */
import type { DemoData, Review, ReviewCategory } from '../admin/data/types'
import { REVIEW_CATEGORIES } from '../admin/data/types'
import { shortId, updateDb, useDb, withBookingLock } from './db'
import { isLive } from '../lib/supabase'
import { submitReviewLive, useLiveReviews } from '../supabase/public'

export const REVIEW_MAX = 1000
export const NAME_MIN = 2
export const NAME_MAX = 40
/** a person needs at least this long to fill the form */
export const MIN_FILL_MS = 3000
export const PER_HOUR = 3

export type ReviewField = 'barber' | 'name' | 'rating' | 'comment'
export type ReviewError = 'invalid' | 'links' | 'too_fast' | 'rate_limited' | 'duplicate' | 'network'

export interface ReviewInput {
  barberId: string
  name: string
  rating: number
  comment?: string
  lang?: string
  /** when the form was opened (ms) */
  startedAt: number
  /** honeypot: a hidden field people never fill in */
  website?: string
  /** live database: the barbers that can be reviewed (the database checks again) */
  barberIds?: string[]
}

const isStar = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 5
/** printable text only: no control characters, at most one empty line */
export const cleanComment = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
export const cleanName = (s: string) => s.replace(/\s+/g, ' ').trim()
const NAME_RE = /^\p{L}[\p{L}\p{M} .'’-]*$/u
/** links, e-mail addresses and phone numbers are not allowed (spam, private data) */
export const hasContact = (s: string) =>
  /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|info|ru|xyz|io|mk|al|de|tr)\b)/i.test(s) || /[^\s@]+@[^\s@]+\.[^\s@]+/.test(s) || /(\d[\s./-]?){7,}/.test(s)

export function validateReview(input: Pick<ReviewInput, 'barberId' | 'name' | 'rating' | 'comment'>, barberIds: string[]): ReviewField | 'links' | null {
  if (!barberIds.includes(input.barberId)) return 'barber'
  const n = cleanName(input.name ?? '')
  if (n.length < NAME_MIN || n.length > NAME_MAX || !NAME_RE.test(n)) return 'name'
  if (!isStar(input.rating)) return 'rating'
  const c = cleanComment(input.comment ?? '')
  if (c.length > REVIEW_MAX) return 'comment'
  if (hasContact(c) || hasContact(n)) return 'links'
  return null
}

/** the barbers that can be reviewed (the shop's public barbers) */
const reviewable = (d: DemoData) => d.barbers.filter((b) => b.active !== false).map((b) => b.id)

const DEVICE_KEY = 'yb.device'
/** random id of this browser, only used for the submission limits (never shown) */
export function deviceId() {
  try {
    let id = localStorage.getItem(DEVICE_KEY)
    if (!id) {
      id = shortId('dv-', 16).toLowerCase()
      localStorage.setItem(DEVICE_KEY, id)
    }
    return id
  } catch {
    return 'dv-unknown'
  }
}

export type SubmitResult = { ok: true; review: Review } | { ok: false; error: ReviewError; field?: ReviewField }

const HOUR = 3600_000

/** Save a review (pending approval). Everything is checked again inside the write lock. */
export function submitReview(input: ReviewInput, now = new Date(), device = deviceId()): Promise<SubmitResult> {
  if (input.website) return Promise.resolve({ ok: false, error: 'invalid' })
  if (!Number.isFinite(input.startedAt) || now.getTime() - input.startedAt < MIN_FILL_MS) return Promise.resolve({ ok: false, error: 'too_fast' })
  if (isLive) {
    // the database checks it all again and limits submissions per network address (no device id is sent)
    const bad = validateReview(input, input.barberIds ?? [input.barberId])
    if (bad === 'links') return Promise.resolve({ ok: false, error: 'links' })
    if (bad) return Promise.resolve({ ok: false, error: 'invalid', field: bad })
    return submitReviewLive({ barberId: input.barberId, name: cleanName(input.name), rating: input.rating, comment: cleanComment(input.comment ?? ''), lang: input.lang }).then((r) =>
      r.ok ? { ok: true, review: { id: '', barberId: input.barberId, authorName: cleanName(input.name), rating: input.rating, categories: {}, comment: '', createdAt: now.toISOString(), status: 'pending' } } : r,
    )
  }
  return withBookingLock(() =>
    updateDb<SubmitResult>((d) => {
      if (!Array.isArray(d.reviews)) d.reviews = []
      const bad = validateReview(input, reviewable(d))
      if (bad === 'links') return { ok: false, error: 'links' }
      if (bad) return { ok: false, error: 'invalid', field: bad }
      const t = now.getTime()
      const name = cleanName(input.name)
      const recent = d.reviews.filter((r) => t - Date.parse(r.createdAt) < 24 * HOUR)
      if (recent.filter((r) => r.deviceId === device && t - Date.parse(r.createdAt) < HOUR).length >= PER_HOUR) return { ok: false, error: 'rate_limited' }
      if (recent.some((r) => r.barberId === input.barberId && (r.deviceId === device || r.authorName.toLocaleLowerCase() === name.toLocaleLowerCase()))) return { ok: false, error: 'duplicate' }
      const stamp = now.toISOString()
      const review: Review = {
        id: shortId('rv-', 10).toLowerCase(),
        source: 'customer',
        barberId: input.barberId,
        authorName: name,
        rating: input.rating,
        categories: {},
        comment: cleanComment(input.comment ?? ''),
        ...(input.lang ? { lang: input.lang } : {}),
        createdAt: stamp,
        status: 'pending',
        deviceId: device,
      }
      d.reviews.unshift(review)
      d.audit.unshift({ id: shortId('l-'), at: stamp, actor: name, role: 'customer', action: 'review.create', target: `${d.barbers.find((b) => b.id === input.barberId)?.name ?? ''} · ${review.rating}★` })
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
  /** empty when the owner hid the text (or the customer wrote none) */
  comment: string
  createdAt: string
  /** the owner hid the text */
  hidden: boolean
  /** older reviews that were linked to a completed appointment */
  verified: boolean
}

export function publicReviews(d: DemoData, barberId?: string): PublicReview[] {
  return (d.reviews ?? [])
    .filter((r) => r.status === 'approved' && (!barberId || r.barberId === barberId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((r) => ({ id: r.id, barberId: r.barberId, authorName: r.authorName, rating: r.rating, categories: r.categories, comment: r.commentHidden ? '' : r.comment, createdAt: r.createdAt, hidden: !!r.commentHidden, verified: !!r.appointmentId }))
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
  const live = useLiveReviews()
  if (isLive) {
    // approved reviews and the averages from the database (empty until it has answered: never a made-up number)
    const list = (live?.list ?? []).filter((r) => !barberId || r.barberId === barberId)
    const s = live?.stats[barberId ?? '']
    const own = reviewStats(list)
    return { list, stats: { ...own, ...(s ? { count: s.count, average: s.average, distribution: s.distribution } : {}) } }
  }
  const list = publicReviews(d, barberId)
  return { list, stats: reviewStats(list) }
}
