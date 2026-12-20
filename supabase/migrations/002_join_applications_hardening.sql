-- 002_join_applications_hardening.sql
-- Phase 1 / item 2: applications are written only by the server (service role); anon cannot insert.
-- Non-destructive. Rollback: 002_join_applications_hardening.rollback.sql
-- Deploy order: ship the new /api/join route FIRST (or together), because this removes the
-- public insert path that the old route used as a fallback.

begin;

-- Production was created with the older join_applications schema.
-- Add only missing columns; preserve existing data and legacy fields.
alter table public.join_applications
  add column if not exists age integer,
  add column if not exists specialization text,
  add column if not exists preferred_team text,
  add column if not exists motivation text,
  add column if not exists availability text,
  add column if not exists experience text,
  add column if not exists admin_notes text;
alter table public.join_applications alter column status set default 'new';
alter table public.join_applications enable row level security;

-- Case-insensitive uniqueness. Fails loudly (instead of deleting anything) if duplicates exist.
do $$ begin
  if exists (select 1 from public.join_applications group by lower(email) having count(*) > 1) then
    raise exception 'join_applications has emails that differ only by case; resolve manually, then re-run.';
  end if;
end $$;
-- Maintain compatibility with the previous server-side onConflict(email) route.
create unique index if not exists join_applications_email_legacy_key on public.join_applications (email);
create unique index if not exists join_applications_email_lower_key on public.join_applications (lower(email));

-- NOT VALID: new/updated rows are checked, existing rows are left untouched.
do $$ begin
  alter table public.join_applications add constraint join_applications_age_check
    check (age is null or age between 12 and 80) not valid;
exception when duplicate_object then null;
end $$;

drop policy if exists "Public can submit join applications" on public.join_applications;
revoke all on table public.join_applications from anon, authenticated;

commit;
