-- Maps the staged dashboard records into the tables. Expects a temp table `stage(project_code, src, row jsonb)`
-- already filled by run.sh. Idempotent: running it twice changes nothing.
--
-- It writes ONLY the import-owned columns (the `seed_` ones and the shared facts). It never touches a column a
-- person writes, so re-running an import cannot overwrite anyone's work (CLAUDE.md, one writer per field).

begin;

insert into grants.project (code, name, position) values
  ('kih',    'Keep It Healthy i Dr Kiwi', 1),
  ('senior', 'Projekt senioralny',        2)
on conflict (code) do nothing;

-- Programme facts, stored once. Where the two workspaces disagree, Keep It Healthy wins and the
-- disagreement is reported at the end of this script.
insert into grants.opportunity (
  opp_no, name, operator, edition, kind, scope, country_text, call_state, opens_on, deadline_on,
  deadline_note, value_text, contribution_text, state_aid_text, eligibility, trl_text, consortium_text,
  obligations_text, missing_info, url, doc_url, page_date, verification, checked_on)
select distinct on (substring(s.row->>'key' from '^OPP-[0-9]{4}'))
  substring(s.row->>'key' from '^OPP-[0-9]{4}'),
  s.row->>'program', s.row->>'operator', s.row->>'edycja', s.row->>'rodzaj', s.row->>'zasieg', s.row->>'kraj',
  s.row->>'nabor',
  (s.row->>'otwarcie')::date, (s.row->>'termin0')::date, s.row->>'termin_opis', s.row->>'wartosc',
  s.row->>'wklad', s.row->>'pomoc', s.row->>'kto', s.row->>'trl', s.row->>'konsorcjum',
  s.row->>'zobowiazania', s.row->>'braki', s.row->>'url', s.row->>'doc',
  to_date(nullif(s.row->>'data_na_stronie', ''), 'DD.MM.YYYY'),
  s.row->>'weryfikacja', (s.row->>'sprawdzono')::date
from stage s
where s.src = 'items' and s.row->>'typ' = 'program'
order by substring(s.row->>'key' from '^OPP-[0-9]{4}'), (s.project_code = 'kih') desc
on conflict (opp_no) do nothing;

-- One row per thing a workspace tracks.
insert into grants.item (
  project_id, item_type, legacy_key, opportunity_id, title, kind, scope, edition, url, verification,
  checked_on, seed_status, seed_priority, seed_due_on, seed_next_step, seed_next_step_due, seed_owner,
  applies_to, sort_score, fit, effort, chance, assessment, why, blocker, missing_info, application_note)
select
  p.id,
  case s.row->>'typ' when 'program' then 'program'
                     when 'zgłoszenie' then 'zgloszenie'
                     when 'zadanie' then 'zadanie' end,
  s.row->>'key',
  o.id,
  s.row->>'program',
  case when s.row->>'typ' = 'program' then null else s.row->>'rodzaj' end,
  case when s.row->>'typ' = 'program' then null else s.row->>'zasieg' end,
  case when s.row->>'typ' = 'program' then null else s.row->>'edycja' end,
  case when s.row->>'typ' = 'program' then null else s.row->>'url' end,
  case when s.row->>'typ' = 'program' then null else s.row->>'weryfikacja' end,
  case when s.row->>'typ' = 'program' then null else (s.row->>'sprawdzono')::date end,
  s.row->>'status0',
  s.row->>'priorytet0',
  case when s.row->>'typ' = 'program' then null else (s.row->>'termin0')::date end,
  s.row->>'krok0',
  (s.row->>'krok_termin0')::date,
  s.row->>'osoba0',
  s.row->>'dotyczy',
  (s.row->>'kolejnosc')::numeric,
  (s.row->>'dopasowanie')::smallint,
  (s.row->>'naklad')::smallint,
  (s.row->>'szanse')::smallint,
  s.row->>'ocena',
  s.row->>'dlaczego',
  s.row->>'blokada',
  case when s.row->>'typ' = 'program' then null else s.row->>'braki' end,
  s.row->>'zgloszenie'
from stage s
join grants.project p on p.code = s.project_code
left join grants.opportunity o
  on s.row->>'typ' = 'program'
 and o.opp_no = substring(s.row->>'key' from '^OPP-[0-9]{4}')
where s.src = 'items'
on conflict (project_id, legacy_key) do nothing;

