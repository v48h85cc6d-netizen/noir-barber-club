# Local end-to-end test of the website in Supabase mode

> **LOCAL MOCK.** This proves that the website code, the migrations, the row-level security and the database
> functions work together. It does **not** prove that a real Supabase project is configured correctly.
> Repeat part B–C of `docs/supabase/INTEGRATION_TESTING.md` on the real project.

```bash
npm run test:e2e:live          # ~1–2 minutes; needs PostgreSQL 16 and Node (Playwright + Chromium)
```

What it starts (everything on 127.0.0.1, removed again afterwards):

| Piece | Real or stand-in | Port |
| --- | --- | --- |
| PostgreSQL 16 + `supabase/migrations/*` + seeds | **real** SQL, with the small Supabase stand-in `../00_supabase_shim.sql` (auth/storage schemas, roles) | 55432 |
| PostgREST 12.2.3 (the API server Supabase uses) | **real** — downloaded once if `POSTGREST_BIN` is not set | 54329 |
| `gateway.mjs` | **stand-in** for the Supabase API gateway + Auth (GoTrue): password and refresh-token sign-in, `/user`, `/logout`, signed JWTs, anon key check | 54321 |
| The website | **real** production build (`vite build`) with only `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` | 4199 |

Random passwords, user ids and the JWT secret are generated per run and never written to the repository.

## Files
- `stack.sh start|stop <dir>` — the stack (writes `<dir>/env` with the URL, the anon key and the test passwords).
- `contract.check.cjs` — every `rpc(...)` and table write in `src/supabase/` against the installed schema
  (function and parameter names, required parameters, columns, privileges of the signed-in role).
- `live.e2e.cjs` — 77 checks in a real browser: booking (browser in New York, saved in shop time), lookup, wrong
  phone, cancel, double booking, rate limit, review → approve → public; Yusuf and Besir login, wrong password,
  Remember me (sessionStorage vs localStorage), reload, expired token refresh, protected routes, cash, barber OFF →
  public calendar, daily closing, logout; Besir's token against every owner table and function (RLS).
- `run.sh` — runs all of the above.

## What the mock cannot show
Real Supabase Auth settings (sign-up disabled, password rules, rate limits, CAPTCHA), the real API gateway
(which network-address header reaches `private.client_address()`), email/SMS, Storage, JWT expiry and logout
behaviour (on Supabase an access token stays valid until it expires — the `[mock auth]` check), and network latency.
