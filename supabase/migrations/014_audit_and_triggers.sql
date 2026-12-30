-- 014 — Audit triggers and history triggers
-- Money, status, closing and moderation changes are audited inside their functions (010–012).
-- Configuration changes made directly on tables by the owner are audited here.
-- Customer personal data is NOT copied into the audit log (only which columns changed).

create function private.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  changed text[];
  key text;
begin
  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key) into changed
    from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o using (key)
    where n.value is distinct from o.value and n.key not in ('updated_at', 'updated_by');
    if changed is null then return new; end if;
  end if;
  key := coalesce(to_jsonb(coalesce(new, old)) ->> 'id', to_jsonb(coalesce(new, old)) ->> 'user_id',
                  (to_jsonb(coalesce(new, old)) ->> 'barber_id') || ':' || coalesce(to_jsonb(coalesce(new, old)) ->> 'weekday', ''));
  perform private.audit(
    tg_table_name || '.' || lower(tg_op), tg_table_name, key,
    case
      when tg_table_name = 'customers' then jsonb_build_object('changed', changed)   -- no names / phones in the log
      when tg_op = 'UPDATE' then jsonb_build_object('changed', changed, 'new', (select jsonb_object_agg(k, to_jsonb(new) -> k) from unnest(changed) k))
      when tg_op = 'INSERT' then to_jsonb(new)
      else to_jsonb(old)
    end);
  return coalesce(new, old);
end $$;

create trigger audit after insert or update or delete on public.business_settings    for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.barbers              for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.staff_profiles       for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.services             for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.barber_working_hours for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.barber_breaks        for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.barber_time_off      for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.booking_restrictions for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.barber_availability  for each row execute function private.audit_row();
create trigger audit after update or delete on public.customers                      for each row execute function private.audit_row();

-- price / duration history of services
create function private.service_price_history() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.price_mkd is distinct from old.price_mkd or new.duration_minutes is distinct from old.duration_minutes then
    insert into public.service_price_history (service_id, price_mkd, duration_minutes, changed_by)
    values (new.id, new.price_mkd, new.duration_minutes, auth.uid());
  end if;
  return new;
end $$;
create trigger price_history after insert or update on public.services for each row execute function private.service_price_history();

-- the audit log and the moderation log are insert-only (even for the owner)
create function private.append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'append_only' using errcode = 'P0001';
end $$;
create trigger append_only before update or delete on public.audit_log             for each row execute function private.append_only();
create trigger append_only before update or delete on public.review_moderation_log for each row execute function private.append_only();
