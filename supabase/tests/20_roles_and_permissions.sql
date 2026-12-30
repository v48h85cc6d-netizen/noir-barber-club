-- Owner vs staff vs a signed-up stranger. Every check runs as that identity through RLS / grants.
select test.prev_weekday(2) as ptue, test.prev_weekday(3) as pwed, test.next_weekday(5) as fri \gset

-- ——— the redirect decision after /login ———
select test.yusuf();
select test.ok((select role = 'owner' and barber_id = 'yusuf' and username = 'Yusuf' from public.my_staff_profile()), 'Yusuf → owner (→ /admin/owner/overview)');
reset role; select test.besir();
select test.ok((select role = 'staff' and barber_id = 'besir' and username = 'Besir' from public.my_staff_profile()), 'Besir → staff (→ /admin/barber/today)');
reset role; select test.stranger();
select test.ok(test.count('select * from public.my_staff_profile()') = 0, 'an Auth user without a staff profile gets no role (public sign-up gives nothing)');
select test.ok(test.count('select * from public.appointments') = 0, 'stranger sees no appointments');
select test.ok(test.count('select * from public.customers') = 0, 'stranger sees no customers');
select test.ok(test.count('select * from public.staff_profiles') = 0, 'stranger sees no staff profiles');
select test.throws($$select public.revenue_report(current_date - 7, current_date)$$, 'forbidden', 'stranger cannot read revenue');
select test.throws($$select public.get_my_reviews()$$, 'forbidden', 'stranger cannot read staff reviews');

-- ——— owner books past walk-ins for both barbers (staff mode: no notice needed) ———
reset role; select test.yusuf();
select public.staff_create_appointment('yusuf', array['fade-haircut'], test.at(:'ptue', '09:00'), 'walk_in', null, 'Cash', 'Yusufclient', '070 111 001') as y1 \gset
select public.staff_create_appointment('besir', array['classic-haircut'], test.at(:'ptue', '09:00'), 'walk_in', null, 'Cash', 'Besirclient', '070 111 002') as b1 \gset
select public.staff_create_appointment('besir', array['beard-trim'], test.at(:'pwed', '12:00'), 'phone', null, 'Late', 'Payer', '070 111 003') as b2 \gset
select test.ok(test.count('select * from public.appointments') = (select count(*) from public.appointments), 'owner sees every appointment');
select test.throws($$select public.staff_create_appointment('besir', array['fade-haircut'], now() + interval '1 day', 'online', null, 'A', 'B', '070 111 004')$$, 'invalid', 'staff bookings cannot pretend to be online');

-- ——— Besir: only his own data ———
reset role; select test.besir();
select test.ok(test.count($$select * from public.appointments where barber_id <> 'besir'$$) = 0 and test.count('select * from public.appointments') > 0, 'Besir sees only his own appointments');
select test.ok(test.count($$select * from public.customers where last_name = 'Yusufclient'$$) = 0, 'Besir cannot see Yusuf''s customers');
select test.ok(test.count($$select * from public.customers where last_name = 'Besirclient'$$) = 1, 'Besir sees his own customer');
select test.ok(test.count('select * from public.staff_profiles') = 1, 'Besir sees only his own staff profile');
select test.ok(test.count('select * from public.daily_cash_closings') = 0, 'Besir cannot see daily closings');
select test.ok(test.count('select * from public.audit_log') = 0, 'Besir cannot see the audit log');
select test.ok(test.count('select * from public.reviews') = 0, 'Besir cannot read the reviews table (moderation is Yusuf''s)');
select test.ok(test.count('select * from public.service_price_history') = 0, 'Besir cannot see price history');
select test.ok(test.count($$select * from public.barber_working_hours where barber_id = 'yusuf'$$) = 0, 'Besir cannot see Yusuf''s schedule');
select test.throws(format($$select public.set_appointment_status(%L, 'no_show')$$, :'y1'), 'forbidden', 'Besir cannot change Yusuf''s appointment');
select test.throws(format($$select public.record_cash_payment(%L, 400)$$, :'y1'), 'forbidden', 'Besir cannot record cash for Yusuf''s appointment');
select test.throws(format($$update public.appointments set status = 'cancelled' where id = %L$$, :'b1'), 'permission denied%', 'no direct writes to appointments (functions only)');
select test.throws(format($$insert into public.payments (appointment_id, amount_mkd, recorded_by, recorded_by_name, recorded_by_role) values (%L, 1, auth.uid(), 'x', 'staff')$$, :'b1'), 'permission denied%', 'no direct inserts into payments');
select test.ok(test.affected($$update public.barbers set years_experience = 50 where id = 'besir'$$) = 0, 'Besir cannot edit barber records directly');
select test.ok(test.affected($$update public.staff_profiles set role = 'owner'$$) = 0, 'Besir cannot make himself owner');
select test.ok(test.affected($$update public.services set price_mkd = 1$$) = 0, 'Besir cannot change prices');
select test.ok(test.affected($$update public.business_settings set booking_window_days = 90$$) = 0, 'Besir cannot change booking settings');
select test.throws($$select public.get_day_cash_summary(current_date)$$, 'forbidden', 'Besir cannot open the daily cash summary');
select test.throws($$select public.confirm_daily_closing(current_date - 1, 100)$$, 'forbidden', 'Besir cannot confirm a cash closing');
select test.throws(format($$select public.void_cash_payment(%L, 'mistake')$$, :'b1'), 'forbidden', 'Besir cannot undo payments');
select test.throws($$select public.staff_create_appointment('besir', array['fade-haircut'], now() + interval '1 day', 'phone', null, 'A', 'B', '070 111 004')$$, 'forbidden', 'Besir cannot create bookings (owner only, as in the dashboard)');
select test.throws(format($$select public.anonymize_customer(id) from public.customers limit 1$$), 'forbidden', 'Besir cannot anonymise customers');
select test.throws($$select private.link_staff_account('x@y.z', 'X', 'owner', null)$$, 'permission denied%', 'nobody signed in can call the installer function');
select public.update_my_barber_profile('Fades and classic cuts', 'Fades', '@besir', null);
reset role;
select test.ok((select bio = 'Fades and classic cuts' from public.barbers where id = 'besir') and (select bio = '' from public.barbers where id = 'yusuf'), 'Besir edits only his own public profile text');

