import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { I18nProvider } from './i18n'

// /admin (the staff dashboards) and /login (the shared staff login) load on demand.
// /account (old customer accounts) no longer exists: customers book without an account.
// The old /staff-login address now opens /login.
if (/^\/staff-login\/?$/.test(window.location.pathname)) window.history.replaceState(null, '', `/login${window.location.search}`)
const isAdmin = /^\/admin(\/|$)/.test(window.location.pathname)
const isStaffLogin = /^\/login\/?$/.test(window.location.pathname)
const AdminApp = lazy(() => import('./admin/AdminApp'))
const StaffSignInApp = lazy(() => import('./admin/StaffSignIn'))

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

  root.render(
    <StrictMode>
      <I18nProvider>
        <App />
      </I18nProvider>
    </StrictMode>,
  )
}
