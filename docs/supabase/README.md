# YUSUF BARBER — Supabase preparation package

**Status (31 Dec 2026): database AND website integration prepared and tested locally — NOT connected to Supabase.**
No Supabase project exists yet, nothing was installed anywhere, and the live website still runs the
browser-only demo. Every SQL file was tested on a throwaway PostgreSQL 16 database with a small stand-in for
Supabase's auth/storage schemas (207 checks, `npm run test:db`). The website's Supabase mode was tested end to end
against real PostgREST + those migrations with a mocked Auth server (310 contract + 77 browser checks,
`npm run test:e2e:live`). **Start here: [CONNECT_GUIDE.md](CONNECT_GUIDE.md).**

## What is in the package

| Path | What it is |
| --- | --- |
| `supabase/migrations/001…016_*.sql` | The database: tables, constraints, row-level security, functions, storage, audit, privileges. Run once, in order. |
| `supabase/seed/001_reference_data.sql` | Barbers, services/prices/durations, opening hours, booking settings (from the current website). No customers. |
| `supabase/seed/002_link_staff_accounts.sql` | Links the Auth users yusuf@icloud.com (owner) and besir@icloud.com (staff). No passwords. |
| `supabase/tests/` | Local test harness (stand-in + 7 test files + a race test). **Never run on Supabase.** |
| `supabase/tests/e2e/` | Local end-to-end test of the website in Supabase mode (mock Auth) + contract check |
| `src/lib/supabase.ts`, `src/supabase/*` | The website's Supabase client, auth, dashboard store and public services (FRONTEND_INTEGRATION.md) |
| `supabase/archive/` | Superseded drafts, kept for history. Not installed. |
| `.env.example` | Variable names with placeholders only. |
| `docs/supabase/*.md` | This documentation (18 files). |

## Documents

| # | File | Read it for |
| --- | --- | --- |
| 1 | [README.md](README.md) | Overview and the order of work |
| 2 | [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | Every table, column and relationship |
| 3 | [AUTHENTICATION.md](AUTHENTICATION.md) | Yusuf and Besir, roles, sessions, Remember me, redirects, `/login` |
| 4 | [RLS_SECURITY.md](RLS_SECURITY.md) | Permission matrix, policies, rate limits, known limits |
| 5 | [BOOKING_SYSTEM.md](BOOKING_SYSTEM.md) | Booking, overlap prevention, lookup, cancellation |
| 6 | [AVAILABILITY_SYSTEM.md](AVAILABILITY_SYSTEM.md) | Global "No bookings" vs barber ON/OFF |
| 7 | [PAYMENTS_AND_CASH_CLOSING.md](PAYMENTS_AND_CASH_CLOSING.md) | Cash, revenue, daily closing |
| 8 | [REVIEWS_SYSTEM.md](REVIEWS_SYSTEM.md) | Reviews and moderation |
| 9 | [STORAGE_SETUP.md](STORAGE_SETUP.md) | Photo buckets |
| 10 | [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md) | Local / Netlify / server variables |
| 11 | [MIGRATION_GUIDE.md](MIGRATION_GUIDE.md) | **Step-by-step installation** |
| 12 | [TESTING_CHECKLIST.md](TESTING_CHECKLIST.md) | What to test after connecting |
| 13 | [BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md) | Backups |
| 14 | [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) | Audit of every feature: ready / frontend-only / manual |
| 15 | [CONNECT_GUIDE.md](CONNECT_GUIDE.md) | **Step-by-step: project → env values → local → draft → production → custom domain** |
| 16 | [FRONTEND_INTEGRATION.md](FRONTEND_INTEGRATION.md) | How the website uses Supabase: files, auth, every action → function, errors, limits |
| 17 | [INTEGRATION_TESTING.md](INTEGRATION_TESTING.md) | Local mock tests vs. tests on the real project |
| 18 | [NOTIFICATIONS_AND_ABUSE.md](NOTIFICATIONS_AND_ABUSE.md) | Email/SMS state, SMS OTP option, CAPTCHA, rate limits |

## Architecture in one paragraph

The website talks to Supabase with the **public anon key** only. Visitors (no login) can read active barbers
and services and call 9 public database functions (slots, booking, "My appointments", cancel, reviews).
Yusuf and Besir sign in on the existing `/login` page with Supabase Auth; their role is read from
`public.staff_profiles` on every request. Row-level security limits what each role can read; every change
that matters (status, cash, closing, availability day toggles, moderation) goes through a database function
that checks the role, validates the rules and writes an audit record. **No service-role key is needed
anywhere** — nothing privileged runs in the browser or in Netlify.

## Order of work (summary — details in MIGRATION_GUIDE.md)

1. You create the Supabase project (EU region, e.g. Frankfurt) and set Auth settings (no public sign-up).
2. You create the two Auth users and set their passwords in the dashboard.
3. Together: run migrations 001–016, seed 001, seed 002; create storage policies if the SQL editor refuses them.
4. Together: run the post-install checks (TESTING_CHECKLIST.md, part A; INTEGRATION_TESTING.md part B).
5. Enter the two public values (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) — the frontend switch is already
   written; no rebuild of the website design is needed (CONNECT_GUIDE.md).
6. Test on a Netlify **draft** deploy with both accounts (INTEGRATION_TESTING.md part C), then decide on production.
