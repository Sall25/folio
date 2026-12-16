-- Forms: relation questions. A form can ask for a relation property (the
-- stored side of one) and the person answering picks pages of the related
-- database.
--
--   * form_relation_askable: whether a relation property can be asked: it
--     points at a database, and is the side that stores its links (the
--     derived side of a two-way relation, sub-items and dependencies are not).
--   * form_relation_options: the pages the picker lists, for a question of
--     the form, to whoever can answer it. Search by title, 50 at most.
--   * submit_form_response (066's): also takes a relation answer (page ids,
--     each a live page of the related database) and applies a question's
--     choice limit to it.

create or replace function public.form_relation_askable(p_prop jsonb)
returns boolean
language sql
immutable
as $function$
  select p_prop->'config'->>'type' = 'relation'
    and coalesce(p_prop->'config'->>'targetSourceId', '') <> ''
    and not coalesce((p_prop->'config'->>'subItems')::boolean, false)
    and not coalesce((p_prop->'config'->>'dependency')::boolean, false)
    and not (
      p_prop->'config'->>'mirrorPropertyId' is not null
      and not coalesce((p_prop->'config'->>'showOnTarget')::boolean, false)
    );
$function$;

create or replace function public.form_relation_options(
  p_source_id text,
  p_view_id text,
  p_property_id text,
  p_query text default ''
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  me text := auth.uid()::text;
  v jsonb;
  ds public.data_sources%rowtype;
  db public.pages%rowtype;
  role public.page_role;
  prop jsonb;
  needle text := replace(replace(replace(coalesce(btrim(p_query), ''),
                         '\', '\\'), '%', '\%'), '_', '\_');
begin
  v := public.form_view(p_source_id, p_view_id);
  if v is null then
    return '[]'::jsonb;
  end if;
  select * into ds from public.data_sources where id = p_source_id;
  select * into db from public.pages where id = ds.page_id;
  if not found then
    return '[]'::jsonb;
  end if;

  if me is null and coalesce(v->'audience'->>'kind', 'workspace') <> 'link' then
    return '[]'::jsonb;
  end if;
  role := case when me is null then null
               else public.page_effective_role(db.id, me) end;
  if not public.form_audience_has(v, db.workspace_id, me)
     and (role is null or role < 'edit') then
    return '[]'::jsonb;
  end if;

  -- Only for a question the form really asks.
  if not exists (
    select 1 from jsonb_array_elements(coalesce(v->'questions', '[]'::jsonb)) q
    where q->>'propertyId' = p_property_id
  ) then
    return '[]'::jsonb;
  end if;
  select p into prop from jsonb_array_elements(ds.properties) p
  where p->>'id' = p_property_id;
  if prop is null or not public.form_relation_askable(prop) then
    return '[]'::jsonb;
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title)
                     order by t.title, t.id)
    from (
      select pg.id, coalesce(pg.title, '') as title
      from public.pages pg
      where pg.source_id = prop->'config'->>'targetSourceId'
        and pg.deleted_at is null
        and (needle = '' or coalesce(pg.title, '') ilike '%' || needle || '%')
      order by coalesce(pg.title, ''), pg.id
      limit 50
    ) t
  ), '[]'::jsonb);
end;
$function$;

grant execute on function public.form_relation_options(text, text, text, text) to anon;

create or replace function public.submit_form_response(
  p_source_id text,
  p_view_id text,
  p_values jsonb
)
returns text
language plpgsql
volatile
security definer
set search_path to 'public'
as $function$
declare
  me text := auth.uid()::text;
  v jsonb;
  ds public.data_sources%rowtype;
  db public.pages%rowtype;
  me_person public.people%rowtype;
  q jsonb;
  prop jsonb;
  prop_type text;
  answer jsonb;
  shown boolean;
  vals jsonb := '{}'::jsonb;
  asked text[] := '{}';
  title_text text := '';
  row_id text := gen_random_uuid()::text;
  now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
  def jsonb;
  owner text;
  notify_to text;
  form_title text;
  who_name text;
