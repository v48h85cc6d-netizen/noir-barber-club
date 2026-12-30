-- Structural checks over the whole schema.
select test.ok(not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                           where n.nspname in ('public', 'private') and c.relkind = 'r' and not c.relrowsecurity),
  'row-level security is ON for every table in public and private');
select test.ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                           where n.nspname in ('public', 'private') and p.prosecdef
                             and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  'every SECURITY DEFINER function pins its search_path');
select test.ok((select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute'))
               = array['cancel_my_appointment', 'create_booking', 'find_my_appointments', 'get_available_slots', 'get_bookable_days',
                       'get_booking_settings', 'get_public_reviews', 'get_review_stats', 'submit_review'],
  'visitors can call exactly the 9 public functions');
select test.ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                           where n.nspname = 'private' and has_function_privilege('anon', p.oid, 'execute')
                             and p.proname not in ('is_owner', 'is_staff', 'my_barber_id')),
  'visitors can call no private function except the 3 role checks');
select test.ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                           where n.nspname = 'private' and has_function_privilege('authenticated', p.oid, 'execute')
                             and p.proname not in ('is_owner', 'is_staff', 'my_barber_id', 'norm_phone', 'norm_name')),
  'signed-in users can call no other private function (no installer, no rate-limit, no audit writer)');
select test.ok(not exists (select 1 from information_schema.role_table_grants
                           where grantee = 'anon' and table_schema = 'public' and privilege_type <> 'SELECT'),
  'visitors have no insert/update/delete grant on any table');
select test.ok((select array_agg(distinct table_name::text order by table_name::text) from information_schema.column_privileges
                where grantee = 'anon' and table_schema = 'public') = array['barbers', 'services'],
  'visitors can read only barbers and services (selected columns)');
select test.ok(not exists (select 1 from information_schema.column_privileges where grantee = 'anon' and table_name = 'barbers' and column_name = 'phone'),
  'barber phone numbers are not readable by visitors');
select test.ok(not has_table_privilege('authenticated', 'public.appointments', 'insert') and not has_table_privilege('authenticated', 'public.payments', 'update')
               and not has_table_privilege('authenticated', 'public.daily_cash_closings', 'insert') and not has_table_privilege('authenticated', 'public.reviews', 'update'),
  'no direct writes on appointments, payments, closings or reviews for signed-in users');
select test.ok((select count(*) from pg_constraint where conname = 'appointments_no_overlap' and contype = 'x') = 1, 'double bookings are blocked by an exclusion constraint');
select test.ok(not exists (select 1 from pg_policies where schemaname = 'public' and roles @> array['public']::name[]), 'no policy is open to every role');
