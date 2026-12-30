-- 008 — Row-level security policies
--
-- Who is who (decided by the database, see 007):
--   anon (customers)  → NO direct access to private tables. Public reads: active barbers (safe columns)
--                       and active services. Booking, lookup, cancel and reviews only via functions (010, 012).
--   owner (Yusuf)     → reads everything; writes configuration tables directly; money, status and
--                       moderation changes only via audited functions.
--   staff (Besir)     → reads only his own barber profile, schedule, appointments, customers, payments
--                       and availability. Nothing of Yusuf's money, no closings, no audit log,
--                       no shop-wide booking rules, no other staff accounts.
-- Writes that are not covered by a policy are refused. Column grants (015) narrow anon further.

-- ——— business_settings ———
create policy settings_read_staff on public.business_settings for select to authenticated using (private.is_staff());
create policy settings_update_owner on public.business_settings for update to authenticated using (private.is_owner()) with check (private.is_owner());

-- ——— barbers ———
create policy barbers_public_read on public.barbers for select to anon using (active);
create policy barbers_read_staff on public.barbers for select to authenticated using (active or private.is_owner());
create policy barbers_insert_owner on public.barbers for insert to authenticated with check (private.is_owner());
create policy barbers_update_owner on public.barbers for update to authenticated using (private.is_owner()) with check (private.is_owner());
-- (Besir edits his own bio/specialty/instagram/phone through update_my_barber_profile(), 010.)

-- ——— staff_profiles ———
create policy staff_read_self_or_owner on public.staff_profiles for select to authenticated
  using (user_id = auth.uid() or private.is_owner());
create policy staff_update_owner on public.staff_profiles for update to authenticated
  using (private.is_owner()) with check (private.is_owner());
-- no insert/delete policy: accounts are linked by the installer (private.link_staff_account)

-- ——— services ———
create policy services_public_read on public.services for select to anon using (active);
create policy services_read_staff on public.services for select to authenticated using (active or private.is_staff());
create policy services_insert_owner on public.services for insert to authenticated with check (private.is_owner());
create policy services_update_owner on public.services for update to authenticated using (private.is_owner()) with check (private.is_owner());

create policy price_history_owner on public.service_price_history for select to authenticated using (private.is_owner());

-- ——— customers (private) ———
create policy customers_owner_read on public.customers for select to authenticated using (private.is_owner());
create policy customers_owner_update on public.customers for update to authenticated using (private.is_owner()) with check (private.is_owner());
create policy customers_staff_read_own on public.customers for select to authenticated
  using (exists (select 1 from public.appointments a where a.customer_id = customers.id and a.barber_id = private.my_barber_id()));

-- ——— working hours, breaks, time off ———
create policy hours_read on public.barber_working_hours for select to authenticated using (private.is_owner() or barber_id = private.my_barber_id());
create policy hours_owner_ins on public.barber_working_hours for insert to authenticated with check (private.is_owner());
create policy hours_owner_upd on public.barber_working_hours for update to authenticated using (private.is_owner()) with check (private.is_owner());
create policy hours_owner_del on public.barber_working_hours for delete to authenticated using (private.is_owner());

create policy breaks_read on public.barber_breaks for select to authenticated using (private.is_owner() or barber_id = private.my_barber_id());
create policy breaks_owner_ins on public.barber_breaks for insert to authenticated with check (private.is_owner());
create policy breaks_owner_upd on public.barber_breaks for update to authenticated using (private.is_owner()) with check (private.is_owner());
create policy breaks_owner_del on public.barber_breaks for delete to authenticated using (private.is_owner());

create policy timeoff_read on public.barber_time_off for select to authenticated using (private.is_owner() or barber_id = private.my_barber_id());
create policy timeoff_owner_ins on public.barber_time_off for insert to authenticated with check (private.is_owner());
create policy timeoff_owner_upd on public.barber_time_off for update to authenticated using (private.is_owner()) with check (private.is_owner());
create policy timeoff_owner_del on public.barber_time_off for delete to authenticated using (private.is_owner());

-- ——— appointments, services inside them, payments (read only; changes via functions) ———
create policy appointments_read on public.appointments for select to authenticated
  using (private.is_owner() or barber_id = private.my_barber_id());
create policy appointment_services_read on public.appointment_services for select to authenticated
  using (exists (select 1 from public.appointments a where a.id = appointment_id and (private.is_owner() or a.barber_id = private.my_barber_id())));
create policy payments_read on public.payments for select to authenticated
  using (private.is_owner() or exists (select 1 from public.appointments a where a.id = appointment_id and a.barber_id = private.my_barber_id()));

-- ——— daily cash closing: owner only ———
create policy closings_owner_read on public.daily_cash_closings for select to authenticated using (private.is_owner());

-- ——— A. global booking restrictions: owner only (Besir does not receive them, as in the dashboard) ———
create policy restrictions_owner_read on public.booking_restrictions for select to authenticated using (private.is_owner());
create policy restrictions_owner_ins on public.booking_restrictions for insert to authenticated with check (private.is_owner());
create policy restrictions_owner_upd on public.booking_restrictions for update to authenticated using (private.is_owner()) with check (private.is_owner());
create policy restrictions_owner_del on public.booking_restrictions for delete to authenticated using (private.is_owner());

-- ——— B. individual barber availability: owner writes; Besir reads his own ———
create policy availability_read on public.barber_availability for select to authenticated
  using (private.is_owner() or barber_id = private.my_barber_id());
create policy availability_owner_ins on public.barber_availability for insert to authenticated with check (private.is_owner());
create policy availability_owner_upd on public.barber_availability for update to authenticated using (private.is_owner()) with check (private.is_owner());
create policy availability_owner_del on public.barber_availability for delete to authenticated using (private.is_owner());

-- ——— reviews: owner reads all; moderation via moderate_review(); Besir via get_my_reviews() ———
create policy reviews_owner_read on public.reviews for select to authenticated using (private.is_owner());
create policy moderation_log_owner on public.review_moderation_log for select to authenticated using (private.is_owner());

-- ——— notifications and audit log: owner only, read only ———
create policy notifications_owner on public.notifications for select to authenticated using (private.is_owner());
create policy audit_owner_read on public.audit_log for select to authenticated using (private.is_owner());

-- private.rate_events and private.app_secrets: RLS on, NO policies, schema not exposed → unreachable.
