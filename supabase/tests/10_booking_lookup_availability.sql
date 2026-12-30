-- Customer booking, lookup, cancellation and both availability systems.
select test.next_weekday(2) as tue, test.next_weekday(3) as wed, test.next_weekday(4) as thu,
       test.next_weekday(5) as fri, test.next_weekday(0) as sun, test.next_weekday(1, 2) as mon,
       test.next_weekday(1, 9) as mon2 \gset

-- ——— what a visitor can and cannot read directly ———
select test.anon();
select test.throws('select * from public.customers', 'permission denied%', 'visitor cannot read customers');
select test.throws('select * from public.appointments', 'permission denied%', 'visitor cannot read appointments');
select test.throws('select * from public.payments', 'permission denied%', 'visitor cannot read payments');
select test.throws('select phone from public.barbers', 'permission denied%', 'visitor cannot read barber phone numbers');
select test.throws('select * from private.rate_events', 'permission denied%', 'visitor cannot read rate-limit data');
select test.ok(test.count('select id, display_name from public.barbers') = 2, 'visitor sees the 2 active barbers (public columns)');
select test.ok(test.count('select id from public.services') = 6, 'visitor sees the 6 active services');

-- ——— slots ———
select test.ok(test.count(format($$select * from public.get_available_slots('yusuf', %L, array['fade-haircut'])$$, :'tue')) = 43,
  'Tuesday 09:00–20:00, 30 min, 15-min steps → 43 start times');
select test.ok(test.count(format($$select * from public.get_available_slots('yusuf', %L, array['fade-haircut','beard-trim'])$$, :'tue')) = 42,
  'two services (45 min) → 42 start times (09:00…19:15)');
select test.ok(test.count(format($$select * from public.get_available_slots('yusuf', %L, array['fade-haircut'])$$, :'sun')) = 0, 'Sunday (no hours) → no slots');
select test.throws(format($$select * from public.get_available_slots('yusuf', %L, array['face-mask'])$$, :'tue'), 'no_services', 'service without duration cannot be booked');
select test.throws(format($$select * from public.get_available_slots('yusuf', %L, array['fade-haircut','fade-haircut'])$$, :'tue'), 'no_services', 'duplicate service refused');

-- ——— booking ———
select test.ok(test.count(format($$select * from public.create_booking('yusuf', array['fade-haircut'], %L, 'Ana', 'Petrova', '+389 70 555 111', 'mk')$$, test.at(:'tue', '10:00'))) = 1,
  'visitor books Yusuf Tue 10:00 with name + phone only (no email)');
select test.anon('203.0.113.11');
select test.throws(format($$select public.create_booking('yusuf', array['beard-trim'], %L, 'Marko', 'Ilievski', '071 222 333')$$, test.at(:'tue', '10:00')), 'slot_taken', 'same time again → slot_taken');
select test.throws(format($$select public.create_booking('yusuf', array['beard-trim'], %L, 'Marko', 'Ilievski', '071 222 333')$$, test.at(:'tue', '10:15')), 'slot_taken', 'overlapping 10:15 → slot_taken');
select test.ok(test.count(format($$select * from public.create_booking('yusuf', array['beard-trim'], %L, 'Marko', 'Ilievski', '071 222 333')$$, test.at(:'tue', '10:30'))) = 1, 'back-to-back 10:30 is allowed');
select test.ok(test.count(format($$select * from public.create_booking('besir', array['fade-haircut'], %L, 'Marko', 'Ilievski', '071 222 333')$$, test.at(:'tue', '10:00'))) = 1, 'Besir is a separate chair: 10:00 with Besir works');
select test.throws(format($$select public.create_booking('yusuf', array['beard-trim'], %L, 'Marko', 'Ilievski', '071 222 333')$$, test.at(:'tue', '11:07')), 'outside_hours', 'start not on the 15-minute grid refused');
select test.throws(format($$select public.create_booking('yusuf', array['fade-haircut'], %L, 'Marko', 'Ilievski', '071 222 333')$$, test.at(:'tue', '19:45')), 'outside_hours', 'ending after closing time refused');
select test.throws(format($$select public.create_booking('yusuf', array['fade-haircut'], %L, 'Marko', 'Ilievski', '071 222 333')$$, test.at(:'sun', '10:00')), 'outside_hours', 'Sunday refused');
select test.throws(format($$select public.create_booking('yusuf', array['fade-haircut'], %L, 'Marko', 'Ilievski', '071 222 333')$$, test.at(:'tue', '12:00') + interval '35 days'), 'beyond_window', 'beyond the 21-day booking window refused');
select test.throws(format($$select public.create_booking('yusuf', array['fade-haircut'], %L, 'J0hn', 'Doe', '071 222 333')$$, test.at(:'tue', '12:00')), 'invalid', 'name with digits refused');
select test.throws(format($$select public.create_booking('yusuf', array['fade-haircut'], %L, 'John', 'Doe', 'call me')$$, test.at(:'tue', '12:00')), 'invalid', 'invalid phone refused');
reset role;
select test.ok(private.check_slot('yusuf', now() + interval '5 minutes', 30) = 'too_soon', 'less than 30 minutes ahead → too_soon');
select test.ok((select count(*) from public.customers where first_name = 'Marko') = 1, 'repeat customer is stored once');
select test.ok((select email is null from public.customers where first_name = 'Ana'), 'no email stored for online bookings');

