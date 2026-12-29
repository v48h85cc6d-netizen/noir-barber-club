import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { I18nProvider } from './i18n'
import { startBackgroundMusicOnFirstInteraction } from './lib/backgroundMusic'

// /admin (the staff dashboards) and /login (the shared staff login) load on demand.
// /account (old customer accounts) no longer exists: customers book without an account.
// The old /staff-login address now opens /login.
if (/^\/staff-login\/?$/.test(window.location.pathname)) window.history.replaceState(null, '', `/login${window.location.search}`)
const isAdmin = /^\/admin(\/|$)/.test(window.location.pathname)
const isStaffLogin = /^\/login\/?$/.test(window.location.pathname)
const AdminApp = lazy(() => import('./admin/AdminApp'))
const StaffSignInApp = lazy(() => import('./admin/StaffSignIn'))

// Pinch zoom: iOS Safari ignores user-scalable=no, so its pinch gestures are
// stopped here (two-finger only — one-finger scrolling, swipes and taps are
// untouched). Applies to the whole app: website, booking, login, dashboards.
const stopZoom = (e: Event) => e.preventDefault()
document.addEventListener('gesturestart', stopZoom, { passive: false })
document.addEventListener('gesturechange', stopZoom, { passive: false })
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })

const root = createRoot(document.getElementById('root')!)

if (/^\/account(\/|$)/.test(window.location.pathname)) window.history.replaceState(null, '', '/?manage')

if (isAdmin || isStaffLogin) {
  // light glass theme from the first paint (no dark flash)
  document.documentElement.classList.add('cc-root')
  root.render(
    <StrictMode>
      <Suspense fallback={<div style={{ minHeight: '100svh', background: '#f6f4ef' }} />}>{isAdmin ? <AdminApp /> : <StaffSignInApp />}</Suspense>
    </StrictMode>,
  )
} else {
  // hide reveal targets only when JS animations will actually run
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.classList.add('js-anim')
  }
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
  // background music: public website only, starts on the visitor's first click / tap
  startBackgroundMusicOnFirstInteraction()

  root.render(
    <StrictMode>
      <I18nProvider>
        <App />
      </I18nProvider>
    </StrictMode>,
  )
}
