# Yusuf Barber — website, online booking and dashboards (Phase 1)

A barbershop website with guest online booking, an owner dashboard for Yusuf, and a barber dashboard for Besir. Five languages: Shqip, Македонски, Türkçe, English, Deutsch.

> **Phase 1 is a frontend demo.** All data (bookings, customers, payments, schedules) is kept **in the visitor's browser** (`localStorage`). Nothing is sent to a server, and nothing is shared between devices. Phase 2 connects Supabase. See [docs/PHASE2_SUPABASE.md](docs/PHASE2_SUPABASE.md).

## Install and start

Requirements: **Node.js 20 or newer** (tested with Node 22) and npm.

```bash
npm install        # install dependencies
npm run dev        # development server → http://localhost:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build locally
npm test           # rule tests: booking, availability, cancellation, revenue, permissions
npm run lint       # oxlint
```

No environment variables are needed for Phase 1. `.env.example` only lists the names Phase 2 will use.

## Pages

| URL | What |
| --- | --- |
| `/` | Website (hero, about, booking, barbers, services, gallery, reviews, visit, contact) |
| `/?book=1` | Opens the booking panel |
| `/?manage` or `/?manage=YB-XXXXXXXX` | Opens “My booking” (find / cancel a booking) |
| `/?lang=sq` · `mk` · `tr` · `en` · `de` | Opens the site in that language |
| `/staff-login` | Staff sign-in (Yusuf and Besir) |
| `/admin/owner/…` | Owner dashboard (Yusuf) |
| `/admin/barber/…` | Barber dashboard (Besir) |

## Demo staff logins

These exist only in the demo data in the browser and are **not secure** (password digests in `localStorage`). They will be replaced by Supabase Auth in Phase 2.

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
1. Your details: first name, last name, phone
2. Services: multi-select, with the total price and duration calculated automatically
3. Barber: Yusuf or Besir
4. Date and time: only free times are offered
5. Summary → **Confirm booking**
6. Confirmation with a unique reference (`YB-XXXXXXXX`) and a private 6-character manage code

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
| Staff login | ⚠️ Demo only (not secure) | Supabase Auth |
| Besir sees only his own data | ✅ Data is filtered **before** it reaches his screen (not just hidden) | Enforced in the database with **Row Level Security** |
| Contact form | ⚠️ Shows a confirmation only, nothing is sent | Server function / email |
| SMS or email confirmations | ❌ Not built | Optional, Phase 2+ |

Clearing browser data, or switching browser or device, starts again from the sample data. The demo data can be reset in *Settings*.

## Placeholders to replace before going live

`src/data/site.ts` still has the **template's address, phone, rating and social links**, which are not Yusuf Barber's. Set the real ones, then set `demoContent: false`. Review texts in `src/i18n/*.ts` are samples and are labelled as such on the site.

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
  data/                      site details, services, barbers, gallery
scripts/                     rule tests (npm test)
docs/                        Phase 2 plan and draft schema
supabase/                    OLD schema from the earlier NOIR project — not used, superseded (see docs)
promo/                       promotional-video tooling (not part of the website; not in the ZIP)
```

The whole demo backend sits behind `src/demo/*` and `src/admin/data/store.tsx`. Phase 2 replaces those modules with Supabase calls, and the screens stay as they are.
