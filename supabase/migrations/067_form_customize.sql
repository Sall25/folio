-- Forms: the submit button's text and colour (Customize), next to what people
-- see after answering. get_form hands them to the fill page; the rest of the
-- function is 066's, unchanged.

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
      'confirmation', v->'confirmation',
      'submit', v->'submit'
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
