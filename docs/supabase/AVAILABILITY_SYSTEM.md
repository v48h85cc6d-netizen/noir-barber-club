# Availability — two separate systems

Files: `004_availability_tables.sql`, `009_availability_functions.sql`.

| | A. Global booking availability | B. Individual barber availability |
| --- | --- | --- |
| Table | `booking_restrictions` | `barber_availability` |
| Meaning | customers cannot make **new online** bookings on that date | that barber is **OFF**: cannot be booked online |
| Means a barber is off? | **No** | Yes, only that barber |
| Who changes it | Yusuf only | Yusuf only (for himself and for Besir) |
| Besir | no access | reads his own rules |
| Existing appointments | untouched | untouched |

Both support a **one-time date** and **recurring weekdays** (e.g. every Monday and Tuesday).

## Evaluation (same as the dashboard)
1. An enabled one-time rule for that date wins: `off` closes, `on` re-opens that single date.
2. Otherwise an enabled weekly rule that contains the weekday → closed / OFF.
3. Otherwise open.

## Integrity
- At most one one-time rule per date (per barber for B).
- Enabled weekly rules of the same scope may not share a weekday → `rule_conflict`.
- Weekly rules are always `off`; `on` is only for one date.
- `created_by` / `updated_by` filled automatically; every change audited.

## How Yusuf changes it
- **Day toggle:** `set_booking_day(date, closed, note)` and `set_barber_day(barber, date, off, note)` — exactly the dashboard's
  behaviour: keeps at most one one-time rule; if the wanted state equals what the weekly rules give, the exception is removed
  instead of stacking rules.
- **Weekly rules and edits:** direct insert / update / delete on the two tables (RLS: owner only), e.g.
  `insert into booking_restrictions (rule_type, weekdays, note) values ('weekly', '{1,2}', 'Closed Mon+Tue');`
- Re-open: delete or disable the rule, or a one-time `on` for one date.

## Effect on booking
`check_slot` refuses `closed` (A) and `barber_off` (B) for online bookings; `get_available_slots` returns nothing;
`get_bookable_days` shows the reason. Owner bookings by phone/walk-in may still be placed (decision stays with Yusuf).
Working hours, weekly breaks and time off (`barber_working_hours`, `barber_breaks`, `barber_time_off`) further limit the times.

## Tested
One-time closure, weekly closure, one-time re-open, closing again removes the exception, existing appointments kept,
Besir OFF while Yusuf stays bookable, Besir cannot change either system (functions and direct writes refused).
