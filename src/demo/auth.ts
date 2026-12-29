/**
 * DEMO STAFF SIGN-IN — local mock, NOT production security.
 *
 * Only Yusuf (owner) and Besir (barber) sign in; customers never have
 * accounts (they book with name and phone and manage the booking with its
 * reference). Accounts live in the demo database (localStorage) and the
 * session is a localStorage entry. Passwords are kept as a salted SHA-256
 * digest only so they are not shown in plain text; anyone with access to
 * this browser can still read or change the data. There is no server and no
 * rate limiting. Phase 2 replaces `localDemoAuth` with Supabase Auth behind
 * the same `AuthService` interface — screens only use the interface and
 * `useSession`.
 */
import { useSyncExternalStore } from 'react'
import type { DemoAccount, DemoData, Role } from '../admin/data/types'
import { readDb, subscribeDb } from './db'
import { sha256 } from './sha256'

export type AccountRole = Role

export interface AuthSession {
  accountId: string
  role: AccountRole
  name: string
  email: string
  barberId: string
  signedInAt: string
}

export type AuthError = 'invalid_credentials' | 'wrong_area' | 'inactive'

export type AuthResult = { ok: true; value: AuthSession } | { ok: false; error: AuthError; accountRole?: AccountRole }

export interface AuthService {
  getSession(): AuthSession | null
  /** The owner and the barber login pages each accept only their own role. */
  signIn(email: string, password: string, area: AccountRole): AuthResult
  /** One staff entrance for both roles. The role is taken from the stored account, never from the page. */
  signInStaff(email: string, password: string): AuthResult
  signOut(): void
  subscribe(cb: () => void): () => void
}

const SESSION_KEY = 'yb.demo.session'
const SESSION_EVENT = 'yb-demo-session'

export const normEmail = (e: string) => e.trim().toLowerCase()
export const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim())
/** Accepts local and international numbers: 7–15 digits, optional +, spaces, dashes and brackets. */
export const isPhone = (p: string) => /^\+?[\d\s()-]{6,22}$/.test(p.trim()) && p.replace(/\D/g, '').length >= 7 && p.replace(/\D/g, '').length <= 15
export const hashPassword = (email: string, password: string) => sha256(`noir-demo:${normEmail(email)}:${password}`)

let memorySession: string | null = null
function readRaw() {
  try {
    return window.localStorage.getItem(SESSION_KEY)
  } catch {
    return memorySession
  }
}
function writeRaw(value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(SESSION_KEY)
    else window.localStorage.setItem(SESSION_KEY, value)
  } catch {
    /* storage blocked: the session then lasts until the page closes */
    memorySession = value
  }
}

const toSession = (a: DemoAccount, signedInAt: string): AuthSession => ({ accountId: a.id, role: a.role, name: a.name, email: a.email, barberId: a.barberId, signedInAt })

// cached so useSyncExternalStore gets a stable object between changes
let snap: { raw: string | null; db: DemoData | null; value: AuthSession | null } = { raw: null, db: null, value: null }

function currentSession(): AuthSession | null {
  const raw = readRaw() ?? memorySession
  const db = readDb()
  if (raw === snap.raw && db === snap.db) return snap.value
  let value: AuthSession | null = null
  if (raw) {
    try {
      const s = JSON.parse(raw) as { accountId: string; signedInAt: string }
      const acc = db.accounts.find((a) => a.id === s.accountId)
      // a deleted or deactivated account loses its session immediately
      if (acc && acc.active) value = toSession(acc, s.signedInAt)
    } catch {
      value = null
    }
  }
  snap = { raw, db, value }
  return value
}

function setSession(acc: DemoAccount | null) {
  writeRaw(acc ? JSON.stringify({ accountId: acc.id, signedInAt: new Date().toISOString() }) : null)
  window.dispatchEvent(new Event(SESSION_EVENT))
}

function check(email: string, password: string): { ok: true; acc: DemoAccount } | { ok: false; error: AuthError } {
  const acc = readDb().accounts.find((a) => a.email === normEmail(email))
  // same message for unknown email and wrong password
  if (!acc || acc.passwordHash !== hashPassword(email, password)) return { ok: false, error: 'invalid_credentials' }
  if (!acc.active) return { ok: false, error: 'inactive' }
  return { ok: true, acc }
}

export const localDemoAuth: AuthService = {
  getSession: currentSession,

  signIn(email, password, area) {
    const r = check(email, password)
    if (!r.ok) return r
    if (r.acc.role !== area) return { ok: false, error: 'wrong_area', accountRole: r.acc.role }
    setSession(r.acc)
    return { ok: true, value: currentSession()! }
  },

  signInStaff(email, password) {
    const r = check(email, password)
    if (!r.ok) return r
    setSession(r.acc)
    return { ok: true, value: currentSession()! }
  },

  signOut() {
    setSession(null)
  },

  subscribe(cb) {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SESSION_KEY || e.key === null) cb()
    }
    window.addEventListener(SESSION_EVENT, cb)
    window.addEventListener('storage', onStorage)
    const offDb = subscribeDb(cb)
    return () => {
      window.removeEventListener(SESSION_EVENT, cb)
      window.removeEventListener('storage', onStorage)
      offDb()
    }
  },
}

/** The active auth implementation. Phase 2: swap for Supabase Auth here. */
export const auth: AuthService = localDemoAuth

/** React hook: the signed-in staff account, or null. Updates on sign-in/out in any tab. */
export function useSession(): AuthSession | null {
  return useSyncExternalStore(auth.subscribe, auth.getSession, auth.getSession)
}

/** Where each role belongs after signing in. */
export const homeFor = (role: AccountRole) => (role === 'owner' ? '/admin/owner' : '/admin/barber')
