import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { I18nProvider } from '../i18n'
import { auth, LOGIN_PATH, useAuthReady, useSession, type AuthSession } from '../demo/auth'
import { isLive } from '../lib/supabase'
import { DemoStoreProvider, type Session } from './data/store'
import { SupabaseStoreProvider } from '../supabase/store'
import { ToastProvider } from './ui'
import './admin.css'

const OwnerApp = lazy(() => import('./owner/OwnerApp'))
const BarberApp = lazy(() => import('./barber/BarberApp'))

/**
 * /admin — Yusuf Barber staff dashboards (Yusuf = owner, Besir = barber).
 * Access is decided from the signed-in account's role on every route, not by
 * hiding links: a barber who types /admin/owner is sent to his own app.
 * Customers have no accounts at all. The session comes from
 * Supabase Auth when the project is configured, otherwise from the local mock
 * (src/demo/auth.ts); the database repeats every check (row-level security).
 */
export default function AdminApp() {
  const session = useSession()
  // Supabase: the stored session is checked with the server before anything private is shown
  const ready = useAuthReady()

  useEffect(() => {
    document.title = 'Yusuf Barber · Dashboard'
    document.documentElement.classList.add('cc-root')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#f6f4ef')
    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
    if (!robots) {
      robots = document.createElement('meta')
      robots.name = 'robots'
      document.head.appendChild(robots)
    }
    robots.content = 'noindex, nofollow'
  }, [])

  const staff = session
  useEffect(() => {
    if (session) markSession()
  }, [session])

  return (
    // each person keeps their own language: the key is per user
    <I18nProvider key={staff?.accountId ?? 'guest'} storageKey={staff ? `yb.admin.locale.${staff.accountId}` : 'yb.locale'} manageDocument={false}>
      <BrowserRouter basename="/admin">
        <ToastProvider>
          {ready ? <StaffRoutes session={session} /> : <div className="min-h-svh" aria-busy="true" />}
        </ToastProvider>
      </BrowserRouter>
    </I18nProvider>
  )
}

/** Leaves the dashboard app for the shared login page (outside /admin). */
const toLogin = (reason?: 'signedout' | 'expired') => window.location.replace(`${LOGIN_PATH}${reason ? `?${reason}=1` : ''}`)

let signingOut = false
/** this page had a valid session: if it disappears without Logout, it expired (or ended in another tab) */
let hadSession = false
const markSession = () => {
  hadSession = true
}

function StaffRoutes({ session }: { session: AuthSession | null }) {
  // Logout always works, with or without "Remember me": the session is cleared first, then the login page opens.
  const signOut = async () => {
    signingOut = true
    await auth.signOut()
    toLogin('signedout')
  }

  const home = session ? (session.role === 'owner' ? '/owner' : '/barber') : null
  const asStore = (s: AuthSession): Session => ({ mode: isLive ? 'supabase' : 'demo', userId: s.accountId, name: s.name, role: s.role as Session['role'], barberId: s.barberId })
  // the same screens on either data source: the browser demo or the Supabase database
  const Provider = isLive ? SupabaseStoreProvider : DemoStoreProvider

  return (
    <Routes>
      <Route path="/" element={home ? <Navigate to={home} replace /> : <ToLogin />} />
      <Route
        path="/owner/*"
        element={
          <Guard session={session} role="owner">
            {(s) => (
              <Provider key={s.accountId} session={asStore(s)}>
                <Lazy>
                  <OwnerApp onSignOut={signOut} />
                </Lazy>
              </Provider>
            )}
          </Guard>
        }
      />
      <Route
        path="/barber/*"
        element={
          <Guard session={session} role="barber">
            {(s) => (
              <Provider key={s.accountId} session={asStore(s)}>
                <Lazy>
                  <BarberApp onSignOut={signOut} />
                </Lazy>
              </Provider>
            )}
          </Guard>
        }
      />
      <Route path="*" element={home ? <Navigate to={home} replace /> : <ToLogin />} />
    </Routes>
  )
}

/** No session: nothing private is rendered, the shared login opens. */
function ToLogin() {
  useEffect(() => {
    if (!signingOut) toLogin(hadSession ? 'expired' : undefined)
  }, [])
  return <div className="min-h-svh" />
}

/**
 * Renders children only for a valid session of the given role (checked on every
 * render from the stored account — a remembered session gets no shortcut);
 * otherwise sends the person to their own dashboard or to the login.
 */
function Guard({ session, role, children }: { session: AuthSession | null; role: 'owner' | 'barber'; children: (s: AuthSession) => ReactNode }) {
  if (!session) return <ToLogin />
  if (session.role !== role) return <Navigate to={session.role === 'owner' ? '/owner' : '/barber'} replace />
  return <>{children(session)}</>
}

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="min-h-svh" />}>{children}</Suspense>
}
