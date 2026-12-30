# Supabase Storage

File: `013_storage.sql`.

| Bucket | Public | Who writes | Limits | Content |
| --- | --- | --- | --- | --- |
| `barber-photos` | yes (read by URL) | Yusuf only | 5 MB; JPEG, PNG, WebP, AVIF | `yusuf/…`, `besir/…` portraits |
| `business-assets` | yes | Yusuf only | 10 MB; JPEG, PNG, WebP, AVIF, SVG | logo, shop photos |

- **No private bucket** is needed: the application stores no customer files. Never upload customer data, exports or
  backups to these public buckets.
- Barber photos must be in a folder named after an existing barber id (`barber-photos/yusuf/portrait.webp`).
- Link a photo: `update public.barbers set photo_path = 'yusuf/portrait.webp' where id = 'yusuf';`
  Public URL: `https://<project-ref>.supabase.co/storage/v1/object/public/barber-photos/yusuf/portrait.webp`.
- The current photos stay self-hosted in `public/barbers/` until the switch; moving them is optional.

## If the SQL editor refuses the storage policies
Some projects do not let the SQL editor create policies on `storage.objects`. Then create the buckets/policies in
**Dashboard → Storage**:
1. New bucket `barber-photos`, Public on, 5 MB, allowed types as above. Same for `business-assets` (10 MB).
2. Policies on each bucket: SELECT for everyone; INSERT, UPDATE, DELETE for `authenticated` with the expression
   `private.is_owner()` (plus, for INSERT into `barber-photos`, `(storage.foldername(name))[1] in (select id from public.barbers)`).

## Tested locally
Yusuf uploads; a folder that is not a barber is refused; Besir cannot upload or delete; visitors can read but not
upload or change.
