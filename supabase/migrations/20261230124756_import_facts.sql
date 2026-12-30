-- The import. One function turns an export into facts, so that the script on the owner's computer and, later, the
-- Edge Function `sync` follow the same rules (docs/SPEC.md section 5):
--   * it writes import-owned columns only, and only where a value differs;
--   * it adds and updates, and never deletes a programme;
--   * a load that looks wrong is refused as a whole, unless the owner agreed to it (p_force).
--
-- p_rows: [{"project":"kih","src":"items"|"resources"|"answers","row":{…}}, …], described in docs/CONTRACT.md.

-- Shared facts come from the first project that lists the programme: Keep It Healthy before Senior.
update grants.project set position = case code when 'kih' then 1 else 2 end where code in ('kih', 'senior');

-- Whether one row can be read at all. Words outside a vocabulary are left to the tables' own checks.
create function private.import_row_ok(p_src text, p_key text, p_row jsonb)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_key is null then
    return false;
  end if;
  if p_src = 'items' then
    -- OWN- keys belong to people; a programme's number says which facts are shared
    if coalesce(p_row->>'typ', '') not in ('program', 'zgłoszenie', 'zadanie') or p_key like 'OWN-%'
       or (p_row->>'typ' = 'program' and p_key !~ '^OPP-[0-9]{4}(-|$)')
       or coalesce(btrim(p_row->>'program'), '') = '' then
      return false;
    end if;
    -- 01.02.2027 would be read as 2 January
    if exists (select 1 from unnest(array['otwarcie', 'termin0', 'sprawdzono', 'krok_termin0', 'zlozono0']) d
               where p_row->>d !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') then
      return false;
    end if;
    perform (p_row->>'otwarcie')::date, (p_row->>'termin0')::date, (p_row->>'sprawdzono')::date,
            (p_row->>'krok_termin0')::date, (p_row->>'zlozono0')::date,
            to_date(nullif(p_row->>'data_na_stronie', ''), 'DD.MM.YYYY'),
            (p_row->>'naklad_dni')::numeric(5,1), (p_row->>'kolejnosc')::numeric,
            (p_row->>'dopasowanie')::smallint, (p_row->>'naklad')::smallint, (p_row->>'szanse')::smallint,
            (p_row->>'wartosc_pkt')::smallint;
    return true;
  elsif p_src = 'resources' then
    perform (p_row->>'sprawdzono')::date, (p_row->>'przydatnosc')::smallint;
    return coalesce(btrim(p_row->>'nazwa'), '') <> '';
  elsif p_src = 'answers' then
    -- an answer that does not say which question it answers would never bring the programme back
    return p_row->>'ref' is not null and (p_row->>'pytanie_z')::timestamptz is not null
       and coalesce(btrim(p_row->>'odpowiedz'), '') <> '';
  end if;
  return false;
exception
  when data_exception then
    return false;
end;
$$;

create function private.import_facts(p_rows jsonb, p_force boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
set client_min_messages = warning
as $$
declare
  v_bad           text;
  v_missing       integer;
  v_known         integer;
  v_deadlines     integer;
  v_scores        integer;
  v_opp_added     integer;
  v_opp_updated   integer;
  v_item_added    integer;
  v_item_updated  uuid[];
  v_item_linked   uuid[];
  v_answers       integer;
  v_problems      text[] := array[]::text[];
  v_opportunity   uuid;
  r               record;
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'bad_value';
  end if;
  -- one load at a time
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('private.import_facts'));
  -- People decide while this runs. Taking the rows now, in the order api.decide takes them, makes a decision wait and
  -- then see the new facts, and nobody blocks anybody.
  perform 1 from grants.item i order by i.id for update;

  select coalesce(min(s.value->>'project'), '') into v_bad
  from jsonb_array_elements(p_rows) s
  where not exists (select 1 from grants.project p where p.code = s.value->>'project')
  having count(*) > 0;
  if found then
    raise exception '%', case v_bad when '' then 'unknown_project' else 'unknown_project: ' || v_bad end;
  end if;

  drop table if exists pg_temp.import_row, pg_temp.import_opportunity, pg_temp.import_item;

  create temporary table import_row on commit drop as
  select p.id as project_id, p.position, s.value->>'src' as src, s.value->'row' as "row", s.value->'row'->>'key' as key
  from jsonb_array_elements(p_rows) s
  join grants.project p on p.code = s.value->>'project';

  select coalesce(min(x.key), '') into v_bad
  from pg_temp.import_row x
  where not private.import_row_ok(x.src, x.key, x."row")
  having count(*) > 0;
  if found then
    raise exception '%', case v_bad when '' then 'bad_value' else 'bad_value: ' || v_bad end;
  end if;
  select min(d.key) into v_bad
  from (select x.key from pg_temp.import_row x where x.src <> 'answers'
        group by x.project_id, x.src, x.key having count(*) > 1) d;
  if v_bad is not null then
    raise exception 'bad_value: %', v_bad;
  end if;

  -- ---- 1. what the export says, in the shape of the tables

  -- Programme facts, stored once for all projects. Where two disagree, the first project's version is kept.
  create temporary table import_opportunity on commit drop as
  select distinct on (substring(x.key from 1 for 8))
    substring(x.key from 1 for 8)               as opp_no,
    x."row"->>'program'                         as name,
    x."row"->>'operator'                        as operator,
    x."row"->>'edycja'                          as edition,
    x."row"->>'rodzaj'                          as kind,
    x."row"->>'zasieg'                          as scope,
    x."row"->>'kraj'                            as country_text,
    x."row"->>'nabor'                           as call_state,
    (x."row"->>'otwarcie')::date                as opens_on,
    (x."row"->>'termin0')::date                 as deadline_on,
    x."row"->>'termin_opis'                     as deadline_note,
    x."row"->>'wartosc'                         as value_text,
    x."row"->>'wklad'                           as contribution_text,
    x."row"->>'pomoc'                           as state_aid_text,
    x."row"->>'kto'                             as eligibility,
    x."row"->>'trl'                             as trl_text,
    x."row"->>'konsorcjum'                      as consortium_text,
    x."row"->>'zobowiazania'                    as obligations_text,
    x."row"->>'braki'                           as missing_info,
    x."row"->>'url'                             as url,
    x."row"->>'doc'                             as doc_url,
    to_date(nullif(x."row"->>'data_na_stronie', ''), 'DD.MM.YYYY') as page_date,
    x."row"->>'weryfikacja'                     as verification,
    (x."row"->>'sprawdzono')::date              as checked_on,
    (x."row"->>'naklad_dni')::numeric(5,1)      as effort_days
  from pg_temp.import_row x
  where x.src = 'items' and x."row"->>'typ' = 'program'
  order by substring(x.key from 1 for 8), x.position, x.project_id;

  -- A programme's own columns stay empty where its facts are shared.
  create temporary table import_item on commit drop as
  select
    x.project_id,
    x.key                                       as legacy_key,
    case x."row"->>'typ' when 'program' then 'program' when 'zgłoszenie' then 'zgloszenie' else 'zadanie' end
                                                as item_type,
    case when own.facts then null else substring(x.key from 1 for 8) end as opp_no,
    x."row"->>'zastepuje'                       as replaces,
    x."row"->>'powiazany'                       as related_key,
    x."row"->>'program'                         as title,
    case when own.facts then x."row"->>'rodzaj' end                as kind,
    case when own.facts then x."row"->>'zasieg' end                as scope,
    case when own.facts then x."row"->>'edycja' end                as edition,
    case when own.facts then x."row"->>'url' end                   as url,
    case when own.facts then x."row"->>'weryfikacja' end           as verification,
    case when own.facts then (x."row"->>'sprawdzono')::date end    as checked_on,
    case when own.facts then (x."row"->>'termin0')::date end       as seed_due_on,
    case when own.facts then x."row"->>'braki' end                 as missing_info,
    x."row"->>'status0'                         as seed_status,
    x."row"->>'priorytet0'                      as seed_priority,
    x."row"->>'krok0'                           as seed_next_step,
    (x."row"->>'krok_termin0')::date            as seed_next_step_due,
    x."row"->>'osoba0'                          as seed_owner,
    (x."row"->>'zlozono0')::date                as seed_submitted_on,
    x."row"->>'dotyczy'                         as applies_to,
    (x."row"->>'kolejnosc')::numeric            as sort_score,
    (x."row"->>'dopasowanie')::smallint         as fit,
    (x."row"->>'naklad')::smallint              as effort,
    (x."row"->>'szanse')::smallint              as chance,
    (x."row"->>'wartosc_pkt')::smallint         as value_score,
    x."row"->>'ocena'                           as assessment,
    x."row"->>'dlaczego'                        as why,
    x."row"->>'blokada'                         as blocker,
    x."row"->>'zgloszenie'                      as application_note
  from pg_temp.import_row x
  cross join lateral (select x."row"->>'typ' <> 'program' as facts) own
  where x.src = 'items';

  -- ---- 2. take over programmes people typed in; the row stays, with its decisions and opinions
  for r in
    select s.project_id, s.legacy_key, s.opp_no, s.replaces, h.id as own_id, h.opportunity_id as own_opportunity,
           exists (select 1 from grants.item i left join grants.opportunity io on io.id = i.opportunity_id
                   where i.project_id = s.project_id and (i.legacy_key = s.legacy_key or io.opp_no = s.opp_no)) as listed
    from pg_temp.import_item s
    left join grants.item h on h.project_id = s.project_id and h.legacy_key = s.replaces and h.item_type = 'program'
                           and h.added_by_hand and h.deleted_at is null
    where s.replaces is not null and s.item_type = 'program'
  loop
    if r.own_id is null then
      -- taken over by an earlier load, or removed by hand since: nothing left to take over
      if r.listed or exists (select 1 from grants.item i
                             where i.project_id = r.project_id and i.legacy_key = r.replaces) then
        continue;
      end if;
      raise exception 'unknown_item: %', r.replaces;
    end if;
    if r.listed then
      raise exception 'adopt_conflict: %', r.replaces;
    end if;

    -- looked up here, not in the query above: the other project's row may have brought the number a moment ago
    select o.id into v_opportunity from grants.opportunity o where o.opp_no = r.opp_no;
    if v_opportunity is null then
      update grants.opportunity o set opp_no = r.opp_no where o.id = r.own_opportunity;
    else
      update grants.opportunity o
         set url = coalesce(o.url, own.typed_url), typed_url = coalesce(o.typed_url, own.typed_url),
             deadline_on = coalesce(o.deadline_on, own.typed_deadline_on),
             typed_deadline_on = coalesce(o.typed_deadline_on, own.typed_deadline_on)
        from grants.opportunity own
       where o.id = v_opportunity and own.id = r.own_opportunity;
    end if;
    update grants.item i
       set legacy_key = r.legacy_key, former_key = i.legacy_key, added_by_hand = false,
           opportunity_id = coalesce(v_opportunity, i.opportunity_id)
     where i.id = r.own_id;
    if v_opportunity is not null then
      delete from grants.opportunity o where o.id = r.own_opportunity and o.opp_no is null;
    end if;
  end loop;

  -- An answer may still name the key its question was asked under.
  update pg_temp.import_row a set key = s.legacy_key
    from pg_temp.import_item s
   where a.src = 'answers' and s.project_id = a.project_id and s.replaces = a.key;

  -- Claude's verdict on an undecided programme may change with a load; whether it is in progress or finished may not.
  update pg_temp.import_item s set seed_status = i.seed_status
    from grants.item i
   where i.project_id = s.project_id and i.legacy_key = s.legacy_key and s.item_type = 'program'
     and i.seed_status is distinct from s.seed_status
     and (i.seed_status in ('przygotowanie', 'zlozone', 'przyznane', 'odrzucone')
          or s.seed_status in ('przygotowanie', 'zlozone', 'przyznane', 'odrzucone'));

  -- What a person typed holds until the export knows a value; once it has known one, the export decides alone.
  update pg_temp.import_opportunity s
     set deadline_on = coalesce(s.deadline_on, case when o.deadline_on = o.typed_deadline_on then o.deadline_on end),
         url = coalesce(s.url, case when o.url = o.typed_url then o.url end)
    from grants.opportunity o
   where o.opp_no = s.opp_no and (s.deadline_on is null or s.url is null);

  -- ---- 3. does the load look right? Everything the owner would agree to is named, not just the first thing.
  if p_force is not true and exists (select 1 from pg_temp.import_item) then
    select count(*) into v_missing
    from grants.item i
    where i.item_type in ('program', 'zgloszenie') and i.legacy_key not like 'OWN-%' and i.deleted_at is null
      and not exists (select 1 from pg_temp.import_item s
                      where s.project_id = i.project_id and s.legacy_key = i.legacy_key);
    if v_missing > 0 then
      v_problems := v_problems || format('would_remove: %s', v_missing);
    end if;
  end if;

  select count(*), count(*) filter (where o.deadline_on is distinct from s.deadline_on)
  into v_known, v_deadlines
  from pg_temp.import_opportunity s join grants.opportunity o on o.opp_no = s.opp_no;
  if v_deadlines * 5 > v_known then
    v_problems := v_problems || format('too_many_changes: deadlines %s of %s', v_deadlines, v_known);
  end if;

  if p_force is not true then
    select count(*), count(*) filter (where (i.fit, i.chance, i.value_score, i.assessment, i.seed_status)
                         is distinct from (s.fit, s.chance, s.value_score, s.assessment, s.seed_status))
    into v_known, v_scores
    from pg_temp.import_item s
    join grants.item i on i.project_id = s.project_id and i.legacy_key = s.legacy_key
    where s.item_type = 'program';
    if v_scores * 5 > v_known then
      v_problems := v_problems || format('too_many_changes: scores %s of %s', v_scores, v_known);
    end if;
    if cardinality(v_problems) > 0 then
      raise exception '%', array_to_string(v_problems, '; ');
    end if;
  end if;

  -- ---- 4. programme facts
  update grants.opportunity o set
    name = s.name, operator = s.operator, edition = s.edition, kind = s.kind, scope = s.scope,
    country_text = s.country_text, call_state = s.call_state, opens_on = s.opens_on, deadline_on = s.deadline_on,
    deadline_note = s.deadline_note, value_text = s.value_text, contribution_text = s.contribution_text,
    state_aid_text = s.state_aid_text, eligibility = s.eligibility, trl_text = s.trl_text,
    consortium_text = s.consortium_text, obligations_text = s.obligations_text, missing_info = s.missing_info,
    url = s.url, doc_url = s.doc_url, page_date = s.page_date, verification = s.verification,
    checked_on = s.checked_on, effort_days = s.effort_days,
    -- compared with the last deadline we knew: one that goes missing for a load and comes back has not changed
    previous_deadline_on = case when o.deadline_on is distinct from s.deadline_on
                                then nullif(coalesce(o.deadline_on, o.previous_deadline_on), s.deadline_on)
                                else o.previous_deadline_on end,
    deadline_changed_at  = case when s.deadline_on is distinct from coalesce(o.deadline_on, o.previous_deadline_on)
                                     and s.deadline_on is not null then now()
                                else o.deadline_changed_at end,
    opened_at            = case when s.call_state in ('aktywny', 'stały') and o.call_state in
                                       ('zapowiedziany', 'cykliczny', 'niepotwierdzony', 'zakończony') then now()
                                else o.opened_at end
  from pg_temp.import_opportunity s
  where o.opp_no = s.opp_no
    and (o.name, o.operator, o.edition, o.kind, o.scope, o.country_text, o.call_state, o.opens_on, o.deadline_on,
         o.deadline_note, o.value_text, o.contribution_text, o.state_aid_text, o.eligibility, o.trl_text,
         o.consortium_text, o.obligations_text, o.missing_info, o.url, o.doc_url, o.page_date, o.verification,
         o.checked_on, o.effort_days)
        is distinct from
        (s.name, s.operator, s.edition, s.kind, s.scope, s.country_text, s.call_state, s.opens_on, s.deadline_on,
         s.deadline_note, s.value_text, s.contribution_text, s.state_aid_text, s.eligibility, s.trl_text,
         s.consortium_text, s.obligations_text, s.missing_info, s.url, s.doc_url, s.page_date, s.verification,
         s.checked_on, s.effort_days);
  get diagnostics v_opp_updated = row_count;

  insert into grants.opportunity (
    opp_no, name, operator, edition, kind, scope, country_text, call_state, opens_on, deadline_on, deadline_note,
    value_text, contribution_text, state_aid_text, eligibility, trl_text, consortium_text, obligations_text,
    missing_info, url, doc_url, page_date, verification, checked_on, effort_days)
  select s.opp_no, s.name, s.operator, s.edition, s.kind, s.scope, s.country_text, s.call_state, s.opens_on,
    s.deadline_on, s.deadline_note, s.value_text, s.contribution_text, s.state_aid_text, s.eligibility, s.trl_text,
    s.consortium_text, s.obligations_text, s.missing_info, s.url, s.doc_url, s.page_date, s.verification,
    s.checked_on, s.effort_days
  from pg_temp.import_opportunity s
  where not exists (select 1 from grants.opportunity o where o.opp_no = s.opp_no);
  get diagnostics v_opp_added = row_count;

  -- ---- 5. what each project tracks
  with u as (
    update grants.item i set
      title = s.title, kind = s.kind, scope = s.scope, edition = s.edition, url = s.url,
      verification = s.verification, checked_on = s.checked_on, seed_status = s.seed_status,
      seed_priority = s.seed_priority, seed_due_on = s.seed_due_on, seed_next_step = s.seed_next_step,
      seed_next_step_due = s.seed_next_step_due, seed_owner = s.seed_owner,
      seed_submitted_on = s.seed_submitted_on, applies_to = s.applies_to, sort_score = s.sort_score, fit = s.fit,
      effort = s.effort, chance = s.chance, value_score = s.value_score, assessment = s.assessment, why = s.why,
      blocker = s.blocker, missing_info = s.missing_info, application_note = s.application_note
    from pg_temp.import_item s
    where i.project_id = s.project_id and i.legacy_key = s.legacy_key
      and (i.title, i.kind, i.scope, i.edition, i.url, i.verification, i.checked_on, i.seed_status,
           i.seed_priority, i.seed_due_on, i.seed_next_step, i.seed_next_step_due, i.seed_owner,
           i.seed_submitted_on, i.applies_to, i.sort_score, i.fit, i.effort, i.chance, i.value_score,
           i.assessment, i.why, i.blocker, i.missing_info, i.application_note)
          is distinct from
          (s.title, s.kind, s.scope, s.edition, s.url, s.verification, s.checked_on, s.seed_status,
           s.seed_priority, s.seed_due_on, s.seed_next_step, s.seed_next_step_due, s.seed_owner,
           s.seed_submitted_on, s.applies_to, s.sort_score, s.fit, s.effort, s.chance, s.value_score,
           s.assessment, s.why, s.blocker, s.missing_info, s.application_note)
    returning i.id
  )
  select coalesce(array_agg(u.id), array[]::uuid[]) into v_item_updated from u;

  -- An application or a task points at a programme or an application of the same project. Rows that are about to be
  -- inserted get theirs right after, and are not counted as updated.
  create temporary table import_new on commit drop as
  select s.project_id, s.legacy_key from pg_temp.import_item s
  where not exists (select 1 from grants.item i where i.project_id = s.project_id and i.legacy_key = s.legacy_key);

  insert into grants.item (
    project_id, item_type, legacy_key, opportunity_id, title, kind, scope, edition, url, verification, checked_on,
    seed_status, seed_priority, seed_due_on, seed_next_step, seed_next_step_due, seed_owner, seed_submitted_on,
    applies_to, sort_score, fit, effort, chance, value_score, assessment, why, blocker, missing_info,
    application_note)
  select s.project_id, s.item_type, s.legacy_key, o.id, s.title, s.kind, s.scope, s.edition, s.url, s.verification,
    s.checked_on, s.seed_status, s.seed_priority, s.seed_due_on, s.seed_next_step, s.seed_next_step_due,
    s.seed_owner, s.seed_submitted_on, s.applies_to, s.sort_score, s.fit, s.effort, s.chance, s.value_score,
    s.assessment, s.why, s.blocker, s.missing_info, s.application_note
  from pg_temp.import_item s
  join pg_temp.import_new n on n.project_id = s.project_id and n.legacy_key = s.legacy_key
  left join grants.opportunity o on o.opp_no = s.opp_no;
  get diagnostics v_item_added = row_count;

  with u as (
    update grants.item i set related_item_id = r2.id
    from pg_temp.import_item s
    join grants.item r2 on r2.project_id = s.project_id and r2.legacy_key = s.related_key
    where i.project_id = s.project_id and i.legacy_key = s.legacy_key and i.related_item_id is distinct from r2.id
    returning i.id, i.project_id, i.legacy_key
  )
  select coalesce(array_agg(u.id), array[]::uuid[]) into v_item_linked
  from u
  where not exists (select 1 from pg_temp.import_new n
                    where n.project_id = u.project_id and n.legacy_key = u.legacy_key);
  drop table pg_temp.import_new;

  -- synergies, exclusions and double-funding risks between two programmes of one project
  insert into grants.item_link (project_id, from_item_id, to_item_id, link_type, note)
  select x.project_id, f.id, t.id, l.value->>'typ', l.value->>'uwaga'
  from pg_temp.import_row x
  cross join lateral jsonb_array_elements(
    case jsonb_typeof(x."row"->'powiazania') when 'array' then x."row"->'powiazania' else '[]'::jsonb end) l
  join grants.item f on f.project_id = x.project_id and f.legacy_key = x.key
  join grants.item t on t.project_id = x.project_id and t.legacy_key = l.value->>'key'
  where x.src = 'items' and f.id <> t.id
  on conflict (from_item_id, to_item_id, link_type) do update set note = excluded.note
    where grants.item_link.note is distinct from excluded.note;

  -- ---- 6. organisations, hubs, partners, sources, coverage gaps
  insert into grants.resource as g (
    res_no, resource_group, name, type_text, country_text, description, state_note, url, verification, checked_on)
  select distinct on (x.key)
    x.key, x."row"->>'grupa', x."row"->>'nazwa', x."row"->>'typ', x."row"->>'kraj', x."row"->>'opis',
    x."row"->>'stan', x."row"->>'url', x."row"->>'weryfikacja', (x."row"->>'sprawdzono')::date
  from pg_temp.import_row x
  where x.src = 'resources'
  order by x.key, x.position, x.project_id
  on conflict (res_no) do update set
    resource_group = excluded.resource_group, name = excluded.name, type_text = excluded.type_text,
    country_text = excluded.country_text, description = excluded.description, state_note = excluded.state_note,
    url = excluded.url, verification = excluded.verification, checked_on = excluded.checked_on
    where (g.resource_group, g.name, g.type_text, g.country_text, g.description, g.state_note, g.url,
           g.verification, g.checked_on)
          is distinct from
          (excluded.resource_group, excluded.name, excluded.type_text, excluded.country_text,
           excluded.description, excluded.state_note, excluded.url, excluded.verification, excluded.checked_on);

  insert into grants.project_resource as g (project_id, resource_id, purpose, usefulness)
  select x.project_id, res.id, x."row"->>'po_co', (x."row"->>'przydatnosc')::smallint
  from pg_temp.import_row x
  join grants.resource res on res.res_no = x.key
  where x.src = 'resources'
  on conflict (project_id, resource_id) do update set purpose = excluded.purpose, usefulness = excluded.usefulness
    where (g.purpose, g.usefulness) is distinct from (excluded.purpose, excluded.usefulness);

  insert into grants.resource_opportunity (project_id, resource_id, opportunity_id)
  select distinct x.project_id, res.id, o.id
  from pg_temp.import_row x
  cross join lateral jsonb_array_elements(
    case jsonb_typeof(x."row"->'programy') when 'array' then x."row"->'programy' else '[]'::jsonb end) l
  join grants.resource res on res.res_no = x.key
  join grants.opportunity o on o.opp_no = substring(l.value->>'key' from '^OPP-[0-9]{4}')
  where x.src = 'resources'
  on conflict (project_id, resource_id, opportunity_id) do nothing;

  -- ---- 7. Claude's answers to questions
  select min(x.key) into v_bad
  from pg_temp.import_row x
  where x.src = 'answers'
    and not exists (select 1 from grants.item i where i.project_id = x.project_id and i.legacy_key = x.key);
  if v_bad is not null then
    raise exception 'unknown_item: %', v_bad;
  end if;
  select min(x.key) into v_bad
  from pg_temp.import_row x
  join grants.item i on i.project_id = x.project_id and i.legacy_key = x.key
  where x.src = 'answers'
    and (exists (select 1 from grants.opinion p where p.import_ref = x."row"->>'ref' and p.item_id <> i.id)
         or exists (select 1 from pg_temp.import_row y
                    where y.src = 'answers' and y."row"->>'ref' = x."row"->>'ref' and y.ctid <> x.ctid));
  if v_bad is not null then
    raise exception 'bad_value: %', v_bad;
  end if;
  insert into grants.opinion as p (item_id, kind, body, asked_at, import_ref)
  select i.id, 'odpowiedz', x."row"->>'odpowiedz', (x."row"->>'pytanie_z')::timestamptz, x."row"->>'ref'
  from pg_temp.import_row x
  join grants.item i on i.project_id = x.project_id and i.legacy_key = x.key
  where x.src = 'answers'
  on conflict (import_ref) do update set body = excluded.body, asked_at = excluded.asked_at
    where (p.body, p.asked_at) is distinct from (excluded.body, excluded.asked_at);
  get diagnostics v_answers = row_count;

  return jsonb_build_object(
    'opportunities', jsonb_build_object('added', v_opp_added, 'updated', v_opp_updated),
    'items', jsonb_build_object('added', v_item_added, 'updated',
      (select count(distinct id) from unnest(v_item_updated || v_item_linked) id)),
    'answers', v_answers,
    'deadlines_changed', v_deadlines);
exception
  when check_violation or not_null_violation then
    get stacked diagnostics v_bad = constraint_name;
    raise exception 'bad_value: %', v_bad;
end;
$$;

revoke all on function
  private.import_row_ok(text, text, jsonb),
  private.import_facts(jsonb, boolean)
from public;
