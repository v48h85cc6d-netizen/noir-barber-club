# Implementation status (31 Dec 2026)

**Supabase is NOT connected and NOT production-ready.** No Supabase project exists. The live website runs the
Phase 1 browser demo (data in each visitor's `localStorage`). What changed now: the website contains a complete
**Supabase mode** that turns on only when a build gets the two public values (CONNECT_GUIDE.md). It was tested
end to end against a local stand-in (real migrations, real PostgREST, mocked Auth) — not against Supabase.

## 1. Feature audit
Legend — **Demo**: works in the browser only (today). **Ready**: implemented for Supabase and tested on the local
stand-in. **Real project**: still needs testing on the real project (INTEGRATION_TESTING.md parts B–C).

| Feature | Today (demo build) | Supabase mode | Database |
| --- | --- | --- | --- |
| Public website, design, languages, cookies, location, music | Works | unchanged (17 screens pixel-identical) | — |
| Barbers & prices on the site | static | Ready — read from `barbers`/`services` | anon: selected columns |
| Customer booking (no email) | Demo | Ready — `create_booking`, shop time, overlap refused | race-tested |
| Calendar (global "No bookings", barber OFF) | Demo | Ready — `get_bookable_days` / `get_available_slots` | |
| My appointments (first + last name + phone) | Demo | Ready — `find_my_appointments`, `cancel_my_appointment` | rate-limited |
| `/login` Yusuf / Besir | Demo, **not secure** | Ready — Supabase Auth, Remember me, refresh, logout | `staff_profiles` |
| Protected routes / owner vs staff redirects | Works as UX | Ready — same `Guard`; data protected by RLS | RLS |
| Appointments (create, status, reschedule, customer edit) | Demo | Ready | functions + RLS |
| Global availability, barber ON/OFF (owner only) | Demo | Ready — Besir views his own | functions + RLS |
| Cash, revenue, daily closing (Yusuf only; Besir own figures) | Demo | Ready — figures recomputed in the database | append-only |
| Reviews (no code), moderation, Besir own approved | Demo | Ready | `submit_review`, `moderate_review` |
| Barber profiles, services/prices, hours, breaks, time off, settings | Demo | Ready | RLS (owner) |
| Barber photo upload | static files | **not wired** (site photos used) | buckets exist |
| Notifications (email/SMS) | not active | not active (NOTIFICATIONS_AND_ABUSE.md) | outbox table only |
| Audit log | Demo | Ready (owner reads) | triggers |

## 2. Verified (local, 31 Dec 2026)
- `npm test` 136 + 45 + 63 passed · `npm run test:db` 207 checks · `npm run test:e2e:live` contract 310 + browser 77
  (local mock) · type check clean · lint without errors · `npm run build` ok (supabase-js in its own chunk).
- Demo regression: 17 demo screens (public, booking, lookup, `/login`, legal, owner and barber dashboards)
  pixel-identical to the previous version (clock frozen for the appointment view).
- **Bug found and fixed by the E2E:** staff could record cash for a day closed once (row `is not null` on a closing
  whose `supersedes` is null). Fix: `016_fix_day_closed_check.sql` + a new SQL test that fails without it.

## 3. Still requires a real project / manual configuration (you)
- Create the project (EU), Auth settings (sign-up off, URLs), the two users and their passwords, run 001–016 + seeds.
- Netlify variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (draft contexts first).
- INTEGRATION_TESTING.md parts B and C — especially **B4** (which header gives the visitor's address to the rate
  limits), real Auth behaviour, phones, and two devices sharing data.
- Privacy policy texts (Supabase as processor, region, retention) before production; backups (BACKUP_AND_RECOVERY.md).

## 4. Limitations (honest list)
- Calendar shows only free times in Supabase mode; no realtime (30 s refresh); photo upload not wired; no
  password-reset page; "cancelled by shop/customer" not shown in My appointments; fixed reason for "undo cash";
  dashboard times use the device's time zone (Skopje assumed).
- On real Supabase, an access token copied before logout stays valid until it expires (default 1 hour).
- No CAPTCHA (do not enable Auth CAPTCHA until the login form sends a token).
- Demo data in browsers is not migrated; the real database starts with reference data only.
- The demo code is kept (as requested) until the real project has passed testing; remove it only after that.
