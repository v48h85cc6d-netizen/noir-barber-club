-- 007 — Authentication link, roles and shared helper functions
--
-- Roles come ONLY from public.staff_profiles (looked up with auth.uid() from the signed JWT).
-- Nothing the browser stores (role names, local flags) is trusted.
-- All helpers are SECURITY DEFINER with an empty search_path and fully qualified names.

-- The signed-in, ACTIVE staff profile (no row for customers, inactive staff or unknown users).
create function private.current_staff() returns public.staff_profiles
language sql stable security definer set search_path = '' as $$
  select s.* from public.staff_profiles s where s.user_id = auth.uid() and s.active
$$;

create function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_profiles s where s.user_id = auth.uid() and s.active and s.role = 'owner')
$$;

create function private.is_staff() returns boolean   -- owner OR staff
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_profiles s where s.user_id = auth.uid() and s.active)
$$;

-- The barber profile of the signed-in staff member (null for customers / inactive).
create function private.my_barber_id() returns text
language sql stable security definer set search_path = '' as $$
  select s.barber_id from public.staff_profiles s where s.user_id = auth.uid() and s.active
$$;

create function private.settings() returns public.business_settings
language sql stable security definer set search_path = '' as $$
  select * from public.business_settings where id = 1
$$;

-- Business-local date and time helpers (Europe/Skopje by default).
create function private.local_date(p_at timestamptz) returns date
language sql stable security definer set search_path = '' as $$
  select (p_at at time zone (select timezone from public.business_settings where id = 1))::date
$$;

create function private.local_ts(p_date date, p_time time) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select (p_date + p_time) at time zone (select timezone from public.business_settings where id = 1)
$$;

-- Raise the error tokens the frontend maps to messages.
create function private.deny(p_detail text default null) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception 'forbidden' using errcode = '42501', detail = coalesce(p_detail, '');
end $$;

create function private.fail(p_reason text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception '%', p_reason using errcode = 'P0001';
end $$;

-- Write one audit record. Actor = the signed-in staff member, otherwise a customer/system entry.
create function private.audit(p_action text, p_entity text, p_entity_id text, p_details jsonb default '{}'::jsonb, p_customer_name text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.staff_profiles := private.current_staff();
begin
  insert into public.audit_log (actor, actor_name, actor_role, action, entity, entity_id, details)
  values (
    me.user_id,
    coalesce(me.username, p_customer_name, 'system'),
    coalesce(me.role::text, case when p_customer_name is not null then 'customer' else 'system' end),
    p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb));
end $$;

-- ——— rate limiting for public operations ———
-- Salted SHA-256 of a value (network address, phone). The salt was generated at install (005).
create function private.hash_key(p_value text) returns text
language sql stable security definer set search_path = '' as $$
  select encode(extensions.digest((select value from private.app_secrets where name = 'hash_salt') || ':' || coalesce(p_value, ''), 'sha256'), 'hex')
$$;

-- The caller's network address as forwarded by the Supabase API gateway (PostgREST request headers).
-- Returns null when unknown (then only the phone-based limits apply). See RLS_SECURITY.md.
create function private.client_address() returns text
language plpgsql stable set search_path = '' as $$
declare
  h jsonb;
  v text;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    return null;
  end;
  v := coalesce(h ->> 'cf-connecting-ip', h ->> 'x-real-ip', btrim(split_part(h ->> 'x-forwarded-for', ',', 1)));
  return nullif(v, '');
end $$;

-- Count events of a bucket for a key inside a window; refuse when the limit is reached, else record one.
create function private.rate_limit(p_bucket text, p_key text, p_max int, p_window interval) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k text;
  n int;
begin
  if p_key is null or p_key = '' then return; end if;
  k := private.hash_key(p_bucket || ':' || p_key);
  -- serialise concurrent requests of the same key so the count cannot be raced
  perform pg_advisory_xact_lock(hashtextextended('rate:' || k, 0));
  select count(*) into n from private.rate_events where bucket = p_bucket and key_hash = k and at > now() - p_window;
  if n >= p_max then
    raise exception 'rate_limited' using errcode = 'P0001', hint = 'Too many attempts. Please wait a few minutes.';
  end if;
  insert into private.rate_events (bucket, key_hash) values (p_bucket, k);
end $$;

-- Old rate events are useless after a day; called opportunistically by the public functions.
create function private.prune_rate_events() returns void
language sql security definer set search_path = '' as $$
  delete from private.rate_events where at < now() - interval '1 day'
$$;

-- ——— staff account linking (INSTALLER ONLY — run in the SQL editor, never from the website) ———
-- Links an existing Supabase Auth user (created in Dashboard → Authentication → Users) to a role.
-- No password is involved here. Not granted to anon or authenticated.
create function private.link_staff_account(p_email text, p_username text, p_role public.staff_role, p_barber text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid;
begin
  select id into uid from auth.users where lower(email) = lower(btrim(p_email));
  if uid is null then
    raise exception 'No Auth user with email %. Create it first in Authentication → Users.', p_email;
  end if;
  insert into public.staff_profiles (user_id, username, email, role, barber_id, active)
  values (uid, btrim(p_username), lower(btrim(p_email)), p_role, p_barber, true)
  on conflict (user_id) do update
    set username = excluded.username, email = excluded.email, role = excluded.role,
        barber_id = excluded.barber_id, active = true, updated_at = now();
  perform private.audit('staff.link', 'staff_profiles', uid::text, jsonb_build_object('username', p_username, 'role', p_role, 'barber', p_barber));
  return uid;
end $$;

-- ——— what the website asks right after sign-in (decides the dashboard redirect) ———
create function public.my_staff_profile()
returns table (user_id uuid, username text, role public.staff_role, barber_id text, display_name text)
language sql stable security definer set search_path = '' as $$
  select s.user_id, s.username, s.role, s.barber_id, b.display_name
  from public.staff_profiles s left join public.barbers b on b.id = s.barber_id
  where s.user_id = auth.uid() and s.active
$$;
comment on function public.my_staff_profile() is 'Returns one row for an active staff login, none otherwise. owner → /admin/owner/overview, staff → /admin/barber/today.';

-- ——— guards on staff_profiles ———
-- There must always be one active owner, and nobody can change their own role or deactivate themselves.
create function private.staff_profiles_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and auth.uid() is not null and old.user_id = auth.uid()
     and (new.role <> old.role or new.active <> old.active or new.barber_id is distinct from old.barber_id) then
    raise exception 'forbidden' using errcode = '42501', detail = 'own_role';
  end if;
  if tg_op in ('UPDATE', 'DELETE') and old.role = 'owner' and old.active
     and (tg_op = 'DELETE' or new.role <> 'owner' or not new.active)
     and not exists (select 1 from public.staff_profiles s where s.role = 'owner' and s.active and s.user_id <> old.user_id) then
    raise exception 'last_owner' using errcode = 'P0001', hint = 'There must always be one active owner.';
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    if new.user_id <> old.user_id then raise exception 'invalid' using errcode = 'P0001'; end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger staff_profiles_guard before update or delete on public.staff_profiles
  for each row execute function private.staff_profiles_guard();

-- generic updated_at
create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger touch before update on public.barbers           for each row execute function private.touch_updated_at();
create trigger touch before update on public.services          for each row execute function private.touch_updated_at();
create trigger touch before update on public.customers         for each row execute function private.touch_updated_at();
create trigger touch before update on public.appointments      for each row execute function private.touch_updated_at();
create trigger touch before update on public.business_settings for each row execute function private.touch_updated_at();
