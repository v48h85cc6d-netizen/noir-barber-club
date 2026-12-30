-- ════════════════════════════════════════════════════════════════════════
--  YUSUF BARBER — Phase 2 DRAFT schema.  NOT A MIGRATION.  NOT RUN ANYWHERE.
--  For review before Phase 2. Kept in docs/ so no tool picks it up.
-- ════════════════════════════════════════════════════════════════════════
create extension if not exists btree_gist;

create type staff_role as enum ('owner', 'barber');
create type appt_status as enum ('booked','confirmed','arrived','in_chair','completed','no_show','cancelled');
create type appt_source as enum ('online','phone','walk_in');

create table barbers (
  id text primary key,                       -- 'yusuf', 'besir'
  name text not null,
  bio text, specialty text, phone text, instagram text,
  active boolean not null default true
);

create table staff (
  user_id uuid primary key references auth.users on delete cascade,
  barber_id text not null references barbers,
  role staff_role not null,
  active boolean not null default true
);

create table barber_hours  (barber_id text references barbers, weekday int check (weekday between 0 and 6), starts time not null, ends time not null, primary key (barber_id, weekday));
create table barber_breaks (id uuid primary key default gen_random_uuid(), barber_id text references barbers, weekday int not null, starts time not null, ends time not null);
create table barber_blocks (id uuid primary key default gen_random_uuid(), barber_id text references barbers, from_day date not null, to_day date not null, starts time, ends time, reason text);

create table services (
  id text primary key,
  category text not null,
  price int not null check (price > 0),
  duration int check (duration between 5 and 480),   -- NULL = not bookable
  active boolean not null default true
);

create table customers (
  id uuid primary key default gen_random_uuid(),
  first_name text not null, last_name text not null,
  phone text not null,                        -- as entered
  -- one person = same name + same phone (two family members may share a phone)
  -- phone_norm / first_norm / last_norm: see "My appointments" below
  notes text, created_at timestamptz not null default now()
);

create table appointments (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  customer_id uuid not null references customers,
  barber_id text not null references barbers,
  starts timestamptz not null,
  duration int not null check (duration > 0),
  ends timestamptz generated always as (starts + make_interval(mins => duration)) stored,
  price int not null,
  status appt_status not null default 'booked',
  source appt_source not null,
  note text,
  manage_hash text,
  cancelled_at timestamptz, cancelled_by_role text, cancelled_by_name text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  -- the database itself refuses overlapping, non-cancelled appointments of one barber
  constraint no_double_booking exclude using gist (barber_id with =, tstzrange(starts, ends) with &&) where (status <> 'cancelled')
);

create table appointment_items (appointment_id uuid references appointments on delete cascade, service_id text references services, price int not null, duration int not null);

create table payments (
  appointment_id uuid primary key references appointments on delete cascade,
  amount int not null check (amount >= 0),
  recorded_by uuid not null references auth.users,
  recorded_at timestamptz not null default now()
);

create table audit_log (id bigserial primary key, at timestamptz default now(), actor uuid, role text, action text, target text);

-- ——— helpers ———
create function my_role() returns staff_role language sql stable security definer set search_path = public as
$$ select role from staff where user_id = auth.uid() and active $$;
create function my_barber_id() returns text language sql stable security definer set search_path = public as
$$ select barber_id from staff where user_id = auth.uid() and active $$;

-- ——— RLS: customers (anon) get NO table access; only security-definer RPCs ———
alter table appointments enable row level security;
alter table payments enable row level security;
alter table customers enable row level security;
alter table appointment_items enable row level security;
alter table audit_log enable row level security;
alter table staff enable row level security;

create policy owner_all on appointments for all using (my_role() = 'owner') with check (my_role() = 'owner');
create policy barber_own on appointments for select using (barber_id = my_barber_id());
-- Besir changes status only through set_appointment_status() below (cancel before start, no-show after
-- start, undo no-show). No direct UPDATE for barbers, so he cannot move an appointment to another barber.

