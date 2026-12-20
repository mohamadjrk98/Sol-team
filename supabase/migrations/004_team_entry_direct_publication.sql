-- The owner has requested direct publishing from the password-protected entry form.
-- This records the administrative publication action separately from volunteer consent.
-- No existing consent records or visibility flags are altered. Public grants stay locked.
begin;
alter table public.volunteers add column if not exists entry_published_at timestamptz;
comment on column public.volunteers.entry_published_at is
  'INTERNAL ONLY. Last direct publication by the authenticated team-entry form; not proof of volunteer consent.';
alter table public.volunteers drop constraint if exists volunteers_public_requires_consent;
alter table public.volunteers add constraint volunteers_public_requires_consent check (
  not (is_published or photo_public or links_public or card_enabled)
  or consent_recorded_at is not null
  or legacy_public
  or (entry_published_at is not null and is_published and not links_public)
);
commit;
