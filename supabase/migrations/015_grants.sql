-- 015 — Privileges (defence in depth on top of row-level security)
--
-- Supabase grants every new table and function to anon/authenticated by default and lets row-level
-- security decide. Here everything is first taken away, then only what the website needs is granted.
-- Run this file LAST.

-- ——— tables ———
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- customers (anon): only the public columns of active barbers and active services
grant select (id, display_name, years_experience, bio, specialty, instagram, photo_path, active, sort_order) on public.barbers to anon;
grant select (id, category, name, duration_minutes, price_mkd, active, sort_order) on public.services to anon;

-- signed-in staff: reads (row-level security narrows Besir to his own rows)
grant select on public.business_settings, public.barbers, public.staff_profiles, public.services, public.service_price_history,
                public.customers, public.barber_working_hours, public.barber_breaks, public.barber_time_off,
                public.appointments, public.appointment_services, public.payments, public.daily_cash_closings,
                public.booking_restrictions, public.barber_availability, public.reviews, public.review_moderation_log,
                public.notifications, public.audit_log
  to authenticated;

-- direct writes the owner makes on configuration tables (policies allow the owner only)
grant update on public.business_settings to authenticated;
grant insert, update on public.barbers, public.services to authenticated;
grant update (username, email, role, barber_id, active) on public.staff_profiles to authenticated;
grant update (first_name, last_name, phone, notes) on public.customers to authenticated;
grant insert, update, delete on public.barber_working_hours, public.barber_breaks, public.barber_time_off,
                                public.booking_restrictions, public.barber_availability to authenticated;
-- appointments, appointment_services, payments, closings, reviews, logs: NO direct writes — functions only.

-- ——— private schema: only the helpers that row-level security policies call ———
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant usage on schema private to anon, authenticated;
grant execute on function private.is_owner(), private.is_staff(), private.my_barber_id() to anon, authenticated;
-- pure text functions behind the generated columns of customers (needed when the owner edits a customer)
grant execute on function private.norm_phone(text), private.norm_name(text) to authenticated;

-- ——— functions: nothing by default ———
revoke execute on all functions in schema public from public, anon, authenticated;

-- public (website visitors, no login)
grant execute on function
  public.get_booking_settings(),
  public.get_bookable_days(text, date, date),
  public.get_available_slots(text, date, text[]),
  public.create_booking(text, text[], timestamptz, text, text, text, text),
  public.find_my_appointments(text, text, text),
  public.cancel_my_appointment(uuid, text, text, text),
  public.submit_review(text, text, int, text, text, jsonb),
  public.get_public_reviews(text, int),
  public.get_review_stats()
  to anon, authenticated;

-- staff (each function checks owner/staff itself)
grant execute on function
  public.my_staff_profile(),
  public.set_appointment_status(uuid, public.appointment_status),
  public.record_cash_payment(uuid, int),
  public.revenue_report(date, date, text),
  public.payment_history(date, date),
  public.get_my_reviews(),
  public.update_my_barber_profile(text, text, text, text),
  -- owner only (refused for staff inside the function)
  public.staff_create_appointment(text, text[], timestamptz, public.booking_source, uuid, text, text, text, text),
  public.reschedule_appointment(uuid, text, text[], timestamptz, text),
  public.void_cash_payment(uuid, text),
  public.get_day_cash_summary(date),
  public.confirm_daily_closing(date, int, text, boolean),
  public.moderate_review(uuid, public.review_action, text),
  public.set_booking_day(date, boolean, text),
  public.set_barber_day(text, date, boolean, text),
  public.anonymize_customer(uuid)
  to authenticated;

-- future objects created by the postgres role start closed too
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
