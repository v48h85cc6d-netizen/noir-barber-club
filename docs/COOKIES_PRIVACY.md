# Cookie consent & privacy pages

**Status:** working on the public website (tested 30 Dec 2026 in Chromium, iPhone 13 and desktop emulation). **This is not a legal opinion, and no compliance with the GDPR or any other law is claimed.** Have the texts checked by a lawyer before relying on them.

## What was audited

| Item | Finding |
| --- | --- |
| Analytics / marketing / ads / tag managers / pixels | **None** in the code or `index.html` |
| Cookies (`document.cookie`) | **None** set by the website |
| Fonts | self-hosted (`@fontsource`), no Google Fonts |
| Third-party loading | **Unsplash** images (`images.unsplash.com`) for some photos; Netlify hosting |
| External links only (no loading) | Apple Maps, Instagram, TikTok, `tel:` / `mailto:` |
| Browser storage | listed in the table on `/cookies` (`src/legal/docs/types.ts → STORAGE_ITEMS`) |
| Background music | self-hosted MP3, nothing stored |

## How it works

- `src/lib/consent.ts` is the only gate. Categories: necessary (always), functional, analytics, marketing — all optional ones **off** until the visitor chooses.
- The record `yb.consent` holds: the three switches, the ISO time, `CONSENT_VERSION`, and how the choice was made. No name, IP or other personal data. Valid 12 months; a new version or an older record asks again.
- **Functional (real today):** the website language is kept across visits only with functional consent; otherwise in `sessionStorage` (until the tab closes), and any long-term copy is removed at once.
- **Analytics / marketing:** none installed. `VITE_ANALYTICS_SCRIPT_URL` / `VITE_MARKETING_SCRIPT_URL` (or `registerOptionalService()` in code) register a service that is injected only after consent. Withdrawing a category deletes cookies (the site has none of its own) and reloads the page if that service already ran.
- Banner: after the intro animation, bottom card (not full screen), *Reject optional cookies* and *Accept all* equally prominent, *Customize preferences* opens the settings. The footer has *Privacy Policy · Cookie Policy · Terms and Conditions · Cookie settings* on every public page. Staff dashboards and `/login` show no banner (only necessary storage).
- Pages `/privacy`, `/cookies`, `/terms` (`src/legal/`), in sq, mk, tr, en, de; loaded only when opened; Netlify routes in `public/_redirects`.

## Tested (E2E, real network requests counted)

A build with two fake test scripts as analytics and marketing:
- before any choice: 0 requests, no consent stored, language only in sessionStorage; booking works;
- Reject: 0 requests, record stored, no banner after reload;
- Accept all: both scripts load; language kept long-term;
- Customize: all switches start off; analytics only → only the analytics script loads;
- reopen from the footer: shows the current state and date; withdraw analytics → page reloads, script gone, its test cookie deleted; Reject from the settings → nothing loads;
- 13-month-old record and an old version → asked again;
- owner login and a full booking + "My appointments" work after Reject;
- legal pages: all three in all five languages, contact details filled in, direct URLs return 200.

## Still required (legal / provider configuration)

1. **Business details:** the legal name of the business / owner, registration details if any, and the **real phone number** (`site.phone` is still the template placeholder `+31 20 123 4567`). The pages use `src/data/site.ts`.
2. **Legal review** of the three documents for the law that applies to the shop (North Macedonia's personal data protection law, and the GDPR where it applies).
3. **Netlify:** check Netlify's data processing terms and log retention for this site, and whether a data processing agreement is needed.
4. **Unsplash images:** visitors' browsers contact Unsplash. To avoid this third party, replace those photos with self-hosted files (then remove the Unsplash lines from the policies).
5. **Before adding any analytics or marketing tool:** describe it in the Privacy and Cookie Policy (provider, data, retention, transfers), add its storage items to `STORAGE_ITEMS`, raise `CONSENT_VERSION` so everyone is asked again, and set up the provider's own consent / IP settings.
6. **Phase 2 (Supabase):** when bookings go to a server, rewrite section 2 (*Current technical status*), the retention periods and the providers (Supabase, region) before going live.
7. **Resend:** if confirmation emails are used again, add the provider's terms and the email address to the data list.
