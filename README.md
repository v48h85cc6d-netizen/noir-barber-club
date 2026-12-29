# Yusuf Barber — website, online booking and dashboards (Phase 1)

A barbershop website with guest online booking, an owner dashboard for Yusuf, and a barber dashboard for Besir. Five languages: Shqip, Македонски, Türkçe, English, Deutsch.

> **Phase 1 is a frontend demo.** All data (bookings, customers, payments, schedules) is kept **in the visitor's browser** (`localStorage`) and is not shared between devices. The one exception is the **booking confirmation email**, which a server function sends (see below). Phase 2 connects Supabase. See [docs/PHASE2_SUPABASE.md](docs/PHASE2_SUPABASE.md).

## Install and start

Requirements: **Node.js 20 or newer** (tested with Node 22) and npm.

```bash
npm install        # install dependencies
npm run dev        # development server → http://localhost:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build locally
npm test           # rule tests: booking, availability, cancellation, revenue, permissions, sessions, email
npm run lint       # oxlint
```

The website needs no environment variables. Only the email function reads server-side variables (`RESEND_API_KEY`, optional `EMAIL_FROM` / `EMAIL_FROM_NAME`), set in **Netlify → Site configuration → Environment variables**, never in the code. `.env.example` lists the names with placeholders only. Under `npm run dev` / `npm run preview` there is no function, so the booking honestly shows “email not set up”; `netlify dev` runs it locally.

## Pages

| URL | What |
| --- | --- |
| `/` | Website (hero, about, booking, barbers, services, gallery, reviews, visit, contact) |
| `/?book=1` | Opens the booking panel |
| `/?manage` or `/?manage=YB-XXXXXXXX` | Opens “My booking” (find / cancel a booking) |
| `/?lang=sq` · `mk` · `tr` · `en` · `de` | Opens the site in that language |
| `/login` | Staff sign-in (Yusuf and Besir), with *Remember me*. `/staff-login` redirects here |
| `/admin/owner/…` | Owner dashboard (Yusuf) |
| `/admin/barber/…` | Barber dashboard (Besir) |

## Demo staff logins

These exist only in the demo data in the browser and are **not secure** (password digests in `localStorage`). They will be replaced by Supabase Auth in Phase 2.

**Remember me and Logout** — one sign-in page, `/login`. After signing in, Yusuf goes to the owner dashboard and Besir to the barber dashboard. The role always comes from the account record, never from the stored session, so Besir can't open owner pages even with a remembered session.
- **Remember me on:** the session survives closing the browser for **30 days**, refreshed every 10 minutes while in use (`localStorage`).
- **Off:** the session ends when the browser or tab is closed, or after **12 hours** (`sessionStorage`).
- **What is stored:** the session record holds only a random session id, the account id and its times. No password, digest or role.
- **Logout:** in both dashboards (owner: under the name in the sidebar; barber: top right and in *Profile*). It always works, also with Remember me. It clears both storages, signs out other open tabs, and goes to `/login`.
- **Private routes:** checked on every load, every 30 s and when the tab comes back. An expired session goes to `/login` with a notice.

Phase 2 maps this to Supabase Auth: `persistSession` with `localStorage` when *Remember me* is on and `sessionStorage` when it is off, `autoRefreshToken`, `signOut({ scope: 'local' })`, and the role read from the database (RLS), not from the client.

| Who | Role | E-mail | Password |
| --- | --- | --- | --- |
| Yusuf | Owner / admin | `owner@gmail.com` | `Owner112233` |
| Besir | Barber (employee) | `barber@gmail.com` | `Barber@gmail.com` |

Customers have **no account, login or password**.

## What Phase 1 contains

**Website** — the existing design is unchanged: layout, colours, fonts, animations, barber cards and photographs. Changes:
- NOIR BARBER CLUB became **YUSUF BARBER** everywhere. The logo artwork was kept; only its lettering changed (same typeface family, same box, same ® mark). Favicon updated.
- The barbers are now **Yusuf** and **Besir** (the original photographs).
- Memberships, gift cards, customer accounts and email verification were removed completely.

**Services (MKD)**

| Service | Price | Duration |
| --- | --- | --- |
| Fade Haircut | 400 | 30 min |
| Classic Haircut | 350 | 25 min |
| Beard Trim | 200 | 15 min |
| Hair Wash | 100 | 5 min |
| Face Mask | 300 | *not set* |
| Waxing | 250 | *not set* |

