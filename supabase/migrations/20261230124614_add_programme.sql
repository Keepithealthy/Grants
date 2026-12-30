-- Adding a programme by hand, and recognising one the project already has.

-- Counting rows, as before, would hand out a used key once a row is renamed by the import.
create sequence grants.own_key_seq;
select setval('grants.own_key_seq',
              coalesce((select max(substring(i.legacy_key from 5)::bigint) from grants.item i
                        where i.legacy_key ~ '^OWN-[0-9]{1,15}$'), 0) + 1, false);

drop function api.add_item(text, text, text, text);
create function api.add_item(
  p_project text, p_title text, p_item_type text, p_related_key text default null,
  p_url text default null, p_deadline date default null, p_anyway boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project     uuid;
  v_title       text := btrim(coalesce(p_title, ''), E' \t\r\n');
  v_url         text := nullif(btrim(coalesce(p_url, ''), E' \t\r\n'), '');
  v_related     uuid;
  v_opportunity uuid;
  v_key         text;
begin
  v_project := private.require_project(p_project);

  if p_item_type is null or p_item_type not in ('program', 'zadanie', 'zgloszenie')
     or v_title = ''
     or v_url !~* '^https?://[^[:space:]/]+[^[:space:]]*$'
     or (p_item_type <> 'program' and (v_url is not null or p_deadline is not null)) then
    raise exception 'bad_value';
  end if;

  if p_related_key is not null then
    select i.id into v_related
    from grants.item i
    where i.project_id = v_project and i.legacy_key = p_related_key and i.deleted_at is null;
    if v_related is null then
      raise exception 'unknown_item';
    end if;
  end if;

  if p_item_type = 'program' then
    -- two people adding the same programme at once: the second waits, then sees the first one's
    perform 1 from grants.project p where p.id = v_project for no key update;

    if p_anyway is not true then
      select i.legacy_key into v_key
      from grants.item i
      join grants.opportunity o on o.id = i.opportunity_id
      where i.project_id = v_project and i.deleted_at is null
        and (lower(rtrim(o.url, '/')) = lower(rtrim(v_url, '/')) or lower(btrim(i.title)) = lower(v_title))
      order by (lower(rtrim(o.url, '/')) = lower(rtrim(v_url, '/'))) is true desc, i.legacy_key
      limit 1;
      if v_key is not null then
        raise exception 'already_exists: %', v_key;
      end if;
    end if;

    insert into grants.opportunity (name, url, deadline_on)
    values (v_title, v_url, p_deadline)
    returning id into v_opportunity;
  end if;

  v_key := nextval('grants.own_key_seq')::text;
  v_key := 'OWN-' || lpad(v_key, greatest(4, length(v_key)), '0');

  insert into grants.item (project_id, item_type, legacy_key, title, opportunity_id, related_item_id,
                           added_by_hand, status, changed_at)
  values (v_project, p_item_type, v_key, v_title, v_opportunity, v_related, true,
          case p_item_type when 'program' then 'decyzja' when 'zadanie' then 'otwarte' else 'przygotowanie' end,
          now());

  return v_key;
end;
$$;

revoke all on all functions in schema api from public, anon;
grant execute on function api.add_item(text, text, text, text, text, date, boolean) to authenticated;
