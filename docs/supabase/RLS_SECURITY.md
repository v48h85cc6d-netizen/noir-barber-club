# Row-level security and permissions

Security is enforced **in the database** (row-level security, column grants, and checks inside the functions) —
hiding buttons in the dashboard is never the protection. Files: `008_rls_policies.sql`, `015_grants.sql`, plus the
checks inside `009`–`013`. Tests: `supabase/tests/10…60` (206 checks).

## Permission matrix

| Data / action | Visitor (no login) | Besir (staff) | Yusuf (owner) |
| --- | --- | --- | --- |
| Barbers: public columns | read (active) | read | read, edit |
| Barber phone column | — | read | read, edit |
| Own profile text (bio, specialty, Instagram, phone) | — | edit own (`update_my_barber_profile`) | edit any |
| Services, prices, durations | read active | read | read, create, edit (price history kept) |
| Booking settings | via `get_booking_settings` | read | edit |
| Free slots / bookable days | functions | functions | functions |
| Create online booking | `create_booking` | `create_booking` | `create_booking` |
| Phone / walk-in booking, reschedule | — | **no** | `staff_create_appointment`, `reschedule_appointment` |
| Appointments | — (own via lookup only) | read **own barber** | read all |
| Customers | — | read customers **of his appointments** | read all, edit, anonymise |
| Appointment status | cancel own (`cancel_my_appointment`) | own appointments, workflow rules | all appointments, workflow + re-open |
| Record cash | — | own appointments, not on a closed day | all |
| Void (undo) cash | — | **no** | yes, with reason |
| Payments / payment history | — | **own** | all |
| Revenue report | — | **own rows only, no total** | all barbers + total |
| Daily cash summary / closing | — | **no** | yes (corrections = new revision) |
| Working hours, breaks, time off | — | read own | read all, edit |
| Global booking restrictions | — (only "closed" via calendar) | **no access** | full |
| Barber ON/OFF | — | read **own** | full (both barbers) |
| Reviews: submit | `submit_review` | — | — |
| Reviews: read | approved only (`get_public_reviews`) | own **approved** (`get_my_reviews`) | all incl. pending |
| Reviews: moderate | — | **no** | `moderate_review` (logged) |
| Staff profiles | — | read own | read all, edit others (not own role) |
| Audit log, moderation log, notifications | — | — | read only (nobody can edit) |
| Storage uploads | — | — | yes |

## How it is built

- **Default deny.** `015_grants.sql` revokes all table privileges and every function from `anon` / `authenticated`,
  then grants back only what is listed above. RLS is on for every table in `public` and `private` (tested).
- **Visitors** get `select` on chosen columns of `barbers` and `services` only, and `execute` on 9 functions.
- **No direct writes** on appointments, appointment_services, payments, closings, reviews or logs for anyone signed in:
  those change only through functions that validate and audit (tested).
- **Functions** are `SECURITY DEFINER` with `search_path = ''` (tested), check the caller's role first, lock rows they change
  (`for update`) and raise clear error tokens.
- **Role helpers** `private.is_owner()`, `private.is_staff()`, `private.my_barber_id()` read `staff_profiles` with `auth.uid()`.
- **Append-only** tables: `payments` (void only), `daily_cash_closings`, `audit_log`, `review_moderation_log` — enforced by
  triggers even for the database admin (tested).

## Error tokens (exception message → frontend message)

`forbidden` (42501, detail e.g. `not_yours`, `day_closed`, `own_role`), `invalid`, `no_services`, `too_soon`,
`beyond_window`, `closed`, `barber_off`, `outside_hours`, `slot_taken`, `rate_limited`, `not_found`,
`already_cancelled`, `paid`, `already_paid`, `not_completed`, `not_started`, `not_started_pay`, `cancel_after_start`,
`not_in_workflow`, `amount`, `reason_required`, `not_paid`, `future_day`, `already_closed`, `note_required`,
`rule_conflict`, `last_owner`. `cancel_my_appointment` and `submit_review` **return** their refusals as text (see below).

## Rate limits and anti-abuse (public functions)

| Operation | Limit |
| --- | --- |
| `find_my_appointments` | 8 / 10 min per network address **and** 8 / 10 min per phone number |
| `cancel_my_appointment` | 10 / 10 min per address and per phone |
| `create_booking` | 6 / hour per address, 4 / hour per phone |
| `submit_review` | 3 attempts / hour per address; 1 review per barber per day per address or name; no links, emails or phone numbers |

- Keys are stored only as salted SHA-256 hashes (`private.hash_key`; salt generated at install). Events older than a day are pruned.
- **Why some functions return refusals instead of raising errors:** a raised error rolls back the whole transaction,
  including the rate-limit record — failed guesses would be free. `cancel_my_appointment` therefore returns
  `'not_found'`, `'too_late'` … and `submit_review` returns `'links'` / `'duplicate'`, so every attempt counts (tested).
  A failed `create_booking` stores nothing, so it may raise.
- Lookup answers "nothing found" in the same way whether the phone, the name or both are wrong (no enumeration hint).

### Known limitation — must be verified after connecting
`private.client_address()` reads the caller's address from the API request headers
(`cf-connecting-ip`, then `x-real-ip`, then the first `x-forwarded-for` entry). Which header Supabase passes, and whether
a client can forge it, **can only be checked on the real project** (TESTING_CHECKLIST.md → B4). If the address turns out
to be forgeable or missing, the per-phone limits still apply, and `client_address()` must be adjusted to the trusted header.
Optional extra protection later: a CAPTCHA (e.g. Cloudflare Turnstile) verified by a function — not included.

## Privacy

- Visitors cannot read any table with personal data; lookup requires first name + last name + phone together.
- The audit log stores no customer names or phone numbers (customer edits record only which columns changed).
- `anonymize_customer()` (owner) removes name and phone but keeps the appointment and cash history for the books.
- Optional cookies: none involved. The Supabase staff session (`sb-…-auth-token` in browser storage) is strictly
  necessary; visitors' booking/lookup/review calls set nothing in the browser. When switching, add the session item to the
  Cookie Policy table (`src/legal/docs/types.ts → STORAGE_ITEMS`) and replace the demo items, and update the Privacy Policy
  section "Current technical status" (it currently says data stays in the browser).
