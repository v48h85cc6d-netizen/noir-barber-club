# Environment variables

Template: `.env.example` (placeholders only). Real values never go into a committed file.

| Variable | Kind | Local (`.env.local`) | Netlify | Used by |
| --- | --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | public | yes | yes (Builds) — first only for draft contexts, see CONNECT_GUIDE.md | website: both set → Supabase mode |
| `VITE_SUPABASE_ANON_KEY` | public (publishable/anon key) | yes | yes (Builds) | website |
| `VITE_ANALYTICS_SCRIPT_URL`, `VITE_MARKETING_SCRIPT_URL` | public, **leave empty** | — | — | consent gate (no service exists) |
| `RESEND_API_KEY` | **secret** | only if testing functions locally | yes (Functions scope) | `netlify/functions/booking-confirmation.mts` |
| `EMAIL_FROM`, `EMAIL_FROM_NAME` | config | optional | yes (Functions) | same |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | public values, server copy | optional | yes (Functions) | not used yet (reserved for a future function that verifies a staff token) |

## Rules
- Anything starting with `VITE_` is copied into the public website bundle at build time → **public values only**.
- **Service-role / secret keys are not used by this architecture.** Do not put them in Netlify or any `VITE_` variable.
  If a future server function really needs one, store it only as a Netlify Functions secret (or a Supabase Edge Function
  secret), never in the repository.
- Database password: only in the Supabase dashboard / your password manager. Not needed by the website.
- After changing Netlify variables, trigger a new **draft** deploy (build-time values are baked into the bundle).

## Where to find the values (after you create the project)
Supabase Dashboard → Project Settings → **API** (or "API Keys"): Project URL and the publishable/anon key.

## Local development
```bash
cp .env.example .env.local      # fill in only the two VITE_SUPABASE_* values
npm run dev
npm run test:db                 # local database tests — needs PostgreSQL 16 installed, never touches Supabase
```
