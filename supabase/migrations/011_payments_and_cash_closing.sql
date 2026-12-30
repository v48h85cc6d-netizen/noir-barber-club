-- 011 — Cash payments, revenue reports, daily cash closing
-- Rules (as in the dashboards):
--   * Cash only. Recording the cash completes the visit. Never twice for one appointment.
--   * Yusuf records for both barbers; Besir only for his own appointments, and not for a day Yusuf closed.
--   * Only after the appointment has started; never for cancelled / no-show bookings.
--   * Revenue = valid (non-voided) cash payments, counted on the appointment's business date.
--     Unpaid, pending, cancelled and no-show appointments never count as collected cash.
--   * An undo VOIDS the payment (owner only, with a reason); the record stays. Payments are never edited
--     to force a cash balance — a difference is recorded in the closing.

create function private.latest_closing(p_date date) returns public.daily_cash_closings
language sql stable security definer set search_path = '' as $$
  select * from public.daily_cash_closings where business_date = p_date order by revision desc limit 1
$$;

create function public.record_cash_payment(p_appointment uuid, p_amount_mkd int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me public.staff_profiles := private.current_staff();
  a public.appointments;
  pid uuid;
begin
  if me.user_id is null then perform private.deny(); end if;
  select * into a from public.appointments where id = p_appointment for update;   -- serialises two taps / two screens
  if a.id is null then perform private.fail('not_found'); end if;
  if me.role <> 'owner' and a.barber_id is distinct from me.barber_id then perform private.deny('not_yours'); end if;
  if exists (select 1 from public.payments p where p.appointment_id = a.id and p.voided_at is null) then perform private.fail('already_paid'); end if;
  if a.status in ('cancelled', 'no_show') then perform private.fail('not_completed'); end if;
  if a.starts_at > now() then perform private.fail('not_started_pay'); end if;
  if me.role <> 'owner' and private.latest_closing(private.local_date(a.starts_at)) is not null then perform private.deny('day_closed'); end if;
  if p_amount_mkd is null or p_amount_mkd < 1 or p_amount_mkd >= 1000000 then perform private.fail('amount'); end if;
  insert into public.payments (appointment_id, amount_mkd, method, recorded_by, recorded_by_name, recorded_by_role)
  values (a.id, p_amount_mkd, 'cash', me.user_id, me.username, me.role)
  returning id into pid;
  update public.appointments set status = 'completed' where id = a.id;
  perform private.audit('payment.cash', 'payments', pid::text, jsonb_build_object('reference', a.reference, 'amount_mkd', p_amount_mkd, 'barber', a.barber_id));
  return pid;
end $$;

-- Owner only. Keeps the record (voided_at, reason); the appointment goes back to "confirmed" (shown as unpaid).
create function public.void_cash_payment(p_appointment uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.staff_profiles := private.current_staff();
  p public.payments;
  ref text;
begin
  if me.user_id is null or me.role <> 'owner' then perform private.deny(); end if;
  if p_reason is null or length(btrim(p_reason)) < 3 then perform private.fail('reason_required'); end if;
  perform 1 from public.appointments where id = p_appointment for update;
  select * into p from public.payments where appointment_id = p_appointment and voided_at is null;
  if p.id is null then perform private.fail('not_paid'); end if;
  update public.payments set voided_at = now(), voided_by = me.user_id, voided_by_name = me.username, void_reason = left(btrim(p_reason), 300)
   where id = p.id;
  update public.appointments set status = 'confirmed' where id = p_appointment returning reference into ref;
  perform private.audit('payment.void', 'payments', p.id::text, jsonb_build_object('reference', ref, 'amount_mkd', p.amount_mkd, 'reason', left(btrim(p_reason), 300)));
end $$;

-- Payment records are append-only: no delete; the only allowed update is voiding once.
create function private.payments_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'payments_are_permanent' using errcode = 'P0001';
  end if;
  if old.voided_at is not null
     or new.voided_at is null
     or (new.id, new.appointment_id, new.amount_mkd, new.method, new.received_at, new.recorded_by, new.recorded_by_name, new.recorded_by_role)
        is distinct from (old.id, old.appointment_id, old.amount_mkd, old.method, old.received_at, old.recorded_by, old.recorded_by_name, old.recorded_by_role) then
    raise exception 'payments_are_permanent' using errcode = 'P0001', hint = 'A payment can only be voided once, with a reason.';
  end if;
  return new;
end $$;
create trigger payments_guard before update or delete on public.payments for each row execute function private.payments_guard();

-- ——— figures of one business day, always recomputed from the payment records ———
create function private.day_figures(p_date date)
returns table (expected_mkd int, revenue_by_barber jsonb, paid_count int, unpaid_count int, scheduled_count int, cancelled_count int, no_show_count int)
language sql stable security definer set search_path = '' as $$
  with day as (
    select a.*, p.amount_mkd as paid
    from public.appointments a
    left join public.payments p on p.appointment_id = a.id and p.voided_at is null
    where private.local_date(a.starts_at) = p_date
  )
  select
    coalesce((select sum(paid) from day), 0)::int,
    (select coalesce(jsonb_object_agg(b.id, coalesce((select sum(paid) from day where day.barber_id = b.id), 0)), '{}'::jsonb) from public.barbers b),
    (select count(*) from day where paid is not null)::int,
    (select count(*) from day where paid is null and status not in ('cancelled', 'no_show') and starts_at <= now())::int,
    (select count(*) from day where paid is null and status not in ('cancelled', 'no_show') and starts_at > now())::int,
    (select count(*) from day where status = 'cancelled')::int,
    (select count(*) from day where status = 'no_show')::int
$$;

-- Owner: the day's numbers before / after closing (expected cash, revenue per barber, counts, last closing).
create function public.get_day_cash_summary(p_date date)
returns table (business_date date, expected_mkd int, revenue_by_barber jsonb, paid_count int, unpaid_count int, scheduled_count int,
               cancelled_count int, no_show_count int, closing jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_owner() then perform private.deny(); end if;
  return query
    select p_date, f.expected_mkd, f.revenue_by_barber, f.paid_count, f.unpaid_count, f.scheduled_count, f.cancelled_count, f.no_show_count,
           (select to_jsonb(c) from public.daily_cash_closings c where c.business_date = p_date order by c.revision desc limit 1)
    from private.day_figures(p_date) f;
end $$;

-- Owner only. One closing per day; a later change is an explicit correction WITH a note, as a new revision.
create function public.confirm_daily_closing(p_date date, p_actual_mkd int, p_notes text default '', p_correction boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me public.staff_profiles := private.current_staff();
  prev public.daily_cash_closings;
  f record;
  cid uuid;
  notes text := left(rtrim(coalesce(p_notes, '')), 1000);
begin
  if me.user_id is null or me.role <> 'owner' then perform private.deny(); end if;
  if p_date is null then perform private.fail('invalid'); end if;
  if p_date > private.local_date(now()) then perform private.fail('future_day'); end if;
  if p_actual_mkd is null or p_actual_mkd < 0 or p_actual_mkd >= 100000000 then perform private.fail('amount'); end if;
  perform pg_advisory_xact_lock(hashtextextended('closing:' || p_date::text, 0));
  prev := private.latest_closing(p_date);
  if prev.id is not null and not p_correction then perform private.fail('already_closed'); end if;
  if prev.id is not null and btrim(notes) = '' then perform private.fail('note_required'); end if;
  select * into f from private.day_figures(p_date);
  insert into public.daily_cash_closings (business_date, revision, supersedes, expected_mkd, actual_mkd, revenue_by_barber,
                                          paid_count, unpaid_count, cancelled_count, no_show_count, notes, confirmed_by, confirmed_by_name)
  values (p_date, coalesce(prev.revision, 0) + 1, prev.id, f.expected_mkd, p_actual_mkd, f.revenue_by_barber,
          f.paid_count, f.unpaid_count, f.cancelled_count, f.no_show_count, notes, me.user_id, me.username)
  returning id into cid;
  perform private.audit(case when prev.id is null then 'closing.confirm' else 'closing.correct' end, 'daily_cash_closings', cid::text,
    jsonb_build_object('date', p_date, 'expected_mkd', f.expected_mkd, 'actual_mkd', p_actual_mkd, 'difference_mkd', p_actual_mkd - f.expected_mkd));
  return cid;
end $$;

create function private.closings_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'closings_are_permanent' using errcode = 'P0001', hint = 'Confirm a correction instead (new revision).';
end $$;
create trigger closings_guard before update or delete on public.daily_cash_closings for each row execute function private.closings_guard();

-- ——— revenue report: day / week / month ———
-- Owner: every barber plus a TOTAL row (barber_id = null).  Staff: ONLY their own barber, no total.
create function public.revenue_report(p_from date, p_to date, p_period text default 'day')
returns table (period_start date, barber_id text, revenue_mkd bigint, payments_count bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.staff_profiles := private.current_staff();
begin
  if me.user_id is null then perform private.deny(); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 or p_period not in ('day', 'week', 'month') then
    perform private.fail('invalid');
  end if;
  return query
    with paid as (
      select a.barber_id as bid, p.amount_mkd, date_trunc(p_period, private.local_date(a.starts_at)::timestamp)::date as ps
      from public.payments p join public.appointments a on a.id = p.appointment_id
      where p.voided_at is null
        and private.local_date(a.starts_at) between p_from and p_to
        and (me.role = 'owner' or a.barber_id = me.barber_id)
    )
    select ps, bid, sum(amount_mkd)::bigint, count(*)::bigint from paid group by ps, bid
    union all
    select ps, null::text, sum(amount_mkd)::bigint, count(*)::bigint from paid where me.role = 'owner' group by ps
    order by 1, 2 nulls last;
end $$;

-- Payment history (owner: all, staff: own) for a date range.
create function public.payment_history(p_from date, p_to date)
returns table (payment_id uuid, appointment_id uuid, reference text, barber_id text, business_date date, amount_mkd int,
               received_at timestamptz, recorded_by_name text, voided_at timestamptz, void_reason text)
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.staff_profiles := private.current_staff();
begin
  if me.user_id is null then perform private.deny(); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then perform private.fail('invalid'); end if;
  return query
    select p.id, a.id, a.reference, a.barber_id, private.local_date(a.starts_at), p.amount_mkd, p.received_at, p.recorded_by_name, p.voided_at, p.void_reason
    from public.payments p join public.appointments a on a.id = p.appointment_id
    where private.local_date(a.starts_at) between p_from and p_to
      and (me.role = 'owner' or a.barber_id = me.barber_id)
    order by p.received_at desc;
end $$;
