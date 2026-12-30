-- LOCAL TEST ONLY: assertion helpers and identities.
create schema test;
grant usage on schema test to anon, authenticated;

-- identities: Yusuf (owner), Besir (staff), a stranger who somehow has an Auth account but no staff profile
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'yusuf@icloud.com'),
  ('00000000-0000-0000-0000-00000000000b', 'besir@icloud.com'),
  ('00000000-0000-0000-0000-00000000000c', 'stranger@example.com');

create function test.ok(cond boolean, what text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FAIL: %', what; end if;
  raise notice 'ok - %', what;
end $$;

-- runs sql and expects an error whose message matches pattern (ILIKE)
create function test.throws(sql text, pattern text, what text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if sqlerrm ilike pattern then raise notice 'ok - % (refused: %)', what, sqlerrm; return; end if;
    raise exception 'FAIL: % — expected error like "%", got "%"', what, pattern, sqlerrm;
  end;
  raise exception 'FAIL: % — expected an error like "%", but it succeeded', what, pattern;
end $$;

-- the number of rows a query returns (as the current role)
create function test.count(sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute 'select count(*) from (' || sql || ') q' into n;
  return n;
end $$;

-- dates relative to today in the shop's time zone
create function test.next_weekday(dow int, min_days int default 2) returns date language sql stable as $$
  select d::date from generate_series((now() at time zone 'Europe/Skopje')::date + min_days, (now() at time zone 'Europe/Skopje')::date + min_days + 6, interval '1 day') d
  where extract(dow from d) = dow limit 1
$$;
create function test.prev_weekday(dow int) returns date language sql stable as $$
  select d::date from generate_series((now() at time zone 'Europe/Skopje')::date - 7, (now() at time zone 'Europe/Skopje')::date - 1, interval '1 day') d
  where extract(dow from d) = dow limit 1
$$;
create function test.at(d date, t text) returns timestamptz language sql stable as $$
  select (d + t::time) at time zone 'Europe/Skopje'
$$;
grant execute on all functions in schema test to anon, authenticated;

-- switch identity (the role is changed for the rest of the session; use "reset role" first)
create function test.become(r text, uid text, addr text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid, ''), false);
  perform set_config('request.headers', case when addr is null then '' else json_build_object('x-forwarded-for', addr || ', 10.255.0.1')::text end, false);
  perform set_config('role', r, false);
end $$;
create function test.anon(addr text default '203.0.113.10') returns void language sql as $$ select test.become('anon', '', addr) $$;
create function test.yusuf() returns void language sql as $$ select test.become('authenticated', '00000000-0000-0000-0000-00000000000a', '198.51.100.1') $$;
create function test.besir() returns void language sql as $$ select test.become('authenticated', '00000000-0000-0000-0000-00000000000b', '198.51.100.2') $$;
create function test.stranger() returns void language sql as $$ select test.become('authenticated', '00000000-0000-0000-0000-00000000000c', '198.51.100.3') $$;

-- rows changed by a DML statement (as the current role; 0 = silently filtered by row-level security)
create function test.affected(sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute sql;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on all functions in schema test to anon, authenticated;