-- ——— Besir's own status / payment rights ———
select test.besir();
select public.record_cash_payment(:'b1', 350);
select test.ok((select status = 'completed' from public.appointments where id = :'b1'), 'Besir records cash for his own appointment → completed');
select test.throws(format($$select public.set_appointment_status(%L, 'cancelled')$$, :'b1'), 'paid', 'a paid appointment is locked');
reset role; select test.yusuf();
select public.staff_create_appointment('besir', array['fade-haircut'], test.at(:'fri', '16:00'), 'phone', null, 'Future', 'Client', '070 111 005') as bf \gset
reset role; select test.besir();
select test.throws(format($$select public.set_appointment_status(%L, 'no_show')$$, :'bf'), 'not_started', 'no-show only after the start time');
select test.throws(format($$select public.record_cash_payment(%L, 400)$$, :'bf'), 'not_started_pay', 'no cash before the appointment starts');
select public.set_appointment_status(:'bf', 'cancelled');
select test.throws(format($$select public.set_appointment_status(%L, 'confirmed')$$, :'bf'), 'not_in_workflow', 'Besir cannot re-open a cancelled booking');
reset role; select test.yusuf();
select public.set_appointment_status(:'bf', 'confirmed');
select test.ok((select status = 'confirmed' and cancelled_at is null from public.appointments where id = :'bf'), 'Yusuf can re-open a cancelled booking');

-- ——— revenue visibility ———
reset role; select test.besir();
select test.ok(test.count($$select * from public.revenue_report(current_date - 30, current_date, 'day') where barber_id is distinct from 'besir'$$) = 0, 'Besir''s revenue report has only his own rows (no total, nothing of Yusuf)');
select test.ok(test.count($$select * from public.payment_history(current_date - 30, current_date) where barber_id <> 'besir'$$) = 0, 'Besir''s payment history has only his own payments');

-- ——— owner protections ———
reset role; select test.yusuf();
select test.throws($$update public.staff_profiles set role = 'staff' where username = 'Yusuf'$$, 'forbidden', 'nobody can change their own role');
select test.throws($$update public.staff_profiles set active = false where username = 'Yusuf'$$, 'forbidden', 'the owner cannot deactivate himself');
reset role; select set_config('request.jwt.claim.sub', '', false);
select test.throws($$update public.staff_profiles set active = false where username = 'Yusuf'$$, 'last_owner', 'there must always be one active owner (even for the database admin)');
select test.yusuf();
select test.ok(test.affected($$update public.barbers set years_experience = 15 where id = 'yusuf'$$) = 1, 'owner edits barber profiles');
select test.ok(test.count($$select * from public.audit_log where action in ('appointment.create', 'payment.cash', 'barbers.update')$$) >= 3, 'owner sees audited actions');
reset role;
select test.throws($$update public.audit_log set action = 'x'$$, 'append_only', 'the audit log cannot be edited');
select test.throws($$delete from public.audit_log$$, 'append_only', 'the audit log cannot be deleted');
