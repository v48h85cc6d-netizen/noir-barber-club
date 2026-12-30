# Phase 2 — Supabase backend (plan, not started)

> **Superseded (30 Dec 2026):** the complete, locally tested preparation package is now in
> [`docs/supabase/`](supabase/README.md) with migrations in `supabase/migrations/` and seeds in `supabase/seed/`.
> The draft `supabase/archive/phase2-schema-draft.sql` and the old NOIR files were moved to `supabase/archive/` (not installed).
> The new design needs **no service-role key and no `LOOKUP_IP_SECRET`**: all privileged work runs in database functions.
> The section "Staff login: keep `/login` and both dashboards (required)" below still applies.

Phase 1 is complete as a frontend demo. **Nothing in Phase 1 touches Supabase:** no migrations were run, no project was changed, no keys are included. This document is the plan we review together before starting Phase 2.

## Existing `supabase/` folder

`supabase/` holds the **old schema from the earlier NOIR project** (gift cards, memberships, customer accounts). It does not match Phase 1 and is **not used**. It was left untouched on purpose (“do not change existing Supabase infrastructure”). In Phase 2 we decide together whether to replace it with the draft below.

## Where the frontend plugs in

Everything the screens need goes through two modules. Phase 2 swaps their insides for Supabase calls, and the screens stay as they are:

| Module | Today (demo) | Phase 2 |
| --- | --- | --- |
| `src/demo/bookings.ts` | availability, create booking, **My appointments** (`findMyAppointments`, `cancelByCustomer` with first name + last name + phone) in `localStorage` | `available_slots`, `create_booking` RPCs; `find_my_appointments` / `cancel_my_appointment` only through a Netlify function (see below) |
| `src/demo/auth.ts` | demo staff login with password digest | Supabase Auth (email + password, or magic link) |
| Remember me (`SESSION_POLICY`) | 30 days in `localStorage` / 12 h in `sessionStorage` | `createClient(url, anon, { auth: { persistSession: true, autoRefreshToken: true, storage: remember ? localStorage : sessionStorage } })`; logout `supabase.auth.signOut()` |
| `netlify/functions/booking-confirmation.mts` | kept, but **no longer called by the booking flow** (bookings ask for no email). Only the owner's resend button uses it, and only for older bookings that have an email | optional; can be removed |
| `src/admin/data/store.tsx` | dashboard actions, permission checks, `scopeForBarber` | Table queries + RPCs. The same rules are enforced by RLS |
| `src/demo/db.ts` | `localStorage` + `navigator.locks` | removed (realtime subscription for live updates) |

## Data model (draft: `supabase/archive/phase2-schema-draft.sql`)

- `staff`: `user_id` (auth.users), `barber_id`, `role` `owner|barber`, `active`.
- `barbers`, `barber_hours` (weekday, start, end), `barber_breaks`, `barber_blocks`.
- `services`: `price`, `duration` (nullable → not bookable), `active`.
- `customers`: first name, last name, phone; `phone_norm` + normalised names, unique together (one person = same name + same phone). No email required, no auth account.
- `appointments`: `ref` unique, `customer_id`, `barber_id`, `start`, `end` (generated), `price`, `duration`, `status`, `source`, `manage_hash`, `cancelled_by/at/role`.
  - **Double booking is impossible at database level:** an exclusion constraint `EXCLUDE USING gist (barber_id WITH =, tstzrange(start, "end") WITH &&) WHERE (status <> 'cancelled')`.
- `appointment_items`: the service, price and duration at the time of booking.
- `payments`: one per appointment; amount, `recorded_by`, `recorded_at`. Revenue is a view: completed appointments with a payment.
- `audit_log`: written by triggers.

## Security (RLS), the rules the demo already follows

| Who | Can |
| --- | --- |
| Anonymous customer | **No direct table access.** Only `SECURITY DEFINER` functions: `available_slots` (returns free times only, never names), `create_booking` (re-checks everything, inserts atomically), `find_my_appointments(first, last, phone)` and `cancel_my_appointment(id, first, last, phone)` — executable by the service role only, called from a Netlify function with rate limiting |
| Besir (barber) | `select` / `update` only rows where `barber_id = my_barber_id()`: his appointments, his customers' rows (via his appointments), his payments, his hours (read). **No access** to Yusuf's appointments or payments, totals, or the audit log |
| Yusuf (owner) | everything |

