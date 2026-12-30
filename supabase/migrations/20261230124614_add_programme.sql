-- Adding a programme by hand, and recognising one the project already has.

-- Counting rows, as before, would hand out a used key once a row is renamed by the import.
create sequence grants.own_key_seq;
select setval('grants.own_key_seq',
              coalesce((select max(substring(i.legacy_key from 5)::bigint) from grants.item i
                        where i.legacy_key ~ '^OWN-[0-9]{1,15}$'), 0) + 1, false);

-- The same page however it was copied: without http or https, www, a slash at the end, the part after # and what a
-- newsletter adds. An address after #/ is a page of its own. What selects the page (?id=1) stays.
create function private.link_key(p_url text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(rtrim(split_part(u.bare, '?', 1), '/') || coalesce('?' || (
           select string_agg(q.part, '&' order by q.n)
           from regexp_split_to_table(substring(u.bare from '\?(.*)$'), '&') with ordinality q(part, n)
           where q.part <> '' and q.part !~ '^(utm_[a-z_]+|fbclid|gclid|mc_cid|mc_eid)(=|$)'), ''), '')
  from (select regexp_replace(regexp_replace(lower(btrim(p_url)), '^https?://(www\.)?', ''), '#([^/!].*)?$', '') as bare) u
$$;

create function private.name_key(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$ select lower(btrim(regexp_replace(p_name, '\s+', ' ', 'g'))) $$;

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
     or not private.is_link(v_url)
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
        and (private.link_key(o.url) = private.link_key(v_url) or private.name_key(i.title) = private.name_key(v_title))
      order by (private.link_key(o.url) = private.link_key(v_url)) is true desc, i.legacy_key
      limit 1;
      if v_key is not null then
        raise exception 'already_exists: %', v_key;
      end if;
    end if;

    insert into grants.opportunity (name, url, deadline_on, typed_url, typed_deadline_on)
    values (v_title, v_url, p_deadline, v_url, p_deadline)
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

revoke all on function private.link_key(text), private.name_key(text) from public;
revoke all on all functions in schema api from public, anon;
grant execute on function api.add_item(text, text, text, text, text, date, boolean) to authenticated;
