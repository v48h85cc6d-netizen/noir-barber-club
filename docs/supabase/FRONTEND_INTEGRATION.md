# Frontend integration — how the website uses Supabase

**Status (31 Dec 2026): written and tested against a LOCAL stand-in (real migrations + real PostgREST + mocked
Auth). Not connected to a real Supabase project.** Demo mode is unchanged and remains the default.

## Two modes, one website
| | Demo mode (today) | Supabase mode |
| --- | --- | --- |
| Turned on by | no / placeholder `VITE_SUPABASE_*` values | a real `https://<ref>.supabase.co` URL **and** anon key at build time |
| Data | `localStorage` (`yb.demo.db`) in each browser | the Supabase database, shared by all devices |
| Staff login | owner@gmail.com / barber@gmail.com (demo) | yusuf@icloud.com / besir@icloud.com (Supabase Auth) |
| Screens, routes, design | — | **identical** (verified: 17 demo screens pixel-identical before/after this change) |

The decision is made once, in `src/lib/supabase.ts` (`isLive`). The demo code is kept, as asked, until the real
project has been tested; nothing is half on `localStorage` and half on Supabase: in Supabase mode **every**
dashboard and public data operation goes to the database.

## Files
| File | Role |
| --- | --- |
| `src/lib/supabase.ts` | mode switch, lazy client (`@supabase/supabase-js`, own bundle chunk), Remember-me session storage, `DbError`/`toDbError`, shop-time ⇄ UTC helpers (Europe/Skopje, DST-safe) |
| `src/supabase/auth.ts` | `supabaseAuth` — implements the existing `AuthService` interface (sign in, restore, refresh, sign out, role) |
| `src/supabase/snapshot.ts` | loads everything a signed-in user may see (paged past the 1000-row API limit) and maps it to the dashboard's data types |
| `src/supabase/store.tsx` | `SupabaseStoreProvider` — same `Ctx` interface as the demo store; every action → database function / table write |
| `src/supabase/public.ts` | public website: catalogue, bookable days, free slots, booking, "My appointments", cancel, reviews, next free chair (small caches) |
| `src/demo/auth.ts` | `auth` = `supabaseAuth` in Supabase mode, else the demo; `useAuthReady()` |
| `src/admin/AdminApp.tsx` | waits for the session check, then picks `SupabaseStoreProvider` or `DemoStoreProvider` — same `Guard`, same routes |
| `src/demo/bookings.ts`, `src/demo/reviews.ts`, `src/booking/*`, `src/reviews/ReviewDialog.tsx` | the existing entry points route to `public.ts` in Supabase mode |

No new screens; existing ones only gained loading spinners (calendar days, time slots, search button) and Supabase
mode hides the demo-only elements (demo banners, demo login hint, demo reset card, the old e-mail field/resend panel).

## Authentication (`src/supabase/auth.ts`)
- `signInWithPassword` (email lower-cased) → `rpc('my_staff_profile')` → role `owner` → `/admin/owner/overview`,
  `staff` → `/admin/barber/today` (existing redirects). No profile or inactive → signed out again, "deactivated".
- **Remember me**: on → session in `localStorage` (survives closing the browser); off → `sessionStorage` (ends with
  the tab/browser). The flag `yb.remember` picks the storage; key `yb.auth`. **No password or hash is ever stored.**
- Start-up: stored session → `getUser()` (validated by the server) → profile. Until that finishes, admin routes show
  an empty page (no flash of the login page). Token refresh is automatic (`autoRefreshToken`).
- Errors: 429 → "too many attempts"; other 4xx → generic "incorrect"; network → "server cannot be reached".
- Logout: `signOut({ scope: 'local' })` → this device's session ends, storage cleared, `/login?signedout=1`.
- The role in the browser is only for drawing menus; every read/write is re-checked by RLS and the functions.

