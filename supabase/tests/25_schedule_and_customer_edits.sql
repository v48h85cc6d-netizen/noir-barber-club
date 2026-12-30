-- Owner edits through direct table writes (RLS + column grants), schedule effects on free slots.
select test.next_weekday(6) as sat, test.next_weekday(5, 9) as fri2 \gset

select test.yusuf();
select count(*) as before from public.get_available_slots('besir', :'sat', array['fade-haircut']) \gset
insert into public.barber_breaks (barber_id, weekday, starts, ends) values ('besir', 6, '12:00', '13:00');
select test.ok(test.count(format($$select * from public.get_available_slots('besir', %L, array['fade-haircut'])$$, :'sat')) = :before - 5,
  'a 12:00–13:00 break removes the 5 overlapping 30-min starts (11:45…12:45)');
insert into public.barber_time_off (barber_id, from_date, to_date, starts, ends, reason) values ('besir', :'sat', :'sat', '17:00', '20:00', 'Dentist');
select test.ok(not exists (select 1 from public.get_available_slots('besir', :'sat', array['fade-haircut']) where slot_end > test.at(:'sat', '17:00')),
  'partial time off 17:00–20:00 removes the evening');
insert into public.barber_time_off (barber_id, from_date, to_date, reason) values ('besir', :'fri2', :'fri2', 'Holiday');
select test.ok(test.count(format($$select * from public.get_available_slots('besir', %L, array['fade-haircut'])$$, :'fri2')) = 0, 'whole-day time off → no slots');
select test.ok((select reason = 'not_working' from public.get_bookable_days('besir', :'fri2', :'fri2')), 'calendar shows the day as not working');
update public.barber_working_hours set starts = '10:00' where barber_id = 'besir' and weekday = 6;
select test.ok((select min(slot_start) = test.at(:'sat', '10:00') from public.get_available_slots('besir', :'sat', array['fade-haircut'])), 'changing working hours moves the first slot to 10:00');
select test.ok((select count(*) >= 3 from public.audit_log where entity in ('barber_breaks', 'barber_time_off', 'barber_working_hours')), 'schedule changes are audited');

-- customer details: owner only, normalised columns follow
select id as cust from public.customers where first_name = 'Marko' \gset
select test.ok(test.affected(format($$update public.customers set phone = '+389 72 000 111', notes = 'Prefers scissors' where id = %L$$, :'cust')) = 1, 'owner edits a customer');
select test.ok((select phone_norm = '38972000111' from public.customers where id = :'cust'), 'normalised phone follows the edit');
select test.ok((select details ? 'changed' and not (details::text ilike '%72 000 111%') from public.audit_log where entity = 'customers' order by id desc limit 1),
  'customer edits are audited without copying the phone number');
select test.throws(format($$update public.customers set phone_norm = '1' where id = %L$$, :'cust'), '%phone_norm%', 'normalised columns cannot be written directly');
reset role; select test.besir();
select test.ok(test.affected($$update public.customers set notes = 'x'$$) = 0, 'Besir cannot edit customers');
reset role; select test.yusuf();
update public.services set price_mkd = 450 where id = 'fade-haircut';
select test.ok((select count(*) = 2 from public.service_price_history where service_id = 'fade-haircut'), 'price change kept in service_price_history');
select test.ok(exists (select 1 from public.appointment_services where service_id = 'fade-haircut' and price_mkd = 400), 'existing appointments keep the price at booking time');
update public.services set price_mkd = 400 where id = 'fade-haircut';
reset role;
