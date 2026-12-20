-- Rename the former combined office to the media team; awareness and electronic
-- archive are newly available but intentionally have no assigned members.
-- Preserve all other team memberships, ordering, member IDs, and visibility.
begin;
with affected as (
  select id, team_name,
    array(
      select mapped from (
        select case when t.name = 'مكتب المؤثرات الإعلامية والتمكين البشري'
          then 'الفريق الإعلامي' else t.name end as mapped, min(t.ord) as first_ord
        from unnest(coalesce(team_names, '{}'::text[]) ||
          case when team_name is not null and team_name <> '' then array[team_name] else '{}'::text[] end)
          with ordinality as t(name,ord)
        where t.name is not null and t.name <> ''
        group by 1
      ) dedup order by first_ord
    ) as new_teams
  from public.volunteers
  where team_name = 'مكتب المؤثرات الإعلامية والتمكين البشري'
     or 'مكتب المؤثرات الإعلامية والتمكين البشري' = any(team_names)
)
update public.volunteers v set
  team_names = a.new_teams,
  team_name = coalesce(nullif(case when a.team_name = 'مكتب المؤثرات الإعلامية والتمكين البشري'
    then 'الفريق الإعلامي' else a.team_name end,''),a.new_teams[1]),
  role = replace(v.role,'مكتب المؤثرات الإعلامية والتمكين البشري','الفريق الإعلامي')
from affected a where v.id = a.id;

update public.volunteers
set role = replace(role,'مكتب المؤثرات الإعلامية والتمكين البشري','الفريق الإعلامي')
where role like '%مكتب المؤثرات الإعلامية والتمكين البشري%';

-- Existing selections and references continue to refer to the reorganized media team.
update public.volunteer_registration_requests set team_name = 'الفريق الإعلامي'
where team_name = 'مكتب المؤثرات الإعلامية والتمكين البشري';
update public.join_applications set preferred_team = 'الفريق الإعلامي'
where preferred_team = 'مكتب المؤثرات الإعلامية والتمكين البشري';
update public.join_applications set team_name = 'الفريق الإعلامي'
where team_name = 'مكتب المؤثرات الإعلامية والتمكين البشري';
update public.initiatives set team = 'الفريق الإعلامي'
where team = 'مكتب المؤثرات الإعلامية والتمكين البشري';
update public.volunteer_hours set team_name = 'الفريق الإعلامي'
where team_name = 'مكتب المؤثرات الإعلامية والتمكين البشري';
-- Existing coordinator assignment follows the same team rename, no new scope.
update public.volunteer_accounts va
set coordinator_teams = array(
  select mapped from (
    select case when t.name = 'مكتب المؤثرات الإعلامية والتمكين البشري'
      then 'الفريق الإعلامي' else t.name end as mapped, min(t.ord) as first_ord
    from unnest(va.coordinator_teams) with ordinality t(name,ord)
    group by 1
  ) dedup order by first_ord
)
where 'مكتب المؤثرات الإعلامية والتمكين البشري' = any(va.coordinator_teams);

update public.impact_metrics
set value = 6, description = 'الفريق الإعلامي، فريق التوعية، فريق الأرشيف الإلكتروني، فريق الدراسات العامة، فريق الخدمات الميدانية، فريق التبرعات.'
where label = 'فرق اختصاصية';
commit;