## Dashboard actions → database (`src/supabase/store.tsx`)
| Dashboard action | Supabase call | Who |
| --- | --- | --- |
| status (confirm, no-show, cancel …) | `set_appointment_status(p_appointment, p_status)` | owner; staff own |
| record cash | `record_cash_payment(p_appointment, p_amount_mkd)` | owner; staff own, not on a closed day |
| undo cash | `void_cash_payment(p_appointment, p_reason)` (record kept) | owner |
| new appointment (phone / walk-in) | `staff_create_appointment(...)` | owner; staff own |
| reschedule / change services | `reschedule_appointment(...)` | owner |
| edit customer | `customers` update (name, phone, notes) | owner |
| prices, durations, active | `services` update | owner |
| working hours / breaks / time off | `barber_working_hours` upsert/delete, `barber_breaks`, `barber_time_off` | owner |
| barber profile | owner: `barbers` update; Besir: `update_my_barber_profile(...)` (4 fields only) | |
| booking settings | `business_settings` update | owner |
| day "No bookings" / barber OFF | `set_booking_day(...)` / `set_barber_day(...)` | owner |
| weekly rules | `booking_restrictions` / `barber_availability` insert/update/delete | owner |
| review approve / reject / hide / delete | `moderate_review(p_review, p_action, p_note)` | owner |
| daily closing | `confirm_daily_closing(p_date, p_actual_mkd, p_notes, p_correction)` — figures recomputed in the database | owner |
| demo reset | not available (refused) | — |

After every successful write the store reloads; it also reloads every 30 s while visible and when the tab returns.
Owner-only actions are refused in the browser first (fast message) **and** by the database.

## Public website → database (`src/supabase/public.ts`)
| Feature | Call |
| --- | --- |
| barbers + prices on the site and in booking | `barbers`, `services` (anon: selected columns only) |
| calendar days | `get_bookable_days(p_barber)` (global "No bookings", barber OFF, hours, window) |
| times | `get_available_slots(p_barber, p_date, p_service_ids)` (free times only) |
| booking (no email) | `create_booking(...)` → `slot_taken`, `outside_hours`, `rate_limited` … mapped to the existing messages |
| My appointments | `find_my_appointments(first, last, phone)` — no reference code; nothing is listed without all three |
| cancel | `cancel_my_appointment(id, first, last, phone)` |
| review (no code) | `submit_review(p_barber, …)` → pending until Yusuf approves |
| public reviews + stars | `get_public_reviews`, `get_review_stats` |

## Error handling and loading
- `toDbError` normalises PostgREST / function errors: overlap `23P01` → `slot_taken`; `42501` → `forbidden` (+ reason
  such as `not_yours`, `day_closed`); expired JWT → `session_expired`; fetch failure → `network`; function tokens
  (`rate_limited`, `already_closed` …) pass through and are shown with the existing translated messages (5 languages).
- Dashboard: full-page spinner on first load, error card with "Try again"; actions show the existing toasts
  ("Saved" in Supabase mode instead of "Saved (demo)").
- Public: spinners while days/slots load; a failed load retries after 15 s.

## Verified locally (`npm run test:e2e:live`, see `supabase/tests/e2e/README.md`)
Contract check: 20 function calls + 13 table writes match the schema (names, required parameters, columns,
privileges) — 310 checks. Browser E2E: 77 checks (booking, lookup, cancel, rate limit, reviews, both logins,
Remember me, refresh, protected routes, cash, availability, closing, logout, RLS for every owner table/function).

## Known limitations (honest list)
- The calendar shows only **free** times in Supabase mode (the database does not reveal booked times to visitors).
- No realtime push: dashboards refresh every 30 s and after each change.
- Barber photo **upload** is not wired; the site photos (`public/barbers/`) are used. Buckets exist (STORAGE_SETUP.md).
- No password-reset page: Yusuf sets new passwords in the Supabase dashboard.
- "Cancelled by the shop" vs "by you" is not shown in "My appointments" (the lookup function does not return it).
- "Undo cash" uses a fixed void reason ("Undone in the owner dashboard").
- Dashboard dates/times are shown in the device's time zone (devices are assumed to be set to North Macedonia);
  bookings and the public calendar always use shop time.
- On real Supabase an access token copied before logout stays valid until it expires (default 1 hour).
