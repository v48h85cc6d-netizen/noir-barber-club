-- Customer reviews: submission, anti-spam, public view, moderation, staff visibility.
select test.anon('203.0.113.50');
select test.ok(public.submit_review('besir', 'Arben', 5, 'Best fade in town', 'sq', '{"quality": 5}') = 'submitted', 'visitor submits a review (no booking code)');
select test.ok(test.count($$select * from public.get_public_reviews('besir')$$) = 0, 'a new review is pending: not public yet');
select test.throws($$select * from public.reviews$$, 'permission denied%', 'visitors cannot read the reviews table');
select test.ok(public.submit_review('besir', 'Arben', 4, 'Again') = 'duplicate', 'same name, same barber, same day → duplicate');
select test.anon('203.0.113.54');
select test.ok(public.submit_review('besir', 'Visit', 5, 'see www.spam.com') = 'links', 'links refused');
select test.ok(public.submit_review('besir', 'Visit', 5, 'call 070 123 456') = 'links', 'phone numbers refused');
select test.ok(public.submit_review('besir', 'Visit', 5, 'mail me a@b.co') = 'links', 'email addresses refused');
select test.throws($$select public.submit_review('besir', 'Visit', 6)$$, 'invalid', 'rating must be 1–5');
select test.throws($$select public.submit_review('besir', 'X', 5)$$, 'invalid', 'name too short');
select test.throws($$select public.submit_review('besir', 'Visit', 5, '', null, '{"price": 5}')$$, 'invalid', 'unknown rating category refused');
select test.throws($$select public.submit_review('nobody', 'Visit', 5)$$, 'invalid', 'unknown barber refused');
select test.anon('203.0.113.51');
select public.submit_review('yusuf', 'Driton', 4, 'Very good');
select public.submit_review('besir', 'Gani', 2, 'Waited long');
select test.ok(public.submit_review('yusuf', 'Hana', 5, '') = 'duplicate', 'one review per barber per day from the same address');
select test.anon('203.0.113.53');
select public.submit_review('yusuf', 'Hana', 5, '');
select test.anon('203.0.113.60');
select test.ok(public.submit_review('besir', 'Arben', 5) = 'duplicate', 'attempt 1 refused (duplicate name)');
select test.ok(public.submit_review('besir', 'Arben', 5) = 'duplicate', 'attempt 2 refused');
select test.ok(public.submit_review('besir', 'Arben', 5) = 'duplicate', 'attempt 3 refused');
select test.throws($$select public.submit_review('besir', 'Ilir', 5)$$, 'rate_limited', 'refused attempts still count: 4th within an hour → rate_limited');

reset role;
select id as arben from public.reviews where author_name = 'Arben' \gset
select test.besir();
select test.throws(format($$select public.moderate_review(%L, 'approve')$$, :'arben'), 'forbidden', 'Besir cannot approve his own review');
select test.throws(format($$select public.moderate_review(%L, 'delete')$$, :'arben'), 'forbidden', 'Besir cannot delete reviews');
select test.ok(test.count('select * from public.get_my_reviews()') = 0, 'Besir sees no pending reviews');

reset role; select test.yusuf();
select test.ok(test.count('select * from public.reviews') = 4, 'Yusuf sees all reviews, pending included');
select public.moderate_review(id, 'approve') from public.reviews where author_name in ('Arben', 'Driton', 'Hana');
select public.moderate_review(id, 'reject', 'Not about the service') from public.reviews where author_name = 'Gani';
select public.moderate_review(id, 'hide_comment') from public.reviews where author_name = 'Driton';

reset role; select test.anon('203.0.113.52');
select test.ok(test.count('select * from public.get_public_reviews()') = 3, 'public: the 3 approved reviews');
select test.ok((select comment = '' and comment_hidden from public.get_public_reviews('yusuf') where author_name = 'Driton'), 'hidden comment is not published (stars still count)');
select test.ok((select review_count = 2 and average_rating = 4.50 from public.get_review_stats() where barber_id = 'yusuf'), 'stats: Yusuf 2 approved reviews, average 4.5');
select test.ok((select review_count = 1 from public.get_review_stats() where barber_id = 'besir'), 'stats: rejected review not counted');
select test.ok(not exists (select 1 from public.get_public_reviews() where comment ilike '%verified%'), 'nothing is labelled verified');

reset role; select test.besir();
select test.ok(test.count('select * from public.get_my_reviews()') = 1 and (select author_name = 'Arben' from public.get_my_reviews()), 'Besir sees only his own approved review');

reset role; select test.yusuf();
select public.moderate_review(id, 'delete', 'Customer asked') from public.reviews where author_name = 'Hana';
select test.ok(test.count($$select * from public.reviews where author_name = 'Hana'$$) = 0, 'deleted review is gone');
select test.ok((select snapshot ->> 'author_name' = 'Hana' from public.review_moderation_log where action = 'delete'), 'moderation log keeps a snapshot of the deleted review');
select test.ok(test.count('select * from public.review_moderation_log') = 6, 'every moderation step is logged (3 approve, reject, hide, delete)');
reset role;
