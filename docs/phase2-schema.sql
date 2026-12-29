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
  phone text not null unique,                 -- normalised (+389…)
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
create policy barber_own_update on appointments for update using (barber_id = my_barber_id()) with check (barber_id = my_barber_id());

create policy owner_all on payments for all using (my_role() = 'owner') with check (my_role() = 'owner');
create policy barber_own on payments for select using (exists (select 1 from appointments a where a.id = appointment_id and a.barber_id = my_barber_id()));
create policy barber_insert on payments for insert with check (
  recorded_by = auth.uid() and exists (select 1 from appointments a where a.id = appointment_id and a.barber_id = my_barber_id() and a.status = 'completed'));

create policy owner_all on customers for all using (my_role() = 'owner') with check (my_role() = 'owner');
create policy barber_own on customers for select using (exists (select 1 from appointments a where a.customer_id = customers.id and a.barber_id = my_barber_id()));

create policy owner_all on appointment_items for all using (my_role() = 'owner');
create policy barber_own on appointment_items for select using (exists (select 1 from appointments a where a.id = appointment_id and a.barber_id = my_barber_id()));

create policy owner_only on audit_log for select using (my_role() = 'owner');
create policy self on staff for select using (user_id = auth.uid() or my_role() = 'owner');

-- Revenue: completed AND paid. security_invoker → Besir only ever sums his own rows.
create view revenue with (security_invoker = true) as
  select a.barber_id, a.starts::date as day, p.amount
  from appointments a join payments p on p.appointment_id = a.id
  where a.status = 'completed';

-- ——— public RPCs (to be written in Phase 2) ———
-- available_slots(barber_id, day, service_ids[])  → free start times only
-- create_booking(first, last, phone, service_ids[], barber_id, day, time) → ref + manage code
-- find_booking(ref, phone | code)  /  cancel_booking(ref, phone | code)   (rate-limited)
