-- 004 — The two availability systems (kept in separate tables on purpose)
--
-- A. booking_restrictions — GLOBAL "No bookings" (owner only). Customers cannot make NEW online
--    bookings on those dates. It does NOT mean a barber is off; existing appointments stay.
-- B. barber_availability — INDIVIDUAL barber ON/OFF (owner sets it for Yusuf and for Besir;
--    Besir can read his own). An OFF barber cannot be booked online that day; existing
--    appointments are never deleted automatically.
--
-- Each rule is one-time (rule_date) or recurring (weekdays, e.g. every Monday and Tuesday).
-- A one-time rule for a date wins over a recurring rule ('on' re-opens that single date).

create table public.booking_restrictions (
  id         uuid primary key default gen_random_uuid(),
  rule_type  public.rule_type not null,
  rule_date  date,
  weekdays   smallint[],
  effect     public.rule_effect not null default 'off',
  enabled    boolean not null default true,
  note       text not null default '' check (length(note) <= 120),
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  check (
    (rule_type = 'date' and rule_date is not null and weekdays is null)
    or (rule_type = 'weekly' and rule_date is null and weekdays is not null and cardinality(weekdays) between 1 and 7
        and weekdays <@ array[0,1,2,3,4,5,6]::smallint[] and effect = 'off')
  )
);
create unique index booking_restrictions_one_per_date on public.booking_restrictions (rule_date) where rule_type = 'date';

create table public.barber_availability (
  id         uuid primary key default gen_random_uuid(),
  barber_id  text not null references public.barbers (id) on update cascade on delete cascade,
  rule_type  public.rule_type not null,
  rule_date  date,
  weekdays   smallint[],
  effect     public.rule_effect not null default 'off',
  enabled    boolean not null default true,
  note       text not null default '' check (length(note) <= 120),
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  check (
    (rule_type = 'date' and rule_date is not null and weekdays is null)
    or (rule_type = 'weekly' and rule_date is null and weekdays is not null and cardinality(weekdays) between 1 and 7
        and weekdays <@ array[0,1,2,3,4,5,6]::smallint[] and effect = 'off')
  )
);
create unique index barber_availability_one_per_date on public.barber_availability (barber_id, rule_date) where rule_type = 'date';

alter table public.booking_restrictions enable row level security;
alter table public.barber_availability  enable row level security;
