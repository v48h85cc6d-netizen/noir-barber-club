# Testing checklist

## Already done (local, no Supabase) — `npm run test:db`
All 16 migrations + seeds installed on PostgreSQL 16 with a Supabase stand-in; **207 automated checks passed**
(31 Dec 2026), including an 8-connection race on one slot. The website in Supabase mode: `npm run test:e2e:live`
(local mock, see INTEGRATION_TESTING.md, which also has the full list for the real project). Files: `supabase/tests/10…60`, `concurrency.sh`.

| Area | Covered locally |
| --- | --- |
| Booking | slots, grid, hours, Sunday, window, lead time, invalid names/phones, overlap, back-to-back, separate barbers, race |
| Lookup / cancel | 3 phone formats, accents, wrong name/phone, own appointments only, cancel rules, rate limits (address, phone, failed guesses) |
| Availability | one-time & weekly closure, one-time re-open, no rule stacking, barber OFF, existing appointments kept, Besir refused |
| Roles | redirect profile, stranger has nothing, Besir sees only own rows, no direct writes, owner protections, last owner |
| Cash | double pay, cancelled/no-show, amounts, expected/revenue, closing, correction, immutability, void, closed day |
| Reviews | pending, duplicates, links/phones/emails, rate limit, moderation, hidden comment, stats, Besir own approved only |
| Storage | owner upload, folder rule, Besir/visitor refused |
| Catalogue | RLS on every table, search_path on every definer function, exact list of public functions, no anon writes |

The stand-in is **not** Supabase: Auth, PostgREST, request headers and the real storage service are only simulated.

## A. Right after installing on Supabase (SQL editor / dashboard)
- [ ] A1 All 16 migrations and 2 seeds ran without error (or storage policies created in the UI).
- [ ] A2 The quick checks in MIGRATION_GUIDE.md §3 give the expected results.
- [ ] A3 Security Advisor: no errors.
- [ ] A4 Authentication: sign-up disabled; trying to sign up a new email from the browser is refused.

## B. Through the real API (anon key) — before switching the website
- [ ] B1 `get_available_slots`, `create_booking`, `find_my_appointments`, `cancel_my_appointment`, `submit_review` work with the anon key.
- [ ] B2 With the anon key, `select` on customers/appointments/payments/reviews is refused; barbers show no `phone`.
- [ ] B3 Sign in as Besir (password grant) → his JWT: own appointments only, owner functions refused.
- [ ] B4 **Rate-limit address:** check which header `private.client_address()` receives (e.g. temporarily log
      `current_setting('request.headers', true)` from a test function) and that a client-supplied `X-Forwarded-For` cannot
      change it. Adjust the function to the trusted header if needed.
- [ ] B5 Two parallel `create_booking` calls for one slot → one succeeds, one `slot_taken`.
- [ ] B6 Storage: public URL of a photo loads; upload as Besir is refused.

## C. On a Netlify **draft** deploy in Supabase mode (desktop + phone) — detailed version: INTEGRATION_TESTING.md part C
- [ ] C1 `/login`: Yusuf → `/admin/owner/overview`; Besir → `/admin/barber/today`; wrong password refused.
- [ ] C2 Remember me on: still signed in after closing/reopening the browser; off: signed out after closing.
- [ ] C3 Reload and new tab keep the session; logout ends it in all tabs.
- [ ] C4 Signed out, direct `/admin/owner/...` and `/admin/barber/...` → `/login`; Besir opening owner URLs → his dashboard,
      and the owner data requests return nothing / forbidden.
- [ ] C5 Customer: book → appears in Yusuf's and (if Besir's) Besir's dashboard from **another device** (real persistence).
- [ ] C6 My appointments by name + phone; cancel; other person refused.
- [ ] C7 Global "No bookings" and barber OFF block online booking; existing appointments still visible.
- [ ] C8 Cash: Besir records own; Yusuf daily closing, correction; revenue screens (Besir: own only).
- [ ] C9 Reviews: submit → pending → approve → public; Besir sees own approved only.
- [ ] C10 Reject optional cookies → booking, lookup, reviews and staff login all still work; no optional script loads.
- [ ] C11 All five languages; SPA routes (`/login`, `/admin/*`, `/privacy`, `/cookies`, `/terms`) load directly (Netlify `_redirects`).
- [ ] C12 Browser console: no errors; no secret value in the built bundle (`grep` the `dist/` output for "service_role", "re_").