create policy owner_all on payments for all using (my_role() = 'owner') with check (my_role() = 'owner');
create policy barber_own on payments for select using (exists (select 1 from appointments a where a.id = appointment_id and a.barber_id = my_barber_id()));
-- Cash is recorded through record_cash_payment() (below). payments.appointment_id is the primary key,
-- so one appointment can never have two payment records.

create policy owner_all on customers for all using (my_role() = 'owner') with check (my_role() = 'owner');
create policy barber_own on customers for select using (exists (select 1 from appointments a where a.customer_id = customers.id and a.barber_id = my_barber_id()));

create policy owner_all on appointment_items for all using (my_role() = 'owner');
create policy barber_own on appointment_items for select using (exists (select 1 from appointments a where a.id = appointment_id and a.barber_id = my_barber_id()));

create policy owner_only on audit_log for select using (my_role() = 'owner');
create policy self on staff for select using (user_id = auth.uid() or my_role() = 'owner');

-- Revenue: recorded cash payments only. security_invoker → Besir only ever sums his own rows.
create view revenue with (security_invoker = true) as
  select a.barber_id, (a.starts at time zone 'Europe/Skopje')::date as day, p.amount
  from appointments a join payments p on p.appointment_id = a.id
  where a.status not in ('cancelled', 'no_show');

-- ——— public RPCs (to be written in Phase 2) ———
-- available_slots(barber_id, day, service_ids[])  → free start times only
-- create_booking(first, last, phone, service_ids[], barber_id, day, time) → ok (no email asked)
-- find_my_appointments(first, last, phone) / cancel_my_appointment(id, first, last, phone)
--   → see "My appointments" at the end of this file (no reference, no code, no email)


-- =====================================================================================
-- ADDED: cash workflow, daily closing, verified reviews, availability (DRAFT — not run)
-- Business time zone everywhere: Europe/Skopje. Dates are local business dates.
-- 'arrived' / 'in_chair' stay in the enum only for old rows; the app no longer sets them.
-- =====================================================================================

-- ——— cash: recording the payment completes the visit (no Start / Finish buttons) ———
create function record_cash_payment(p_appointment uuid, p_amount int) returns void
language plpgsql security definer set search_path = public as $$
declare a appointments; r staff_role := my_role(); closed boolean;
begin
  select * into a from appointments where id = p_appointment for update;
  if a.id is null then raise exception 'not_found'; end if;
  if r is null or (r = 'barber' and a.barber_id <> my_barber_id()) then raise exception 'forbidden'; end if;
  if a.status in ('cancelled','no_show') then raise exception 'not_completed'; end if;
  if a.starts > now() then raise exception 'not_started'; end if;
  if p_amount <= 0 then raise exception 'amount'; end if;
  select exists (select 1 from daily_closings c where c.business_date = (a.starts at time zone 'Europe/Skopje')::date) into closed;
  if closed and r <> 'owner' then raise exception 'day_closed'; end if;
  insert into payments (appointment_id, amount, recorded_by) values (a.id, p_amount, auth.uid()); -- PK: never twice
  update appointments set status = 'completed', updated_at = now() where id = a.id;
  insert into audit_log (actor, role, action, target) values (auth.uid(), r::text, 'payment.cash', a.ref || ' · ' || p_amount);
end $$;

create function set_appointment_status(p_appointment uuid, p_status appt_status) returns void
language plpgsql security definer set search_path = public as $$
declare a appointments; r staff_role := my_role();
begin
  select * into a from appointments where id = p_appointment for update;
  if a.id is null then raise exception 'not_found'; end if;
  if r is null or (r = 'barber' and a.barber_id <> my_barber_id()) then raise exception 'forbidden'; end if;
  if exists (select 1 from payments where appointment_id = a.id) then raise exception 'paid'; end if;
  if p_status = 'cancelled' and not (a.starts > now() or r = 'owner') then raise exception 'cancel_after_start'; end if;
  if p_status = 'no_show' and a.starts > now() then raise exception 'not_started'; end if;
  if p_status = 'confirmed' and not (a.status = 'no_show' or (a.status = 'cancelled' and r = 'owner')) then raise exception 'not_in_workflow'; end if;
  if p_status not in ('cancelled','no_show','confirmed') then raise exception 'not_in_workflow'; end if;
  update appointments set status = p_status, updated_at = now(),
    cancelled_at = case when p_status = 'cancelled' then now() end
  where id = a.id;
