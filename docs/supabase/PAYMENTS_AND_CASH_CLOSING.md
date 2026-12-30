# Cash payments, revenue and daily cash closing

File: `011_payments_and_cash_closing.sql`. **Cash only** (`payments.method` can only be `cash`).

## Recording cash — `record_cash_payment(appointment, amount)`
- Yusuf for both barbers; Besir only for his own appointments.
- Only after the appointment has started; never for cancelled or no-show; never twice (row lock + unique index).
- Besir cannot record cash for a day Yusuf has already closed (Yusuf still can — the summary then shows the new expected total).
- Recording the cash marks the visit `completed` (there is no separate Finish step).

## Undo — `void_cash_payment(appointment, reason)` (owner only)
The payment is **not deleted or edited**: it gets `voided_at`, `voided_by`, `void_reason`; the appointment returns to unpaid.
Cash can then be recorded again — the history shows both records. A trigger refuses any other update and every delete,
even from the database admin.

## What counts as revenue
Only **non-voided cash payments**, on the **business date of the appointment** (Europe/Skopje), as in the dashboards.
Unpaid (time passed, no cash), scheduled, cancelled and no-show appointments never count.

## Reports
| Function | Owner | Besir |
| --- | --- | --- |
| `revenue_report(from, to, 'day'|'week'|'month')` | every barber + a total row (`barber_id` null) | only his own rows, no total |
| `payment_history(from, to)` | all payments incl. voided | only his own |
| `get_day_cash_summary(date)` | expected cash, revenue per barber, paid/unpaid/scheduled/cancelled/no-show counts, latest closing | refused |

## Daily cash closing — `confirm_daily_closing(date, actual, notes, correction)` (owner only)
- Expected cash, revenue per barber and counts are **recomputed from the payment records** at that moment — never taken from the screen.
- Stores actual counted cash, `difference = actual − expected`, notes, who and when.
- One closing per day; a later change must be a **correction with a note** → new revision that points to the previous one.
  Earlier revisions are kept forever (insert-only; trigger refuses update/delete).
- Future days cannot be closed.
- **Never** changes payment records to make the cash balance — a difference stays visible.

## Tested (example day)
400 + 200 (Yusuf) + 350 (Besir) recorded, one unpaid, one cancelled, one no-show → expected 950, Yusuf 600 / Besir 350;
closing with 900 counted → difference −50; second closing refused; correction without note refused; correction with note →
revision 2, revision 1 kept; Besir blocked on the closed day; void keeps the record and lowers expected cash; payments
cannot be edited or deleted.
