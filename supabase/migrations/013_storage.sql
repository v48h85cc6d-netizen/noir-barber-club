-- 013 — Supabase Storage: buckets and access policies
--
--   barber-photos    PUBLIC read  · owner-only upload/replace/delete · images ≤ 5 MB
--                    paths: <barber_id>/<file>, e.g. yusuf/portrait.webp, besir/portrait.webp
--   business-assets  PUBLIC read  · owner-only write · images ≤ 10 MB (logo, shop photos)
--
-- No private bucket is needed: the application stores NO customer files. Never put customer data,
-- exports or backups into these public buckets.
-- If the SQL editor refuses the policies below (storage owner rights differ between projects),
-- create the same rules in Dashboard → Storage → Policies (see docs/supabase/STORAGE_SETUP.md).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('barber-photos', 'barber-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('business-assets', 'business-assets', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/svg+xml'])
on conflict (id) do nothing;

-- Public buckets serve files by URL without a policy. Listing / API reads are allowed for these two buckets only.
create policy "public read barber photos and assets" on storage.objects for select to anon, authenticated
  using (bucket_id in ('barber-photos', 'business-assets'));

create policy "owner uploads public images" on storage.objects for insert to authenticated
  with check (bucket_id in ('barber-photos', 'business-assets') and private.is_owner()
              and (bucket_id <> 'barber-photos' or (storage.foldername(name))[1] in (select id from public.barbers)));

create policy "owner replaces public images" on storage.objects for update to authenticated
  using (bucket_id in ('barber-photos', 'business-assets') and private.is_owner())
  with check (bucket_id in ('barber-photos', 'business-assets') and private.is_owner());

create policy "owner deletes public images" on storage.objects for delete to authenticated
  using (bucket_id in ('barber-photos', 'business-assets') and private.is_owner());
