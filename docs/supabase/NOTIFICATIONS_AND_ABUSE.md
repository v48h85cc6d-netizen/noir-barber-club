# Notifications, CAPTCHA and rate limiting — what is active, what is not

**Nothing here sends SMS or email today.** This page lists the real state and the options. Nothing was invented.

## Notifications
| Channel | State in Supabase mode | Notes |
| --- | --- | --- |
| Booking confirmation on screen | **active** | the confirmation step + "My appointments" (name + phone) |
| Email to customers | **not active** | online booking asks no email. The old Netlify function `booking-confirmation` (Resend) is only reachable from the demo dashboard's resend panel, which is hidden in Supabase mode. It sends nothing unless `RESEND_API_KEY` is set in Netlify. |
| SMS to customers (confirmation / reminder) | **not built** | needs an SMS provider account + a server-side sender (e.g. a Supabase Edge Function or a Netlify Function with the provider secret, triggered by the `notifications` table or a schedule). Not written. |
| Notify Yusuf/Besir of a new booking | **not built** | today they see it in the dashboard (refresh every 30 s). Options later: email to the shop, web push, or Supabase Realtime in the dashboard. |
| `public.notifications` table | exists, unused | ready as an outbox for a future sender (DATABASE_SCHEMA.md) |
| Staff password emails | Supabase Auth's built-in mailer | only for emails you trigger from the dashboard; the website has no reset page, so set passwords in the dashboard |

### If phone verification (SMS OTP) is wanted later
Not required by the current design (lookup = first name + last name + phone, protected by server rate limits).
If you want customers to prove the phone number with a code:
- Supabase Auth's phone provider sends OTP codes through an SMS provider you configure in the dashboard
  (supported: Twilio, Twilio Verify, MessageBird, Vonage, TextLocal). Costs per SMS; check delivery to +389 numbers.
- The website would need a new "send code / enter code" step in booking and "My appointments", and the lookup
  function would need to accept the verified session instead of name + phone. **Not built**; a design change.

## Abuse protection — active today (database side, cannot be bypassed from the browser)
| Function | Limit | Counted by |
| --- | --- | --- |
| `create_booking` | 6 / hour per network address, 4 / hour per phone | `private.rate_events` (failed attempts count too) |
| `find_my_appointments` | 8 / 10 min per address **and** per phone | failed guesses count |
| `cancel_my_appointment` | 10 / 10 min | |
| `submit_review` | 3 / hour per address; links / phone numbers / emails refused; duplicates refused | |
| Booking overlap | lock + exclusion constraint (race-tested: 8 parallel → 1 booking) | |
| Staff sign-in | Supabase Auth's own rate limits (dashboard → Authentication → Rate Limits) | |

Browser side (convenience only): review form honeypot + "too fast" check, booking slide-to-confirm.

**Must be verified on the real project (INTEGRATION_TESTING.md B4):** which header carries the visitor's address
into `private.client_address()` (it reads `cf-connecting-ip`, then `x-real-ip`, then the first `x-forwarded-for`).
If every request arrives with the same address, all visitors would share one limit → adjust the function.

## CAPTCHA — not active
- **Staff login:** Supabase Auth supports hCaptcha and Cloudflare Turnstile. If you enable it in the dashboard
  (Authentication → Attack Protection), the login form must send a `captchaToken` with `signInWithPassword` —
  **the current form does not**, so enabling it now would block Yusuf and Besir. Add the widget first.
- **Public booking / lookup / reviews:** Supabase's Auth CAPTCHA does not cover database functions. A CAPTCHA there
  needs a server step that verifies the token (Edge Function) before calling the function. Not built; the rate limits
  above are the protection. Recommended only if abuse is actually seen.
