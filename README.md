# Yusuf Barber — website, online booking and dashboards (Phase 1)

A barbershop website with guest online booking, an owner dashboard for Yusuf, and a barber dashboard for Besir. Five languages: Shqip, Македонски, Türkçe, English, Deutsch.

> **Phase 1 is a frontend demo.** All data (bookings, customers, payments, schedules) is kept **in the visitor's browser** (`localStorage`) and is not shared between devices. Bookings ask for **no email** and no confirmation email is sent. Phase 2 connects Supabase. See [docs/PHASE2_SUPABASE.md](docs/PHASE2_SUPABASE.md).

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

The website needs no environment variables. Only the (now optional, unused by the booking flow) email function reads server-side variables (`RESEND_API_KEY`, optional `EMAIL_FROM` / `EMAIL_FROM_NAME`), set in **Netlify → Site configuration → Environment variables**, never in the code. `.env.example` lists the names with placeholders only.

## Pages

| URL | What |
| --- | --- |
| `/` | Website (hero, about, booking, barbers, services, gallery, reviews, visit, contact) |
| `/?book=1` | Opens the booking panel |
| `/?manage` | Opens “My appointments” (find / cancel with first name, last name and phone). Old links with `=YB-…` still open it; the reference is ignored |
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
1. Your details: first name, last name, phone (validated). **No email** is asked
2. Services: multi-select, with the total price and duration calculated automatically
3. Barber: Yusuf or Besir
4. Date and time: only free times are offered
5. Summary → **Slide to Confirm Booking** (see below)
6. Confirmation screen with the booking details and the hint: to view or cancel later, open *My appointments* and enter first name, last name and phone. No reference or code is shown (a reference `YB-XXXXXXXX` still exists internally for the shop)

**Slide to confirm** (`src/booking/SlideToConfirm.tsx`) — the last step uses an iPhone-style slider instead of a button. Drag the round handle to the right (touch, mouse or trackpad). It submits only past 88 % of the track and springs back if released earlier. Once it passes, the control locks, shows a spinner while the booking is saved, and only after a successful save shows a check and **BOOKING CONFIRMED**, then the confirmation screen. If saving fails (for example the time was just taken), no success is shown: the slider shakes, springs back, an error explains why, and it can be tried again. A finished slider cannot submit a second time, and the booking itself is protected against duplicates by the lock described below. Keyboard: Tab to the handle, then Enter / Space (or → / End) confirms. Screen readers hear it as a slider with a hint. Tested in Chromium with desktop mouse, iPhone 13 and Pixel 7 touch emulation, and the keyboard. Not tested on a physical iPhone or Android phone.

**Confirmation email: no longer sent.** The booking form does not ask for an email, so the site does not call `netlify/functions/booking-confirmation.mts` any more. The function and its 63 tests stay in the project (server side, Resend key only in Netlify environment variables). The owner's appointment sheet shows the email panel and *resend* button only for older bookings that already have an email address. The function can be removed in Phase 2 if it stays unused.

Free times respect shop hours (Mon–Sat 09:00–20:00, Sunday closed), each barber's own hours, weekly breaks, blocked days or times, existing appointments and the total duration. Times are offered in 15-minute steps, from 30 minutes ahead, for up to 21 days. Double bookings are prevented: every write re-checks the time inside a lock (`navigator.locks`, which also covers several tabs). If two people pick the same time, the second one is refused.

**My appointments (no account, no code, no email)** — *My appointments* in the menu (and *View my appointments* on the confirmation screen). The customer enters **first name, last name and phone number** and taps *Find my appointments*. All three must match:
- names are compared without case, accents or extra spaces (`ilir` = `Ilír`);
- phones are normalised: `+389 70 555 111`, `0038970555111`, `070 555 111`, `(070) 555-111` and `+389 (0)70 555 111` are the same number. A few trailing digits never match on their own.

The list shows that customer's appointments grouped into *Upcoming*, *Past* (completed / missed) and *Cancelled*, each with name, date, time, barber, services, duration, price and status. *Cancel booking* appears only when the shop's cancellation rule allows it (Owner → Settings, `cancellationHours`, default 0 h = until the start); name + phone are checked again inside the cancel itself. The time is released immediately, and who cancelled and when is recorded.