Face Mask and Waxing have no duration, as specified. They are shown on the site but **cannot be booked online until Yusuf sets a duration** in *Dashboard → Services*.

**Booking (no account)**
1. Your details: first name, last name, phone, **email** (validated)
2. Services: multi-select, with the total price and duration calculated automatically
3. Barber: Yusuf or Besir
4. Date and time: only free times are offered
5. Summary → **Slide to Confirm Booking** (see below)
6. Confirmation with a unique reference (`YB-XXXXXXXX`) and a private 6-character manage code, then the confirmation email is sent

**Slide to confirm** (`src/booking/SlideToConfirm.tsx`) — the last step uses an iPhone-style slider instead of a button. Drag the round handle to the right (touch, mouse or trackpad). It submits only past 88 % of the track and springs back if released earlier. Once it passes, the control locks, shows a spinner while the booking is saved, and only after a successful save shows a check, **BOOKING CONFIRMED** and the reference, then the confirmation screen. If saving fails (for example the time was just taken), no success is shown: the slider shakes, springs back, an error explains why, and it can be tried again. A finished slider cannot submit a second time, and the booking itself is protected against duplicates by the lock described below. Keyboard: Tab to the handle, then Enter / Space (or → / End) confirms. Screen readers hear it as a slider with a hint. Tested in Chromium with desktop mouse, iPhone 13 and Pixel 7 touch emulation, and the keyboard. Not tested on a physical iPhone or Android phone.

**Confirmation email** — after the booking is saved (never before), the site calls the server function `netlify/functions/booking-confirmation.mts` (`POST /api/booking-confirmation`). It sends “Your Booking Is Confirmed — YUSUF BARBER” through **Resend**, in the language the booking was made in (sq, mk, tr, en, de). The email contains the greeting with the first name, the reference, name, date, time, barber, services, total duration, total price, location, and a *View or manage booking* button.
- The API key stays on the server (`Netlify.env`). It never appears in the website bundle, the logs or the repository.
- **No duplicates:** one confirmation per reference (Netlify Blobs) plus the Resend `Idempotency-Key`. A resend is possible from the confirmation screen, *My booking* and the owner's appointment sheet, at most 3 times, 60 s apart. Limits are 20 requests per IP and 6 per recipient per hour, same-origin only, and the body is limited to 4 KB.
- **Honest status:** the booking stays saved whatever happens to the email. The customer sees *sent* only when Resend accepted it, *failed* with a retry button, or *not set up* when no key is configured. The status is stored on the appointment (`mail`) and shown to Yusuf and Besir.
- **The sender domain must be verified in Resend**, otherwise Resend refuses the email (the site then shows *failed*). Default sender: `YUSUF BARBER <projects@veltri-x-agency.com>`; override with `EMAIL_FROM` / `EMAIL_FROM_NAME`.
- **Phase 1 limitation:** the bookings live in the browser, so the function cannot look the booking up. It sends what the site gives it. This is limited by strict validation, a fixed template (no free text), the rate limits and the origin check. In Phase 2 the function reads the booking from Supabase by id instead.

Free times respect shop hours (Mon–Sat 09:00–20:00, Sunday closed), each barber's own hours, weekly breaks, blocked days or times, existing appointments and the total duration. Times are offered in 15-minute steps, from 30 minutes ahead, for up to 21 days. Double bookings are prevented: every write re-checks the time inside a lock (`navigator.locks`, which also covers several tabs). If two people pick the same time, the second one is refused.

**Managing a booking (no account)** — *My booking* in the menu. Enter the reference plus the phone number used, or the manage code. Bookings made on this device are listed automatically. Customers can cancel online until the appointment starts (configurable). The time is released immediately, and who cancelled and when is recorded.

**Owner dashboard (Yusuf)**
- **Overview:** today's appointments, customers, completed, pending, cancelled, total revenue, Yusuf's revenue and Besir's revenue (today / week / month).
- **Appointments:** day board or list for both barbers; create, edit, cancel, change status, record cash; customer details and history.
- **Daily closing:** total cash, Yusuf's cash, Besir's cash, completed and unpaid appointments, still open, the day's payments, and print.
- **Finances:** total and per barber, by day / week / month, per service, and payment history.
- **Customers:** search, edit, private notes, visit history.
- **Barbers & hours:** hours per weekday, weekly breaks, blocked days or times (with a warning if existing appointments are affected), and profile.
- **Services:** price, duration and active per service.
- **Settings:** booking window, online-cancellation limit, buffer between appointments, language, permissions summary, demo reset, and activity log.