-- A task points at the programme or application it belongs to.
update grants.item t
   set related_item_id = r.id
  from stage s
  join grants.project p on p.code = s.project_code
  join grants.item r on r.project_id = p.id and r.legacy_key = s.row->>'powiazany'
 where s.src = 'items'
   and s.row ? 'powiazany'
   and t.project_id = p.id
   and t.legacy_key = s.row->>'key'
   and t.related_item_id is distinct from r.id;

-- Synergies, exclusions and double-funding risks between two programmes of one workspace.
insert into grants.item_link (project_id, from_item_id, to_item_id, link_type, note)
select p.id, f.id, t.id, l->>'typ', l->>'uwaga'
from stage s
cross join lateral jsonb_array_elements(s.row->'powiazania') l
join grants.project p on p.code = s.project_code
join grants.item f on f.project_id = p.id and f.legacy_key = s.row->>'key'
join grants.item t on t.project_id = p.id and t.legacy_key = l->>'key'
where s.src = 'items'
  and jsonb_typeof(s.row->'powiazania') = 'array'
  and f.id <> t.id
on conflict (from_item_id, to_item_id, link_type) do nothing;

-- Organisations, hubs, partners, sources, coverage gaps.
insert into grants.resource (
  res_no, resource_group, name, type_text, country_text, description, state_note, url, verification, checked_on)
select distinct on (s.row->>'key')
  s.row->>'key', s.row->>'grupa', s.row->>'nazwa', s.row->>'typ', s.row->>'kraj', s.row->>'opis',
  s.row->>'stan', s.row->>'url', s.row->>'weryfikacja', (s.row->>'sprawdzono')::date
from stage s
where s.src = 'resources'
order by s.row->>'key', (s.project_code = 'kih') desc
on conflict (res_no) do nothing;

insert into grants.project_resource (project_id, resource_id, purpose, usefulness)
select p.id, r.id, s.row->>'po_co', (s.row->>'przydatnosc')::smallint
from stage s
join grants.project p on p.code = s.project_code
join grants.resource r on r.res_no = s.row->>'key'
where s.src = 'resources'
on conflict (project_id, resource_id) do nothing;

insert into grants.resource_opportunity (project_id, resource_id, opportunity_id)
select distinct p.id, r.id, o.id
from stage s
cross join lateral jsonb_array_elements(s.row->'programy') l
join grants.project p on p.code = s.project_code
join grants.resource r on r.res_no = s.row->>'key'
join grants.opportunity o on o.opp_no = substring(l->>'key' from '^OPP-[0-9]{4}')
where s.src = 'resources'
  and jsonb_typeof(s.row->'programy') = 'array'
on conflict (project_id, resource_id, opportunity_id) do nothing;

commit;

\echo ''
\echo '== loaded =='
select 'project' as table, count(*) from grants.project
union all select 'opportunity', count(*) from grants.opportunity
union all select 'item', count(*) from grants.item
union all select 'item / program', count(*) from grants.item where item_type = 'program'
union all select 'item / zgloszenie', count(*) from grants.item where item_type = 'zgloszenie'
union all select 'item / zadanie', count(*) from grants.item where item_type = 'zadanie'
union all select 'item_link', count(*) from grants.item_link
union all select 'resource', count(*) from grants.resource
union all select 'project_resource', count(*) from grants.project_resource
union all select 'resource_opportunity', count(*) from grants.resource_opportunity
order by 1;

\echo ''
\echo '== programme facts the two workspaces disagree on (Keep It Healthy was kept) =='
with prog as (
  select substring(s.row->>'key' from '^OPP-[0-9]{4}') as opp_no, s.project_code, s.row
  from stage s where s.src = 'items' and s.row->>'typ' = 'program'
), pair as (
  select k.opp_no, k.row as kih, l.row as senior
  from prog k join prog l on l.opp_no = k.opp_no and k.project_code = 'kih' and l.project_code = 'senior'
), diff as (
  select f.field, count(*) as rows
  from pair, lateral (values ('program'),('operator'),('edycja'),('rodzaj'),('zasieg'),('kraj'),('nabor'),
                             ('otwarcie'),('termin0'),('termin_opis'),('wartosc'),('wklad'),('pomoc'),
                             ('kto'),('trl'),('konsorcjum'),('zobowiazania'),('braki'),('url'),('doc'),
                             ('weryfikacja')) as f(field)
  where (kih->>f.field) is distinct from (senior->>f.field)
  group by f.field
)
select * from diff order by rows desc, field;