end $$;

-- ——— daily cash closing (owner only; history kept; corrections are new rows) ———
create table daily_closings (
  id uuid primary key default gen_random_uuid(),
  business_date date not null,
  revision int not null default 1,
  supersedes uuid references daily_closings,
  expected_cash int not null,
  actual_cash int not null check (actual_cash >= 0),
  difference int generated always as (actual_cash - expected_cash) stored,
  revenue_by_barber jsonb not null,
  total_revenue int not null,
  paid_count int not null, unpaid_count int not null, cancelled_count int not null, no_show_count int not null,
  notes text not null default '',
  confirmed_by uuid not null references auth.users,
  confirmed_at timestamptz not null default now(),
  unique (business_date, revision)            -- no accidental duplicate closing
);
alter table daily_closings enable row level security;
create policy owner_read on daily_closings for select using (my_role() = 'owner');
-- no insert / update / delete policies: rows are only written by confirm_daily_closing(), never edited

create function confirm_daily_closing(p_date date, p_actual int, p_notes text, p_correction boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare prev daily_closings; v_id uuid; f record;
begin
  if my_role() is distinct from 'owner' then raise exception 'forbidden'; end if;
  if p_date > (now() at time zone 'Europe/Skopje')::date then raise exception 'future_day'; end if;
  perform pg_advisory_xact_lock(hashtext('closing:' || p_date));
  select * into prev from daily_closings where business_date = p_date order by revision desc limit 1;
  if prev.id is not null and not p_correction then raise exception 'already_closed'; end if;
  if prev.id is not null and coalesce(btrim(p_notes), '') = '' then raise exception 'note_required'; end if;
  -- every figure is computed from the payment records here, never taken from the client
  with paid as (
    select a.barber_id, p.amount from appointments a join payments p on p.appointment_id = a.id
     where (a.starts at time zone 'Europe/Skopje')::date = p_date and a.status not in ('cancelled','no_show'))
  select coalesce((select sum(amount) from paid), 0) as total,
         coalesce((select jsonb_object_agg(barber_id, s) from (select barber_id, sum(amount) s from paid group by 1) x), '{}') as by_barber,
         (select count(*) from paid) as paid
    into f;
  insert into daily_closings (business_date, revision, supersedes, expected_cash, actual_cash, revenue_by_barber, total_revenue,
                              paid_count, unpaid_count, cancelled_count, no_show_count, notes, confirmed_by)
  select p_date, coalesce(prev.revision, 0) + 1, prev.id, f.total, p_actual, f.by_barber, f.total, f.paid,
         (select count(*) from appointments a where (a.starts at time zone 'Europe/Skopje')::date = p_date and a.ends <= now()
            and a.status not in ('cancelled','no_show') and not exists (select 1 from payments p where p.appointment_id = a.id)),
         (select count(*) from appointments a where (a.starts at time zone 'Europe/Skopje')::date = p_date and a.status = 'cancelled'),
         (select count(*) from appointments a where (a.starts at time zone 'Europe/Skopje')::date = p_date and a.status = 'no_show'),
         coalesce(p_notes, ''), auth.uid()
  returning id into v_id;
  return v_id;
end $$;

-- ——— customer reviews (no booking code; customer-submitted, not verified) ———
-- One reviews table for both kinds: appointment_id is only set on older, appointment-linked reviews.
create type review_status as enum ('pending','approved','rejected');
create table reviews (
  id uuid primary key default gen_random_uuid(),
  source text not null default 'customer' check (source in ('customer','appointment')),
  appointment_id uuid references appointments,                    -- optional (older reviews only)
  barber_id text not null references barbers,
  author_name text not null check (char_length(btrim(author_name)) between 2 and 40),
  rating int not null check (rating between 1 and 5),
  categories jsonb not null default '{}',
  comment text not null default '' check (char_length(comment) <= 1000),
  comment_hidden boolean not null default false,
  status review_status not null default 'pending',
  lang text,
  submitter_hash text,                                             -- sha256(ip + daily salt) from the edge function; never exposed
  created_at timestamptz not null default now(),
  moderated_at timestamptz, moderated_by uuid references auth.users
);
create unique index reviews_one_per_appointment on reviews (appointment_id) where appointment_id is not null;
create index reviews_rate on reviews (submitter_hash, created_at);
alter table reviews enable row level security;
-- Yusuf: read and moderate everything
create policy owner_all on reviews for all using (my_role() = 'owner') with check (my_role() = 'owner');
-- Besir: read only his own published reviews; no insert / update / delete policy for him
create policy barber_own_published on reviews for select using (barber_id = my_barber_id() and status = 'approved');
-- anon / customers: NO table access. They write only through submit_review(), read only public_reviews.
create view public_reviews as
  select id, barber_id, author_name, rating, case when comment_hidden then '' else comment end as comment,
         created_at, appointment_id is not null as verified
  from reviews where status = 'approved';
grant select on public_reviews to anon;
create view public_review_stats as
  select barber_id, count(*) as review_count, round(avg(rating)::numeric, 1) as average
  from reviews where status = 'approved' group by barber_id;
grant select on public_review_stats to anon;

-- Called ONLY by the server function (Netlify / Supabase Edge) with the service role, after it has
-- checked a CAPTCHA token (e.g. Cloudflare Turnstile), the honeypot and the fill time, and computed
-- p_submitter from the client IP. Not granted to anon: browsers cannot call it directly.
create function submit_review(p_barber text, p_name text, p_rating int, p_comment text, p_lang text, p_submitter text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_name text := regexp_replace(btrim(coalesce(p_name,'')), '\s+', ' ', 'g');
        v_comment text := btrim(coalesce(p_comment,''));
begin
  if not exists (select 1 from barbers where id = p_barber and active) then raise exception 'barber'; end if;
  if char_length(v_name) not between 2 and 40 or v_name !~ '^[[:alpha:]][[:alpha:] .''’-]*$' then raise exception 'name'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'rating'; end if;
  if char_length(v_comment) > 1000 then raise exception 'comment'; end if;
  if v_comment ~* '(https?://|www\.|[^[:space:]@]+@[^[:space:]@]+\.[a-z]{2,})' or v_comment ~ '([0-9][ ./-]?){7,}' then raise exception 'links'; end if;
  perform pg_advisory_xact_lock(hashtext('review:' || coalesce(p_submitter, '')));
  if (select count(*) from reviews where submitter_hash = p_submitter and created_at > now() - interval '1 hour') >= 3 then raise exception 'rate_limited'; end if;
  if exists (select 1 from reviews where barber_id = p_barber and created_at > now() - interval '24 hours'
             and (submitter_hash = p_submitter or lower(author_name) = lower(v_name))) then raise exception 'duplicate'; end if;
  insert into reviews (source, barber_id, author_name, rating, comment, lang, submitter_hash)
  values ('customer', p_barber, v_name, p_rating, v_comment, p_lang, p_submitter) returning id into v_id;
  return v_id;  -- status 'pending' until Yusuf approves
end $$;
revoke all on function submit_review(text, text, int, text, text, text) from public, anon, authenticated;

-- ——— booking availability (global “No bookings”) and barber ON/OFF ———
create type availability_effect as enum ('off','on');
create table availability_rules (
  id uuid primary key default gen_random_uuid(),
  barber_id text references barbers,               -- null = the whole shop (global booking availability)
  rule_type text not null check (rule_type in ('date','weekly')),
  rule_date date,                                  -- business-local date (Europe/Skopje)
  weekdays int[] check (weekdays <@ array[0,1,2,3,4,5,6]),
  effect availability_effect not null default 'off',
  enabled boolean not null default true,
  note text not null default '',
  created_at timestamptz not null default now(), created_by uuid not null default auth.uid() references auth.users,
  updated_at timestamptz not null default now(), updated_by uuid not null default auth.uid() references auth.users,
  check ((rule_type = 'date' and rule_date is not null and weekdays is null)
      or (rule_type = 'weekly' and rule_date is null and cardinality(weekdays) > 0 and effect = 'off'))
);
-- at most one one-time rule per scope and date
create unique index availability_one_per_date on availability_rules (coalesce(barber_id, '*'), rule_date) where rule_type = 'date';
-- no two ENABLED recurring rules of one scope may share a weekday (checked by trigger: arrays need a custom check)
create function availability_no_overlap() returns trigger language plpgsql as $$
begin
  if new.rule_type = 'weekly' and new.enabled and exists (
    select 1 from availability_rules r where r.id <> new.id and r.rule_type = 'weekly' and r.enabled
      and coalesce(r.barber_id, '*') = coalesce(new.barber_id, '*') and r.weekdays && new.weekdays)
  then raise exception 'rule_conflict'; end if;
  new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end $$;
create trigger availability_no_overlap before insert or update on availability_rules for each row execute function availability_no_overlap();

alter table availability_rules enable row level security;
-- ONLY Yusuf creates, edits or deletes rules (for the shop, himself and Besir)
create policy owner_all on availability_rules for all using (my_role() = 'owner') with check (my_role() = 'owner');
-- Besir reads only his OWN ON/OFF rules; no insert / update / delete policy exists for him
create policy barber_read_own on availability_rules for select using (barber_id = my_barber_id());

-- ON/OFF of a date for a scope: one-time rule wins, else an enabled weekly rule means OFF
create function is_off(p_barber text, p_day date) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(
    (select effect = 'off' from availability_rules where rule_type = 'date' and enabled and rule_date = p_day
       and coalesce(barber_id, '*') = coalesce(p_barber, '*') limit 1),
    exists (select 1 from availability_rules where rule_type = 'weekly' and enabled
       and coalesce(barber_id, '*') = coalesce(p_barber, '*') and extract(dow from p_day)::int = any (weekdays)))
$$;
-- available_slots() returns nothing when is_off(null, day) (no bookings) or is_off(barber, day) (barber OFF).
-- create_booking() re-checks both INSIDE the insert transaction, so a request sent directly to the API
-- cannot bypass the calendar:  if is_off(null, v_day) then raise exception 'no_bookings'; end if;
--                              if is_off(p_barber, v_day) then raise exception 'barber_off'; end if;
-- Changing rules never touches existing appointments.


-- =====================================================================================
-- ADDED: "My appointments" — lookup by first name + last name + phone (DRAFT — not run)
-- No email, no booking reference, no account. `ref` stays as an internal id only.
-- Only the Netlify function (service role, server side) calls these functions; the
-- browser never queries tables and the anon role cannot execute them.
-- =====================================================================================

create extension if not exists unaccent;

-- shop settings (one row); cancellation_hours = how long before the start a customer may still cancel online
create table if not exists settings (
  id boolean primary key default true check (id),
  booking_window_days int not null default 21,
  cancellation_hours int not null default 0 check (cancellation_hours between 0 and 72),
  buffer_minutes int not null default 0
);
insert into settings default values on conflict do nothing;

-- same rules as the demo (src/demo/bookings.ts: phoneDigits / samePhone / normName)
create or replace function norm_phone(p text) returns text language sql immutable as $$
  select regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''), '\(\s*0\s*\)', '', 'g'), '\D', '', 'g'), '^(00)?0*', '')
