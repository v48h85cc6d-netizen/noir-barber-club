-- 005 — Reviews, moderation history, notifications, audit log, rate limits

-- Customer reviews. Submitted directly on the website without a booking code, so they are
-- CUSTOMER-SUBMITTED reviews — never labelled "verified". Only approved reviews are public.
create table public.reviews (
  id               uuid primary key default gen_random_uuid(),
  barber_id        text not null references public.barbers (id) on update cascade on delete cascade,
  author_name      text not null check (length(author_name) between 2 and 40),
  rating           smallint not null check (rating between 1 and 5),
  category_ratings jsonb not null default '{}'::jsonb check (jsonb_typeof(category_ratings) = 'object'),
  comment          text not null default '' check (length(comment) <= 1000),
  lang             text check (lang is null or lang in ('sq', 'mk', 'tr', 'en', 'de')),
  status           public.review_status not null default 'pending',
  comment_hidden   boolean not null default false,   -- owner hid the text; the stars still count
  submitter_hash   text,                             -- salted hash of the network address; never shown or exported
  created_at       timestamptz not null default now(),
  moderated_at     timestamptz,
  moderated_by     uuid
);
create index reviews_public on public.reviews (barber_id, created_at desc) where status = 'approved';
create index reviews_rate on public.reviews (submitter_hash, created_at desc);

-- Every moderation step (also deletions: the snapshot stays here).
create table public.review_moderation_log (
  id              bigint generated always as identity primary key,
  review_id       uuid not null,     -- plain id (no foreign key): the history must survive a deleted review
  barber_id       text not null,
  action          public.review_action not null,
  previous_status public.review_status,
  new_status      public.review_status,
  note            text not null default '' check (length(note) <= 300),
  snapshot        jsonb,             -- author, rating and comment at the time of a delete
  actor           uuid not null,
  actor_name      text not null,
  at              timestamptz not null default now()
);
create index review_moderation_log_review on public.review_moderation_log (review_id, at desc);

-- Customer notifications. Customers give no email any more, so NOTHING is sent today.
-- The table is ready for a future SMS/email provider: one row per attempt, filled by a server function.
create table public.notifications (
  id                  uuid primary key default gen_random_uuid(),
  appointment_id      uuid references public.appointments (id) on delete set null,
  channel             public.notification_channel not null,
  template            text not null check (template in ('booking_confirmation', 'booking_cancelled', 'booking_reminder', 'booking_changed')),
  recipient_masked    text not null check (length(recipient_masked) <= 60),  -- e.g. "+389 7•• ••• 111"; never the full number
  status              public.notification_status not null default 'queued',
  provider            text,
  provider_message_id text,
  error               text check (error is null or length(error) <= 300),
  attempts            int not null default 0 check (attempts between 0 and 20),
  created_at          timestamptz not null default now(),
  sent_at             timestamptz
);
create index notifications_appointment on public.notifications (appointment_id, created_at desc);

-- Insert-only log of sensitive operations (payments, closings, availability, roles, moderation …).
create table public.audit_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor       uuid,                 -- null = a customer on the website or a database job
  actor_name  text not null,
  actor_role  text not null check (actor_role in ('owner', 'staff', 'customer', 'system')),
  action      text not null,        -- e.g. 'payment.cash', 'closing.confirm', 'availability.update'
  entity      text not null,
  entity_id   text,
  details     jsonb not null default '{}'::jsonb
);
create index audit_log_at on public.audit_log (at desc);
create index audit_log_entity on public.audit_log (entity, entity_id);

-- Rate limiting for public operations (booking, lookup, cancel, review). Not exposed through the API.
create table private.rate_events (
  bucket   text not null,           -- 'lookup', 'booking', 'cancel', 'review'
  key_hash text not null,           -- salted hash of the network address or the phone
  at       timestamptz not null default now()
);
create index rate_events_lookup on private.rate_events (bucket, key_hash, at desc);

-- Random salt created at install time (no secret needs to be typed in).
create table private.app_secrets (
  name  text primary key,
  value text not null
);
insert into private.app_secrets (name, value)
values ('hash_salt', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (name) do nothing;

alter table public.reviews               enable row level security;
alter table public.review_moderation_log enable row level security;
alter table public.notifications         enable row level security;
alter table public.audit_log             enable row level security;
alter table private.rate_events          enable row level security;
alter table private.app_secrets          enable row level security;
