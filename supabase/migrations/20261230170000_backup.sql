-- A copy of what people did, small enough to keep every day (docs/OPERATIONS.md, "Kopia zapasowa").
--
-- The programmes come back with the next import, so a copy holds only rows that something happened to, without the long
-- texts the import brings anyway. They keep their ids. A restore puts them into an empty database and the import then
-- adds everything else around them.

create function private.backup()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with recursive kept as (
    select i.*
    from grants.item i
    left join grants.opportunity o on o.id = i.opportunity_id
    where i.changed_at is not null or o.deadline_changed_at is not null or o.opened_at is not null
       or exists (select 1 from grants.opinion p where p.item_id = i.id)
    union
    -- the programme an application was filed in
    select i.* from grants.item i join kept k on k.related_item_id = i.id
  )
  select jsonb_build_object(
    'project',        (select jsonb_agg(to_jsonb(p)) from grants.project p),
    'member',         (select jsonb_agg(to_jsonb(m) - 'auth_id') from grants.member m),
    'member_project', (select jsonb_agg(to_jsonb(a)) from grants.member_project a),
    'opportunity',    (select jsonb_agg(jsonb_strip_nulls(to_jsonb(o) - array['deadline_note', 'value_text',
                         'contribution_text', 'state_aid_text', 'eligibility', 'trl_text', 'consortium_text',
                         'obligations_text', 'missing_info']))
                       from grants.opportunity o where o.id in (select k.opportunity_id from kept k)),
    'item',           (select jsonb_agg(jsonb_strip_nulls(to_jsonb(k) - array['why', 'blocker', 'missing_info',
                         'application_note', 'seed_next_step'])) from kept k),
    'status_change',  (select jsonb_agg(to_jsonb(c)) from grants.status_change c),
    'opinion',        (select jsonb_agg(to_jsonb(p)) from grants.opinion p),
    'next_own_key',   (select s.last_value + s.is_called::int from grants.own_key_seq s))
$$;

-- Accounts are not in a copy: a person is matched to a new account by e-mail at the first sign-in.
create function private.restore(p_copy jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text;
begin
  if exists (select 1 from grants.item) or exists (select 1 from grants.opportunity) or exists (select 1 from grants.member) then
    raise exception 'not_empty';
  end if;
  delete from grants.project where true;
  foreach t in array array['project', 'member', 'member_project', 'opportunity', 'item', 'status_change', 'opinion'] loop
    execute format('insert into grants.%1$I overriding system value
                    select * from jsonb_populate_recordset(null::grants.%1$I, $1)', t)
      using coalesce(nullif(p_copy->t, 'null'), '[]');
  end loop;
  foreach t in array array['status_change', 'opinion'] loop
    execute format('select setval(pg_get_serial_sequence(''grants.%1$I'', ''id''), coalesce(max(id), 0) + 1, false)
                    from grants.%1$I', t);
  end loop;
  perform setval('grants.own_key_seq', (p_copy->>'next_own_key')::bigint, false);
end;
$$;

revoke all on function private.backup(), private.restore(jsonb) from public;
