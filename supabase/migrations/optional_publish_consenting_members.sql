-- NOT part of the migration sequence. Run manually, ONLY for members who actually consented.
-- After 001 nobody is public by default (the site's member pages will be empty until you do this
-- or tick the new consent boxes in the admin panel). Edit the slug list and the note first.
update public.volunteers
set is_published = true,
    photo_public = false,           -- set true only with documented photo consent
    links_public = false,
    consent_recorded_at = now(),
    consent_note = 'REPLACE: how/when consent was obtained'
where slug in ('REPLACE-slug-1', 'REPLACE-slug-2');