- Revenue views use `security_invoker = true`, so Besir's query of a revenue view only ever sums his own rows.
- The role always comes from `staff` (looked up by `auth.uid()`), never from the request or the JWT payload.
- The demo already does this in the frontend. `scopeForBarber` removes Yusuf's data before Besir's screen renders it, and the permission tests (`npm run test:permissions`) document the expected behaviour. Phase 2 moves the same rules into the database, where they cannot be bypassed.

## Staff login: keep `/login` and both dashboards (required)

The Supabase integration must **not** create a new login system or new login URLs. Only the inside of `src/demo/auth.ts` changes; every route, screen and redirect stays as it is today.

| Must stay | Today (demo, tested) | With Supabase |
| --- | --- | --- |
| One shared login page | `/login` (`LOGIN_PATH` in `src/demo/auth.ts`); `/staff-login` → 301 `/login` | the same page and form; `auth.signIn()` calls `supabase.auth.signInWithPassword({ email, password })` |
| Yusuf = Owner, Besir = Staff | role from the demo account | role read from the `staff` table by `auth.uid()` after sign-in (never from the form, the URL, `user_metadata` or local storage) |
| Redirect after sign-in | owner → `/admin/owner/overview`, barber → `/admin/barber/today` | unchanged (`StaffRoutes` in `src/admin/AdminApp.tsx`) |
| Protected routes | `Guard` sends signed-out visitors to `/login`, and a barber on `/admin/owner/*` to his own app; nothing private renders first | unchanged; additionally every query is limited by RLS, so a bypassed screen still returns no data |
| Sessions | "Remember me": 30 days (`localStorage`), otherwise until the browser closes (`sessionStorage`); Logout always clears it | `persistSession: true`, `autoRefreshToken: true`, `storage` chosen by "Remember me"; Logout = `supabase.auth.signOut()`; an expired session goes to `/login?expired=1` |
| Netlify SPA routing | `public/_redirects`: `/login`, `/admin`, `/admin/*` → `/index.html` 200; `public/_headers`: `noindex` + `no-store` | unchanged |

**Accounts:** create the two users in Supabase Auth (Yusuf, Besir) with the same emails as today, add their rows to `staff` (`role = owner` / `barber`, `barber_id = yusuf` / `besir`), and set the passwords in the Supabase dashboard — never in the repository.

**Allowed URLs in Supabase Auth** (Authentication → URL configuration), so sign-in works on the temporary Netlify URLs now and on the custom domain later:
- Site URL: `https://noirberber.netlify.app` (change to the custom domain once it is connected)
- Redirect URLs: `https://noirberber.netlify.app/**`, `https://*--noirberber.netlify.app/**` (draft and preview deploys), `http://localhost:5173/**`, later `https://<custom-domain>/**`

Password sign-in does not need a redirect, but password reset and invite links do. Nothing in the code holds a domain name: all paths are relative.

