-- Final deployment step: apply only when all live builds use the public views.
-- No row deletion. Public access restricted to the allow-listed views.
begin;
-- 3) Lock the base table. Service role (server routes) bypasses RLS/grants as before.
drop policy if exists "Public can read volunteers" on public.volunteers;
revoke all on table public.volunteers from anon, authenticated, public;
-- Existing volunteer-hours RLS joins volunteers on id and team_names. Preserve that
-- authenticated account workflow without granting access to any profile/private columns.
do $$ begin
  if to_regclass('public.volunteer_accounts') is not null then
    execute 'grant select(id, team_names) on public.volunteers to authenticated';
    execute 'drop policy if exists volunteer_account_read_own_team on public.volunteers';
    execute 'create policy volunteer_account_read_own_team on public.volunteers for select to authenticated using (
      exists (select 1 from public.volunteer_accounts va where va.volunteer_id = volunteers.id and va.user_id = (select auth.uid()) and va.active = true)
    )';
  end if;
end $$;
revoke all on table public.public_volunteers, public.public_member_cards from anon, authenticated;
grant select on public.public_volunteers, public.public_member_cards to anon, authenticated;
commit;
