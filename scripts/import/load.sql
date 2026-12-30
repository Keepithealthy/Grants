-- Hands the staged dashboard records to private.import_facts, which holds every rule of the import. Expects a temp
-- table `stage(project_code, src, row jsonb)` and the psql variable `force`, both set by run.sh.

\echo ''
\echo '== loaded =='
select jsonb_pretty(private.import_facts(
  jsonb_agg(jsonb_build_object('project', s.project_code, 'src', s.src, 'row', s.row)), :'force'::boolean)) as report
from stage s;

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
