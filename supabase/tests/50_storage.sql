-- Storage buckets and policies.
select test.ok((select bool_and(public) from storage.buckets where id in ('barber-photos', 'business-assets')) and (select count(*) = 2 from storage.buckets), 'two public buckets, no other bucket');
select test.yusuf();
insert into storage.objects (bucket_id, name) values ('barber-photos', 'yusuf/portrait.webp'), ('barber-photos', 'besir/portrait.webp'), ('business-assets', 'logo.svg');
select test.ok(true, 'Yusuf uploads both barber photos and a business asset');
select test.throws($$insert into storage.objects (bucket_id, name) values ('barber-photos', 'unknown/x.webp')$$, '%row-level security%', 'barber photos must be in a barber''s folder');
reset role; select test.besir();
select test.throws($$insert into storage.objects (bucket_id, name) values ('barber-photos', 'besir/new.webp')$$, '%row-level security%', 'Besir cannot upload');
select test.ok(test.affected($$delete from storage.objects where bucket_id = 'barber-photos'$$) = 0, 'Besir cannot delete photos');
reset role; select test.anon();
select test.throws($$insert into storage.objects (bucket_id, name) values ('business-assets', 'x.png')$$, '%row-level security%', 'visitors cannot upload');
select test.ok(test.count($$select * from storage.objects where bucket_id = 'barber-photos'$$) = 2, 'visitors can read the public photos');
select test.ok(test.affected($$update storage.objects set name = 'x' where bucket_id = 'barber-photos'$$) = 0, 'visitors cannot change files');
reset role;
