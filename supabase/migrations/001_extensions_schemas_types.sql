-- 001 — Extensions, schemas and enum types
-- YUSUF BARBER · Supabase preparation package · NOT YET APPLIED to any project.
-- Safe to run once on a NEW, empty Supabase project. No DROP / DELETE / TRUNCATE.

-- Supabase keeps extensions in the "extensions" schema.
create extension if not exists btree_gist with schema extensions;  -- exclusion constraint: no double bookings
create extension if not exists pgcrypto  with schema extensions;   -- gen_random_bytes, digest (hashing)
create extension if not exists unaccent  with schema extensions;   -- name matching without accents (ë = e, ç = c)

-- "private" is NOT exposed through the Supabase API: internal helpers, rate limits, secrets.
create schema if not exists private;
revoke all on schema private from public;

-- ——— enum types ———
-- Staff role. The website calls the staff role "barber" in its code; the database calls it "staff".
create type public.staff_role as enum ('owner', 'staff');

-- Same statuses the dashboards already use (src/admin/data/types.ts).
create type public.appointment_status as enum ('booked', 'confirmed', 'arrived', 'in_chair', 'completed', 'no_show', 'cancelled');
create type public.booking_source as enum ('online', 'phone', 'walk_in');
create type public.cancelled_by_kind as enum ('customer', 'owner', 'staff');

-- Availability rules: one date, or recurring weekdays. 'on' re-opens one date a weekly rule closes.
create type public.rule_type as enum ('date', 'weekly');
create type public.rule_effect as enum ('off', 'on');

create type public.review_status as enum ('pending', 'approved', 'rejected');
create type public.review_action as enum ('approve', 'reject', 'hide_comment', 'show_comment', 'delete');

create type public.notification_channel as enum ('email', 'sms');
create type public.notification_status as enum ('queued', 'sent', 'failed', 'not_configured', 'cancelled');
