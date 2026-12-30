-- 002 — Core tables: settings, barbers, staff profiles, services, customers, working hours
-- Row-level security is switched on for every table here; the policies are in 008.

-- ——— business settings (exactly one row, id = 1) ———
create table public.business_settings (
  id                  smallint primary key default 1 check (id = 1),
  business_name       text not null default 'YUSUF BARBER',
  timezone            text not null default 'Europe/Skopje',   -- all "business dates" use this zone
  currency            text not null default 'MKD' check (currency = 'MKD'),
  booking_window_days int  not null default 21 check (booking_window_days between 1 and 120),
  cancellation_hours  int  not null default 0  check (cancellation_hours between 0 and 72),  -- 0 = until it starts
  buffer_minutes      int  not null default 0  check (buffer_minutes between 0 and 30),
  lead_minutes        int  not null default 30 check (lead_minutes between 0 and 1440),     -- earliest online start = now + lead
  slot_step_minutes   int  not null default 15 check (slot_step_minutes in (5, 10, 15, 20, 30)),
  updated_at          timestamptz not null default now(),
  updated_by          uuid
);
comment on table public.business_settings is 'Single row of shop-wide booking settings. Owner edits; everyone reads through functions.';

-- ——— barber profiles (public information) ———
create table public.barbers (
  id               text primary key check (id ~ '^[a-z][a-z0-9-]{1,30}$'),   -- 'yusuf', 'besir'
  display_name     text not null check (length(display_name) between 1 and 40),
  years_experience int  not null default 0 check (years_experience between 0 and 80),
  bio              text not null default '' check (length(bio) <= 600),
  specialty        text not null default '' check (length(specialty) <= 120),
  instagram        text not null default '' check (length(instagram) <= 60),
  phone            text not null default '' check (length(phone) <= 30),     -- staff-only column (not granted to anon)
  photo_path       text check (photo_path is null or photo_path ~ '^[a-z0-9-]+/[A-Za-z0-9._-]+$'),  -- path in bucket barber-photos
  active           boolean not null default true,
  sort_order       int not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
comment on table public.barbers is 'Barber profiles shown on the website. Availability lives in barber_availability and barber_working_hours.';

-- ——— staff profiles = the link between a Supabase Auth user and a role ———
-- There is no sign-up: a row exists only when the owner (or the installer) links an Auth user.
create table public.staff_profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  username   text not null check (username ~ '^[A-Za-z][A-Za-z0-9._-]{1,29}$'),
  email      text not null check (email = lower(email) and position('@' in email) > 1),
  role       public.staff_role not null,
  barber_id  text unique references public.barbers (id) on update cascade,  -- the profile this login works as
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint staff_needs_barber check (role = 'owner' or barber_id is not null)
);
create unique index staff_profiles_username on public.staff_profiles (lower(username));
create unique index staff_profiles_email on public.staff_profiles (email);
comment on table public.staff_profiles is 'Role of each staff login, read from the database on every request (never from the browser).';

-- ——— services and their current price / duration ———
create table public.services (
  id               text primary key check (id ~ '^[a-z][a-z0-9-]{1,40}$'),   -- same ids as the website (fade-haircut …)
  category         text not null check (category in ('haircuts', 'beard', 'care')),
  name             text not null check (length(name) between 1 and 60),       -- reference name; the website translates by id
  duration_minutes int check (duration_minutes is null or duration_minutes between 5 and 480),  -- null = not bookable yet
  price_mkd        int not null check (price_mkd between 0 and 1000000),
  active           boolean not null default true,
  sort_order       int not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Every change of price or duration is kept (written by a trigger in 014).
create table public.service_price_history (
  id               bigint generated always as identity primary key,
  service_id       text not null references public.services (id) on update cascade on delete cascade,
  price_mkd        int not null,
  duration_minutes int,
  changed_at       timestamptz not null default now(),
  changed_by       uuid
);
create index service_price_history_service on public.service_price_history (service_id, changed_at desc);

-- ——— customers (no account, no email needed) ———
-- Normalised name/phone columns make lookup and de-duplication independent of accents and formatting.
create function private.norm_phone(p text) returns text
language sql immutable parallel safe set search_path = '' as $$
  -- same rules as the website (src/demo/bookings.ts phoneDigits + samePhone):
  -- drop "(0)", keep digits, drop a leading 00, then drop leading zeros
  select ltrim(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''), '\(\s*0\s*\)', '', 'g'), '\D', '', 'g'), '^00', ''), '0')
$$;

create function private.norm_name(n text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select lower(regexp_replace(btrim(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(n, ''))), '\s+', ' ', 'g'))
$$;

create table public.customers (
  id         uuid primary key default gen_random_uuid(),
  first_name text not null check (length(btrim(first_name)) between 1 and 40),
  last_name  text not null check (length(btrim(last_name)) between 1 and 40),
  phone      text not null check (length(phone) between 6 and 30),
  phone_norm text generated always as (private.norm_phone(phone)) stored,
  first_norm text generated always as (private.norm_name(first_name)) stored,
  last_norm  text generated always as (private.norm_name(last_name)) stored,
  email      text check (email is null or (email = lower(email) and position('@' in email) > 1)),  -- optional, only bookings made before email was removed
  notes      text not null default '' check (length(notes) <= 1000),  -- staff notes, never shown to customers
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customers_phone_digits check (length(private.norm_phone(phone)) between 6 and 15)
);
create unique index customers_person on public.customers (phone_norm, first_norm, last_norm);
comment on table public.customers is 'Customers who booked. Private: only staff can read (staff: only their own customers).';

-- ——— weekly working hours, breaks and time off (per barber) ———
create table public.barber_working_hours (
  barber_id text not null references public.barbers (id) on update cascade on delete cascade,
  weekday   smallint not null check (weekday between 0 and 6),   -- 0 = Sunday … 6 = Saturday (as the website)
  starts    time not null,
  ends      time not null,
  primary key (barber_id, weekday),
  check (ends > starts)
);
comment on table public.barber_working_hours is 'No row for a weekday = the barber does not work that day.';

create table public.barber_breaks (
  id        uuid primary key default gen_random_uuid(),
  barber_id text not null references public.barbers (id) on update cascade on delete cascade,
  weekday   smallint not null check (weekday between 0 and 6),
  starts    time not null,
  ends      time not null,
  check (ends > starts)
);
create index barber_breaks_barber on public.barber_breaks (barber_id, weekday);

-- Holiday / sick day (whole days) or a blocked time window on those days.
create table public.barber_time_off (
  id         uuid primary key default gen_random_uuid(),
  barber_id  text not null references public.barbers (id) on update cascade on delete cascade,
  from_date  date not null,
  to_date    date not null,
  starts     time,
  ends       time,
  reason     text not null default '' check (length(reason) <= 60),
  created_at timestamptz not null default now(),
  created_by uuid,
  check (to_date >= from_date),
  check ((starts is null and ends is null) or (starts is not null and ends is not null and ends > starts))
);
create index barber_time_off_range on public.barber_time_off (barber_id, from_date, to_date);

alter table public.business_settings     enable row level security;
alter table public.barbers               enable row level security;
alter table public.staff_profiles        enable row level security;
alter table public.services              enable row level security;
alter table public.service_price_history enable row level security;
alter table public.customers             enable row level security;
alter table public.barber_working_hours  enable row level security;
alter table public.barber_breaks         enable row level security;
alter table public.barber_time_off       enable row level security;
