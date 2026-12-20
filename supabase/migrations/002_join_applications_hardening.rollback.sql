begin;
drop index if exists public.join_applications_email_lower_key;
alter table public.join_applications drop constraint if exists join_applications_age_check;
grant all on table public.join_applications to anon, authenticated;
drop policy if exists "Public can submit join applications" on public.join_applications;
create policy "Public can submit join applications" on public.join_applications for insert with check (true);
commit;
