-- Cash payments, voids, revenue and the daily cash closing.
select test.prev_weekday(4) as pthu, test.prev_weekday(3) as pwed, test.next_weekday(5) as fri \gset

select test.yusuf();
select public.staff_create_appointment('yusuf', array['fade-haircut'], test.at(:'pthu', '10:00'), 'walk_in', null, 'Day', 'Alpha', '070 222 001') as a1 \gset
select public.staff_create_appointment('yusuf', array['beard-trim'],   test.at(:'pthu', '11:00'), 'walk_in', null, 'Day', 'Bravo', '070 222 002') as a2 \gset
select public.staff_create_appointment('besir', array['classic-haircut'], test.at(:'pthu', '10:00'), 'walk_in', null, 'Day', 'Charlie', '070 222 003') as a3 \gset
select public.staff_create_appointment('besir', array['hair-wash'],     test.at(:'pthu', '12:00'), 'walk_in', null, 'Day', 'Delta', '070 222 004') as a4 \gset
select public.staff_create_appointment('yusuf', array['hair-wash'],     test.at(:'pthu', '13:00'), 'walk_in', null, 'Day', 'Echo', '070 222 005') as a5 \gset
select public.staff_create_appointment('yusuf', array['hair-wash'],     test.at(:'pthu', '14:00'), 'walk_in', null, 'Day', 'Foxtrot', '070 222 006') as a6 \gset

select public.record_cash_payment(:'a1', 400);
select public.record_cash_payment(:'a2', 200);
select public.set_appointment_status(:'a5', 'cancelled');
select public.set_appointment_status(:'a6', 'no_show');
select test.throws(format($$select public.record_cash_payment(%L, 400)$$, :'a1'), 'already_paid', 'cash cannot be recorded twice');
select test.throws(format($$select public.record_cash_payment(%L, 100)$$, :'a5'), 'not_completed', 'no cash for a cancelled booking');
select test.throws(format($$select public.record_cash_payment(%L, 100)$$, :'a6'), 'not_completed', 'no cash for a no-show');
select test.throws(format($$select public.record_cash_payment(%L, 0)$$, :'a4'), 'amount', 'amount must be positive');
reset role; select test.besir();
select public.record_cash_payment(:'a3', 350);
reset role; select test.yusuf();

select test.ok((select expected_mkd = 950 from public.get_day_cash_summary(:'pthu')), 'expected cash = recorded payments only (400 + 200 + 350 = 950)');
select test.ok((select revenue_by_barber = '{"yusuf": 600, "besir": 350}'::jsonb from public.get_day_cash_summary(:'pthu')), 'revenue per barber: Yusuf 600, Besir 350');
select test.ok((select paid_count = 3 and unpaid_count = 1 and cancelled_count = 1 and no_show_count = 1 from public.get_day_cash_summary(:'pthu')), 'unpaid, cancelled and no-show are counted separately, never as cash');
select test.ok((select sum(revenue_mkd) = 950 from public.revenue_report(:'pthu', :'pthu', 'day') where barber_id is null), 'owner revenue report: total row 950');
select test.ok((select revenue_mkd = 350 from public.revenue_report(:'pthu', :'pthu', 'day') where barber_id = 'besir'), 'owner sees Besir''s revenue 350');
select test.ok(test.count(format($$select * from public.revenue_report(%L::date - 40, %L::date, 'month')$$, :'pthu', :'pthu')) >= 3, 'monthly report works');
select test.ok(test.count(format($$select * from public.revenue_report(%L::date - 14, %L::date, 'week')$$, :'pthu', :'pthu')) >= 3, 'weekly report works');

-- ——— closing ———
select test.throws($$select public.confirm_daily_closing(current_date + 1, 100)$$, 'future_day', 'a future day cannot be closed');
select public.confirm_daily_closing(:'pthu', 900, 'Short 50 — counted twice') as c1 \gset
select test.ok((select expected_mkd = 950 and actual_mkd = 900 and difference_mkd = -50 and revision = 1 and confirmed_by_name = 'Yusuf'
                from public.daily_cash_closings where id = :'c1'), 'closing stores expected 950, counted 900, difference −50');
select test.throws(format($$select public.confirm_daily_closing(%L, 950)$$, :'pthu'), 'already_closed', 'a day is closed once');
-- after the FIRST closing (revision 1, nothing superseded) the day is already locked for staff
reset role; select test.besir();
select test.throws(format($$select public.record_cash_payment(%L, 100)$$, :'a4'), 'forbidden', 'right after the first closing, Besir cannot record cash for that day');
reset role; select test.yusuf();
select test.throws(format($$select public.confirm_daily_closing(%L, 950, '', true)$$, :'pthu'), 'note_required', 'a correction needs a note');
select public.confirm_daily_closing(:'pthu', 950, 'Found 50 in the drawer', true) as c2 \gset
select test.ok((select revision = 2 and supersedes = :'c1' and difference_mkd = 0 from public.daily_cash_closings where id = :'c2'), 'correction = new revision 2; revision 1 is kept');
select test.ok((select count(*) = 2 from public.daily_cash_closings where business_date = :'pthu'), 'closing history keeps both records');
reset role;
select test.throws(format($$update public.daily_cash_closings set actual_mkd = 950 where id = %L$$, :'c1'), 'closings_are_permanent', 'closings cannot be edited, even by the database admin');
select test.throws(format($$delete from public.daily_cash_closings where id = %L$$, :'c1'), 'closings_are_permanent', 'closings cannot be deleted');
select test.ok((select sum(amount_mkd) = 950 from public.payments where appointment_id in (:'a1', :'a2', :'a3') and voided_at is null), 'payment records were not changed to balance the cash');

-- ——— staff after the day is closed ———
select test.besir();
select test.throws(format($$select public.record_cash_payment(%L, 100)$$, :'a4'), 'forbidden', 'after Yusuf closed the day, Besir cannot record cash for it');
reset role; select test.yusuf();
select public.record_cash_payment(:'a4', 100);
select test.ok((select expected_mkd = 1050 from public.get_day_cash_summary(:'pthu')), 'Yusuf can still record late cash; the summary shows the new expected total');

-- ——— void (undo) keeps the record ———
select test.throws(format($$select public.void_cash_payment(%L, '')$$, :'a2'), 'reason_required', 'an undo needs a reason');
select public.void_cash_payment(:'a2', 'Wrong appointment');
select test.ok((select count(*) = 1 and bool_and(voided_at is not null and void_reason = 'Wrong appointment') from public.payments where appointment_id = :'a2'), 'voided payment stays in the records with its reason');
select test.ok((select status = 'confirmed' from public.appointments where id = :'a2'), 'the appointment returns to unpaid');
select test.ok((select expected_mkd = 850 from public.get_day_cash_summary(:'pthu')), 'voided cash no longer counts (1050 − 200)');
select public.record_cash_payment(:'a2', 200);
select test.ok((select count(*) = 2 from public.payments where appointment_id = :'a2'), 'cash can be recorded again; the history shows both');
reset role;
select test.throws(format($$update public.payments set amount_mkd = 1 where appointment_id = %L and voided_at is null$$, :'a1'), 'payments_are_permanent', 'payment amounts can never be edited');
select test.throws(format($$delete from public.payments where appointment_id = %L$$, :'a1'), 'payments_are_permanent', 'payments can never be deleted');
select test.ok(not exists (select 1 from public.payments where voided_at is null group by appointment_id having count(*) > 1), 'never two valid payments for one appointment');
