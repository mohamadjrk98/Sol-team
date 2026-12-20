-- Run on a DEV Supabase project (SQL editor) AFTER 001 + 002 + 003. Everything is rolled back at the end.
-- Each check raises an exception on failure.
begin;

insert into public.volunteers (slug, full_name, role, hierarchy_level, exit_reason, age, location, is_published, consent_recorded_at)
values ('zz-privacy-test', 'اختبار خصوصية', 'متطوع', 'volunteer', 'SECRET-EXIT-NOTE-12345', 31, 'حي سري', true, now());

-- Check that new rows cannot acquire the legacy exemption or publish without consent.
do $$ begin
  begin
    insert into public.volunteers (slug, full_name, role, hierarchy_level, is_published, legacy_public)
      values ('zz-legacy-test', 'Legacy test', 'Volunteer', 'volunteer', true, true);
    raise exception 'FAIL: new member granted legacy visibility';
  exception when check_violation then null;
  end;
  begin
    insert into public.volunteers (slug, full_name, role, hierarchy_level, is_published)
      values ('zz-consent-test', 'Consent test', 'Volunteer', 'volunteer', true);
    raise exception 'FAIL: new member published without consent';
  exception when check_violation then null;
  end;
end $$;
insert into public.volunteers (slug, full_name, role, hierarchy_level)
values ('zz-draft-test', 'Draft test', 'Volunteer', 'volunteer');
set local role anon;

do $$ declare n int; begin
  -- 1) base table is closed to anon
  begin
    perform 1 from public.volunteers limit 1;
    raise exception 'FAIL: anon can read public.volunteers';
  exception when insufficient_privilege then null;
  end;
  -- 2) view has no exit_reason column and masks age/location by default
  perform 1 from information_schema.columns where table_name='public_volunteers' and column_name='exit_reason';
  if found then raise exception 'FAIL: exit_reason is exposed by public_volunteers'; end if;
  select count(*) into n from public.public_volunteers where slug='zz-privacy-test' and age is null and location is null;
  if n <> 1 then raise exception 'FAIL: published row missing or age/location not masked'; end if;
  if exists (select 1 from public.public_volunteers where slug = 'zz-draft-test')
     or exists (select 1 from public.public_member_cards where slug = 'zz-draft-test')
    then raise exception 'FAIL: draft is public'; end if;
  -- 3) anon cannot insert applications
  begin
    insert into public.join_applications(full_name,email,phone,motivation) values('x','zz@test.invalid','0000000','x');
    raise exception 'FAIL: anon can insert join_applications';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS: privacy checks';
end $$;

rollback;