$$;
create or replace function norm_name(n text) returns text language sql stable as $$
  select lower(regexp_replace(trim(unaccent(coalesce(n, ''))), '\s+', ' ', 'g'))
$$;

alter table customers
  add column phone_norm text generated always as (norm_phone(phone)) stored,
  add column first_norm text, add column last_norm text;          -- set by create_booking via norm_name()
create unique index customers_person on customers (phone_norm, first_norm, last_norm);
create index customers_phone_norm on customers (phone_norm);
-- the email column is optional and never filled from the public booking form
alter table customers add column if not exists email text;

-- abuse protection: who searched, when (IP hashed with a server secret; nothing else stored)
create table lookup_attempts (
  id bigserial primary key,
  ip_hash text not null,
  at timestamptz not null default now()
);
create index lookup_attempts_ip on lookup_attempts (ip_hash, at desc);
alter table lookup_attempts enable row level security;               -- no policies: nobody but the service role

-- Phone match: equal after normalising, or one ends with the other when the
-- shorter has ≥ 8 digits and differs by ≤ 3 (country code written or not).
create or replace function phone_matches(a text, b text) returns boolean language sql immutable as $$
  select a = b or (least(length(a), length(b)) >= 8 and abs(length(a) - length(b)) <= 3
                   and (right(a, length(b)) = b or right(b, length(a)) = a))
