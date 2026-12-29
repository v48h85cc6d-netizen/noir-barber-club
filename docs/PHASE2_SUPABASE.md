# Phase 2 — Supabase backend (plan, not started)

Phase 1 is complete as a frontend demo. **Nothing in Phase 1 touches Supabase:** no migrations were run, no project was changed, no keys are included. This document is the plan we review together before starting Phase 2.

## Existing `supabase/` folder

`supabase/` holds the **old schema from the earlier NOIR project** (gift cards, memberships, customer accounts). It does not match Phase 1 and is **not used**. It was left untouched on purpose (“do not change existing Supabase infrastructure”). In Phase 2 we decide together whether to replace it with the draft below.

## Where the frontend plugs in

Everything the screens need goes through two modules. Phase 2 swaps their insides for Supabase calls, and the screens stay as they are:

| Module | Today (demo) | Phase 2 |
| --- | --- | --- |
| `src/demo/bookings.ts` | availability, create / find / cancel booking in `localStorage` | RPC calls: `available_slots`, `create_booking`, `find_booking`, `cancel_booking` |
| `src/demo/auth.ts` | demo staff login with password digest | Supabase Auth (email + password, or magic link) |
| Remember me (`SESSION_POLICY`) | 30 days in `localStorage` / 12 h in `sessionStorage` | `createClient(url, anon, { auth: { persistSession: true, autoRefreshToken: true, storage: remember ? localStorage : sessionStorage } })`; logout `supabase.auth.signOut()` |
| `netlify/functions/booking-confirmation.mts` | sends what the browser posts (validated) | read the appointment by id with the service role on the server, then send; store `mail` status in an `appointment_emails` table |
| `src/admin/data/store.tsx` | dashboard actions, permission checks, `scopeForBarber` | Table queries + RPCs. The same rules are enforced by RLS |
| `src/demo/db.ts` | `localStorage` + `navigator.locks` | removed (realtime subscription for live updates) |

## Data model (draft: `docs/phase2-schema.sql`)

- `staff`: `user_id` (auth.users), `barber_id`, `role` `owner|barber`, `active`.
- `barbers`, `barber_hours` (weekday, start, end), `barber_breaks`, `barber_blocks`.
- `services`: `price`, `duration` (nullable → not bookable), `active`.
- `customers`: first name, last name, phone (normalised, unique). There is no auth account.
- `appointments`: `ref` unique, `customer_id`, `barber_id`, `start`, `end` (generated), `price`, `duration`, `status`, `source`, `manage_hash`, `cancelled_by/at/role`.
  - **Double booking is impossible at database level:** an exclusion constraint `EXCLUDE USING gist (barber_id WITH =, tstzrange(start, "end") WITH &&) WHERE (status <> 'cancelled')`.
- `appointment_items`: the service, price and duration at the time of booking.
- `payments`: one per appointment; amount, `recorded_by`, `recorded_at`. Revenue is a view: completed appointments with a payment.
- `audit_log`: written by triggers.

## Security (RLS), the rules the demo already follows

| Who | Can |
| --- | --- |
| Anonymous customer | **No direct table access.** Only `SECURITY DEFINER` functions: `available_slots` (returns free times only, never names), `create_booking` (re-checks everything, inserts atomically), `find_booking(ref, phone or code)` and `cancel_booking(ref, phone or code)` (rate-limited) |
| Besir (barber) | `select` / `update` only rows where `barber_id = my_barber_id()`: his appointments, his customers' rows (via his appointments), his payments, his hours (read). **No access** to Yusuf's appointments or payments, totals, or the audit log |
| Yusuf (owner) | everything |

- Revenue views use `security_invoker = true`, so Besir's query of a revenue view only ever sums his own rows.
- The role always comes from `staff` (looked up by `auth.uid()`), never from the request or the JWT payload.
- The demo already does this in the frontend. `scopeForBarber` removes Yusuf's data before Besir's screen renders it, and the permission tests (`npm run test:permissions`) document the expected behaviour. Phase 2 moves the same rules into the database, where they cannot be bypassed.

## Steps (to agree on first)

1. Create or choose the Supabase project (with the user). Keys go into Netlify environment variables, never into the repo.
2. Review `docs/phase2-schema.sql`, then turn it into a migration. Run it on a **staging** project first, and add pgTAP RLS tests.
3. Replace `src/demo/*` with a Supabase client. Keep the same function signatures.
4. Staff accounts: Yusuf invites Besir (an Edge Function with the service-role key, server-side only).
5. Optional: an SMS or e-mail confirmation with the reference.
6. Migrate the demo data? No. Start empty, with the real services and hours.

## Added since: cash workflow, daily closing, reviews, availability

All of these work in the browser demo today. The database side is **drafted in `docs/phase2-schema.sql` and has not been run or tested** — no Supabase project is connected to this repository.

| Feature | Draft tables / functions | Rules enforced in the database |
| --- | --- | --- |
| Cash without Start / Finish | `record_cash_payment()`, `set_appointment_status()` | one payment per appointment (primary key); only from the start time; never on cancelled / no-show; barbers only their own; after a closing only the owner. Barbers have no direct UPDATE on appointments |
| Daily closing | `daily_closings`, `confirm_daily_closing()` | owner only; figures computed in the database from `payments`; `unique (business_date, revision)`; corrections are new rows with a reason; no update / delete policy |
| Customer reviews (no booking code) | `reviews`, `public_reviews` / `public_review_stats` views, `submit_review()` behind a server function | anyone may submit, but only via the server function (CAPTCHA, honeypot, fill time, IP-hash rate limit 3/hour, one per barber per 24 h); field validation and no links / e-mails / phone numbers in the database; new reviews `pending`; public sees approved only, without private columns; averages from approved only; Besir reads his own approved reviews, cannot moderate |
| Availability | `availability_rules`, `is_off()`, trigger `availability_no_overlap` | owner-only writes; Besir reads only his own rules; one one-time rule per scope and date; no overlapping active weekly rules; `create_booking()` re-checks `is_off(null, day)` and `is_off(barber, day)` inside the transaction |

Business time zone: **Europe/Skopje** for every date (closings, availability, revenue per day).

Before going live, these need to be done and tested on a staging project: run the migration, write `available_slots` / `create_booking` / `submit_review`, add pgTAP tests for every policy (Besir cannot insert / update / delete availability rules or closings, cannot read Yusuf's rows; anon cannot read tables), then switch `src/demo/*` and `src/admin/data/store.tsx` to the Supabase client.
