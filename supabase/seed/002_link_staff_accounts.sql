-- Seed 2 — Link the two staff logins to their roles.
--
-- BEFORE running this:
--   1. Dashboard → Authentication → Users → "Add user" → "Create new user" for
--        yusuf@icloud.com   and   besir@icloud.com
--      Set each password THERE (or send an invite / password-reset link). Tick "Auto Confirm User".
--      Passwords are never written in any file of this project.
--   2. Run the migrations and seed 1.
--
-- Then run this file in the SQL editor (it runs as the database owner; the website cannot call
-- private.link_staff_account). Re-running is safe.

select private.link_staff_account('yusuf@icloud.com', 'Yusuf', 'owner', 'yusuf');
select private.link_staff_account('besir@icloud.com', 'Besir', 'staff', 'besir');

-- Check: exactly two rows, Yusuf owner → barber yusuf, Besir staff → barber besir
select username, email, role, barber_id, active from public.staff_profiles order by role, username;