Protection in the demo: a wrong name, a wrong phone and an unknown person all get the same *No appointments found* answer (nothing reveals whether a phone number is known); at most 8 searches per 10 minutes per browser; the result holds no phone, email, ids or secrets. **This lookup runs in the browser on that browser's demo data** — a customer can only find bookings made in the same browser until Phase 2 moves it to a server function (`find_my_appointments`, see `docs/PHASE2_SUPABASE.md`).

**Owner dashboard (Yusuf)**
- **Overview:** today's availability at a glance (online bookings, Yusuf ON/OFF, Besir ON/OFF), the **day schedule** first, then a compact list (next 3, *View all appointments* / *Show less*), then paid, unpaid, scheduled, cancelled, Yusuf's, Besir's and the total business revenue (today / week / month).
- **Appointments:** day board or list for both barbers; create, edit, cancel, no-show, record cash; customer details and history.
- **Availability:** global booking availability (*No bookings* on one date or every chosen weekday) and Yusuf's / Besir's ON/OFF (one-time and recurring days off). Rules can be edited, paused, deleted and restored. Before closing a day that already has appointments, a warning lists them; nothing is cancelled. See *Availability* below.
- **Daily closing:** Yusuf's revenue, Besir's revenue, total business revenue, paid / unpaid / cancelled / no-show counts, **Count physical cash** (expected vs. counted, difference: *Cash balanced*, *Extra cash +X*, *Cash shortage −X*), optional notes, a review step and **Confirm daily closing**. Saved closings are kept as history; a later change is a separate *correction* with a reason. Payment records are never changed by a closing.
- **Reviews:** customer reviews per barber with averages (approved reviews only); approve, reject, hide text, delete.
- **Finances:** total and per barber, by day / week / month, per service, and payment history.
- **Customers:** search, edit, private notes, visit history.
- **Barbers & hours:** hours per weekday, weekly breaks, blocked days or times (with a warning if existing appointments are affected), and profile.
- **Services:** price, duration and active per service.
- **Settings:** booking window, online-cancellation limit, buffer between appointments, language, permissions summary, demo reset, and activity log.

**Barber dashboard (Besir)** — mobile-first. Today (his large schedule, who is next, the compact list, cash), Calendar, Earnings (his own day / week / month revenue and payment history), Reviews (his published reviews, read-only), Schedule (hours and his ON/OFF days, read-only) and Profile. Besir sees **only his own** appointments, customers, revenue, payment records and availability. He cannot see Yusuf's revenue, the business total, the cash count or the daily closings, and cannot change any availability.

**No Start / Finish / Completed buttons** — an appointment is shown as *Scheduled*, *Paid*, *Unpaid*, *Cancelled* or *No-show*, worked out from the record and the clock. Nobody presses Start or Finish: when the customer pays, the barber (or Yusuf) records the cash, which completes the visit. An appointment whose time is over without cash shows as *Unpaid* — it is never assumed paid. Manual actions left: cancel (before the start; Yusuf any time while unpaid), no-show (after the start), undo no-show.

**Cash only** — cash can be recorded **once** per appointment, from its start time, never for a cancelled or no-show booking. It stores the amount, who recorded it and when, and is linked to the appointment and the barber who did the service. Once cash is recorded the appointment is locked until Yusuf undoes the payment (logged). After Yusuf has closed a day, Besir can no longer record or change that day's payments; if Yusuf changes one, the closing page shows the new expected cash next to the confirmed one. **Revenue = recorded cash payments only.** Scheduled, unpaid, cancelled and no-show appointments are never revenue. There is no payment gateway, no salaries or commissions, and money is never divided or transferred automatically.

**Availability** — two separate controls, both **owner only**:
- *No bookings* (global): customers cannot pick that date and see no times; a booking request for it is refused by the booking function itself, not only hidden. It does **not** mark Yusuf or Besir OFF; staff can still add appointments.
- *Barber OFF* (Yusuf or Besir): that barber has no working time that day, so he cannot be booked; the other barber stays bookable. Both OFF = nobody can be booked.
- One-time dates and recurring weekdays (until changed or removed). A one-time *ON* re-opens a single date of a recurring rule. Two active recurring rules may not share a weekday. Every rule stores who created and last changed it, and when.
- Existing appointments are never cancelled or changed by availability rules.

