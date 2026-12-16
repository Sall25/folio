-- Forms: more of what a form can say and do (056 and 057 follow-up).
--
--   * get_form also returns the form's cover and icon (cover) and what people
--     see after answering (confirmation: a message, "submit another", an
--     address to go to).
--   * submit_form_response refuses an answer that picks more choices than a
--     multi-select question allows (maxChoices), and tells the people in the
--     form's `notify` list that someone answered (a 'form-response'
--     notification, emailed like the others where they allow it).
--   * get_form_summary: how people answered, question by question, for
--     whoever can edit the database.
--
-- New view settings live in the view's JSON (saved_views); nothing changes
-- in the tables.

create or replace function public.get_form(p_source_id text, p_view_id text)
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
  in_audience boolean;
  answered boolean := false;
  props jsonb;
  by_link boolean;
begin
  v := public.form_view(p_source_id, p_view_id);
  if v is null then
    return null;
  end if;
  select * into ds from public.data_sources where id = p_source_id;
  select * into db from public.pages where id = ds.page_id;
  if not found then
    return null;
  end if;

  by_link := coalesce(v->'audience'->>'kind', 'workspace') = 'link';
  if me is null and not by_link then
    return jsonb_build_object('needsSignIn', true);
  end if;

  role := case when me is null then null
               else public.page_effective_role(db.id, me) end;
  in_audience := public.form_audience_has(v, db.workspace_id, me);
  if not in_audience and (role is null or role < 'edit') then
    return null;
  end if;

  if me is not null then
    answered := exists (
      select 1 from public.pages p
      where p.source_id = p_source_id
        and p.owner_id = me
        and p.deleted_at is null
        and p.settings->>'formViewId' = p_view_id
    );
  end if;

  select coalesce(jsonb_agg(p order by q.ord), '[]'::jsonb) into props
  from jsonb_array_elements(coalesce(v->'questions', '[]'::jsonb))
         with ordinality q(question, ord)
  join jsonb_array_elements(ds.properties) p
    on p->>'id' = q.question->>'propertyId';

  return jsonb_build_object(
    'databaseTitle', coalesce(nullif(db.title, ''), ds.name, ''),
    'databasePageId', db.id,
    'workspaceId', db.workspace_id,
    'view', jsonb_build_object(
      'id', v->'id',
      'formTitle', v->'formTitle',
      'formDescription', v->'formDescription',
      'questions', coalesce(v->'questions', '[]'::jsonb),
      'closesAt', v->'closesAt',
      'onePerPerson', coalesce(v->'onePerPerson', 'true'::jsonb),
      'cover', v->'cover',
      'confirmation', v->'confirmation'
    ),
    'properties', props,
    'closed', public.form_is_closed(v),
    'canAnswer', in_audience,
    'canEdit', role is not null and role >= 'edit',
    'answered', answered,
    'anonymous', me is null,
    'byLink', by_link
  );
end;
$function$;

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
    if prop_type in ('person', 'relation', 'rollup', 'formula', 'created_time',
                     'created_by', 'edited_time', 'edited_by', 'unique_id') then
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
    if prop_type = 'multi_select'
       and answer is not null
       and jsonb_typeof(answer) = 'array'
       and (q->>'maxChoices') ~ '^[0-9]+$'
       and (q->>'maxChoices')::int > 0
       and jsonb_array_length(answer) > (q->>'maxChoices')::int then
      raise exception 'Pick at most % for "%"', q->>'maxChoices', prop->>'name'
        using errcode = '22023';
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

grant execute on function public.get_form(text, text) to anon;
grant execute on function public.submit_form_response(text, text, jsonb) to anon;

