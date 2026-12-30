# Implementation status (30 Dec 2026)

**Supabase is NOT connected.** The live website runs the Phase 1 browser demo: all "data" lives in each visitor's own
browser (`localStorage`). Nothing a customer does reaches the shop yet. This package prepares the database; the
frontend switch is a separate, later step.

## 1. Feature audit of the current website

Legend — **Works**: works as intended today. **Demo**: the UI and its rules work, but data stays in that one browser
(not shared, not secure). **Needs backend**: requires Supabase (prepared here).

| Feature | Today | Why / evidence | Prepared in this package |
| --- | --- | --- | --- |
| Public website, sections, design | Works | static React site on Netlify | — |
| Website language system (sq, mk, tr, en, de) | Works | frontend dictionaries; choice kept long-term only with functional consent | — (stays frontend) |
| Cookie consent & privacy pages | Works | `src/lib/consent.ts`, `/privacy`, `/cookies`, `/terms`; no optional services exist | session item to add at switch (RLS_SECURITY.md) |
| Business location | Works | address + Apple Maps link (external link only) | — |
| Background music | Works | self-hosted MP3, starts on first tap | — |
| Barber profiles & photos | Works (static) / Demo (edits) | photos in `public/barbers/`; profile edits only in that browser | `barbers`, `update_my_barber_profile`, storage buckets |
| Services, prices, durations | Works (static) / Demo (edits) | price list in code; dashboard edits only local | `services`, `service_price_history` |
| Customer booking | Demo | saved in the visitor's browser; the shop never sees it | `create_booking`, slots, calendar, race-safe |
| Customer appointment lookup | Demo | only finds bookings made in the same browser; rate limit stored in the browser (bypassable) | `find_my_appointments`, `cancel_my_appointment`, server rate limits |
| Appointment scheduling (dashboards) | Demo | owner/staff see only that browser's data | `appointments`, status/booking/reschedule functions |
| Barber availability ON/OFF | Demo | rules stored locally | `barber_availability`, `set_barber_day` |
| Global booking availability | Demo | rules stored locally | `booking_restrictions`, `set_booking_day` |
| Cash payment workflow | Demo | local records | `payments`, `record_cash_payment`, `void_cash_payment` |
| Daily cash closing | Demo | local records | `daily_cash_closings`, `confirm_daily_closing` |
| Revenue reports | Demo | computed from local data | `revenue_report`, `payment_history`, `get_day_cash_summary` |
| Customer reviews | Demo | a review is visible only in the browser that wrote it (after local approval) | `submit_review`, public functions |
| Review moderation | Demo | local | `moderate_review`, moderation log |
| `/login` (Owner Yusuf, Staff Besir) | Demo — **not secure** | accounts and salted SHA-256 hashes in `localStorage`; anyone with the browser can change them | Supabase Auth + `staff_profiles` (AUTHENTICATION.md) |
| Route protection `/admin/owner/*`, `/admin/barber/*` | Works as UX | guard redirects correctly (tested on draft + live), but data is local | real protection = RLS + functions |
| Customer notifications | Not active | booking emails were removed (customers give no email); a Netlify function can resend for **older** bookings with an email, only if `RESEND_API_KEY` is set in Netlify | `notifications` table (no sender) |
| Audit log | Demo | local list | `audit_log`, triggers, insert-only |

## 2. What is ready (tested locally, 206 checks)
- 15 ordered migrations: all tables, constraints, indexes, RLS, functions, triggers, storage, privileges.
- Seeds: reference data and staff linking (no passwords).
- Security: default-deny privileges; owner/staff/visitor separation; append-only money and log tables.
- Booking overlap prevention (lock + exclusion constraint; race-tested).
- Server-side lookup, cancellation, reviews with rate limits that also count failed attempts.
- Documentation (14 files) and `.env.example`.

## 3. What still requires manual configuration (you, in the dashboard)
- Create the project (EU region), Auth settings (sign-up off, URLs), the two users and their passwords.
- Storage policies in the UI if the SQL editor refuses them.
- Netlify variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- Backups per your plan (BACKUP_AND_RECOVERY.md).
- Legal: update Privacy/Cookie policy texts at the switch (Supabase as processor, region, retention) — see docs/COOKIES_PRIVACY.md.

## 4. Not done yet / limitations (honest list)
- **Frontend switch not written.** The screens still call the demo store. Plan: add `src/lib/supabase.ts` (client with the
  Remember-me storage), an auth service implementing the existing `AuthService` interface with Supabase, and a store
  implementation that maps each action to the RPCs listed in BOOKING_SYSTEM.md / PAYMENTS_AND_CASH_CLOSING.md. The screens,
  `/login` and both dashboard routes stay unchanged. Cannot be tested without a project.
- **Rate-limit address header** must be verified on the real project (RLS_SECURITY.md, TESTING_CHECKLIST.md B4).
- **Owner direct edits** of working hours / settings are protected by RLS but validated only by table constraints (no
  "existing appointments outside new hours" warning in the database; the dashboard shows that today).
- **Notifications:** the table exists; no SMS/email sender is configured or written.
- **No CAPTCHA** on public functions (optional later).
- **Data import:** demo data in browsers is not migrated (it is sample data); real data starts empty.
- **Supabase specifics** (Auth tokens, PostgREST, storage service, Security Advisor) are only simulated locally — see
  TESTING_CHECKLIST.md parts A–C.
