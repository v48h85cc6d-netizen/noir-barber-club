-- 012 — Customer reviews: submission, public display, moderation
-- No booking code. A review is a customer-submitted opinion, NOT a verified visit — nothing here
-- marks it "verified". New reviews are 'pending' until Yusuf approves them.

-- links, e-mail addresses and phone numbers are refused (spam / private data), as on the website
create function private.has_contact(p text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p, '') ~* '(https?://|www\.|\m[a-z0-9-]+\.(com|net|org|info|ru|xyz|io|mk|al|de|tr)\M)'
      or coalesce(p, '') ~ '[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+'
      or coalesce(p, '') ~ '([0-9][[:space:]./-]?){7,}'
$$;

-- Returns 'submitted', 'links' or 'duplicate'. Malformed input raises 'invalid'; too many attempts raise
-- 'rate_limited'. Refusals after the rate-limit check are RETURNED (not raised) so they keep counting.
create function public.submit_review(p_barber text, p_author_name text, p_rating int, p_comment text default '',
                                     p_lang text default null, p_category_ratings jsonb default '{}'::jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  name text := regexp_replace(btrim(coalesce(p_author_name, '')), '\s+', ' ', 'g');
  body text := btrim(regexp_replace(coalesce(p_comment, ''), '[[:cntrl:]]', ' ', 'g'));
  addr text := private.client_address();
  who text;
  cats jsonb := coalesce(p_category_ratings, '{}'::jsonb);
begin
  if not exists (select 1 from public.barbers b where b.id = p_barber and b.active) then perform private.fail('invalid'); end if;
  if length(name) < 2 or length(name) > 40 or not private.valid_name(name) then perform private.fail('invalid'); end if;
  if p_rating is null or p_rating not between 1 and 5 then perform private.fail('invalid'); end if;
  if length(body) > 1000 then perform private.fail('invalid'); end if;
  if jsonb_typeof(cats) <> 'object'
     or exists (select 1 from jsonb_each(cats) e
                where e.key not in ('quality', 'professionalism', 'communication', 'overall')
                   or jsonb_typeof(e.value) <> 'number' or (e.value)::text !~ '^[1-5]$') then
    perform private.fail('invalid');
  end if;
  if p_lang is not null and p_lang not in ('sq', 'mk', 'tr', 'en', 'de') then p_lang := null; end if;

  perform private.rate_limit('review', addr, 3, interval '1 hour');
  if private.has_contact(name) or private.has_contact(body) then return 'links'; end if;
  who := case when addr is null then null else private.hash_key('review-submitter:' || addr) end;
  -- one review per barber per day from the same network address or under the same name
  if exists (select 1 from public.reviews r where r.barber_id = p_barber and r.created_at > now() - interval '24 hours'
             and ((who is not null and r.submitter_hash = who) or lower(r.author_name) = lower(name))) then
    return 'duplicate';
  end if;
  insert into public.reviews (barber_id, author_name, rating, category_ratings, comment, lang, status, submitter_hash)
  values (p_barber, name, p_rating, cats, body, p_lang, 'pending', who);
  perform private.audit('review.create', 'reviews', p_barber, jsonb_build_object('rating', p_rating), 'customer');
  return 'submitted';
end $$;

-- Public: approved reviews only; hidden comments are returned empty. No ids of customers, no hashes.
create function public.get_public_reviews(p_barber text default null, p_limit int default 50)
returns table (id uuid, barber_id text, author_name text, rating smallint, category_ratings jsonb, comment text, created_at timestamptz, comment_hidden boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, r.barber_id, r.author_name, r.rating, r.category_ratings,
         case when r.comment_hidden then '' else r.comment end, r.created_at, r.comment_hidden
  from public.reviews r join public.barbers b on b.id = r.barber_id and b.active
  where r.status = 'approved' and (p_barber is null or r.barber_id = p_barber)
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200)
$$;

-- Public: averages and star distribution, approved reviews only.
create function public.get_review_stats()
returns table (barber_id text, review_count bigint, average_rating numeric, distribution jsonb)
language sql stable security definer set search_path = '' as $$
  select b.id, count(r.id), round(avg(r.rating)::numeric, 2),
         jsonb_build_object('1', count(*) filter (where r.rating = 1), '2', count(*) filter (where r.rating = 2),
                            '3', count(*) filter (where r.rating = 3), '4', count(*) filter (where r.rating = 4),
                            '5', count(*) filter (where r.rating = 5))
  from public.barbers b left join public.reviews r on r.barber_id = b.id and r.status = 'approved'
  where b.active
  group by b.id
$$;

-- Staff (Besir): the APPROVED reviews of his own profile only (moderation is Yusuf's).
create function public.get_my_reviews()
returns table (id uuid, author_name text, rating smallint, category_ratings jsonb, comment text, created_at timestamptz, comment_hidden boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  bid text := private.my_barber_id();
begin
  if bid is null then perform private.deny(); end if;
  return query
    select r.id, r.author_name, r.rating, r.category_ratings, case when r.comment_hidden then '' else r.comment end, r.created_at, r.comment_hidden
    from public.reviews r where r.barber_id = bid and r.status = 'approved' order by r.created_at desc;
end $$;

-- Owner: approve / reject / hide or show the text / delete. Every step goes to review_moderation_log.
create function public.moderate_review(p_review uuid, p_action public.review_action, p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.staff_profiles := private.current_staff();
  r public.reviews;
  new_status public.review_status;
begin
  if me.user_id is null or me.role <> 'owner' then perform private.deny(); end if;
  select * into r from public.reviews where id = p_review for update;
  if r.id is null then perform private.fail('not_found'); end if;
  new_status := case p_action when 'approve' then 'approved' when 'reject' then 'rejected' else r.status end;
  insert into public.review_moderation_log (review_id, barber_id, action, previous_status, new_status, note, snapshot, actor, actor_name)
  values (r.id, r.barber_id, p_action, r.status,
          case when p_action = 'delete' then null else new_status end, left(coalesce(p_note, ''), 300),
          case when p_action = 'delete' then jsonb_build_object('id', r.id, 'author_name', r.author_name, 'rating', r.rating, 'comment', r.comment, 'created_at', r.created_at) end,
          me.user_id, me.username);
  if p_action = 'delete' then
    delete from public.reviews where id = r.id;
  else
    update public.reviews set
      status = new_status,
      comment_hidden = case p_action when 'hide_comment' then true when 'show_comment' then false else comment_hidden end,
      moderated_at = now(), moderated_by = me.user_id
    where id = r.id;
  end if;
  perform private.audit('review.' || p_action::text, 'reviews', r.id::text, jsonb_build_object('barber', r.barber_id, 'rating', r.rating));
end $$;
