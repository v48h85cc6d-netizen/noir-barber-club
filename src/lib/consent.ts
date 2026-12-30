import { useSyncExternalStore } from 'react'

/**
 * COOKIE CONSENT — the single gate for every optional service on the public site.
 *
 * Categories: necessary (always on) · functional · analytics · marketing.
 * Nothing optional is on by default. The choice is stored in this browser only
 * (`yb.consent`): the three switches, the time of the choice and the consent
 * version — no name, IP address or other personal data.
 *
 * Optional services are loaded ONLY through `registerOptionalService()`. A
 * service runs once its category is allowed; if a category that already
 * loaded something is withdrawn, the page reloads so that code is gone.
 *
 * Audit (30 Dec 2026): the site has NO analytics, marketing or advertising
 * scripts and sets no cookies. The only optional item today is remembering the
 * chosen language across visits (functional). A script for analytics / marketing
 * can be added via VITE_ANALYTICS_SCRIPT_URL / VITE_MARKETING_SCRIPT_URL and is
 * then injected only after consent (see `bootOptionalServices`).
 */

export type OptionalCategory = 'functional' | 'analytics' | 'marketing'
export type Category = 'necessary' | OptionalCategory
export const OPTIONAL: OptionalCategory[] = ['functional', 'analytics', 'marketing']

/** Raise when the categories or the services behind them change: everyone is asked again. */
export const CONSENT_VERSION = 1
/** A choice is asked again after 12 months. */
export const CONSENT_MAX_AGE_MS = 365 * 86_400_000
export const CONSENT_KEY = 'yb.consent'

export interface ConsentRecord {
  v: number
  /** ISO time of the choice */
  at: string
  functional: boolean
  analytics: boolean
  marketing: boolean
  /** how the choice was made */
  via: 'accept_all' | 'reject_optional' | 'custom'
}

const isRecord = (x: unknown): x is ConsentRecord => {
  const r = x as ConsentRecord
  return !!r && typeof r === 'object' && typeof r.v === 'number' && typeof r.at === 'string' && OPTIONAL.every((k) => typeof r[k] === 'boolean')
}

function read(now = Date.now()): ConsentRecord | null {
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY)
    if (!raw) return null
    const r = JSON.parse(raw) as unknown
    if (!isRecord(r) || r.v !== CONSENT_VERSION) return null
    const at = Date.parse(r.at)
    if (!Number.isFinite(at) || now - at > CONSENT_MAX_AGE_MS || at - now > 86_400_000) return null
    return r
  } catch {
    return null
  }
}

let current: ConsentRecord | null = typeof window === 'undefined' ? null : read()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** The valid choice, or null when the visitor has not chosen yet (or it expired / the version changed). */
export const getConsent = () => current
/** Is this category allowed right now? Necessary always; optional only after an explicit yes. */
export const allowed = (c: Category) => c === 'necessary' || !!current?.[c]

export function subscribeConsent(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function useConsent() {
  return useSyncExternalStore(subscribeConsent, getConsent, () => null)
}

/** Save a choice. Applies it at once: optional services start, or are stopped. */
export function saveConsent(choice: Pick<ConsentRecord, OptionalCategory>, via: ConsentRecord['via'], now = new Date()): ConsentRecord {
  const before = current
  const rec: ConsentRecord = { v: CONSENT_VERSION, at: now.toISOString(), functional: !!choice.functional, analytics: !!choice.analytics, marketing: !!choice.marketing, via }
  try {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify(rec))
  } catch {
    /* storage blocked: the choice still applies for this page */
  }
  current = rec
  applyConsent(before, rec)
  emit()
  window.dispatchEvent(new CustomEvent('yb:consent', { detail: { ...rec } }))
  return rec
}

export const acceptAll = () => saveConsent({ functional: true, analytics: true, marketing: true }, 'accept_all')
export const rejectOptional = () => saveConsent({ functional: false, analytics: false, marketing: false }, 'reject_optional')

/* ———————————————————————— settings dialog (opened from the footer) ———————————————————————— */

let settingsOpen = false
const settingsListeners = new Set<() => void>()
export function openCookieSettings() {
  settingsOpen = true
  settingsListeners.forEach((l) => l())
}
export function closeCookieSettings() {
  settingsOpen = false
  settingsListeners.forEach((l) => l())
}
export function useCookieSettingsOpen() {
  return useSyncExternalStore(
    (fn) => {
      settingsListeners.add(fn)
      return () => {
        settingsListeners.delete(fn)
      }
    },
    () => settingsOpen,
    () => false,
  )
}

