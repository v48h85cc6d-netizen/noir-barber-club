-- 010 — Customer booking, appointment lookup, cancellation, staff status changes
-- Mirrors the rules of the current website (src/demo/bookings.ts, src/admin/data/store.tsx).
-- Error tokens (exception message): invalid, no_services, too_soon, beyond_window, closed, barber_off,
-- outside_hours, slot_taken, rate_limited, not_found, already_cancelled, too_late, paid, forbidden …

-- ——— small validators ———
create function private.valid_name(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p is not null and length(btrim(p)) between 1 and 40
     and btrim(p) !~ '[0-9@/\\:;<>{}\[\]_=+*#$%^&|~`"!?,()]'
     and btrim(p) !~ '^[ .''’-]'
$$;

create function private.valid_phone(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p is not null and btrim(p) ~ '^\+?[0-9 ()-]{6,22}$'
     and length(regexp_replace(p, '\D', '', 'g')) between 7 and 15
$$;

-- Same number written with or without country code / leading zero (website: samePhone).
-- Inputs are private.norm_phone() values.
create function private.phone_matches(a text, b text) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when a is null or b is null or length(a) < 6 or length(b) < 6 then false
    when a = b then true
    when length(a) > length(b) then length(b) >= 8 and length(a) - length(b) <= 3 and right(a, length(b)) = b
    else length(a) >= 8 and length(b) - length(a) <= 3 and right(b, length(a)) = a
  end
$$;

-- Duration and price of a list of services (in the order given). Refuses unknown, inactive,
-- duplicate or not-yet-configured (no duration) services.
create function private.services_summary(p_ids text[], out duration int, out total int, out items jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  n int := coalesce(cardinality(p_ids), 0);
begin
  if n = 0 or n > 10 or n <> (select count(distinct x) from unnest(p_ids) x) then perform private.fail('no_services'); end if;
  select sum(s.duration_minutes), sum(s.price_mkd),
         jsonb_agg(jsonb_build_object('service_id', s.id, 'price_mkd', s.price_mkd, 'duration_minutes', s.duration_minutes) order by u.ord)
    into duration, total, items
  from unnest(p_ids) with ordinality u(id, ord)
  join public.services s on s.id = u.id and s.active and s.duration_minutes is not null;
  if coalesce(jsonb_array_length(items), 0) <> n then perform private.fail('no_services'); end if;
end $$;

-- Can this barber take [start, start + duration)? Online (customer) checks are stricter than staff checks:
-- staff may book any free time inside the working hours, also today without notice and on "No bookings" days.
create function private.check_slot(p_barber text, p_start timestamptz, p_duration int, p_ignore uuid default null, p_staff boolean default false)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  s public.business_settings := private.settings();
  d date := private.local_date(p_start);
  today date := private.local_date(now());
  local_min int;
  slot tstzrange := tstzrange(p_start, p_start + make_interval(mins => p_duration), '[)');
  buf interval := make_interval(mins => s.buffer_minutes);
begin
  if p_start is null or p_duration is null or not exists (select 1 from public.barbers b where b.id = p_barber and b.active) then
    return 'invalid';
  end if;
  if not p_staff then
    if p_start < now() + make_interval(mins => s.lead_minutes) then return 'too_soon'; end if;
    if d > today + s.booking_window_days - 1 then return 'beyond_window'; end if;
    local_min := extract(hour from (p_start at time zone s.timezone))::int * 60 + extract(minute from (p_start at time zone s.timezone))::int;
    if local_min % s.slot_step_minutes <> 0 or extract(second from p_start) <> 0 then return 'outside_hours'; end if;
    if private.shop_closed(d) then return 'closed'; end if;
    if private.barber_off(p_barber, d) then return 'barber_off'; end if;
  end if;
  if not (private.work_windows(p_barber, d) @> slot) then return 'outside_hours'; end if;
  if exists (select 1 from public.appointments a
             where a.barber_id = p_barber and a.status <> 'cancelled' and a.id is distinct from p_ignore
               and tstzrange(a.starts_at - buf, a.ends_at + buf, '[)') && slot) then
    return 'slot_taken';
  end if;
  return 'ok';
end $$;

-- Find or create the customer (same person = same normalised first + last name and the same phone).
create function private.upsert_customer(p_first text, p_last text, p_phone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
  pn text := private.norm_phone(p_phone);
begin
  select c.id into cid from public.customers c
   where c.first_norm = private.norm_name(p_first) and c.last_norm = private.norm_name(p_last) and private.phone_matches(c.phone_norm, pn)
   order by c.created_at limit 1;
  if cid is null then
    insert into public.customers (first_name, last_name, phone)
    values (btrim(p_first), btrim(p_last), btrim(p_phone))
    on conflict (phone_norm, first_norm, last_norm) do update set updated_at = now()
    returning id into cid;
  end if;
  return cid;
end $$;

-- ——— public: settings the booking widget needs ———
create function public.get_booking_settings()
returns table (timezone text, booking_window_days int, cancellation_hours int, lead_minutes int, slot_step_minutes int)
language sql stable security definer set search_path = '' as $$
  select timezone, booking_window_days, cancellation_hours, lead_minutes, slot_step_minutes from public.business_settings where id = 1
$$;

-- ——— public: free start times of one barber on one date for the chosen services ———
create function public.get_available_slots(p_barber text, p_date date, p_service_ids text[])
returns table (slot_start timestamptz, slot_end timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.business_settings := private.settings();
  sm record;
  t timestamptz;
begin
  select * into sm from private.services_summary(p_service_ids);
  if p_date is null or private.shop_closed(p_date) or private.barber_off(p_barber, p_date) then return; end if;
  for t in select g from generate_series(private.local_ts(p_date, '00:00'), private.local_ts(p_date, '23:59'), make_interval(mins => s.slot_step_minutes)) g loop
    if private.check_slot(p_barber, t, sm.duration) = 'ok' then
      slot_start := t;
      slot_end := t + make_interval(mins => sm.duration);
      return next;
    end if;
  end loop;
end $$;

-- ——— public: create a booking (no email, no account) ———
create function public.create_booking(
  p_barber text, p_service_ids text[], p_start timestamptz,
  p_first_name text, p_last_name text, p_phone text, p_lang text default null)
returns table (starts_at timestamptz, ends_at timestamptz, barber_id text, duration_minutes int, total_price_mkd int)
language plpgsql security definer set search_path = '' as $$
declare
  sm record;
  verdict text;
  cid uuid;
  aid uuid;
  ref text;
begin
  if not (private.valid_name(p_first_name) and private.valid_name(p_last_name) and private.valid_phone(p_phone)) then
    perform private.fail('invalid');
  end if;
  if p_lang is not null and p_lang not in ('sq', 'mk', 'tr', 'en', 'de') then p_lang := null; end if;
  perform private.rate_limit('booking', private.client_address(), 6, interval '1 hour');
  perform private.rate_limit('booking_phone', private.norm_phone(p_phone), 4, interval '1 hour');
  select * into sm from private.services_summary(p_service_ids);

  -- one booking per barber at a time: the check and the insert cannot interleave with another request
  perform pg_advisory_xact_lock(hashtextextended('booking:' || coalesce(p_barber, ''), 0));
  verdict := private.check_slot(p_barber, p_start, sm.duration);
  if verdict <> 'ok' then perform private.fail(verdict); end if;

  cid := private.upsert_customer(p_first_name, p_last_name, p_phone);
  begin
    insert into public.appointments (customer_id, barber_id, starts_at, ends_at, duration_minutes, total_price_mkd, status, source, lang)
    values (cid, p_barber, p_start, p_start + make_interval(mins => sm.duration), sm.duration, sm.total, 'booked', 'online', p_lang)
    returning id, reference into aid, ref;
  exception when exclusion_violation then
    perform private.fail('slot_taken');
  end;
  insert into public.appointment_services (appointment_id, position, service_id, price_mkd, duration_minutes)
  select aid, ord, x ->> 'service_id', (x ->> 'price_mkd')::int, (x ->> 'duration_minutes')::int
  from jsonb_array_elements(sm.items) with ordinality e(x, ord);
  perform private.audit('appointment.create', 'appointments', aid::text, jsonb_build_object('reference', ref, 'barber', p_barber, 'source', 'online'), 'customer');
  if random() < 0.02 then perform private.prune_rate_events(); end if;

  starts_at := p_start; ends_at := p_start + make_interval(mins => sm.duration);
  barber_id := p_barber; duration_minutes := sm.duration; total_price_mkd := sm.total;
  return next;
end $$;

-- ——— public: "My appointments" by first name + last name + phone (no code, no email) ———
-- Returns only that person's appointments (last 12 months and upcoming). Rate-limited per network
-- address and per phone number. No match → no rows (does not reveal whether the phone exists).
create function public.find_my_appointments(p_first_name text, p_last_name text, p_phone text)
returns table (id uuid, starts_at timestamptz, ends_at timestamptz, barber_id text, barber_name text,
               services jsonb, total_price_mkd int, status public.appointment_status, can_cancel boolean)
language plpgsql security definer set search_path = '' as $$
declare
  s public.business_settings := private.settings();
  pn text := private.norm_phone(p_phone);
begin
  if not (private.valid_name(p_first_name) and private.valid_name(p_last_name) and private.valid_phone(p_phone)) then
    perform private.fail('invalid');
  end if;
  perform private.rate_limit('lookup', private.client_address(), 8, interval '10 minutes');
  perform private.rate_limit('lookup_phone', pn, 8, interval '10 minutes');
  return query
    select a.id, a.starts_at, a.ends_at, a.barber_id, b.display_name,
           (select jsonb_agg(jsonb_build_object('service_id', x.service_id, 'price_mkd', x.price_mkd, 'duration_minutes', x.duration_minutes) order by x.position)
              from public.appointment_services x where x.appointment_id = a.id),
           a.total_price_mkd, a.status,
           (a.status in ('booked', 'confirmed') and a.starts_at > now() + make_interval(hours => s.cancellation_hours)
            and not exists (select 1 from public.payments p where p.appointment_id = a.id and p.voided_at is null))
    from public.appointments a
    join public.customers c on c.id = a.customer_id
    join public.barbers b on b.id = a.barber_id
    where c.first_norm = private.norm_name(p_first_name) and c.last_norm = private.norm_name(p_last_name)
      and private.phone_matches(c.phone_norm, pn)
      and a.starts_at > now() - interval '365 days'
    order by a.starts_at desc
    limit 50;
end $$;

-- ——— public: customer cancels one of their own appointments (identity re-checked here) ———
-- Returns 'cancelled' or the refusal ('not_found', 'already_cancelled', 'not_cancellable', 'too_late').
-- Refusals are RETURNED, not raised, so the attempt still counts for the rate limit (a raised error
-- would roll the rate-limit record back and make guessing free).
create function public.cancel_my_appointment(p_appointment uuid, p_first_name text, p_last_name text, p_phone text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  s public.business_settings := private.settings();
  a public.appointments;
  owner_ok boolean;
begin
  if not (private.valid_name(p_first_name) and private.valid_name(p_last_name) and private.valid_phone(p_phone)) then
    perform private.fail('invalid');
  end if;
  perform private.rate_limit('cancel', private.client_address(), 10, interval '10 minutes');
  perform private.rate_limit('cancel_phone', private.norm_phone(p_phone), 10, interval '10 minutes');
  select * into a from public.appointments where id = p_appointment for update;
  select exists (select 1 from public.customers c where c.id = a.customer_id
                   and c.first_norm = private.norm_name(p_first_name) and c.last_norm = private.norm_name(p_last_name)
                   and private.phone_matches(c.phone_norm, private.norm_phone(p_phone))) into owner_ok;
  if a.id is null or not owner_ok then return 'not_found'; end if;   -- same answer: no information leak
  if a.status = 'cancelled' then return 'already_cancelled'; end if;
  if a.status not in ('booked', 'confirmed') or exists (select 1 from public.payments p where p.appointment_id = a.id and p.voided_at is null) then
    return 'not_cancellable';
  end if;
  if a.starts_at <= now() + make_interval(hours => s.cancellation_hours) then return 'too_late'; end if;
  update public.appointments
     set status = 'cancelled', cancelled_at = now(), cancelled_by_kind = 'customer', cancelled_by = null, cancelled_by_name = 'customer'
   where id = a.id;
  perform private.audit('appointment.cancel', 'appointments', a.id::text, jsonb_build_object('reference', a.reference, 'by', 'customer'), 'customer');
  return 'cancelled';
end $$;

-- ——— staff: status changes (the dashboard's only manual status moves) ———
--   cancelled: before the start (Yusuf: any time while unpaid) · no_show: after the start, while unpaid
--   confirmed: undo a no-show; Yusuf can also re-open a cancelled booking (if the time is still free)
-- Recording the cash marks the visit completed (record_cash_payment, 011). A paid appointment is locked.
create function public.set_appointment_status(p_appointment uuid, p_status public.appointment_status)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.staff_profiles := private.current_staff();
  a public.appointments;
  is_owner boolean;
  allowed public.appointment_status[];
  started boolean;
begin
  if me.user_id is null then perform private.deny(); end if;
  is_owner := me.role = 'owner';
  select * into a from public.appointments where id = p_appointment for update;
  if a.id is null then perform private.fail('not_found'); end if;
  if not is_owner and a.barber_id is distinct from me.barber_id then perform private.deny('not_yours'); end if;
  if a.status = p_status then return; end if;
  if exists (select 1 from public.payments p where p.appointment_id = a.id and p.voided_at is null) then perform private.fail('paid'); end if;
  allowed := case a.status
    when 'booked' then array['cancelled', 'no_show']
    when 'confirmed' then array['cancelled', 'no_show']
    when 'arrived' then array['cancelled', 'no_show']
    when 'in_chair' then array['cancelled', 'no_show']
    when 'completed' then array['no_show']
    when 'no_show' then array['confirmed']
    when 'cancelled' then case when is_owner then array['confirmed'] else array[]::text[] end
  end::public.appointment_status[];
  if not (p_status = any (allowed)) then perform private.fail('not_in_workflow'); end if;
  started := a.starts_at <= now();
  if p_status = 'cancelled' and started and not is_owner then perform private.fail('cancel_after_start'); end if;
  if p_status = 'no_show' and not started then perform private.fail('not_started'); end if;
  begin
    update public.appointments set
      status = p_status,
      cancelled_at = case when p_status = 'cancelled' then now() end,
      cancelled_by_kind = case when p_status = 'cancelled' then me.role::text::public.cancelled_by_kind end,
      cancelled_by = case when p_status = 'cancelled' then me.user_id end,
      cancelled_by_name = case when p_status = 'cancelled' then me.username end
    where id = a.id;
  exception when exclusion_violation then
    perform private.fail('slot_taken');   -- re-opening a cancelled booking whose time was taken meanwhile
  end;
  perform private.audit('appointment.status', 'appointments', a.id::text, jsonb_build_object('reference', a.reference, 'from', a.status, 'to', p_status));
end $$;

-- ——— owner: book by phone / walk-in, and reschedule ———
create function public.staff_create_appointment(
  p_barber text, p_service_ids text[], p_start timestamptz, p_source public.booking_source,
  p_customer_id uuid default null, p_first_name text default null, p_last_name text default null, p_phone text default null,
  p_note text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  sm record;
  verdict text;
  cid uuid := p_customer_id;
  aid uuid;
  ref text;
begin
  if not private.is_owner() then perform private.deny(); end if;
  if p_source = 'online' then perform private.fail('invalid'); end if;
  if cid is null then
    if not (private.valid_name(p_first_name) and private.valid_name(p_last_name) and private.valid_phone(p_phone)) then perform private.fail('invalid'); end if;
    cid := private.upsert_customer(p_first_name, p_last_name, p_phone);
  elsif not exists (select 1 from public.customers where id = cid) then
    perform private.fail('invalid');
  end if;
  select * into sm from private.services_summary(p_service_ids);
  perform pg_advisory_xact_lock(hashtextextended('booking:' || coalesce(p_barber, ''), 0));
  verdict := private.check_slot(p_barber, p_start, sm.duration, null, true);
  if verdict <> 'ok' then perform private.fail(verdict); end if;
  begin
    insert into public.appointments (customer_id, barber_id, starts_at, ends_at, duration_minutes, total_price_mkd, status, source, note, created_by)
    values (cid, p_barber, p_start, p_start + make_interval(mins => sm.duration), sm.duration, sm.total, 'confirmed', p_source, left(coalesce(p_note, ''), 500), auth.uid())
    returning id, reference into aid, ref;
  exception when exclusion_violation then
    perform private.fail('slot_taken');
  end;
  insert into public.appointment_services (appointment_id, position, service_id, price_mkd, duration_minutes)
  select aid, ord, x ->> 'service_id', (x ->> 'price_mkd')::int, (x ->> 'duration_minutes')::int
  from jsonb_array_elements(sm.items) with ordinality e(x, ord);
  perform private.audit('appointment.create', 'appointments', aid::text, jsonb_build_object('reference', ref, 'barber', p_barber, 'source', p_source));
  return aid;
end $$;

create function public.reschedule_appointment(p_appointment uuid, p_barber text, p_service_ids text[], p_start timestamptz, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  a public.appointments;
  sm record;
  verdict text;
begin
  if not private.is_owner() then perform private.deny(); end if;
  select * into a from public.appointments where id = p_appointment for update;
  if a.id is null then perform private.fail('not_found'); end if;
  if a.status = 'cancelled' then perform private.fail('already_cancelled'); end if;
  if exists (select 1 from public.payments p where p.appointment_id = a.id and p.voided_at is null) then perform private.fail('paid'); end if;
  select * into sm from private.services_summary(p_service_ids);
  perform pg_advisory_xact_lock(hashtextextended('booking:' || coalesce(p_barber, ''), 0));
  verdict := private.check_slot(p_barber, p_start, sm.duration, a.id, true);
  if verdict <> 'ok' then perform private.fail(verdict); end if;
  begin
    update public.appointments
       set barber_id = p_barber, starts_at = p_start, ends_at = p_start + make_interval(mins => sm.duration),
           duration_minutes = sm.duration, total_price_mkd = sm.total, note = coalesce(left(p_note, 500), note)
     where id = a.id;
  exception when exclusion_violation then
    perform private.fail('slot_taken');
  end;
  delete from public.appointment_services where appointment_id = a.id;
  insert into public.appointment_services (appointment_id, position, service_id, price_mkd, duration_minutes)
  select a.id, ord, x ->> 'service_id', (x ->> 'price_mkd')::int, (x ->> 'duration_minutes')::int
  from jsonb_array_elements(sm.items) with ordinality e(x, ord);
  perform private.audit('appointment.edit', 'appointments', a.id::text,
    jsonb_build_object('reference', a.reference, 'from', a.starts_at, 'to', p_start, 'barber', p_barber));
end $$;

-- ——— staff: edit the public text of OWN barber profile (Besir and Yusuf) ———
create function public.update_my_barber_profile(p_bio text default null, p_specialty text default null, p_instagram text default null, p_phone text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  bid text := private.my_barber_id();
begin
  if bid is null then perform private.deny(); end if;
  if p_phone is not null and p_phone <> '' and not private.valid_phone(p_phone) then perform private.fail('invalid'); end if;
  update public.barbers set
    bio = coalesce(left(p_bio, 600), bio),
    specialty = coalesce(left(p_specialty, 120), specialty),
    instagram = coalesce(left(p_instagram, 60), instagram),
    phone = coalesce(p_phone, phone)
  where id = bid;
  perform private.audit('barber.profile', 'barbers', bid, '{}'::jsonb);
end $$;

-- ——— owner: privacy request — remove a customer's name and phone, keep the appointment history ———
create function public.anonymize_customer(p_customer uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner() then perform private.deny(); end if;
  update public.customers set
    first_name = 'Removed',
    last_name = left(replace(p_customer::text, '-', ''), 12),
    phone = '+999 ' || lpad((abs(hashtextextended(p_customer::text, 0)) % 10000000000)::text, 10, '0'),  -- +999 is not a real country code
    email = null,
    notes = ''
  where id = p_customer;
  if not found then perform private.fail('not_found'); end if;
  perform private.audit('customer.anonymize', 'customers', p_customer::text, '{}'::jsonb);
end $$;
