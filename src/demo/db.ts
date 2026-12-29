/**
 * DEMO DATABASE — browser localStorage only.
 *
 * One JSON document holds the whole demo (staff logins, barbers, customers,
 * appointments, payments, …) so the public website and both dashboards read
 * and write the same data in this browser. Nothing leaves the device and
 * nothing is shared between browsers or people. THIS IS NOT PERMANENT STORAGE.
 *
 * Swap point for Phase 2 (Supabase): replace readDb/updateDb with calls to
 * the database (see docs/PHASE2_SUPABASE.md). Screens use the services in
 * auth.ts and bookings.ts and the dashboard store, never localStorage directly.
 */
import { useSyncExternalStore } from 'react'
import { createDemoData, DATA_VERSION } from '../admin/data/seed'
import type { DemoData } from '../admin/data/types'

const KEY = 'yb.demo.db'
const EVENT = 'yb-demo-db'

let cache: DemoData | null = null
/** used when localStorage is blocked (private mode etc.): data lasts for this tab only */
let memoryOnly = false

function storage(): Storage | null {
  if (memoryOnly) return null
  try {
    const s = window.localStorage
    const probe = '__yb_probe__'
    s.setItem(probe, '1')
    s.removeItem(probe)
    return s
  } catch {
    memoryOnly = true
    return null
  }
}

function load(): DemoData {
  const s = storage()
  if (s) {
    try {
      const raw = s.getItem(KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as DemoData
        if (parsed && parsed.version === DATA_VERSION && Array.isArray(parsed.accounts)) {
          // data saved before reviews existed: add the (empty) list, keep everything else
          if (!Array.isArray(parsed.reviews)) parsed.reviews = []
          if (!Array.isArray(parsed.closings)) parsed.closings = []
          if (!Array.isArray(parsed.bookingRules)) parsed.bookingRules = []
          for (const b of parsed.barbers ?? []) if (!Array.isArray(b.availability)) b.availability = []
          // the real portraits replaced the temporary stock photos (only if the old photo is still set)
          const PHOTOS: Record<string, [string, string]> = {
            yusuf: ['photo-1507003211169-0a1dd7228f2d', '/barbers/yusuf'],
            besir: ['photo-1500648767791-00dcc994a43e', '/barbers/besir'],
          }
          for (const b of parsed.barbers ?? []) if (PHOTOS[b.id] && b.image === PHOTOS[b.id][0]) b.image = PHOTOS[b.id][1]
          // the manual Start / In chair steps were removed: such appointments are simply booked (no record is deleted)
          for (const a of parsed.appointments ?? []) if (a.status === 'arrived' || a.status === 'in_chair') a.status = 'confirmed'
          return parsed
        }
      }
    } catch {
      /* corrupt data: fall through and re-seed */
    }
  }
  const fresh = createDemoData()
  persist(fresh)
  return fresh
}

function persist(d: DemoData) {
  const s = storage()
  if (!s) return
  try {
    s.setItem(KEY, JSON.stringify(d))
  } catch {
    // quota exceeded: keep working in memory for this tab
    memoryOnly = true
  }
}

/** Current data (seeded on first use). Treat as read-only; change it with updateDb. */
export function readDb(): DemoData {
  if (!cache) cache = load()
  return cache
}

/**
 * Apply a change on top of the latest stored data (re-read first, so another
 * tab's changes are not lost), save it and notify every subscriber.
 */
export function updateDb<T>(fn: (d: DemoData) => T): T {
  cache = null
  const next = structuredClone(readDb())
  const out = fn(next)
  cache = next
  persist(next)
  window.dispatchEvent(new Event(EVENT))
  return out
}

/**
 * Back to the original sample data (or, with empty, to no customers and no
 * appointments) and the two built-in logins. Signs everyone out.
 */
export function resetDb(opts: { empty?: boolean; keepSession?: boolean } = {}) {
  const fresh = createDemoData(new Date(), { empty: opts.empty })
  cache = fresh
  persist(fresh)
  try {
    if (!opts.keepSession) window.localStorage.removeItem('yb.demo.session')
    window.localStorage.removeItem('yb.my-bookings')
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVENT))
}

/**
 * Runs fn while holding a lock shared by every tab of this site (Web Locks
 * API), so two simultaneous booking attempts are handled one after the other
 * and the second one sees the first one's appointment. Phase 2: the database
 * exclusion constraint gives the same guarantee across all devices.
 */
export async function withBookingLock<T>(fn: () => T): Promise<T> {
  const locks = (globalThis.navigator as Navigator | undefined)?.locks
  if (locks?.request) return locks.request('yb-booking', () => fn()) as Promise<T>
  return fn()
}

export function subscribeDb(cb: () => void) {
  const onLocal = () => cb()
  // another tab changed the data
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) {
      cache = null
      cb()
    }
  }
  window.addEventListener(EVENT, onLocal)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(EVENT, onLocal)
    window.removeEventListener('storage', onStorage)
  }
}

/** React hook: re-renders whenever the demo data changes (this tab or another). */
export function useDb(): DemoData {
  return useSyncExternalStore(subscribeDb, readDb, readDb)
}

export const isMemoryOnly = () => {
  readDb()
  return memoryOnly
}

/** Short random id / reference, e.g. "YB-7K3QXM2P". */
export function shortId(prefix: string, len = 6) {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  const buf = new Uint32Array(len)
  crypto.getRandomValues(buf)
  return `${prefix}${Array.from(buf, (n) => chars[n % chars.length]).join('')}`
}