/* ———————————————————————— functional: remembered preferences ———————————————————————— */

/**
 * Optional preferences (today: the website language). With functional consent
 * they are kept across visits (localStorage); without it only for this browser
 * tab session (sessionStorage), and any older long-term copy is removed.
 */
export const FUNCTIONAL_KEYS = ['yb.locale']

export function prefGet(key: string): string | null {
  try {
    if (allowed('functional')) return window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key)
    return window.sessionStorage.getItem(key)
  } catch {
    return null
  }
}
export function prefSet(key: string, value: string) {
  try {
    if (allowed('functional')) {
      window.localStorage.setItem(key, value)
      window.sessionStorage.removeItem(key)
    } else window.sessionStorage.setItem(key, value)
  } catch {
    /* ignore */
  }
}

/* ———————————————————————— optional services ———————————————————————— */

interface Service {
  id: string
  category: Exclude<OptionalCategory, 'functional'> | 'functional'
  start: () => void
  /** best effort clean-up when withdrawn (e.g. delete its cookies) */
  stop?: () => void
}
const services: Service[] = []
const started = new Set<string>()
/** Ids of services that actually ran (for tests and the cookie settings). */
export const startedServices = () => [...started]

/** Register an optional service. It starts only while its category is allowed. */
export function registerOptionalService(s: Service) {
  if (services.some((x) => x.id === s.id)) return
  services.push(s)
  if (allowed(s.category)) run(s)
}

function run(s: Service) {
  if (started.has(s.id)) return
  started.add(s.id)
  try {
    s.start()
  } catch {
    /* a failing optional service never breaks the site */
  }
}

function applyConsent(before: ConsentRecord | null, now: ConsentRecord) {
  // functional preferences: move to the right storage at once
  for (const key of FUNCTIONAL_KEYS) {
    try {
      const v = window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key)
      if (now.functional) {
        if (v !== null) window.localStorage.setItem(key, v)
        window.sessionStorage.removeItem(key)
      } else {
        window.localStorage.removeItem(key)
        if (v !== null) window.sessionStorage.setItem(key, v)
      }
    } catch {
      /* ignore */
    }
  }
  let withdrawnRunning = false
  for (const s of services) {
    if (allowed(s.category)) run(s)
    else if (started.has(s.id)) {
      withdrawnRunning = true
      try {
        s.stop?.()
      } catch {
        /* ignore */
      }
    }
  }
  // The website itself sets no cookies, so any cookie here came from an optional service.
  // When a category is withdrawn, delete them (for this host and its parent domains).
  const withdrew = OPTIONAL.some((k) => before?.[k] && !now[k])
  if (withdrew || withdrawnRunning) clearCookies()
  // code that already ran cannot be unloaded: reload so it is gone for good
  if (withdrawnRunning && before) window.setTimeout(() => window.location.reload(), 50)
}

/** Delete every cookie readable here (the site has no necessary cookies of its own). */
export function clearCookies() {
  const names = document.cookie.split(';').map((c) => c.split('=')[0].trim()).filter(Boolean)
  const host = window.location.hostname
  const domains = ['', host, ...host.split('.').map((_, i, a) => a.slice(i).join('.')).filter((d) => d.includes('.'))]
  for (const name of names)
    for (const d of domains) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ''}`
}

/** Scripts configured at build time (none today). Each is injected only after consent. */
export function bootOptionalServices(env: Record<string, string | undefined> = import.meta.env) {
  const add = (id: string, category: 'analytics' | 'marketing', src?: string) => {
    if (!src || !/^(https:\/\/|\/)/.test(src)) return
    registerOptionalService({
      id,
      category,
      start: () => {
        const el = document.createElement('script')
        el.src = src
        el.async = true
        el.dataset.consent = category
        document.head.appendChild(el)
      },
      stop: () => document.querySelectorAll(`script[data-consent="${category}"]`).forEach((n) => n.remove()),
    })
  }
  add('analytics-script', 'analytics', env.VITE_ANALYTICS_SCRIPT_URL)
  add('marketing-script', 'marketing', env.VITE_MARKETING_SCRIPT_URL)
}
