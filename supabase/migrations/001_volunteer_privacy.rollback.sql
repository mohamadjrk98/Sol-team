-- Rollback for 001_volunteer_privacy.sql. Deletes no data.
-- Added columns are intentionally KEPT (harmless; dropping them would lose consent records).
begin;
drop view if exists public.public_volunteers;
drop view if exists public.public_member_cards;
alter table public.volunteers drop constraint if exists volunteers_public_requires_consent;
grant all on table public.volunteers to anon, authenticated;
drop policy if exists "Public can read volunteers" on public.volunteers;
create policy "Public can read volunteers" on public.volunteers for select using (true);
commit;
-- Optional, only if you really want the columns gone (DESTROYS consent data):
-- alter table public.volunteers drop column is_published, drop column photo_public, drop column links_public,
--   drop column show_age, drop column show_location, drop column card_enabled,
--   drop column consent_recorded_at, drop column consent_note;