$$;

-- Returns only the matching person's appointments, and only customer-safe columns.
-- A wrong name, a wrong phone or an unknown person all return an empty set (nothing revealed).
-- At most 8 searches per IP per 10 minutes, and 200 per hour overall per IP block if wanted.
create or replace function find_my_appointments(p_first text, p_last text, p_phone text, p_ip_hash text)
returns table (id uuid, status appt_status, starts timestamptz, duration int, price int,
               barber_name text, services text[], first_name text, last_name text,
               can_cancel boolean, cancelled_by_role text)
language plpgsql security definer set search_path = public as $$
declare ph text := norm_phone(p_phone); f text := norm_name(p_first); l text := norm_name(p_last);
begin
  if length(f) < 1 or length(l) < 1 or length(ph) < 6 then raise exception 'invalid' using errcode = '22023'; end if;
  if (select count(*) from lookup_attempts where ip_hash = p_ip_hash and at > now() - interval '10 minutes') >= 8 then
    raise exception 'rate_limited' using errcode = 'P0429';
  end if;
  insert into lookup_attempts (ip_hash) values (p_ip_hash);
  return query
    select a.id, a.status, a.starts, a.duration, a.price, b.name,
           array(select s.name from appointment_items i join services s on s.id = i.service_id where i.appointment_id = a.id),
           c.first_name, c.last_name,
           (a.status in ('booked', 'confirmed') and a.starts > now()
             and a.starts - now() >= make_interval(hours => (select cancellation_hours from settings limit 1))),
           a.cancelled_by_role
    from customers c join appointments a on a.customer_id = c.id join barbers b on b.id = a.barber_id
    where c.first_norm = f and c.last_norm = l and phone_matches(c.phone_norm, ph)
    order by a.starts;
