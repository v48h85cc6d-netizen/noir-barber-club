/**
 * Staff sign-in with Supabase Auth (used when VITE_SUPABASE_URL / _ANON_KEY are set).
 *
 * Same `AuthService` contract as the demo (src/demo/auth.ts), so /login and
 * the dashboard guards do not change:
 * - email + password → Supabase Auth (passwords live only in Supabase, never in the browser);
 * - the role and barber profile come from the database (`my_staff_profile()`),
 *   never from the page; a login without an active staff profile is signed out again;
 * - "Remember me" → the Supabase session is kept in localStorage (survives
 *   restarts), otherwise in sessionStorage (ends with the browser session);
 * - the stored session is re-validated on every page load (a refresh) before
 *   any private screen is shown; until then `isReady()` is false.
 */
import type { AuthChangeEvent, Session as SbSession, SupabaseClient } from '@supabase/supabase-js'
import type { AuthResult, AuthService, AuthSession } from '../demo/auth'
import { getSupabase, REMEMBER_KEY, setRemember } from '../lib/supabase'

interface StaffProfileRow {
  user_id: string
  username: string
  role: 'owner' | 'staff'
  barber_id: string | null
  display_name: string | null
}

let state: { ready: boolean; session: AuthSession | null } = { ready: false, session: null }
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((cb) => cb())
function set(next: Partial<typeof state>) {
  state = { ...state, ...next }
  emit()
}

const remembered = () => {
  try {
    return window.localStorage.getItem(REMEMBER_KEY) === '1'
  } catch {
    return false
  }
}

/** The staff profile of the signed-in user, read from the database (RLS: own row only). */
async function loadProfile(sb: SupabaseClient, s: SbSession): Promise<AuthSession | null> {
  const { data, error } = await sb.rpc('my_staff_profile')
  if (error) throw error
  const row = (Array.isArray(data) ? data[0] : data) as StaffProfileRow | null | undefined
  if (!row || !row.user_id) return null
  return {
    accountId: row.user_id,
    // the database calls the employee role 'staff'; the dashboards call it 'barber'
    role: row.role === 'owner' ? 'owner' : 'barber',
    name: row.display_name || row.username,
    email: s.user.email ?? '',
    barberId: row.barber_id ?? '',
    signedInAt: s.user.last_sign_in_at ?? new Date().toISOString(),
    remember: remembered(),
    expiresAt: new Date((s.expires_at ?? Math.floor(Date.now() / 1000) + 3600) * 1000).toISOString(),
  }
}

let started: Promise<void> | null = null
/** Restores and re-validates the stored session once per page, then follows Supabase's auth events. */
function start() {
  started ??= (async () => {
    try {
      const sb = await getSupabase()
      const { data } = await sb.auth.getSession()
      let s = data.session
      // a stored session is only trusted after the server accepts it (refreshes if expired)
      if (s) {
        const { data: u, error } = await sb.auth.getUser()
        if (error || !u.user) {
          await sb.auth.signOut({ scope: 'local' })
          s = null
        }
      }
      let session: AuthSession | null = null
      if (s) {
        try {
          session = await loadProfile(sb, s)
          if (!session) await sb.auth.signOut({ scope: 'local' })
        } catch {
          session = null
        }
      }
      set({ ready: true, session })
      sb.auth.onAuthStateChange((event: AuthChangeEvent, next) => {
        if (event === 'SIGNED_OUT' || !next) return set({ session: null })
        if (event === 'TOKEN_REFRESHED' && state.session) {
          return set({ session: { ...state.session, expiresAt: new Date((next.expires_at ?? 0) * 1000).toISOString() } })
        }
        // SIGNED_IN in another tab / after the login: re-read the role from the database (async, outside the callback)
        if (event === 'SIGNED_IN' && !state.session) setTimeout(() => void loadProfile(sb, next).then((p) => set({ session: p })).catch(() => undefined), 0)
      })
    } catch {
      set({ ready: true, session: null })
    }
  })()
  return started
}

const fail = (error: 'invalid_credentials' | 'inactive' | 'network' | 'rate_limited'): AuthResult => ({ ok: false, error })

async function signInStaff(email: string, password: string, opts: { remember?: boolean } = {}): Promise<AuthResult> {
  await start()
  let sb: SupabaseClient
  try {
    sb = await getSupabase()
  } catch {
    return fail('network')
  }
  // decides where Supabase stores this session (see the storage adapter in lib/supabase.ts)
  setRemember(!!opts.remember)
  const { data, error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
  if (error || !data.session) {
    const status = (error as { status?: number } | null)?.status
    if (status === 429) return fail('rate_limited')
    // the same answer for an unknown email and a wrong password
    if (status && status >= 400 && status < 500) return fail('invalid_credentials')
    return fail('network')
  }
  try {
    const session = await loadProfile(sb, data.session)
    if (!session) {
      // an Auth user without an active staff profile is not staff: no dashboard
      await sb.auth.signOut({ scope: 'local' })
      return fail('inactive')
    }
    set({ ready: true, session })
    return { ok: true, value: session }
  } catch {
    await sb.auth.signOut({ scope: 'local' })
    return fail('network')
  }
}

export const supabaseAuth: AuthService = {
  getSession: () => {
    void start()
    return state.session
  },
  isReady: () => {
    void start()
    return state.ready
  },
  // the old per-role pages are gone; /login accepts both roles
  signIn: (email, password, _area, opts) => signInStaff(email, password, opts),
  signInStaff,
  async signOut() {
    set({ session: null })
    try {
      const sb = await getSupabase()
      // ends the session on the server too; other tabs follow through Supabase's auth events
      await sb.auth.signOut({ scope: 'local' })
    } catch {
      /* the local session is gone either way */
    }
    setRemember(false)
  },
  subscribe(cb) {
    listeners.add(cb)
    void start()
    return () => listeners.delete(cb)
  },
}
