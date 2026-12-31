# Installation guide (for the day we connect Supabase)

Install on a **new, empty** Supabase project. The migrations run once; they contain no `DROP`, `DELETE` of data or `TRUNCATE`.
Running a migration twice fails on "already exists" — that is expected and harmless (nothing is changed).

## 0. Before we start (you)
1. Create the project: Supabase Dashboard → New project. Region in the EU (e.g. Frankfurt, `eu-central-1`).
   Store the database password in your password manager (it is not needed by the website).
2. Authentication settings (AUTHENTICATION.md): Email provider on, **"Allow new users to sign up" off**, Site URL and Redirect URLs.
3. Authentication → Users → Add user: `yusuf@icloud.com` and `besir@icloud.com`, passwords set by you, Auto Confirm.
4. Note the Project URL and the publishable/anon key (Project Settings → API). Do **not** send the service-role key to anyone; it is not needed.

## 1. Run the migrations — option A: SQL editor (simplest)
Dashboard → SQL Editor → New query. Paste and **Run** each file **in this order**, one at a time; continue only when it says "Success":

| # | File | Creates | Depends on |
| --- | --- | --- | --- |
| 1 | `001_extensions_schemas_types.sql` | extensions (btree_gist, pgcrypto, unaccent), schema `private`, enum types | — |
| 2 | `002_core_tables.sql` | settings, barbers, staff_profiles, services, price history, customers, hours, breaks, time off | 001, `auth.users` |
| 3 | `003_appointments_payments_tables.sql` | appointments, appointment_services, payments, daily_cash_closings | 002 |
| 4 | `004_availability_tables.sql` | booking_restrictions, barber_availability | 002 |
| 5 | `005_reviews_notifications_audit_tables.sql` | reviews, moderation log, notifications, audit log, rate events, salt | 002, 003 |
| 6 | `006_indexes_and_constraints.sql` | no-overlap constraint, indexes | 003 |
| 7 | `007_auth_roles_and_helpers.sql` | role helpers, audit writer, rate limiter, staff linking, guards | 002–005 |
| 8 | `008_rls_policies.sql` | all row-level security policies | 007 |
| 9 | `009_availability_functions.sql` | rule evaluation, working windows, day toggles, calendar | 007 |
| 10 | `010_booking_functions.sql` | slots, booking, lookup, cancel, status, owner booking | 009 |
| 11 | `011_payments_and_cash_closing.sql` | cash, void, reports, closing | 010 |
| 12 | `012_reviews.sql` | submit, public reviews, stats, moderation | 010 |
| 13 | `013_storage.sql` | buckets + storage policies | 007 |
| 14 | `014_audit_and_triggers.sql` | audit triggers, price history, append-only guards | 007 |
| 15 | `015_grants.sql` | final privileges (after all table/function definitions) | all |
| 16 | `016_fix_day_closed_check.sql` | fix: staff cannot record cash for a day closed once (found by the local E2E); `create or replace` keeps the grants of 015 | 011, 015 |

If **013** fails with a permission error on `storage.objects`, create the buckets/policies in the Storage UI instead
(STORAGE_SETUP.md) and continue with 014.

## 1. Option B: Supabase CLI
```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase migration list          # all 16 should show as local-only
npx supabase db push                 # applies 001…016 in order
```
File names `001_…sql` match the CLI pattern `<digits>_<name>.sql`; later CLI-created migrations sort after them.

## 2. Seeds (SQL editor)
1. `supabase/seed/001_reference_data.sql` — barbers, services, hours, settings (safe to re-run).
2. `supabase/seed/002_link_staff_accounts.sql` — links the two Auth users; check the printed table: Yusuf owner/yusuf, Besir staff/besir.

## 3. Quick checks right after installing (SQL editor)
```sql
select count(*) from public.services;                                  -- 6
select role, barber_id from public.staff_profiles order by role;       -- owner yusuf, staff besir
select count(*) from public.get_available_slots('yusuf', (current_date + 2), array['fade-haircut']);  -- > 0 on a working day
select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and relkind = 'r' and not relrowsecurity;  -- must return NO rows
```
Then **Advisors → Security Advisor**: there should be no errors (warnings must be read and noted).

## 4. Photos (optional now)
Upload `yusuf/portrait.webp` and `besir/portrait.webp` to `barber-photos`, then set `barbers.photo_path`.

## 5. Netlify
Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (ENVIRONMENT_SETUP.md). **The next build with these values switches the
website to Supabase mode** — follow CONNECT_GUIDE.md (draft deploy first, Production only after INTEGRATION_TESTING.md parts B–C).

## Rollback
Nothing on the live website depends on Supabase until a build with the two values is deployed. If an install goes wrong on the new, empty
project, the simplest clean rollback is to delete that project and start again — **do not** run ad-hoc `DROP` commands on a
project that already holds real bookings. After go-live, changes are made only with new, additive migrations.
