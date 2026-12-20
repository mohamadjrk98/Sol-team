-- 001_volunteer_privacy.sql
-- Phase 1 / item 1: stop exposing private volunteer data to anonymous readers.
-- Non-destructive: adds columns, views and grants; deletes no rows and drops no columns.
-- Rollback: 001_volunteer_privacy.rollback.sql
-- IMPORTANT: apply on a DEV project first. After applying, anon can no longer read
-- public.volunteers directly; the site must read public.public_volunteers instead
-- (this repo's lib/supabase.ts already does after this change).

begin;

-- 1) Consent + visibility flags. Everything defaults to "not public".
alter table public.volunteers
  add column if not exists team_names text[] default '{}',
  add column if not exists is_published        boolean not null default false,
  add column if not exists photo_public        boolean not null default false,
  add column if not exists links_public        boolean not null default false,
  add column if not exists show_age            boolean not null default false,
  add column if not exists show_location       boolean not null default false,
  add column if not exists card_enabled        boolean not null default false,
  add column if not exists consent_recorded_at timestamptz,
  add column if not exists consent_note        text;

update public.volunteers set team_names = array[team_name] where coalesce(cardinality(team_names),0)=0 and nullif(btrim(team_name),'') is not null;

comment on column public.volunteers.exit_reason is 'INTERNAL ONLY. Never exposed through public views.';
comment on column public.volunteers.consent_note is 'INTERNAL ONLY. How/when consent was documented.';

-- Anything public requires a documented consent date.
do $$ begin
  alter table public.volunteers add constraint volunteers_public_requires_consent check (
    not (is_published or photo_public or links_public or card_enabled)
    or consent_recorded_at is not null
  );
exception when duplicate_object then null;
end $$;

-- 2) Public read interfaces (field allow-list + masking). Owner-privileged views on purpose:
--    anon never touches the base table. Supabase's "security definer view" lint is expected here.
create or replace view public.public_volunteers with (security_invoker = false) as
select
  v.id, v.slug, v.full_name, v.role, v.hierarchy_level, v.department, v.team_name,
  v.position_rank, v.specialization, v.joined_year, v.joined_date,
  case when v.show_location then v.location end         as location,
  case when v.show_age      then v.age end              as age,
  case when v.photo_public  then v.avatar_url end       as avatar_url,
  v.bio, v.motivation, v.skills, v.achievements, v.works, v.certificates,
  case when v.links_public then v.social_links else '{}'::jsonb end as social_links,
  v.volunteer_status,
  v.is_featured,
  v.card_enabled, v.team_names
from public.volunteers v
where v.is_published
  and v.volunteer_status <> 'dismissed';   -- disciplinary status is never public

-- Membership-card eligibility is independent from profile visibility.
create or replace view public.public_member_cards with (security_invoker = false) as
select
  v.slug, v.full_name, v.role, v.department, v.team_name, v.position_rank,
  v.joined_year, v.joined_date, v.volunteer_status,
  case when v.photo_public then v.avatar_url end as avatar_url,
  v.is_published as profile_published, v.team_names, v.specialization
from public.volunteers v
where v.card_enabled
  and v.volunteer_status <> 'dismissed';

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