**Supabase preparation package** — database migrations, row-level security, functions, seeds and 18 setup documents: [docs/supabase/README.md](docs/supabase/README.md). The website also contains a complete **Supabase mode** (`src/lib/supabase.ts`, `src/supabase/*`) that turns on only when a build gets real `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` values — step by step in [docs/supabase/CONNECT_GUIDE.md](docs/supabase/CONNECT_GUIDE.md). Tested locally only (`npm run test:db` 207 checks; `npm run test:e2e:live` with real PostgREST and a **mocked** Auth server); **not connected to any Supabase project yet** — the deployed website still runs the browser demo.

**Cookies & privacy** — first visit: a cookie notice with *Accept all*, *Reject optional cookies* and *Customize preferences* (categories: necessary, functional, analytics, marketing; optional ones off by default). The choice is stored with time and version (`yb.consent`, 12 months) and can be changed via *Cookie settings* in the footer. Consent is enforced in code (`src/lib/consent.ts`): today the only optional item is remembering the language across visits; there are **no analytics or marketing services**, and any added later load only after consent. Footer links to `/privacy`, `/cookies`, `/terms` in all five languages. No legal compliance is claimed — see [docs/COOKIES_PRIVACY.md](docs/COOKIES_PRIVACY.md) for the audit, tests and what still needs legal / provider setup.

**Customer reviews** — *Write a review* on a barber's profile (or in the Reviews section) opens one short form: barber (preselected, can be switched), name, 1–5 stars, optional comment. No booking reference or code. The review is saved as **pending** and labelled *Customer review* (not *verified*); it appears under that barber only after Yusuf approves it, with the name, stars, comment and date. Count and average use approved reviews only. Anti-spam in the demo: hidden honeypot field, at least 3 s to fill the form, max 3 reviews per hour per device, one review per barber per device and per name within 24 h, no links / e-mail addresses / phone numbers. Yusuf approves, rejects, hides text or deletes; Besir sees his own published reviews only and cannot moderate. In the demo the device limits can be bypassed by clearing the browser storage — real protection needs the server side (see `docs/PHASE2_SUPABASE.md`).

**Barber photos** — Yusuf's and Besir's own black-and-white portraits (`public/barbers/{yusuf,besir}-{480,768,1080}.webp`) are used on the barber cards, the booking barber step, the reviews, the review form and the dashboards.

**Background music** — `public/audio/yusuf-barber-background.mp3` (the supplied track) plays on the **public website only**, from the visitor's first click or tap (browsers do not allow sound before that). One audio element for the whole visit, looping, never restarted while moving between sections or opening booking / dialogs. No player controls. Never loaded on `/login` or the dashboards. The path is root-relative, so it works on any Netlify / Vercel address and the final domain. Code: `src/lib/backgroundMusic.ts`. Licensing the commercial track for business use is the shop's responsibility.

**No accidental zoom** — the whole app (site, booking, login, both dashboards) keeps its scale: fixed viewport scale, no double-tap zoom (`touch-action: manipulation`), two-finger pinch stopped, and form fields use 16 px text on touch screens (iOS Safari otherwise zooms in when a field is tapped). Scrolling, swipes, sliders and taps are unchanged. Note: this also stops deliberate pinch-zoom, which some visually impaired visitors rely on; it was requested, and can be removed in `index.html` / `src/main.tsx` / `src/index.css`.

**Languages** — every text on the site, in booking and in both dashboards is in all five languages, from one central place. TypeScript refuses to build if any language is missing a key.
- `src/i18n/{sq,mk,tr,en,de}.ts` — site and booking.
- `src/admin/i18n/{sq,mk,tr,en,de}.ts` — dashboards.

The visitor's choice is remembered (`localStorage` key `yb.locale`). Each staff member's dashboard language is remembered separately. Dates and numbers use the language's format, with built-in fallbacks for Albanian, Macedonian and Turkish where the browser lacks them. Person names stay Latin (“Yusuf”, “Besir”) in all languages.

