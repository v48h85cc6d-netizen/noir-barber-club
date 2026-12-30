-- 009 — Availability rules, working windows, owner day toggles, public calendar
-- Same evaluation as the dashboard (src/demo/bookings.ts ruleState):
--   enabled one-time rule for that date → its effect wins ('off' closes, 'on' re-opens);
--   otherwise an enabled weekly rule containing that weekday → off; otherwise open.

create function private.shop_closed(p_date date) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select r.effect = 'off' from public.booking_restrictions r where r.enabled and r.rule_type = 'date' and r.rule_date = p_date),
    exists (select 1 from public.booking_restrictions r where r.enabled and r.rule_type = 'weekly' and extract(dow from p_date)::smallint = any (r.weekdays)))
$$;
comment on function private.shop_closed(date) is 'Global "No bookings" for customers on that date. Does NOT mean a barber is off.';

create function private.barber_off(p_barber text, p_date date) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select r.effect = 'off' from public.barber_availability r where r.barber_id = p_barber and r.enabled and r.rule_type = 'date' and r.rule_date = p_date),
    exists (select 1 from public.barber_availability r where r.barber_id = p_barber and r.enabled and r.rule_type = 'weekly' and extract(dow from p_date)::smallint = any (r.weekdays)))
$$;

-- The barber's bookable time on a date: working hours − weekly breaks − time off. Empty when not working.
create function private.work_windows(p_barber text, p_date date) returns tstzmultirange
language plpgsql stable security definer set search_path = '' as $$
declare
  dow smallint := extract(dow from p_date)::smallint;
  w tstzmultirange;
begin
  if not exists (select 1 from public.barbers b where b.id = p_barber and b.active) then
    return '{}'::tstzmultirange;
  end if;
  if exists (select 1 from public.barber_time_off t where t.barber_id = p_barber and t.starts is null and p_date between t.from_date and t.to_date) then
    return '{}'::tstzmultirange;
  end if;
  select coalesce(range_agg(tstzrange(private.local_ts(p_date, h.starts), private.local_ts(p_date, h.ends), '[)')), '{}')
    into w from public.barber_working_hours h where h.barber_id = p_barber and h.weekday = dow;
  w := w - coalesce((select range_agg(tstzrange(private.local_ts(p_date, x.starts), private.local_ts(p_date, x.ends), '[)'))
                     from public.barber_breaks x where x.barber_id = p_barber and x.weekday = dow), '{}');
  w := w - coalesce((select range_agg(tstzrange(private.local_ts(p_date, t.starts), private.local_ts(p_date, t.ends), '[)'))
                     from public.barber_time_off t where t.barber_id = p_barber and t.starts is not null and p_date between t.from_date and t.to_date), '{}');
  return w;
end $$;

-- ——— rule integrity (both tables): no two ENABLED weekly rules of one scope share a weekday ———
create function private.availability_rules_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  clash boolean;
begin
  new.weekdays := case when new.weekdays is null then null else (select array_agg(distinct d order by d) from unnest(new.weekdays) d) end;
  if new.rule_type = 'weekly' and new.enabled then
    if tg_table_name = 'booking_restrictions' then
      select exists (select 1 from public.booking_restrictions r
                     where r.rule_type = 'weekly' and r.enabled and r.id <> new.id and r.weekdays && new.weekdays) into clash;
    else
      select exists (select 1 from public.barber_availability r
                     where r.barber_id = new.barber_id and r.rule_type = 'weekly' and r.enabled and r.id <> new.id and r.weekdays && new.weekdays) into clash;
    end if;
    if clash then raise exception 'rule_conflict' using errcode = 'P0001', hint = 'Another recurring rule already covers one of these weekdays.'; end if;
  end if;
  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
create trigger rules_guard before insert or update on public.booking_restrictions for each row execute function private.availability_rules_guard();
create trigger rules_guard before insert or update on public.barber_availability for each row execute function private.availability_rules_guard();

-- ——— owner: set ONE date ON/OFF (same behaviour as the dashboard's day toggle) ———
-- Keeps at most one one-time rule per date. When the wanted state equals what the weekly rules
-- already give, the one-time rule is removed instead of stacking another. Never touches appointments.
create function public.set_booking_day(p_date date, p_closed boolean, p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  weekly_closed boolean;
begin
  if not private.is_owner() then perform private.deny(); end if;
  if p_date is null or p_closed is null then perform private.fail('invalid'); end if;
  delete from public.booking_restrictions where rule_type = 'date' and rule_date = p_date;
  select exists (select 1 from public.booking_restrictions r where r.enabled and r.rule_type = 'weekly'
                 and extract(dow from p_date)::smallint = any (r.weekdays)) into weekly_closed;
  if weekly_closed <> p_closed then
    insert into public.booking_restrictions (rule_type, rule_date, effect, note)
    values ('date', p_date, case when p_closed then 'off' else 'on' end::public.rule_effect, left(btrim(coalesce(p_note, '')), 120));
  end if;
  perform private.audit('availability.shop_day', 'booking_restrictions', p_date::text, jsonb_build_object('closed', p_closed));
end $$;

create function public.set_barber_day(p_barber text, p_date date, p_off boolean, p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  weekly_off boolean;
begin
  if not private.is_owner() then perform private.deny(); end if;
  if p_date is null or p_off is null or not exists (select 1 from public.barbers where id = p_barber) then perform private.fail('invalid'); end if;
  delete from public.barber_availability where barber_id = p_barber and rule_type = 'date' and rule_date = p_date;
  select exists (select 1 from public.barber_availability r where r.barber_id = p_barber and r.enabled and r.rule_type = 'weekly'
                 and extract(dow from p_date)::smallint = any (r.weekdays)) into weekly_off;
  if weekly_off <> p_off then
    insert into public.barber_availability (barber_id, rule_type, rule_date, effect, note)
    values (p_barber, 'date', p_date, case when p_off then 'off' else 'on' end::public.rule_effect, left(btrim(coalesce(p_note, '')), 120));
  end if;
  perform private.audit('availability.barber_day', 'barber_availability', p_barber || ':' || p_date::text, jsonb_build_object('off', p_off));
end $$;

-- ——— public calendar: which days can a customer book this barber online? ———
create function public.get_bookable_days(p_barber text, p_from date default null, p_to date default null)
returns table (day date, bookable boolean, reason text)
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.business_settings := private.settings();
  today date := private.local_date(now());
  d date;
  last_day date;
begin
  if not exists (select 1 from public.barbers b where b.id = p_barber and b.active) then perform private.fail('invalid'); end if;
  d := greatest(coalesce(p_from, today), today);
  last_day := least(coalesce(p_to, today + s.booking_window_days - 1), today + s.booking_window_days - 1, d + 120);
  while d <= last_day loop
    day := d;
    reason := case
      when private.shop_closed(d) then 'closed'
      when private.barber_off(p_barber, d) then 'barber_off'
      when isempty(private.work_windows(p_barber, d)) then 'not_working'
      else null end;
    bookable := reason is null;
    return next;
    d := d + 1;
  end loop;
end $$;
comment on function public.get_bookable_days(text, date, date) is 'Public. Calendar of the next booking_window_days: closed (global) / barber_off / not_working / bookable.';
