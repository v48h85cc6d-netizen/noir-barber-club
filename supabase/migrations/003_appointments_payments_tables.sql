-- 003 — Appointments, appointment services, cash payments, daily cash closing

-- Internal booking number for the shop ("YB-7K3QXM2P"). Customers never need it.
create function private.new_reference() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';  -- no 0/O, 1/I/L
  bytes bytea := extensions.gen_random_bytes(8);
  out text := 'YB-';
begin
  for i in 0..7 loop
    out := out || substr(alphabet, (get_byte(bytes, i) % length(alphabet)) + 1, 1);
  end loop;
  return out;
end $$;

create table public.appointments (
  id                uuid primary key default gen_random_uuid(),
  reference         text not null unique default private.new_reference(),
  customer_id       uuid not null references public.customers (id) on delete restrict,
  barber_id         text not null references public.barbers (id) on update cascade on delete restrict,
  starts_at         timestamptz not null,
  ends_at           timestamptz not null,
  duration_minutes  int not null check (duration_minutes between 5 and 600),
  total_price_mkd   int not null check (total_price_mkd between 0 and 10000000),
  status            public.appointment_status not null default 'booked',
  source            public.booking_source not null default 'online',
  note              text not null default '' check (length(note) <= 500),
  lang              text check (lang is null or lang in ('sq', 'mk', 'tr', 'en', 'de')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  created_by        uuid,              -- staff user for phone / walk-in bookings; null = customer online
  cancelled_at      timestamptz,
  cancelled_by_kind public.cancelled_by_kind,
  cancelled_by      uuid,
  cancelled_by_name text,
  check (ends_at = starts_at + make_interval(mins => duration_minutes)),
  check ((status = 'cancelled') = (cancelled_at is not null))
);
comment on table public.appointments is 'Bookings. Only status cancelled frees the time (no_show keeps it, as in the dashboards).';

-- The services inside an appointment, with price and duration AT BOOKING TIME.
create table public.appointment_services (
  appointment_id   uuid not null references public.appointments (id) on delete cascade,
  position         smallint not null check (position between 1 and 10),
  service_id       text not null references public.services (id) on update cascade on delete restrict,
  price_mkd        int not null check (price_mkd between 0 and 1000000),
  duration_minutes int not null check (duration_minutes between 5 and 480),
  primary key (appointment_id, position),
  unique (appointment_id, service_id)
);

-- Cash received at the shop — the only payment method.
-- Records are never edited or deleted. An undo (owner only) VOIDS the record with a reason.
create table public.payments (
  id               uuid primary key default gen_random_uuid(),
  appointment_id   uuid not null references public.appointments (id) on delete restrict,
  amount_mkd       int not null check (amount_mkd between 1 and 999999),
  method           text not null default 'cash' check (method = 'cash'),
  received_at      timestamptz not null default now(),
  recorded_by      uuid not null,
  recorded_by_name text not null,
  recorded_by_role public.staff_role not null,
  voided_at        timestamptz,
  voided_by        uuid,
  voided_by_name   text,
  void_reason      text check (void_reason is null or length(btrim(void_reason)) between 3 and 300),
  check ((voided_at is null) = (void_reason is null) and (voided_at is null) = (voided_by is null))
);
comment on table public.payments is 'Collected cash. Revenue = non-voided payments only. Never changed to force a cash balance.';

-- Yusuf's confirmed end-of-day cash count. Insert-only: a correction is a NEW revision.
create table public.daily_cash_closings (
  id                uuid primary key default gen_random_uuid(),
  business_date     date not null,
  revision          int not null default 1 check (revision >= 1),
  supersedes        uuid unique references public.daily_cash_closings (id),
  expected_mkd      int not null check (expected_mkd >= 0),          -- recomputed from payments at confirmation
  actual_mkd        int not null check (actual_mkd between 0 and 99999999),  -- counted by Yusuf
  difference_mkd    int generated always as (actual_mkd - expected_mkd) stored,
  revenue_by_barber jsonb not null default '{}'::jsonb check (jsonb_typeof(revenue_by_barber) = 'object'),
  paid_count        int not null default 0,
  unpaid_count      int not null default 0,
  cancelled_count   int not null default 0,
  no_show_count     int not null default 0,
  notes             text not null default '' check (length(notes) <= 1000),
  confirmed_by      uuid not null,
  confirmed_by_name text not null,
  confirmed_at      timestamptz not null default now(),
  unique (business_date, revision),
  check ((revision = 1) = (supersedes is null))
);
comment on table public.daily_cash_closings is 'Owner-only daily closing history. Rows are never updated or deleted.';

alter table public.appointments         enable row level security;
alter table public.appointment_services enable row level security;
alter table public.payments             enable row level security;
alter table public.daily_cash_closings  enable row level security;