**Barber dashboard (Besir)** — mobile-first, with large buttons. Today (next step and cash), Calendar, Earnings, Schedule (read-only) and Profile. Besir sees **only his own** appointments, customers, revenue and payment records. He can cancel only his own appointments.

**Cash only** — *Cash received* can only be recorded on a **completed** appointment. It stores the amount, who recorded it and when, and is linked to the appointment and the barber. Once cash is recorded the status is locked until Yusuf undoes the payment. **Revenue = completed AND paid.** Cancelled or unpaid appointments are never revenue. There are no salaries or commissions, and money is never divided automatically.

**Languages** — every text on the site, in booking and in both dashboards is in all five languages, from one central place. TypeScript refuses to build if any language is missing a key.
- `src/i18n/{sq,mk,tr,en,de}.ts` — site and booking.
- `src/admin/i18n/{sq,mk,tr,en,de}.ts` — dashboards.

The visitor's choice is remembered (`localStorage` key `yb.locale`). Each staff member's dashboard language is remembered separately. Dates and numbers use the language's format, with built-in fallbacks for Albanian, Macedonian and Turkish where the browser lacks them. Person names stay Latin (“Yusuf”, “Besir”) in all languages.

## What works now vs. what needs the backend (Phase 2)

| Feature | Phase 1 (now) | Needs Phase 2 |
| --- | --- | --- |
| Website, design, 5 languages | ✅ Fully working | — |
| Booking flow, totals, availability, no double booking | ✅ Working **inside one browser** | Shared database so all customers and devices see the same calendar |
| Reference + phone / code lookup and cancellation | ✅ Working inside one browser | Server-side lookup (customers on other devices) |
| Dashboards, schedules, services, cash, daily closing, finances | ✅ Working on the demo data in this browser | Real persistence; Yusuf and Besir on their own phones see the same data |
| Staff login, Remember me, Logout | ⚠️ Demo only (not secure): the policy and flows work | Supabase Auth (same policy, real tokens) |
| Besir sees only his own data | ✅ Data is filtered **before** it reaches his screen (not just hidden) | Enforced in the database with **Row Level Security** |
| Contact form | ⚠️ Shows a confirmation only, nothing is sent | Server function / email |
| Booking confirmation email | ✅ Sent by a server function via Resend (needs a verified sender domain) | Function reads the booking from Supabase instead of the request |
| SMS confirmations | ❌ Not built | Optional, Phase 2+ |
| Instagram / TikTok | ✅ Links to the official profiles (footer + *Follow our work*) | — |

Clearing browser data, or switching browser or device, starts again from the sample data. The demo data can be reset in *Settings*.

## Placeholders to replace before going live

`src/data/site.ts` still has the **template's address, phone and rating**, which are not Yusuf Barber's (the Instagram and TikTok links are the real ones). The address also appears in the confirmation email. Set the real ones, then set `demoContent: false`. Review texts in `src/i18n/*.ts` are samples and are labelled as such on the site.

## Project structure

```
src/
  App.tsx, main.tsx          website + routing (/admin and /staff-login load lazily)
  sections/                  website sections (unchanged design)
  booking/                   booking panel, steps, summary, "My booking"
  context/booking.tsx        booking state
  demo/                      demo "backend": db.ts (localStorage + lock), bookings.ts (availability,
                             create, find, cancel), auth.ts (demo staff login)
  admin/                     dashboards: data/ (store, permissions, selectors, seed), owner/, barber/, i18n/
  i18n/                      website translations (5 languages)
  components/SocialIcons.tsx Instagram / TikTok icons and links
netlify/functions/           booking-confirmation.mts (server function, email)
netlify/lib/                 booking-mail.ts (rules: validation, dedupe, limits), email-templates.ts (5 languages)
  data/                      site details, services, barbers, gallery
scripts/                     rule tests (npm test)
docs/                        Phase 2 plan and draft schema
supabase/                    OLD schema from the earlier NOIR project — not used, superseded (see docs)
promo/                       promotional-video tooling (not part of the website; not in the ZIP)
```

The whole demo backend sits behind `src/demo/*` and `src/admin/data/store.tsx`. Phase 2 replaces those modules with Supabase calls, and the screens stay as they are.
