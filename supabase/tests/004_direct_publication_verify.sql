-- DEV database only; inserts test rows and rolls back. Run after 001,003,004.
begin;
insert into public.volunteers (slug,full_name,role,hierarchy_level,is_published,card_enabled,photo_public,avatar_url,age,location,show_location,entry_published_at)
values ('zz-direct-publication-test','Direct publication test','متطوع','volunteer',true,true,true,'https://example.invalid/avatar.jpg',21,'City',true,now());
do $$ begin
  if not exists(select 1 from public.public_volunteers where slug='zz-direct-publication-test' and age is null and location='City' and avatar_url is not null)
    or not exists(select 1 from public.public_member_cards where slug='zz-direct-publication-test')
  then raise exception 'Directly published profile/card missing or private age exposed'; end if;
  if exists(select 1 from public.volunteers where slug='zz-direct-publication-test' and consent_recorded_at is not null)
  then raise exception 'Direct publication fabricated a consent record'; end if;
  begin
    update public.volunteers set links_public=true where slug='zz-direct-publication-test';
    raise exception 'Unexpected new public links';
  exception when check_violation then null;
  end;
  begin
    insert into public.volunteers (slug,full_name,role,hierarchy_level,is_published)
    values ('zz-unapproved-test','Unapproved test','متطوع','volunteer',true);
    raise exception 'Publication accepted without any valid source';
  exception when check_violation then null;
  end;
  if has_table_privilege('anon','public.volunteers','SELECT') then raise exception 'Private base table accessible'; end if;
end $$;
rollback;