-- ——— lookup (first name + last name + phone; no code, no email) ———
select test.anon('203.0.113.20');
select test.ok(test.count($$select * from public.find_my_appointments('Ana', 'Petrova', '+389 70 555 111')$$) = 1, 'lookup finds the booking');
select test.ok(test.count($$select * from public.find_my_appointments('ana', 'PETROVA', '070 555 111')$$) = 1, 'lookup: other case + local number format');
select test.ok(test.count($$select * from public.find_my_appointments('Ana', 'Petrova', '00389 (0)70-555-111')$$) = 1, 'lookup: 00389 (0) format');
select test.ok(test.count($$select * from public.find_my_appointments('Ana', 'Ivanova', '+389 70 555 111')$$) = 0, 'wrong last name → nothing');
select test.ok(test.count($$select * from public.find_my_appointments('Ana', 'Petrova', '+389 70 555 112')$$) = 0, 'wrong phone → nothing');
select test.ok(test.count($$select * from public.find_my_appointments('Marko', 'Ilievski', '071 222 333')$$) = 2, 'Marko sees only his own 2 bookings');
select test.ok((select bool_and(can_cancel) from public.find_my_appointments('Ana', 'Petrova', '+389 70 555 111')), 'upcoming booking can be cancelled');
select test.anon('203.0.113.21');
select test.ok(test.count(format($$select * from public.create_booking('yusuf', array['hair-wash'], %L, 'Elmë', 'Hoxha', '+389 75 100 200')$$, test.at(:'tue', '15:00'))) = 1, 'booking with ë');
select test.ok(test.count($$select * from public.find_my_appointments('Elme', 'Hoxha', '075 100 200')$$) = 1, 'lookup without the accent finds it (Elme = Elmë)');

-- ——— customer cancellation ———
select id as ana_appt from public.find_my_appointments('Ana', 'Petrova', '+389 70 555 111') \gset
select test.ok(public.cancel_my_appointment(:'ana_appt', 'Marko', 'Ilievski', '071 222 333') = 'not_found', 'another person cannot cancel Ana''s booking (not_found)');
select test.ok(public.cancel_my_appointment(:'ana_appt', 'Ana', 'Petrova', '070 555 111') = 'cancelled', 'cancel returns cancelled');
select test.ok((select status = 'cancelled' from public.find_my_appointments('Ana', 'Petrova', '+389 70 555 111')), 'Ana cancels her own booking');
select test.ok(public.cancel_my_appointment(:'ana_appt', 'Ana', 'Petrova', '070 555 111') = 'already_cancelled', 'cancelling twice refused');
select test.anon('203.0.113.77');
select public.cancel_my_appointment(gen_random_uuid(), 'Guess', 'Name', '070 999 99' || g) from generate_series(10, 19) g;
select test.throws($$select public.cancel_my_appointment(gen_random_uuid(), 'Guess', 'Name', '070 999 990')$$, 'rate_limited', 'failed cancel guesses count: 11th attempt → rate_limited');
select test.anon('203.0.113.22');
select test.ok(test.count(format($$select * from public.create_booking('yusuf', array['fade-haircut'], %L, 'Ilir', 'Berisha', '+389 78 300 400')$$, test.at(:'tue', '10:00'))) = 1, 'the freed 10:00 slot can be booked again');
reset role;
update public.business_settings set cancellation_hours = 72;
select test.anon('203.0.113.22');
select id as ilir_appt from public.find_my_appointments('Ilir', 'Berisha', '+389 78 300 400') \gset
select test.ok(not (select can_cancel from public.find_my_appointments('Ilir', 'Berisha', '+389 78 300 400')) or :'tue'::date - (now() at time zone 'Europe/Skopje')::date > 3, 'cancellation rule (72 h) reflected in can_cancel');
reset role;
update public.business_settings set cancellation_hours = 0;

-- ——— rate limits ———
select test.anon('203.0.113.99');
select public.find_my_appointments('Nobody', 'Here', '070 000 00' || g) from generate_series(1, 8) g;
select test.throws($$select public.find_my_appointments('Nobody', 'Here', '070 000 009')$$, 'rate_limited', '9th lookup from one address within 10 min → rate_limited');
select test.anon('203.0.113.100');
select test.ok(test.count($$select * from public.find_my_appointments('Ana', 'Petrova', '+389 70 555 111')$$) = 1, 'another address is not affected');
reset role;
select test.anon(null);
select public.find_my_appointments('Phone', 'Limit', '070 123 456') from generate_series(1, 8);
select test.throws($$select public.find_my_appointments('Phone', 'Limit', '070 123 456')$$, 'rate_limited', 'same phone 9 times (address unknown) → rate_limited');

