/**
 * DEMO STAFF SIGN-IN — local mock, NOT production security.
 *
 * Only Yusuf (owner) and Besir (barber) sign in; customers never have
 * accounts (they book with name and phone and manage the booking with its
 * reference). Accounts live in the demo database (localStorage). The session
 * is a small record (account id, random session id, expiry) in localStorage
 * when "Remember me" is ticked, otherwise in sessionStorage; no password or
 * password digest is ever part of it. Passwords are kept as a salted SHA-256
 * digest only so they are not shown in plain text; anyone with access to
 * this browser can still read or change the data. There is no server and no
 * rate limiting. Phase 2 replaces `localDemoAuth` with Supabase Auth behind
 * the same `AuthService` interface — screens only use the interface and
 * `useSession`.
 */
import { useEffect, useSyncExternalStore } from 'react'
import type { DemoAccount, DemoData, Role } from '../admin/data/types'
import { readDb, subscribeDb } from './db'
import { sha256 } from './sha256'
import { isLive } from '../lib/supabase'
import { supabaseAuth } from '../supabase/auth'

export type AccountRole = Role

export interface AuthSession {
  accountId: string
  role: AccountRole
  name: string
  email: string
  barberId: string
  signedInAt: string
  /** "Remember me" was ticked */
  remember: boolean
  expiresAt: string
}

export type AuthError = 'invalid_credentials' | 'wrong_area' | 'inactive' | 'network' | 'rate_limited'

export type AuthResult = { ok: true; value: AuthSession } | { ok: false; error: AuthError; accountRole?: AccountRole }

export interface SignInOptions {
  /** keep the session across browser restarts (30 days, refreshed while used) */
  remember?: boolean
}

export interface AuthService {
  getSession(): AuthSession | null
  /** false while a stored session is still being checked with the server (Supabase, on page load) */
  isReady(): boolean
  /** The owner and the barber login pages each accept only their own role. */
  signIn(email: string, password: string, area: AccountRole, opts?: SignInOptions): AuthResult | Promise<AuthResult>
  /** One staff entrance for both roles. The role is taken from the stored account, never from the page. */
  signInStaff(email: string, password: string, opts?: SignInOptions): AuthResult | Promise<AuthResult>
  /** Ends the session in this browser — every tab, remembered or not. Always works. */
  signOut(): void | Promise<void>
  subscribe(cb: () => void): () => void
}

/**
 * Session policy (demo). Phase 2 uses Supabase Auth's own token lifetimes:
 * remembered → persistSession in localStorage with refresh tokens,
 * not remembered → sessionStorage, ending when the browser closes.
 */
export const SESSION_POLICY = {
  /** "Remember me": expires 30 days after the last use */
  rememberDays: 30,
  /** normal session: browser-session only, and expires after 12 hours without use */
  idleHours: 12,
  /** how often an active session renews its expiry ("token refresh") */
  refreshMinutes: 10,
}

const SESSION_KEY = 'yb.demo.session'
/** written on sign-out so other tabs drop their (sessionStorage) sessions too */
const SIGNOUT_KEY = 'yb.demo.signout'
const SESSION_EVENT = 'yb-demo-session'

export const normEmail = (e: string) => e.trim().toLowerCase()
export const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim())
/** Accepts local and international numbers: 7–15 digits, optional +, spaces, dashes and brackets. */
export const isPhone = (p: string) => /^\+?[\d\s()-]{6,22}$/.test(p.trim()) && p.replace(/\D/g, '').length >= 7 && p.replace(/\D/g, '').length <= 15
export const hashPassword = (email: string, password: string) => sha256(`noir-demo:${normEmail(email)}:${password}`)

/**
 * What is stored for a session: the account id, a random session id and the
 * times — NEVER the email+password or the password digest. The role is not
 * stored either: it is re-read from the account on every check.
 */
interface StoredSession {
  v: 2
  sid: string
  accountId: string
  signedInAt: string
  refreshedAt: string
  expiresAt: string
  remember: boolean
}

type Area = 'local' | 'session'
const memory: Record<Area, string | null> = { local: null, session: null }
const storageOf = (area: Area) => (area === 'local' ? window.localStorage : window.sessionStorage)
function readRaw(area: Area) {
  try {
    return storageOf(area).getItem(SESSION_KEY)
  } catch {
    return memory[area]
  }
}
function writeRaw(area: Area, value: string | null) {
  try {
    if (value === null) storageOf(area).removeItem(SESSION_KEY)
    else storageOf(area).setItem(SESSION_KEY, value)
  } catch {
    /* storage blocked: the session then lasts until the page closes */
  }
  memory[area] = value
}

const toSession = (a: DemoAccount, s: StoredSession): AuthSession => ({ accountId: a.id, role: a.role, name: a.name, email: a.email, barberId: a.barberId, signedInAt: s.signedInAt, remember: s.remember, expiresAt: s.expiresAt })

function parse(raw: string | null): StoredSession | null {
  if (!raw) return null
  try {
    const s = JSON.parse(raw) as StoredSession
    return s && s.v === 2 && typeof s.accountId === 'string' && typeof s.expiresAt === 'string' ? s : null
  } catch {
    return null
  }
}

/** the remembered session wins; a browser-session one is the fallback */
function stored(): { area: Area; s: StoredSession; raw: string } | null {
  for (const area of ['local', 'session'] as const) {
    const raw = readRaw(area)
    const s = parse(raw)
    if (s && raw) return { area, s, raw }
  }
  return null
}

