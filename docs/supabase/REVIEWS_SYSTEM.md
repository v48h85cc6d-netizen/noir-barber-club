# Customer reviews

File: `012_reviews.sql`.

## Submitting — `submit_review(barber, name, rating, comment?, lang?, category_ratings?)`
- No booking code, no account. A review is a **customer-submitted opinion**; nothing marks it as a verified visit.
- Name 2–40 characters (letters and `.'’-`), rating 1–5, comment ≤ 1000 characters, optional category ratings
  (quality, professionalism, communication, overall: 1–5).
- Returns `submitted`, `links` (comment or name contains a link, email address or phone number) or `duplicate`
  (same barber within 24 h from the same network address or under the same name). Malformed input raises `invalid`.
- 3 attempts per hour per address (refusals count too) → `rate_limited`.
- The website's extra client checks stay (honeypot field, minimum fill time).
- New reviews are `pending` and not public.

## Public display
- `get_public_reviews(barber?, limit?)` — approved only; a hidden comment is returned empty (`comment_hidden = true`, stars still count).
- `get_review_stats()` — count, average and 1–5 distribution per active barber, approved only.
- No customer ids or hashes are ever returned.

## Moderation — `moderate_review(id, action, note?)` (Yusuf only)
Actions: `approve`, `reject`, `hide_comment`, `show_comment`, `delete`. Every step writes `review_moderation_log`
(previous/new status, note, who, when; a snapshot on delete). The log is insert-only and keeps the review id even after deletion.

## Who sees what
| | Visitor | Besir | Yusuf |
| --- | --- | --- | --- |
| Approved reviews | all (public functions) | **his own** (`get_my_reviews`) | all |
| Pending / rejected | — | — | all (`select` on `reviews`) |
| Moderate | — | refused | yes |