**Netlify environment variables:** `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (public by design, protected by RLS); `SUPABASE_SERVICE_ROLE_KEY` and `LOOKUP_IP_SECRET` only for functions (never with `VITE_`).

**Acceptance test after the switch:** run `login-e2e` checks on a draft deploy for both accounts. They cover: signed-out direct URLs → `/login`; wrong password refused; Yusuf → owner dashboard, also after reload and in a new tab; Yusuf on `/admin/barber/*` → owner dashboard; Besir → barber dashboard; Besir on `/admin/owner/*` → his own dashboard, also after editing the stored role; Logout → `/login`, and the dashboard URLs are closed again. In addition: Besir's queries return only his own rows (RLS), and both dashboards show the Supabase data.

## Steps (to agree on first)

1. Create or choose the Supabase project (with the user). Keys go into Netlify environment variables, never into the repo.
2. Review `supabase/archive/phase2-schema-draft.sql`, then turn it into a migration. Run it on a **staging** project first, and add pgTAP RLS tests.
3. Replace `src/demo/*` with a Supabase client. Keep the same function signatures.
4. Staff accounts: Yusuf invites Besir (an Edge Function with the service-role key, server-side only).
5. Optional: an SMS confirmation (no email is collected).
6. Migrate the demo data? No. Start empty, with the real services and hours.

## Added since: cash workflow, daily closing, reviews, availability

All of these work in the browser demo today. The database side is **drafted in `supabase/archive/phase2-schema-draft.sql` and has not been run or tested** — no Supabase project is connected to this repository.

| Feature | Draft tables / functions | Rules enforced in the database |
| --- | --- | --- |
| Cash without Start / Finish | `record_cash_payment()`, `set_appointment_status()` | one payment per appointment (primary key); only from the start time; never on cancelled / no-show; barbers only their own; after a closing only the owner. Barbers have no direct UPDATE on appointments |
| Daily closing | `daily_closings`, `confirm_daily_closing()` | owner only; figures computed in the database from `payments`; `unique (business_date, revision)`; corrections are new rows with a reason; no update / delete policy |
| Customer reviews (no booking code) | `reviews`, `public_reviews` / `public_review_stats` views, `submit_review()` behind a server function | anyone may submit, but only via the server function (CAPTCHA, honeypot, fill time, IP-hash rate limit 3/hour, one per barber per 24 h); field validation and no links / e-mails / phone numbers in the database; new reviews `pending`; public sees approved only, without private columns; averages from approved only; Besir reads his own approved reviews, cannot moderate |
| Availability | `availability_rules`, `is_off()`, trigger `availability_no_overlap` | owner-only writes; Besir reads only his own rules; one one-time rule per scope and date; no overlapping active weekly rules; `create_booking()` re-checks `is_off(null, day)` and `is_off(barber, day)` inside the transaction |

Business time zone: **Europe/Skopje** for every date (closings, availability, revenue per day).

Before going live, these need to be done and tested on a staging project: run the migration, write `available_slots` / `create_booking` / `submit_review`, add pgTAP tests for every policy (Besir cannot insert / update / delete availability rules or closings, cannot read Yusuf's rows; anon cannot read tables), then switch `src/demo/*` and `src/admin/data/store.tsx` to the Supabase client.

## My appointments: lookup by name + phone (no email, no reference)

The public booking form asks only for **first name, last name and phone**. Customers find their bookings under **My appointments** with the same three details; no booking reference, manage code, email or account is needed. `ref` stays in the database as an internal id only.

| | Demo (today) | Phase 2 |
| --- | --- | --- |
| Where the lookup runs | `findMyAppointments()` in the browser, on this browser's demo data | `POST /.netlify/functions/my-appointments` → `find_my_appointments()` with the **service role** on the server. The anon key cannot run it, and there is no table access from the browser |
| Matching | all three must match: names without case/accents/extra spaces; phone normalised (`+389 70 …` = `0038970…` = `070 …`, brackets, dashes, `(0)`) | same rules in SQL (`norm_name`, `norm_phone`, `phone_matches`) |
| Unknown vs. wrong details | one identical "nothing found" answer | the same: an empty list, so a phone number cannot be confirmed as known |
| Abuse protection | 8 searches per 10 minutes per browser | 8 per 10 minutes per IP (hashed with a server secret in `lookup_attempts`); failed cancel attempts count too. Optionally add a Netlify rate-limit rule or a CAPTCHA after repeated misses |
| What is returned | date, time, barber, services, duration, price, status, cancel right, the customer's own name | the same columns only — never phone, email, ids of other people, notes or the manage hash |
| Cancelling | `cancelByCustomer(id, { person })` re-checks name + phone inside the write and the shop's cancellation rule (`settings.cancellationHours`) | `cancel_my_appointment()` re-checks the three details and the rule inside the transaction (`for update`) |

The Netlify function validates all three fields, computes the IP hash, calls the RPC, and returns the list or `{ error: 'rate_limited' | 'invalid' }`. It needs `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `LOOKUP_IP_SECRET` as Netlify environment variables (never in the repo or the browser).
