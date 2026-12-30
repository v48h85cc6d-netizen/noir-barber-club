# Database schema

PostgreSQL (Supabase). Schemas: `public` (exposed through the API, every table has row-level security),
`private` (NOT exposed: helpers, rate limits, install-time salt), `auth` / `storage` (Supabase's own).
Times are `timestamptz`; "business date" = the date in `business_settings.timezone` (Europe/Skopje).
Money is whole MKD (`int`). Source of truth: `supabase/migrations/`.

## Relationships

```
auth.users 1─1 staff_profiles ─0..1→ barbers
barbers 1─* barber_working_hours / barber_breaks / barber_time_off / barber_availability / reviews
customers 1─* appointments *─1 barbers
appointments 1─* appointment_services *─1 services
appointments 1─* payments          (at most ONE non-voided)
services 1─* service_price_history
daily_cash_closings ─supersedes→ daily_cash_closings (revision chain)
booking_restrictions                (global, no FK)
review_moderation_log.review_id     (plain id, survives deletion)
audit_log, notifications            (append-only logs)
```

## Enum types (001)

| Type | Values |
| --- | --- |
| `staff_role` | `owner`, `staff` (the website code calls the staff role `barber`) |
| `appointment_status` | `booked`, `confirmed`, `arrived`, `in_chair`, `completed`, `no_show`, `cancelled` |
| `booking_source` | `online`, `phone`, `walk_in` |
| `cancelled_by_kind` | `customer`, `owner`, `staff` |
| `rule_type` / `rule_effect` | `date`, `weekly` / `off`, `on` |
| `review_status` | `pending`, `approved`, `rejected` |
| `review_action` | `approve`, `reject`, `hide_comment`, `show_comment`, `delete` |
| `notification_channel` / `notification_status` | `email`, `sms` / `queued`, `sent`, `failed`, `not_configured`, `cancelled` |

## Tables

### business_settings (002) — one row, `id = 1`
`business_name`, `timezone` (Europe/Skopje), `currency` (MKD only), `booking_window_days` (21, 1–120),
`cancellation_hours` (0 = until start, ≤ 72), `buffer_minutes` (0–30), `lead_minutes` (30), `slot_step_minutes` (15),
`updated_at`, `updated_by`.

### barbers (002) — public profiles
`id` text PK (`yusuf`, `besir`), `display_name`, `years_experience`, `bio`, `specialty`, `instagram`,
`phone` (**staff-only column**), `photo_path` (path in bucket `barber-photos`), `active`, `sort_order`, timestamps.

### staff_profiles (002) — login → role
`user_id` PK → `auth.users` (cascade), `username` (unique, case-insensitive), `email` (lower-case, unique),
`role` `staff_role`, `barber_id` → barbers (unique; required for `staff`), `active`, timestamps.
Trigger `staff_profiles_guard`: nobody changes their own role/active/barber; there is always ≥ 1 active owner.

### services (002) and service_price_history (002)
`services`: `id` text PK (same ids as the website), `category` (haircuts/beard/care), `name`, `duration_minutes`
(null = listed but not bookable), `price_mkd`, `active`, `sort_order`, timestamps.
`service_price_history`: one row per price/duration change (trigger, 014): `service_id`, `price_mkd`,
`duration_minutes`, `changed_at`, `changed_by`.

### customers (002) — private
`id` uuid, `first_name`, `last_name`, `phone`, generated `phone_norm` / `first_norm` / `last_norm`
(digits only / lower-case without accents), `email` (optional, only older bookings), `notes` (staff only), timestamps.
Unique person = (`phone_norm`, `first_norm`, `last_norm`).

### barber_working_hours, barber_breaks, barber_time_off (002)
Hours: PK (`barber_id`, `weekday` 0 = Sunday…6), `starts`, `ends`; no row = not working.
Breaks: weekly (`weekday`, `starts`, `ends`). Time off: `from_date`–`to_date`, whole days or `starts`–`ends`
on each of those days, `reason`.

### appointments (003)
`id` uuid, `reference` (internal "YB-XXXXXXXX", unique, never asked from customers), `customer_id`, `barber_id`,
`starts_at`, `ends_at` (= start + duration, checked), `duration_minutes`, `total_price_mkd`, `status`, `source`,
`note`, `lang`, timestamps, `created_by` (staff; null = online), `cancelled_at` / `cancelled_by_kind` /
`cancelled_by` / `cancelled_by_name` (set exactly when status = cancelled).
**Constraint `appointments_no_overlap` (006):** exclusion over (`barber_id`, [`starts_at`, `ends_at`)) for every
status except `cancelled` — PostgreSQL itself refuses a double booking.

### appointment_services (003)
PK (`appointment_id`, `position`), `service_id`, `price_mkd`, `duration_minutes` — the price/duration **at booking time**.

### payments (003) — cash only
`id`, `appointment_id`, `amount_mkd` (1–999 999), `method` = `cash`, `received_at`, `recorded_by` / `_name` / `_role`,
`voided_at`, `voided_by`, `voided_by_name`, `void_reason`. Unique index: one non-voided payment per appointment.
Trigger: no delete; the only update allowed is voiding once.

### daily_cash_closings (003) — owner, insert-only
`business_date`, `revision` (1, 2…), `supersedes` → previous revision, `expected_mkd` (recomputed from payments),
`actual_mkd` (counted), generated `difference_mkd`, `revenue_by_barber` jsonb, `paid_count`, `unpaid_count`,
`cancelled_count`, `no_show_count`, `notes`, `confirmed_by`, `confirmed_by_name`, `confirmed_at`. Unique (`business_date`, `revision`).

### booking_restrictions (004) — A. global "No bookings"
`rule_type` date|weekly, `rule_date` or `weekdays` smallint[], `effect` off|on (`on` only for one date),
`enabled`, `note`, created/updated at/by. One one-time rule per date; enabled weekly rules may not share a weekday.

### barber_availability (004) — B. barber ON/OFF
Same columns + `barber_id`. Uniqueness and weekday rules per barber.

### reviews (005)
`barber_id`, `author_name`, `rating` 1–5, `category_ratings` jsonb (quality/professionalism/communication/overall 1–5),
`comment` ≤ 1000, `lang`, `status`, `comment_hidden`, `submitter_hash` (salted hash, never shown), `created_at`,
`moderated_at`, `moderated_by`.

### review_moderation_log (005) — insert-only
`review_id`, `barber_id`, `action`, `previous_status`, `new_status`, `note`, `snapshot` (on delete), `actor`, `actor_name`, `at`.

### notifications (005) — prepared, unused
`appointment_id`, `channel`, `template`, `recipient_masked`, `status`, `provider`, `provider_message_id`, `error`,
`attempts`, `created_at`, `sent_at`. Nothing writes to it yet (no provider; customers give no email).

### audit_log (005) — insert-only
`at`, `actor`, `actor_name`, `actor_role` (owner/staff/customer/system), `action`, `entity`, `entity_id`, `details` jsonb.

### private.rate_events, private.app_secrets (005)
Rate-limit events (`bucket`, salted `key_hash`, `at`) and the install-time random `hash_salt`. Not reachable through the API.

## Functions (overview — details in the topic documents)

| Group | Functions |
| --- | --- |
| Public (anon) | `get_booking_settings`, `get_bookable_days`, `get_available_slots`, `create_booking`, `find_my_appointments`, `cancel_my_appointment`, `submit_review`, `get_public_reviews`, `get_review_stats` |
| Staff + owner | `my_staff_profile`, `set_appointment_status`, `record_cash_payment`, `revenue_report`, `payment_history`, `get_my_reviews`, `update_my_barber_profile` |
| Owner only | `staff_create_appointment`, `reschedule_appointment`, `void_cash_payment`, `get_day_cash_summary`, `confirm_daily_closing`, `moderate_review`, `set_booking_day`, `set_barber_day`, `anonymize_customer` |
| Private | role checks (`is_owner`, `is_staff`, `my_barber_id`, `current_staff`), rules (`shop_closed`, `barber_off`, `work_windows`, `check_slot`), `rate_limit`, `audit`, `link_staff_account` (installer only) … |

All `security definer` functions have `search_path = ''` and fully qualified names (checked by a test).