function signedOutAfter(s: StoredSession) {
  try {
    const at = window.localStorage.getItem(SIGNOUT_KEY)
    return !!at && at > s.signedInAt
  } catch {
    return false
  }
}

// cached so useSyncExternalStore gets a stable object between changes
let snap: { raw: string | null; db: DemoData | null; value: AuthSession | null } = { raw: null, db: null, value: null }

function currentSession(): AuthSession | null {
  const st = stored()
  const db = readDb()
  const raw = st?.raw ?? null
  // expiry is time-based, so a cached session is re-checked every time
  if (raw === snap.raw && db === snap.db && (!snap.value || Date.parse(snap.value.expiresAt) > Date.now())) return snap.value
  let value: AuthSession | null = null
  if (st && Date.parse(st.s.expiresAt) > Date.now() && !signedOutAfter(st.s)) {
    const acc = db.accounts.find((a) => a.id === st.s.accountId)
    // a deleted or deactivated account loses its session immediately
    if (acc && acc.active) value = toSession(acc, st.s)
  }
  snap = { raw, db, value }
  return value
}

const expiryFrom = (now: number, remember: boolean) => new Date(now + (remember ? SESSION_POLICY.rememberDays * 86_400_000 : SESSION_POLICY.idleHours * 3_600_000)).toISOString()

function randomId() {
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}

function startSession(acc: DemoAccount, remember: boolean) {
  const now = Date.now()
  const iso = new Date(now).toISOString()
  const s: StoredSession = { v: 2, sid: randomId(), accountId: acc.id, signedInAt: iso, refreshedAt: iso, expiresAt: expiryFrom(now, remember), remember }
  // only one session at a time: the other storage is cleared
  writeRaw(remember ? 'session' : 'local', null)
  writeRaw(remember ? 'local' : 'session', JSON.stringify(s))
  window.dispatchEvent(new Event(SESSION_EVENT))
}

/** "Token refresh": an active, valid session renews its expiry. Expired sessions are never revived. */
export function refreshSession() {
  const st = stored()
  if (!st || !currentSession()) return
  const now = Date.now()
  if (now - Date.parse(st.s.refreshedAt) < SESSION_POLICY.refreshMinutes * 60_000) return
  writeRaw(st.area, JSON.stringify({ ...st.s, refreshedAt: new Date(now).toISOString(), expiresAt: expiryFrom(now, st.s.remember) }))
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
  isReady: () => true,

  signIn(email, password, area, opts = {}) {
    const r = check(email, password)
    if (!r.ok) return r
    if (r.acc.role !== area) return { ok: false, error: 'wrong_area', accountRole: r.acc.role }
    startSession(r.acc, !!opts.remember)
    return { ok: true, value: currentSession()! }
  },

  signInStaff(email, password, opts = {}) {
    const r = check(email, password)
    if (!r.ok) return r
    startSession(r.acc, !!opts.remember)
    return { ok: true, value: currentSession()! }
  },

  signOut() {
    writeRaw('local', null)
    writeRaw('session', null)
    try {
      window.localStorage.setItem(SIGNOUT_KEY, new Date().toISOString())
    } catch {
      /* ignore */
    }
    snap = { raw: null, db: null, value: null }
    window.dispatchEvent(new Event(SESSION_EVENT))
  },

  subscribe(cb) {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SESSION_KEY || e.key === SIGNOUT_KEY || e.key === null) {
        // signed out in another tab: drop this tab's browser-session copy as well
        if (e.key === SIGNOUT_KEY) writeRaw('session', null)
        cb()
      }
    }
    window.addEventListener(SESSION_EVENT, cb)
    window.addEventListener('storage', onStorage)
    const offDb = subscribeDb(cb)
    // re-check regularly so an expired session locks the dashboard without a reload
    const timer = window.setInterval(cb, 30_000)
    return () => {
      window.removeEventListener(SESSION_EVENT, cb)
      window.removeEventListener('storage', onStorage)
      window.clearInterval(timer)
      offDb()
    }
  },
}

/**
 * The active auth implementation: Supabase Auth when the project is configured
 * (VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY), otherwise this local demo.
 */
export const auth: AuthService = isLive ? supabaseAuth : localDemoAuth

/** React hook: the signed-in staff account, or null. Updates on sign-in/out in any tab. */
export function useSession(): AuthSession | null {
  const session = useSyncExternalStore(auth.subscribe, auth.getSession, auth.getSession)
  // while the dashboard is in use, renew the session (like a token refresh); Supabase refreshes its own tokens
  useEffect(() => {
    if (!session || isLive) return
    refreshSession()
    const onActive = () => document.visibilityState === 'visible' && refreshSession()
    const timer = window.setInterval(refreshSession, SESSION_POLICY.refreshMinutes * 60_000)
    document.addEventListener('visibilitychange', onActive)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onActive)
    }
  }, [session])
  return session
}

/** React hook: false until a stored session has been checked (always true in the demo). */
export function useAuthReady(): boolean {
  return useSyncExternalStore(auth.subscribe, auth.isReady, auth.isReady)
}

/** Where each role belongs after signing in. */
export const homeFor = (role: AccountRole) => (role === 'owner' ? '/admin/owner' : '/admin/barber')

/** The shared staff login page. */
export const LOGIN_PATH = '/login'
