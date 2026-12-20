-- 001_volunteer_privacy.sql
-- Phase 1 / item 1: stop exposing private volunteer data to anonymous readers.
-- Non-destructive: adds columns, views and grants; deletes no rows and drops no columns.
-- Rollback: 001_volunteer_privacy.rollback.sql
-- Apply on a DEV project first. This is the additive pre-deploy stage.
-- The existing site can still read already-public rows until the new release is live.
-- Apply 003_volunteer_privacy_lockdown.sql immediately after the cutover.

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

-- Existing profiles were already public before this release. Preserve their existing
-- visibility and membership cards, without asserting that consent was documented.
-- Only the first run can mark pre-existing rows as legacy; later drafts stay private.
do $$ begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'volunteers' and column_name = 'legacy_public'
  ) then
    alter table public.volunteers add column legacy_public boolean not null default false;
    update public.volunteers
      set legacy_public = true, is_published = true, card_enabled = true,
          photo_public = nullif(btrim(avatar_url), '') is not null,
          show_location = nullif(btrim(location), '') is not null,
          links_public = social_links is not null and social_links <> '{}'::jsonb
      where volunteer_status <> 'dismissed' and consent_recorded_at is null;
  end if;
end $$;
comment on column public.volunteers.legacy_public is 'Pre-release visibility only; not a consent record. New records cannot use this flag.';

create or replace function public.guard_legacy_volunteer_visibility()
returns trigger language plpgsql set search_path = '' as $$
begin
  if NEW.legacy_public then
    if TG_OP = 'INSERT' then
      raise exception using errcode = '23514', message = 'Legacy visibility cannot be granted to a new member';
    elsif NOT OLD.legacy_public then
      raise exception using errcode = '23514', message = 'Legacy visibility cannot be granted again';
    end if;
  end if;
  return NEW;
end $$;
drop trigger if exists guard_legacy_volunteer_visibility on public.volunteers;
create trigger guard_legacy_volunteer_visibility before insert or update on public.volunteers
for each row execute function public.guard_legacy_volunteer_visibility();

-- Anything newly public requires a documented consent date. Legacy profiles may
-- remain visible only until edited through an administrative form.
do $$ begin
  alter table public.volunteers add constraint volunteers_public_requires_consent check (
    not (is_published or photo_public or links_public or card_enabled)
    or consent_recorded_at is not null or legacy_public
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

-- 3) Deployment compatibility: old builds may still read existing published rows.
-- Do NOT leave this temporary policy in place: apply 003 as soon as the new
-- builds are serving traffic. This stage does not yet protect private columns.
drop policy if exists "Public can read volunteers" on public.volunteers;
create policy "Public can read volunteers" on public.volunteers for select to anon, authenticated
  using (is_published and volunteer_status <> 'dismissed');
revoke all on table public.public_volunteers, public.public_member_cards from anon, authenticated;
grant select on public.public_volunteers, public.public_member_cards to anon, authenticated;

commit;