## What works now vs. what needs the backend (Phase 2)

| Feature | Phase 1 (now) | Needs Phase 2 |
| --- | --- | --- |
| Website, design, 5 languages | ✅ Fully working | — |
| Booking flow, totals, availability, no double booking | ✅ Working **inside one browser** | Shared database so all customers and devices see the same calendar |
| My appointments: lookup by first name + last name + phone, cancellation | ✅ Working inside one browser (rate limit per browser) | Server function + `find_my_appointments` RPC, rate limit per IP (customers on other devices) |
| Dashboards, schedules, services, cash, daily closing, finances | ✅ Working on the demo data in this browser | Real persistence; Yusuf and Besir on their own phones see the same data |
| Customer reviews (submit without booking code, moderate, averages) | ✅ Working inside one browser | `reviews` table + `submit_review` behind a server function with CAPTCHA and IP rate limit + RLS (drafted, not run). **Until then a review written on one device is not seen on others** |
| Availability (No bookings, barber ON/OFF) | ✅ Working inside one browser: the customer calendar and the booking function honour it | `availability_rules` table + RLS + checks in `create_booking` (drafted, not run). **Until then a rule set on Yusuf's phone does not reach customers on other devices** |
| Daily cash closing | ✅ Working inside one browser, owner only | `daily_closings` table + `confirm_daily_closing` RPC (drafted, not run) |
| Staff login, Remember me, Logout | ⚠️ Demo only (not secure): the policy and flows work | Supabase Auth (same policy, real tokens) |
| Besir sees only his own data / cannot change availability or close the day | ✅ Data is filtered **before** it reaches his screen and every action re-checks the role (not just hidden buttons) — but it all runs in the browser, so it is **not real security** | Enforced in the database with **Row Level Security** (prepared in `supabase/migrations`, tested locally — not connected yet; see [docs/supabase](docs/supabase/README.md)) |
| Contact form | ⚠️ Shows a confirmation only, nothing is sent | Server function / email |
| Booking confirmation email | ➖ Removed from the booking flow (no email is asked). Function kept, used only by the owner's resend for old bookings with an email | Optional |
| SMS confirmations | ❌ Not built | Optional, Phase 2+ |
| Instagram / TikTok | ✅ Links to the official profiles (footer + *Follow our work*) | — |

Clearing browser data, or switching browser or device, starts again from the sample data. The demo data can be reset in *Settings*.

## Placeholders to replace before going live

**Location:** one central setting, `site.location` in `src/data/site.ts`: the official Apple Maps link (`https://maps.apple/p/br4HFrJd80pVoX`) and `address: 'Nikola Parapunov 76'` — the place name Apple Maps itself gives for that link (coordinates 41.796180, 20.909517); no city or postal code was given, so none is shown. Every *Get directions* / *Open in Apple Maps* link (Find us, map card, footer, menu) and the confirmation email use it; the address text itself also links to Apple Maps. No map is embedded (the map card is a decorative graphic that opens Apple Maps).

`src/data/site.ts` still has the **template's phone number** (+31 …), which is not Yusuf Barber's (the Instagram and TikTok links are the real ones). The template's rating and sample reviews were removed: ratings now come only from real, approved reviews. The other figures in the *Club* section (years, haircuts) are still template numbers. Set the real ones, then set `demoContent: false`.

## Project structure

```
src/
  App.tsx, main.tsx          website + routing (/admin and /staff-login load lazily)
  sections/                  website sections (unchanged design)
  booking/                   booking panel, steps, summary, "My appointments"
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
src/lib/supabase.ts, src/supabase/  Supabase mode (client, auth, dashboard store, public services) — off without env values
supabase/                    migrations, seeds, local tests (tests/, tests/e2e/); old drafts in supabase/archive/
promo/                       promotional-video tooling (not part of the website; not in the ZIP)
```

The demo backend sits behind `src/demo/*` and `src/admin/data/store.tsx`; the Supabase versions implement the same interfaces (`src/supabase/*`), so the screens stay as they are. Which one runs is decided at build time (docs/supabase/FRONTEND_INTEGRATION.md).
