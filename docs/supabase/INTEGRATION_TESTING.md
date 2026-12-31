# Integration testing — local mock tests vs. tests that need the real Supabase project

## Part A — LOCAL tests (no Supabase project; run any time)
| Command | What it is | Result (31 Dec 2026) |
| --- | --- | --- |
| `npm test` | unit tests of the demo logic, booking rules, consent, mail function | 136 + 45 + 63 passed |
| `npm run test:db` | migrations + seeds on a throwaway PostgreSQL 16 with a Supabase stand-in; SQL checks incl. an 8-connection race | **207 checks passed** |
| `npm run test:e2e:live` | **LOCAL MOCK**: the real website build in Supabase mode → real PostgREST → real migrations/RLS; Auth is a stand-in (`supabase/tests/e2e/`) | contract **310** passed, browser E2E **77** passed |
| demo regression | 17 screens (public, `/login`, owner, barber) of the demo build compared with the previous version | pixel-identical |

The mock E2E covers, in a real browser:
- **Customer:** booking without email (the browser is set to New York and the database stores Skopje time), price
  from the database, double booking refused (`slot_taken`), lookup by first + last name + phone in other spellings,
  wrong phone → nothing shown, cancel → "cancelled by customer", lookup rate limit, review → pending → approved →
  public, anon cannot read customers/appointments.
- **Yusuf:** protected route → `/login`, wrong password, login → owner dashboard, Remember me off = `sessionStorage`,
  no password stored, reload keeps the session, expired token refreshed, sees both barbers, records cash, sets Besir
  OFF → public calendar shows it and Yusuf stays bookable, approves a review, daily closing (800 = 800, recomputed
  by the server), logout → `/login`, storage cleared, dashboard unreachable.
- **Besir:** login → barber dashboard, Remember me on = `localStorage` (survives a new window), owner URLs → his
  dashboard, only his appointments/customers/payments; cannot close a day, change availability, moderate, see the
  cash summary, pay Yusuf's appointment (`not_yours`), change prices or write any owner table; revenue report only his
  rows; edits his own profile only through `update_my_barber_profile`; no cash after the day was closed (`day_closed`).

What the mock does **not** prove: real Supabase Auth (settings, password policy, its rate limits, JWT expiry,
logout behaviour), the real gateway headers (rate-limit address), Storage, email/SMS, latency, phones.

## Part B — REAL PROJECT, through the API (after CONNECT_GUIDE steps 1–4, before any deploy)
- [ ] B1 With the anon key: `get_bookable_days`, `get_available_slots`, `create_booking`, `find_my_appointments`,
      `cancel_my_appointment`, `submit_review`, `get_public_reviews`, `get_review_stats` answer.
- [ ] B2 With the anon key: `select` on customers/appointments/payments/reviews/daily_cash_closings is refused;
      barbers return no `phone`.
- [ ] B3 Sign in as Besir (password grant) → own appointments only; `confirm_daily_closing`, `set_booking_day`,
      `set_barber_day`, `moderate_review`, `get_day_cash_summary` → forbidden.
- [ ] B4 **Rate-limit address**: from two different networks (e.g. Wi-Fi and phone data), check that
      `private.rate_events` records two different addresses, and that sending your own `X-Forwarded-For` header does
      not change the recorded address. If not → adjust `private.client_address()`.
- [ ] B5 Two parallel `create_booking` for one slot → one succeeds, one `slot_taken`.
- [ ] B6 Sign-up of a new email from the browser is refused (sign-ups disabled).
- [ ] B7 Optional: run the browser E2E against the real project? **No** — it writes test data and uses database
      superuser access (`psql`). Use parts B and C instead.

## Part C — REAL PROJECT, website on a Netlify **draft** deploy (desktop and phone)
- [ ] C1 No demo banner / demo notes anywhere; prices and barbers as in the database.
- [ ] C2 `/login`: Yusuf → `/admin/owner/overview`, Besir → `/admin/barber/today`; wrong password refused; old demo
      logins refused.
- [ ] C3 Remember me on: still signed in after closing and reopening the browser; off: signed out after closing.
- [ ] C4 Reload and a second tab keep the session; logout → `/login`; reopening `/admin/...` → `/login`.
- [ ] C5 Signed out, direct `/admin/owner/...` / `/admin/barber/...` → `/login`; Besir opening owner URLs → his dashboard.
- [ ] C6 Book on a phone → appears in Yusuf's dashboard on the computer (and Besir's if booked with Besir) within 30 s.
- [ ] C7 "My appointments" on another device with first + last name + phone; cancel; a wrong phone shows nothing.
- [ ] C8 Yusuf: global "No bookings" day and Besir OFF → the public calendar blocks them; existing appointments stay.
      Besir sees his availability but cannot change it.
- [ ] C9 Cash: Besir records his own; Yusuf sees both, closes the day, makes a correction; Besir cannot add cash for
      the closed day; Besir's earnings show only his figures.
- [ ] C10 Reviews: submit → pending → Yusuf approves → public; Besir sees only his own approved reviews.
- [ ] C11 All five languages; direct loads of `/login`, `/admin/*`, `/privacy`, `/cookies`, `/terms`.
- [ ] C12 Browser console without errors; `grep -r "service_role" dist/` finds nothing; the only key in the bundle is
      the anon key.
- [ ] C13 Reject optional cookies → booking, lookup, reviews and staff login still work.

Only after B and C pass: production (CONNECT_GUIDE step 7). Until then the project is **not** "connected and tested".