-- ——— A. global booking availability (owner only) ———
reset role; select test.yusuf();
select public.set_booking_day(:'wed', true, 'Holiday');
select test.anon('203.0.113.30');
select test.throws(format($$select public.create_booking('yusuf', array['fade-haircut'], %L, 'Ana', 'Petrova', '070 555 111')$$, test.at(:'wed', '10:00')), 'closed', 'one-time "No bookings" date: customers cannot book');
select test.ok(test.count(format($$select * from public.get_available_slots('besir', %L, array['fade-haircut'])$$, :'wed')) = 0, 'no slots for anyone on a closed date');
select test.ok((select reason = 'closed' from public.get_bookable_days('yusuf', :'wed'::date, :'wed'::date)), 'calendar (get_bookable_days) shows the date as closed');
reset role; select test.yusuf();
insert into public.booking_restrictions (rule_type, weekdays, note) values ('weekly', array[1]::smallint[], 'Closed on Mondays');
select test.throws($$insert into public.booking_restrictions (rule_type, weekdays) values ('weekly', array[1,2]::smallint[])$$, 'rule_conflict', 'overlapping recurring rule refused');
select test.anon('203.0.113.31');
select test.throws(format($$select public.create_booking('yusuf', array['fade-haircut'], %L, 'Ana', 'Petrova', '070 555 111')$$, test.at(:'mon', '10:00')), 'closed', 'recurring weekday rule closes Mondays');
reset role; select test.yusuf();
select public.set_booking_day(:'mon2', false, 'Open this Monday');
select test.anon('203.0.113.32');
select test.ok(test.count(format($$select * from public.create_booking('yusuf', array['fade-haircut'], %L, 'Ana', 'Petrova', '070 555 111')$$, test.at(:'mon2', '10:00'))) = 1, 'one-time "open" re-opens a single Monday');
select test.throws(format($$select public.create_booking('yusuf', array['fade-haircut'], %L, 'Ana', 'Petrova', '070 555 111')$$, test.at(:'mon', '11:00')), 'closed', 'the other Mondays stay closed');
reset role; select test.yusuf();
select public.set_booking_day(:'mon2', true);
select test.ok((select count(*) from public.booking_restrictions where rule_date = :'mon2') = 0, 'closing it again removes the exception instead of stacking rules');
select test.ok((select count(*) from public.appointments where starts_at = test.at(:'mon2', '10:00') and status = 'booked') = 1, 'closing a date never deletes or cancels existing appointments');

-- ——— B. individual barber availability ———
select public.set_barber_day('besir', :'thu', true, 'Day off');
select test.anon('203.0.113.33');
select test.throws(format($$select public.create_booking('besir', array['fade-haircut'], %L, 'Ana', 'Petrova', '070 555 111')$$, test.at(:'thu', '10:00')), 'barber_off', 'Besir OFF: cannot be booked');
select test.ok(test.count(format($$select * from public.create_booking('yusuf', array['fade-haircut'], %L, 'Ana', 'Petrova', '070 555 111')$$, test.at(:'thu', '10:00'))) = 1, 'Yusuf is still bookable that day (OFF is per barber)');
reset role; select test.besir();
select test.ok(test.count('select * from public.barber_availability') = 1, 'Besir sees his own ON/OFF rule');
select test.ok(test.count('select * from public.booking_restrictions') = 0, 'Besir does not receive the shop-wide booking rules');
select test.throws(format($$select public.set_barber_day('besir', %L, false)$$, :'thu'), 'forbidden', 'Besir cannot switch himself ON');
select test.throws(format($$select public.set_barber_day('yusuf', %L, true)$$, :'fri'), 'forbidden', 'Besir cannot switch Yusuf OFF');
select test.throws(format($$select public.set_booking_day(%L, true)$$, :'fri'), 'forbidden', 'Besir cannot close booking dates');
select test.throws($$insert into public.booking_restrictions (rule_type, weekdays) values ('weekly', array[6]::smallint[])$$, '%row-level security%', 'Besir cannot insert a global rule directly');
select test.ok(test.affected($$delete from public.barber_availability$$) = 0, 'Besir cannot delete his OFF rule directly');
select test.ok(test.affected($$update public.barber_availability set enabled = false$$) = 0, 'Besir cannot disable his OFF rule directly');
reset role; select test.yusuf();
select public.set_barber_day('yusuf', :'thu', true);
select test.ok((select count(*) from public.appointments where barber_id = 'yusuf' and starts_at = test.at(:'thu', '10:00') and status = 'booked') = 1, 'switching a barber OFF keeps his existing appointments');
reset role;