-- How a form was answered: for each question, how many answered and, for
-- choices and numbers, how they split. Only for people who can edit the
-- database the form belongs to.
create or replace function public.get_form_summary(
  p_source_id text,
  p_view_id text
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
  q jsonb;
  prop jsonb;
  ptype text;
  pid text;
  total integer;
  answered integer;
  opts jsonb;
  stats jsonb;
  out jsonb := '[]'::jsonb;
begin
  if me is null then
    return null;
  end if;
  v := public.form_view(p_source_id, p_view_id);
  if v is null then
    return null;
  end if;
  select * into ds from public.data_sources where id = p_source_id;
  select * into db from public.pages where id = ds.page_id;
  if not found then
    return null;
  end if;
  role := public.page_effective_role(db.id, me);
  if role is null or role < 'edit' then
    return null;
  end if;

  select count(*) into total
  from public.pages r
  where r.source_id = p_source_id
    and r.deleted_at is null
    and r.settings->>'formViewId' = p_view_id;

  for q in select * from jsonb_array_elements(coalesce(v->'questions', '[]'::jsonb))
  loop
    prop := null;
    select p into prop from jsonb_array_elements(ds.properties) p
    where p->>'id' = q->>'propertyId';
    if prop is null then
      continue;
    end if;
    pid := prop->>'id';
    ptype := prop->'config'->>'type';
    opts := null;
    stats := null;

    select count(*) into answered
    from public.pages r
    where r.source_id = p_source_id
      and r.deleted_at is null
      and r.settings->>'formViewId' = p_view_id
      and not public.form_answer_empty(r."values"->pid, ptype);

    if ptype = 'select' then
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', o->>'id', 'label', o->>'label',
               'count', (
                 select count(*) from public.pages r
                 where r.source_id = p_source_id and r.deleted_at is null
                   and r.settings->>'formViewId' = p_view_id
                   and r."values"->pid->>'id' = o->>'id')
             )), '[]'::jsonb)
        into opts
      from jsonb_array_elements(coalesce(prop->'config'->'options', '[]'::jsonb)) o;

    elsif ptype = 'multi_select' then
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', o->>'id', 'label', o->>'label',
               'count', (
                 select count(*) from public.pages r
                 where r.source_id = p_source_id and r.deleted_at is null
                   and r.settings->>'formViewId' = p_view_id
                   and jsonb_typeof(r."values"->pid) = 'array'
                   and exists (
                     select 1 from jsonb_array_elements(r."values"->pid) e
                     where e->>'id' = o->>'id'))
             )), '[]'::jsonb)
        into opts
      from jsonb_array_elements(coalesce(prop->'config'->'options', '[]'::jsonb)) o;

    elsif ptype = 'status' then
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', i->>'id', 'label', i->>'name',
               'count', (
                 select count(*) from public.pages r
                 where r.source_id = p_source_id and r.deleted_at is null
                   and r.settings->>'formViewId' = p_view_id
                   and r."values"->>pid = i->>'id')
             )), '[]'::jsonb)
        into opts
      from jsonb_array_elements(coalesce(prop->'config'->'groups', '[]'::jsonb)) g,
           jsonb_array_elements(coalesce(g->'items', '[]'::jsonb)) i;

    elsif ptype = 'checkbox' then
      opts := jsonb_build_array(
        jsonb_build_object('id', 'true', 'label', 'true',
          'count', (
            select count(*) from public.pages r
            where r.source_id = p_source_id and r.deleted_at is null
              and r.settings->>'formViewId' = p_view_id
              and r."values"->pid = 'true'::jsonb)),
        jsonb_build_object('id', 'false', 'label', 'false',
          'count', total - (
            select count(*) from public.pages r
            where r.source_id = p_source_id and r.deleted_at is null
              and r.settings->>'formViewId' = p_view_id
              and r."values"->pid = 'true'::jsonb))
      );

    elsif ptype = 'number' then
      select jsonb_build_object('min', min(n), 'max', max(n), 'avg', avg(n))
        into stats
      from (
        select (r."values"->>pid)::numeric as n
        from public.pages r
        where r.source_id = p_source_id and r.deleted_at is null
          and r.settings->>'formViewId' = p_view_id
          and jsonb_typeof(r."values"->pid) = 'number'
      ) nums;
    end if;

    out := out || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'propertyId', pid,
      'name', coalesce(nullif(q->>'label', ''), prop->>'name'),
      'type', ptype,
      'answered', answered,
      'options', opts,
      'stats', stats
    )));
  end loop;

  return jsonb_build_object('total', total, 'questions', out);
end;
$function$;

grant execute on function public.get_form_summary(text, text) to authenticated;