end $$;

-- Cancels only when the same three details match THIS appointment's customer, and only
-- within the shop's cancellation rule. Re-checked inside the transaction (row lock).
create or replace function cancel_my_appointment(p_id uuid, p_first text, p_last text, p_phone text, p_ip_hash text)
returns text language plpgsql security definer set search_path = public as $$
declare a appointments; c customers;
begin
  if (select count(*) from lookup_attempts where ip_hash = p_ip_hash and at > now() - interval '10 minutes') >= 8 then
    return 'rate_limited';
  end if;
  select * into a from appointments where id = p_id for update;
  select * into c from customers where id = a.customer_id;
  if a.id is null or c.first_norm <> norm_name(p_first) or c.last_norm <> norm_name(p_last)
     or not phone_matches(c.phone_norm, norm_phone(p_phone)) then
    insert into lookup_attempts (ip_hash) values (p_ip_hash);       -- failed attempts count towards the limit
    return 'not_found';
  end if;
  if a.status = 'cancelled' then return 'already_cancelled'; end if;
  if a.status not in ('booked', 'confirmed') or a.starts <= now()
     or a.starts - now() < make_interval(hours => (select cancellation_hours from settings limit 1)) then
    return 'too_late';
  end if;
  update appointments set status = 'cancelled', cancelled_at = now(), cancelled_by_role = 'customer',
         cancelled_by_name = c.first_name || ' ' || c.last_name, updated_at = now() where id = p_id;
  return 'ok';
end $$;

revoke all on function find_my_appointments(text, text, text, text) from public, anon, authenticated;
revoke all on function cancel_my_appointment(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function find_my_appointments(text, text, text, text) to service_role;
grant execute on function cancel_my_appointment(uuid, text, text, text, text) to service_role;
-- old reference-based functions are not created any more (find_booking / cancel_booking)
