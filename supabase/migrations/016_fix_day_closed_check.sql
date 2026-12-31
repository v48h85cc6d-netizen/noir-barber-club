-- 016 — Fix: staff could still record cash for a day Yusuf had closed once (revision 1).
-- In 011, `private.latest_closing(...) is not null` tested the whole row, and in PostgreSQL a row
-- "is not null" only when EVERY column is non-null; a first closing has supersedes = null, so the
-- lock only worked after a correction. Found by the local end-to-end test (supabase/tests/e2e).
-- Same function as in 011, with the check on the closing's id.
create or replace function public.record_cash_payment(p_appointment uuid, p_amount_mkd int)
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
  if me.role <> 'owner' and (private.latest_closing(private.local_date(a.starts_at))).id is not null then perform private.deny('day_closed'); end if;
  if p_amount_mkd is null or p_amount_mkd < 1 or p_amount_mkd >= 1000000 then perform private.fail('amount'); end if;
  insert into public.payments (appointment_id, amount_mkd, method, recorded_by, recorded_by_name, recorded_by_role)
  values (a.id, p_amount_mkd, 'cash', me.user_id, me.username, me.role)
  returning id into pid;
  update public.appointments set status = 'completed' where id = a.id;
  perform private.audit('payment.cash', 'payments', pid::text, jsonb_build_object('reference', a.reference, 'amount_mkd', p_amount_mkd, 'barber', a.barber_id));
  return pid;
end $$;
-- (create or replace keeps the grants from 015: execute for authenticated only)
