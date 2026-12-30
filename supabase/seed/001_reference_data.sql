-- Seed 1 — Reference data copied from the current website (src/data/content.ts, src/data/site.ts,
-- src/admin/data/seed.ts). Run ONCE after the migrations. Contains no customers and no passwords.
-- Idempotent: re-running does not duplicate or overwrite anything.

insert into public.business_settings (id, business_name, timezone, currency, booking_window_days, cancellation_hours, buffer_minutes, lead_minutes, slot_step_minutes)
values (1, 'YUSUF BARBER', 'Europe/Skopje', 'MKD', 21, 0, 0, 30, 15)
on conflict (id) do nothing;

insert into public.barbers (id, display_name, years_experience, sort_order) values
  ('yusuf', 'Yusuf', 14, 1),
  ('besir', 'Besir', 9, 2)
on conflict (id) do nothing;
-- Photos: upload yusuf/portrait.webp and besir/portrait.webp to the bucket barber-photos, then e.g.
--   update public.barbers set photo_path = 'yusuf/portrait.webp' where id = 'yusuf';

-- Prices in MKD. Face Mask and Waxing have no duration yet → listed but not bookable until set.
insert into public.services (id, category, name, duration_minutes, price_mkd, sort_order) values
  ('fade-haircut',    'haircuts', 'Fade Haircut',    30,   400, 1),
  ('classic-haircut', 'haircuts', 'Classic Haircut', 25,   350, 2),
  ('beard-trim',      'beard',    'Beard Trim',      15,   200, 3),
  ('hair-wash',       'care',     'Hair Wash',        5,   100, 4),
  ('face-mask',       'care',     'Face Mask',       null, 300, 5),
  ('waxing',          'care',     'Waxing',          null, 250, 6)
on conflict (id) do nothing;

-- Shop hours Monday–Saturday 09:00–20:00, Sunday closed — for both barbers.
insert into public.barber_working_hours (barber_id, weekday, starts, ends)
select b.id, d, time '09:00', time '20:00'
from public.barbers b cross join generate_series(1, 6) d
where b.id in ('yusuf', 'besir')
on conflict (barber_id, weekday) do nothing;
