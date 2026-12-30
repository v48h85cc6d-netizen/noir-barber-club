-- 006 — Indexes and the database-level guarantee against double bookings

-- No two non-cancelled appointments of the same barber may overlap — enforced by PostgreSQL itself,
-- so even two requests in the same millisecond cannot both succeed (the second gets error 23P01).
-- (Booking functions additionally take a per-barber lock and respect the buffer time.)
alter table public.appointments
  add constraint appointments_no_overlap
  exclude using gist (barber_id with =, tstzrange(starts_at, ends_at, '[)') with &&)
  where (status <> 'cancelled');

create index appointments_barber_start on public.appointments (barber_id, starts_at);
create index appointments_start on public.appointments (starts_at);
create index appointments_customer on public.appointments (customer_id, starts_at desc);
create index appointment_services_service on public.appointment_services (service_id);

-- at most ONE valid (non-voided) payment per appointment; voided ones stay as history
create unique index payments_one_valid on public.payments (appointment_id) where voided_at is null;
create index payments_received on public.payments (received_at);

create index daily_cash_closings_date on public.daily_cash_closings (business_date, revision desc);
create index customers_phone_norm on public.customers (phone_norm);
create index barber_availability_barber on public.barber_availability (barber_id) where enabled;