begin
  v := public.form_view(p_source_id, p_view_id);
  if v is null then
    raise exception 'This form doesn''t exist anymore' using errcode = 'P0002';
  end if;
  select * into ds from public.data_sources where id = p_source_id;
  select * into db from public.pages where id = ds.page_id;
  if not found then
    raise exception 'This form doesn''t exist anymore' using errcode = 'P0002';
  end if;

  if me is null and coalesce(v->'audience'->>'kind', 'workspace') <> 'link' then
    raise exception 'Sign in to answer this form' using errcode = '42501';
  end if;
  if not public.form_audience_has(v, db.workspace_id, me) then
    raise exception 'You can''t answer this form' using errcode = '42501';
  end if;
  if public.form_is_closed(v) then
    raise exception 'This form is closed' using errcode = '22023';
  end if;
  if me is null and octet_length(coalesce(p_values, '{}'::jsonb)::text) > 100000 then
    raise exception 'This answer is too long' using errcode = '22001';
  end if;
  if me is not null and coalesce((v->>'onePerPerson')::boolean, true) and exists (
       select 1 from public.pages p
       where p.source_id = p_source_id
         and p.owner_id = me
         and p.deleted_at is null
         and p.settings->>'formViewId' = p_view_id
     ) then
    raise exception 'You already answered this form' using errcode = '23505';
  end if;

  if me is not null then
    select * into me_person from public.people where id = me;
  end if;

  for q in select * from jsonb_array_elements(coalesce(v->'questions', '[]'::jsonb))
  loop
    prop := null;
    select p into prop from jsonb_array_elements(ds.properties) p
    where p->>'id' = q->>'propertyId';
    if prop is null then
      continue;
    end if;
    prop_type := prop->'config'->>'type';
    if prop_type in ('person', 'rollup', 'formula', 'created_time',
                     'created_by', 'edited_time', 'edited_by', 'unique_id') then
      continue;
    end if;
    if prop_type = 'relation' and not public.form_relation_askable(prop) then
      continue;
    end if;

    shown := true;
    if q->'showIf' is not null and jsonb_typeof(q->'showIf') = 'object' then
      shown := (q->'showIf'->>'propertyId') = any (asked)
        and public.form_answer_matches(
          vals->(q->'showIf'->>'propertyId'),
          coalesce(q->'showIf'->'values', '[]'::jsonb)
        );
    end if;
    if not shown then
      continue;
    end if;

    answer := p_values->(prop->>'id');
    if coalesce((q->>'required')::boolean, false)
       and public.form_answer_empty(answer, prop_type) then
      raise exception 'Answer "%"', prop->>'name' using errcode = '23502';
    end if;
    if prop_type in ('multi_select', 'relation')
       and answer is not null
       and jsonb_typeof(answer) = 'array'
       and (q->>'maxChoices') ~ '^[0-9]+$'
       and (q->>'maxChoices')::int > 0
       and jsonb_array_length(answer) > (q->>'maxChoices')::int then
      raise exception 'Pick at most % for "%"', q->>'maxChoices', prop->>'name'
        using errcode = '22023';
    end if;
    if prop_type = 'relation'
       and answer is not null and jsonb_typeof(answer) <> 'null' then
      -- The pages picked: bare ids, each a live page of the related database.
      if jsonb_typeof(answer) <> 'array'
         or jsonb_array_length(answer) > 100
         or exists (select 1 from jsonb_array_elements(answer) e
                    where jsonb_typeof(e) <> 'string') then
        raise exception 'Pick pages for "%"', prop->>'name'
          using errcode = '22023';
      end if;
      select coalesce(jsonb_agg(distinct to_jsonb(x)), '[]'::jsonb)
        into answer
      from jsonb_array_elements_text(answer) x;
      if (select count(*) from public.pages pg
          where pg.id in (select jsonb_array_elements_text(answer))
            and pg.source_id = prop->'config'->>'targetSourceId'
            and pg.deleted_at is null) <> jsonb_array_length(answer) then
        raise exception 'Pick pages for "%"', prop->>'name'
          using errcode = '22023';
      end if;
    end if;
    if answer is not null and jsonb_typeof(answer) <> 'null' then
      vals := vals || jsonb_build_object(prop->>'id', answer);
      if prop_type = 'title' then
        title_text := coalesce(answer #>> '{}', '');
      end if;
    end if;
    asked := asked || (prop->>'id');
  end loop;

  for prop in select * from jsonb_array_elements(ds.properties)
  loop
    if vals ? (prop->>'id') then
      continue;
    end if;
    prop_type := prop->'config'->>'type';
    def := case prop_type
      when 'status' then (
        select to_jsonb(i->>'id')
        from jsonb_array_elements(coalesce(prop->'config'->'groups', '[]'::jsonb)) g,
             jsonb_array_elements(coalesce(g->'items', '[]'::jsonb)) i
        where coalesce((i->>'isDefault')::boolean, false)
        limit 1
      )
      when 'checkbox' then 'false'::jsonb
      when 'person' then case
        when prop->'config'->>'default' = 'me' and me_person.id is not null then
          jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
            'id', me_person.id,
            'name', coalesce(nullif(me_person.name, ''), me_person.email),
            'avatarUrl', me_person.avatar_url
          )))
        else '[]'::jsonb
      end
      when 'multi_select' then '[]'::jsonb
      when 'relation' then '[]'::jsonb
      when 'files' then '[]'::jsonb
      when 'title' then '""'::jsonb
      when 'text' then '""'::jsonb
      when 'url' then '""'::jsonb
      when 'email' then '""'::jsonb
      when 'phone' then '""'::jsonb
      else null
    end;
    if def is not null then
      vals := vals || jsonb_build_object(prop->>'id', def);
    end if;
  end loop;

  -- An anonymous answer belongs to the database's owner.
  owner := coalesce(me, db.owner_id);

  insert into public.pages (
    id, title, content, parent_id, category, source_id, "values",
    created_at, updated_at, workspace_id, owner_id, settings
  ) values (
    row_id,
    title_text,
    jsonb_build_object(
      'type', 'doc',
      'content', jsonb_build_array(
        case when title_text = '' then jsonb_build_object('type', 'title', 'content', '[]'::jsonb)
        else jsonb_build_object('type', 'title', 'content', jsonb_build_array(
          jsonb_build_object('type', 'text', 'text', title_text)))
        end
      )
    ),
    db.id,
    'Private',
    p_source_id,
    vals,
    now_ms,
    now_ms,
    db.workspace_id,
    owner,
    jsonb_build_object(
      'width', 'medium', 'text', 'normal', 'locked', false,
      'formViewId', p_view_id,
      'formAnonymous', me is null
    )
  );

  update public.pages
  set general_access = 'private'
  where id = row_id;

  if db.owner_id is not null and db.owner_id is distinct from owner then
    insert into public.page_access (page_id, subject_type, subject_id, role)
    values (row_id, 'person', db.owner_id, 'full');
  end if;

  -- Tell the people the form says to tell (never the one who answered, nor
  -- anyone who can't open the database).
  form_title := coalesce(nullif(v->>'formTitle', ''), nullif(db.title, ''),
                         ds.name, '');
  who_name := case when me is null then null
                   else coalesce(nullif(me_person.name, ''), me_person.email) end;
  for notify_to in
    select value
    from jsonb_array_elements_text(
      case when jsonb_typeof(v->'notify') = 'array'
           then v->'notify' else '[]'::jsonb end
    )
  loop
    continue when notify_to is null or notify_to = me;
    continue when not exists (select 1 from public.people where id = notify_to);
    continue when public.page_effective_role(db.id, notify_to) is null;

    insert into public.notifications
      (id, recipient_id, actor_id, type, title, message, read,
       source_page_id, source_page_title, dedup_key, created_at,
       i18n_key, i18n_params)
    values
      (gen_random_uuid()::text, notify_to, me, 'form-response',
       coalesce(who_name, 'Someone') || ' answered ' || form_title,
       left(title_text, 140), false,
       db.id, form_title,
       'form:' || row_id || ':' || notify_to, now_ms,
       case when me is null then 'notif.form.responseAnon'
            else 'notif.form.response' end,
       jsonb_build_object('who', who_name, 'page', form_title))
    on conflict (recipient_id, dedup_key) where dedup_key is not null
    do nothing;
  end loop;

  return row_id;
end;
$function$;

grant execute on function public.submit_form_response(text, text, jsonb) to anon;
