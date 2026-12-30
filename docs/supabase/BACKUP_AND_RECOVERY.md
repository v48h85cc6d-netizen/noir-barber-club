# Backup and recovery

## What Supabase provides
Check **Dashboard → Database → Backups** for what your plan includes — this differs by plan and changes over time
(paid plans include daily backups and optionally point-in-time recovery; check before relying on it).
Storage files (photos) are **not** part of database backups.

## Recommended routine
1. **Before every schema change** and at least weekly: a logical dump to a private location you control (not a public bucket):
   ```bash
   npx supabase db dump --linked -f backup-schema-$(date +%F).sql
   npx supabase db dump --linked --data-only -f backup-data-$(date +%F).sql
   ```
   The data dump contains customer names and phone numbers → store it encrypted, keep only as long as needed
   (e.g. 3 months), never commit it to Git.
2. Keep the photos' originals in a separate folder/drive.
3. Keep this repository (migrations = the schema definition) on GitHub.

## Restoring
- Whole project: from Dashboard backups (plan-dependent) or restore the dumps into a **new** project
  (`psql <connection-string> -f backup-schema.sql`, then the data file), then re-link the Auth users.
- A single mistake (e.g. wrong availability rule): fix it with normal app actions — the audit log shows what changed.
  Payments and closings are never edited; corrections are new records.
- Test a restore once into a throwaway project before go-live.

## Data retention (to align with the Privacy Policy)
Appointments and cash records are kept for bookkeeping; `anonymize_customer()` removes a person's name/phone on request
while keeping the financial history. Rate-limit events are pruned after one day. Decide and document the retention
period for old appointments with your accountant (not set in code).
