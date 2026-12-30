# Booking system

Files: `010_booking_functions.sql` (+ rules from `009`). Same behaviour as the current website
(`src/demo/bookings.ts`), now enforced on the server.

## Customer data

First name, last name, phone. **No email, no account, no booking code.** The internal `appointments.reference`
("YB-XXXXXXXX") exists for the shop only and is never needed by the customer.

## Public functions

| Function | Returns | Notes |
| --- | --- | --- |
| `get_booking_settings()` | timezone, window, cancellation hours, lead, step | for the widget |
| `get_bookable_days(barber, from?, to?)` | day, bookable, reason (`closed` / `barber_off` / `not_working`) | the calendar |
| `get_available_slots(barber, date, service_ids[])` | slot_start, slot_end | free start times |
| `create_booking(barber, service_ids[], start, first, last, phone, lang?)` | start, end, barber, duration, total | creates the booking |
| `find_my_appointments(first, last, phone)` | id, times, barber, services, total, status, can_cancel | "My appointments" |
| `cancel_my_appointment(id, first, last, phone)` | `'cancelled'` or a refusal | identity re-checked |

## Validation in `create_booking`

1. Names: 1–40 characters, letters/spaces/`.'’-` only; phone: 7–15 digits, `+ ( ) -` and spaces allowed.
2. Rate limits (address and phone).
3. Services: known, active, with a duration, no duplicates, ≤ 10 → total duration and price from the **database**, never from the browser.
4. Per-barber transaction lock (`pg_advisory_xact_lock`), then `check_slot`:
   - at least `lead_minutes` (30) ahead, within `booking_window_days` (21), on the 15-minute grid;
   - global restriction (`closed`) and barber OFF (`barber_off`);
   - inside working hours − breaks − time off (`outside_hours`);
   - not overlapping a non-cancelled appointment, including `buffer_minutes` (`slot_taken`).
5. Customer found or created (same normalised first + last name and the same phone number in any format:
   `+389 70 555 111` = `070 555 111` = `00389 (0)70-555-111`).
6. Insert appointment (status `booked`, source `online`) + its services with the price at booking time; audit record.

## Overlap / race protection (two layers)

- **Lock:** two bookings for the same barber run one after the other inside the database.
- **Exclusion constraint** `appointments_no_overlap`: even without the lock, PostgreSQL refuses overlapping non-cancelled
  appointments of one barber (error 23P01 → `slot_taken`).
- Tested with 8 simultaneous connections booking the same slot: exactly 1 succeeds, 7 get `slot_taken`.
- Only `cancelled` frees time; `no_show` keeps it (same as the dashboards).

## Lookup and cancellation

- `find_my_appointments` returns only appointments of customers matching **all three** values (accent- and case-insensitive
  names, phone in any format), last 12 months + upcoming, at most 50. No match → no rows.
- `can_cancel` = status booked/confirmed, not paid, and more than `cancellation_hours` before the start (0 = until it starts).
- `cancel_my_appointment` locks the row and re-checks identity and rules; returns `cancelled`, `not_found`,
  `already_cancelled`, `not_cancellable` or `too_late`. Another person's appointment answers `not_found`.

## Staff functions

- `set_appointment_status(id, status)` — the dashboard's manual moves: cancel (before start; owner any time while unpaid),
  no-show (after start, unpaid), undo no-show → confirmed; owner can re-open a cancelled booking if the time is still free.
  Paid appointments are locked. Besir only for his own appointments.
- `staff_create_appointment(...)` — **owner only** (as in the dashboard): phone or walk-in, any free time inside working
  hours, also today and on "No bookings" days (that restriction is for online customers).
- `reschedule_appointment(...)` — owner only; not for cancelled or paid appointments.

## Mapping from the current frontend

| Website today (`src/demo`, `src/admin/data/store.tsx`) | Supabase |
| --- | --- |
| `getSlots`, `checkTime` | `get_available_slots`, `check_slot` (inside `create_booking`) |
| `createBookingNow` | `create_booking` |
| `findMyAppointments`, `cancelByCustomer` | `find_my_appointments`, `cancel_my_appointment` |
| `setStatus` | `set_appointment_status` |
| `createAppointment`, `updateAppointment` | `staff_create_appointment`, `reschedule_appointment` |
| `updateClient` | direct `update` on `customers` (owner, RLS) |
