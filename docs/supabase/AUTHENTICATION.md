# Authentication — Yusuf and Besir on the existing `/login`

## Accounts

| Person | Email (Supabase Auth) | Username | Role (`staff_profiles.role`) | Barber profile | Dashboard after sign-in |
| --- | --- | --- | --- | --- | --- |
| Yusuf | yusuf@icloud.com | Yusuf | `owner` | `yusuf` | `/admin/owner/overview` |
| Besir | besir@icloud.com | Besir | `staff` | `besir` | `/admin/barber/today` |

**No password appears in any file of this project.** Passwords are set by you in the Supabase dashboard
(or each person sets their own through a password-reset/invite email).

> The demo login (owner@gmail.com / barber@gmail.com, stored in the browser) is used only while the website is
> built without Supabase values. In Supabase mode only the two Supabase accounts above work. The implementation is
> `src/supabase/auth.ts` (FRONTEND_INTEGRATION.md); tested locally with a mock Auth server, not yet on Supabase.
> There is no password-reset page on the website: Yusuf sets new passwords in the Supabase dashboard.

## Dashboard settings (you configure these — names can differ slightly in the dashboard)

1. **Authentication → Sign In / Providers → Email:** enabled; **"Allow new users to sign up": OFF** (no public staff registration).
   Other providers (Google, Apple …): off.
2. **Confirm email:** on is fine; when you create the users yourself tick **Auto Confirm User**.
3. **Authentication → URL Configuration**
   - Site URL: `https://noirberber.netlify.app` (later the custom domain).
   - Redirect URLs: `https://noirberber.netlify.app/**`, `https://*--noirberber.netlify.app/**` (Netlify draft/preview
     deploys), `http://localhost:5173/**`; add `https://<custom-domain>/**` when the domain is connected.
4. **Sessions:** keep the defaults (short-lived access token, rotating refresh tokens). Optional (paid plans): time-box / inactivity timeout.
5. Optional: leaked-password protection and MFA, if your plan offers them.

## Creating the two users and their roles

1. Authentication → Users → **Add user → Create new user**: `yusuf@icloud.com`, password (yours), Auto Confirm. Same for `besir@icloud.com`.
2. After the migrations and seed 001, run `supabase/seed/002_link_staff_accounts.sql` in the SQL editor. It calls
   `private.link_staff_account(email, username, role, barber)`, which only the database owner can run.
3. Check the result the file prints: Yusuf `owner`/`yusuf`, Besir `staff`/`besir`.

A user who somehow gets an Auth account without a `staff_profiles` row has **no access at all** (tested).

## How the role is decided (never from the browser)

- Supabase Auth signs a JWT; `auth.uid()` reads the user id from it inside PostgreSQL.
- Every policy and function looks up `public.staff_profiles` for that id (`private.is_owner()`, `private.my_barber_id()` …).
- An inactive profile (`active = false`) loses access on the next request.
- Role changes: only the owner can update `staff_profiles`; nobody can change their own role or deactivate themselves;
  the last active owner cannot be demoted (trigger, tested).
- Values the website keeps in storage (e.g. a cached role for drawing the menu) are only for display; the
  database re-checks every read and write.

## The `/login` flow in Supabase mode (same page, same routes) — implemented in `src/supabase/auth.ts`

```ts
// 1. sign in (existing form: email + password + "Remember me")
const { error } = await supabase.auth.signInWithPassword({ email, password })
// 2. ask the database who this is
const { data } = await supabase.rpc('my_staff_profile')        // 0 rows → not staff
// 3. redirect exactly as today
navigate(data?.[0]?.role === 'owner' ? '/admin/owner/overview' : '/admin/barber/today')
// no row → sign out again and show the existing "wrong email or password" style message
```

- Route guard (`AdminApp` `Guard`) keeps working: no session → `/login`; owner URLs for a staff user → his own dashboard.
  The guard is UX; the data is protected by the database even if a URL is opened directly.
- `/staff-login` keeps its 301 → `/login` (`public/_redirects`); `/admin` and `/login` keep `noindex` + `no-store` (`public/_headers`).

## Remember me

supabase-js stores the session where its `auth.storage` option says. Keep today's behaviour:

| Remember me | Storage | Ends |
| --- | --- | --- |
| ticked | `localStorage` | stays signed in across browser restarts (refresh token renews) |
| not ticked | `sessionStorage` | when the browser/tab session ends |

```ts
const remember = () => localStorage.getItem('yb.remember') === '1'    // set by the login form
const storage = {
  getItem: (k: string) => localStorage.getItem(k) ?? sessionStorage.getItem(k),
  setItem: (k: string, v: string) => { (remember() ? localStorage : sessionStorage).setItem(k, v); (remember() ? sessionStorage : localStorage).removeItem(k) },
  removeItem: (k: string) => { localStorage.removeItem(k); sessionStorage.removeItem(k) },
}
export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
  auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})
```

## Logout

`supabase.auth.signOut()` (revokes the refresh token) → clear the cached display data → `/login`. Other tabs follow
through `onAuthStateChange`. Already tested in the demo; must be re-tested after the switch (TESTING_CHECKLIST.md).

## Cookies / consent

The Supabase session is **strictly necessary** (staff login) and uses browser storage (`sb-<project-ref>-auth-token`),
not an optional cookie, so rejecting optional cookies never breaks login. Visitors never get a Supabase session.
Add the item to the Cookie Policy table when switching (see RLS_SECURITY.md → Privacy).
