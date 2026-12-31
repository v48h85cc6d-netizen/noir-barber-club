import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react'
import { I18nProvider } from '../i18n'
import { auth, isEmail, useSession } from '../demo/auth'
import { isLive } from '../lib/supabase'
import { useAdminT } from './i18n'
import { AuthLayout, DemoAuthNote, FormAlert, PasswordField, TextField } from './auth-ui'
import './admin.css'

/**
 * /login — the shared entrance for Yusuf and Besir. The role comes from the
 * stored account (auth.signInStaff), never from the page, and the dashboards
 * keep their own role guards (/admin/owner, /admin/barber). "Remember me"
 * keeps the session across browser restarts; nothing but an account id and a
 * random session id is stored. Customers have no accounts.
 */
export default function StaffSignInApp() {
  useEffect(() => {
    document.title = 'Staff sign-in · Yusuf Barber'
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
  return (
    <I18nProvider storageKey="yb.locale" manageDocument={false}>
      <StaffSignIn />
    </I18nProvider>
  )
}

const dashboardFor = (role: string) => (role === 'owner' ? '/admin/owner' : '/admin/barber')

function StaffSignIn() {
  const { t } = useAdminT()
  const s = t.staff
  const session = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErr, setFieldErr] = useState<{ email?: string; password?: string }>({})
  const [error, setError] = useState<{ text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [showForgot, setShowForgot] = useState(false)
  const [remember, setRemember] = useState(false)
  // shown once after Logout or an expired session (?signedout=1 / ?expired=1)
  const [notice] = useState(() => {
    const q = new URLSearchParams(window.location.search)
    const n = q.has('expired') ? s.expired : q.has('signedout') ? s.signedOut : null
    if (n) window.history.replaceState(null, '', window.location.pathname)
    return n
  })

  // already signed in as staff: straight to the right dashboard
  useEffect(() => {
    if (session) window.location.replace(dashboardFor(session.role))
  }, [session])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    const errs: typeof fieldErr = {}
    if (!email.trim()) errs.email = s.errRequired
    else if (!isEmail(email)) errs.email = s.errEmail
    if (!password) errs.password = s.errRequired
    setFieldErr(errs)
    setError(null)
    if (Object.keys(errs).length) return
    setBusy(true)
    // let the loading state paint before the (synchronous) demo check; Supabase answers over the network
    if (!isLive) await new Promise((r) => setTimeout(r, 250))
    const r = await auth.signInStaff(email, password, { remember })
    if (r.ok) {
      window.location.assign(dashboardFor(r.value.role))
      return
    }
    setBusy(false)
    const l = t.live
    setError({ text: r.error === 'inactive' ? s.errInactive : r.error === 'network' ? l.errNetwork : r.error === 'rate_limited' ? l.errRate : s.errInvalid })
  }

  return (
    <AuthLayout eyebrow={s.eyebrow} intro={t.login.intro} backHref="/" backLabel={t.login.backToSite}>
      <a href="/" className="label inline-flex items-center gap-1.5 self-start text-paper/50 hover:text-paper">
        <ArrowLeft className="size-3.5" /> {s.back}
      </a>
      <h1 className="display mt-4 text-[clamp(2rem,4.5vw,2.8rem)]">
        <b>{s.title}</b>
      </h1>
      <p className="mt-2 text-sm text-paper/60">{s.lead}</p>

      <form className="mt-6 space-y-4" onSubmit={submit} noValidate aria-busy={busy}>
        {notice && !error && (
          <p role="status" className="rounded-xl border border-paper/10 bg-white/70 p-3 text-sm text-paper/75" data-testid="login-notice">
            {notice}
          </p>
        )}
        {error && (
          <FormAlert>
            {error.text}
          </FormAlert>
        )}
        <TextField
          label={s.email}
          type="email"
          name="email"
          autoComplete="username"
          inputMode="email"
          value={email}
          disabled={busy}
          onChange={(e) => {
            setEmail(e.target.value)
            if (fieldErr.email) setFieldErr({ ...fieldErr, email: undefined })
          }}
          error={fieldErr.email}
        />
        <PasswordField
          label={s.password}
          name="password"
          autoComplete="current-password"
          value={password}
          disabled={busy}
          onChange={(e) => {
            setPassword(e.target.value)
            if (fieldErr.password) setFieldErr({ ...fieldErr, password: undefined })
          }}
          error={fieldErr.password}
          showLabel={s.show}
          hideLabel={s.hide}
        />
        <div className="flex items-start justify-between gap-4">
          <label className="flex cursor-pointer select-none items-start gap-2.5">
            <input
              type="checkbox"
              name="remember"
              checked={remember}
              disabled={busy}
              onChange={(e) => setRemember(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 cursor-pointer accent-[#0b0b0b]"
              aria-describedby="remember-hint"
            />
            <span>
              <span className="block text-sm font-medium text-paper">{s.remember}</span>
              <span id="remember-hint" className="mt-0.5 block text-xs leading-snug text-paper/55">
                {s.rememberHint}
              </span>
            </span>
          </label>
          <button type="button" onClick={() => setShowForgot((v) => !v)} aria-expanded={showForgot} className="shrink-0 text-sm text-paper/60 underline underline-offset-4 hover:text-paper">
            {s.forgot}
          </button>
        </div>
        {showForgot && <p className="rounded-xl border border-paper/10 bg-white/60 p-3 text-sm text-paper/70">{isLive ? t.live.forgotNote : s.forgotNote}</p>}
        <button type="submit" disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-paper text-sm font-medium text-ink transition-colors hover:bg-paper/90 disabled:opacity-70">
          {busy ? (
            <>
              <Loader2 className="size-4 animate-spin" /> {s.signingIn}
            </>
          ) : (
            <>
              {s.signIn} <ArrowRight className="size-4" />
            </>
          )}
        </button>
      </form>
      {!isLive && <DemoAuthNote>{t.login.demoNote}</DemoAuthNote>}
    </AuthLayout>
  )
}
