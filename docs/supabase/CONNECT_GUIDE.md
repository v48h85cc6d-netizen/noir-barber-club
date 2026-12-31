# Connect guide — from "no project" to a tested draft deploy

**Status (31 Dec 2026): the website code is ready for Supabase, but NOT connected.** No Supabase project exists.
Until the two public values below are set at build time, the website runs exactly as today (browser demo).
Nothing in this guide has been run against a real project yet; every step ends with a check.

How the switch works: `src/lib/supabase.ts` turns Supabase mode on **only** when the build has a real-looking
`VITE_SUPABASE_URL` (`https://<ref>.supabase.co`) **and** `VITE_SUPABASE_ANON_KEY`. Placeholders (`your-…`) or missing
values → demo mode. No code change, no redesign: the same screens, `/login`, `/admin/owner/*` and `/admin/barber/*`.

---

## Step 1 — Create the project (you, in the Supabase dashboard)
1. New project, name `yusuf-barber`, **region EU (Frankfurt, `eu-central-1`)**, a strong database password →
   keep it in your password manager (the website never needs it).
2. Authentication → Sign In / Providers → Email: on; **Allow new users to sign up: OFF**; all other providers off.
3. Authentication → URL Configuration: Site URL `https://noirberber.netlify.app`; Redirect URLs
   `https://noirberber.netlify.app/**`, `https://*--noirberber.netlify.app/**`, `http://localhost:5173/**`.
   (The website signs in with email + password only; these URLs matter for emails sent from the dashboard.)

✔ Check: Project Settings → API shows a Project URL `https://<ref>.supabase.co`.

## Step 2 — Install the database (together)
Follow [MIGRATION_GUIDE.md](MIGRATION_GUIDE.md): migrations **001 → 016** in order (016 is a fix found by the
local end-to-end test), then `seed/001_reference_data.sql`.

✔ Check: MIGRATION_GUIDE.md §3 quick checks; Security Advisor without errors.

## Step 3 — The two staff accounts (you)
1. Authentication → Users → Add user → Create new user: `yusuf@icloud.com` + a password **you choose** (Auto Confirm).
   Same for `besir@icloud.com`. Passwords are typed only into the dashboard — never into a file, chat or commit.
2. SQL editor: run `seed/002_link_staff_accounts.sql` → it prints Yusuf `owner`/`yusuf`, Besir `staff`/`besir`.

✔ Check: the printed table shows both rows with `active = true`.

## Step 4 — The two public values
Project Settings → API (or API Keys): copy the **Project URL** and the **anon / publishable** key.
**Never** copy the `service_role` / secret key anywhere — nothing in this project uses it.

## Step 5 — Local test (your computer)
```bash
cp .env.example .env.local
# edit .env.local: put the real values into VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY only
npm install
npm run dev                       # http://localhost:5173 — now in Supabase mode
```
✔ Checks: the booking calendar loads; `/login` with yusuf@icloud.com opens `/admin/owner/overview`; the yellow
"demo" banners are gone. If the page shows "Could not load" → see Troubleshooting.

## Step 6 — Netlify draft deploy (no production)
Option A (recommended for the first test — values stay on your computer):
```bash
npm run build                     # uses .env.local
npx netlify deploy --dir=dist     # DRAFT: prints https://<id>--noirberber.netlify.app
```
Option B (Netlify builds): Site configuration → Environment variables → add `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY`, scope **Builds**, and at first set values **only for "Deploy Previews" / "Branch deploys"**,
not Production. Then trigger a draft deploy. Build-time values are baked into the bundle: after changing a variable,
build again.

✔ Then run **INTEGRATION_TESTING.md part B and C** on the draft URL (desktop and phone, both accounts).

## Step 7 — Production (only after part C passed, and only when you decide)
- Netlify variables for the **Production** context (same two values), then `npx netlify deploy --dir=dist --prod`
  (or "Publish deploy" on the tested draft in the Netlify UI).
- Tell Yusuf and Besir: the old demo logins (owner@gmail.com / barber@gmail.com) no longer work; demo bookings that
  were only in a browser are **not** transferred.
- Update the privacy policy texts (Supabase as processor, EU region, retention) — docs/COOKIES_PRIVACY.md.

## Step 8 — Later: a custom domain
1. Netlify → Domain management → add the domain, DNS as Netlify instructs, HTTPS certificate.
2. Supabase → Authentication → URL Configuration: Site URL = `https://<domain>`, add `https://<domain>/**`
   (keep the netlify.app entries while both are in use).
3. No code change and no new build values are needed (the website talks to the Supabase URL, not to its own domain).

## Rolling back
Remove the two variables (or build without `.env.local`) and deploy again → demo mode. The database keeps its data.

## Troubleshooting
| Symptom | Likely cause |
| --- | --- |
| Still shows the demo banner | values missing/placeholder at **build** time; rebuild after setting them |
| "Could not load" in the dashboard | wrong URL/key, or migrations not installed; browser console shows the request |
| Login: "Email or password is incorrect" | user missing, wrong password, or not confirmed |
| Login: account inactive | seed 002 not run, or `staff_profiles.active = false` |
| Booking: "too many attempts" for everyone | the rate-limit address header — INTEGRATION_TESTING.md B4 |
