-- Emergency compatibility rollback only after restoring the old application builds.
-- Keep all data, flags and views. Do not expose drafts or dismissed records.
-- Existing published rows will again be readable from the base table; re-apply 003
-- once the new build is serving traffic.
begin;
grant select on table public.volunteers to anon, authenticated;
drop policy if exists "Public can read volunteers" on public.volunteers;
create policy "Public can read volunteers" on public.volunteers for select to anon, authenticated
using (is_published and volunteer_status <> 'dismissed');
commit;
