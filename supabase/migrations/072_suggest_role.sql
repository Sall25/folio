-- Suggestions: a page role between comment and edit.
--
--   * page_role gains 'suggest' (view < comment < suggest < edit < full).
--     Someone with it can comment, and can type in the page, but everything
--     they write is kept as a suggestion (marks in the document) until
--     someone who can edit accepts it. RLS that asks for 'edit' still
--     refuses them, and what asks for 'comment' lets them in.
--   * collab_page_access answers 'suggest' for them, so the collaboration
--     server lets their changes through (they are suggestions).
--   * Mention-everyone and live sessions stay for editors: their checks
--     listed the roles below edit by name, and now list 'suggest' too.
--
-- The new enum value is compared as text below: Postgres refuses a new
-- value as a literal in the transaction that adds it.

alter type public.page_role add value if not exists 'suggest' before 'edit';

create or replace function public.collab_page_access(p_id text, person text)
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select (
    select case
      when person is null then null
      when pg.owner_id = person then 'edit'
      when pg.teamspace_id is not null
           and public.is_teamspace_member_person(pg.teamspace_id, person)
        then 'edit'
      when public.page_effective_role(pg.id, person) >= 'edit'::public.page_role
        then 'edit'
      when public.page_effective_role(pg.id, person)::text = 'suggest'
        then 'suggest'
      when public.page_effective_role(pg.id, person) is not null
        then 'view'
      else null
    end
    from public.pages pg
    where pg.id = p_id
  );
$function$;

revoke all on function public.collab_page_access(p_id text, person text) from public, anon, authenticated;
grant execute on function public.collab_page_access(p_id text, person text) to service_role;

create or replace function public.notify_page_mention_all(
  p_page_id text,
  p_node_id text,
  p_message text
)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  caller text := (auth.uid())::text;
  caller_role public.page_role;
  author_name text;
  page_title text;
  ws text;
  person text;
  sent integer := 0;
begin
  if caller is null or p_node_id is null or p_node_id = '' then
    return 0;
  end if;
  caller_role := public.page_effective_role(p_page_id, caller);
  if caller_role is null or caller_role::text in ('view', 'comment', 'suggest') then
    return 0;
  end if;

  select nullif(title, ''), workspace_id into page_title, ws
  from public.pages where id = p_page_id;
  select name into author_name from public.people where id = caller;

  for person in
    select distinct p from (
      select wm.person_id as p
      from public.workspace_members wm
      where wm.workspace_id = ws
      union
      select pa.subject_id
      from public.page_access pa
      join public.pages pg on pg.id = pa.page_id
      where pg.workspace_id = ws and pa.subject_type = 'person'
      union
      select unnest(g.member_ids)
      from public.page_access pa
      join public.pages pg on pg.id = pa.page_id
      join public.groups g on g.id = pa.subject_id
      where pg.workspace_id = ws and pa.subject_type = 'group'
    ) candidates
  loop
    continue when person is null or person = caller;
    continue when public.page_effective_role(p_page_id, person) is null;

    insert into public.notifications
      (id, recipient_id, actor_id, type, title, message, read,
       source_page_id, source_page_title, target_node_id,
       mention_id, mention_label, dedup_key, created_at,
       i18n_key, i18n_params)
    values
      (gen_random_uuid()::text, person, caller, 'user-mention',
       coalesce(author_name, 'Someone') || ' mentioned everyone in '
         || coalesce(page_title, 'a page'),
       coalesce(
         nullif(left(p_message, 300), ''),
         'Everyone was mentioned in ' || coalesce(page_title, 'a page') || '.'
       ),
       false, p_page_id, page_title, p_node_id,
       'all', 'all', 'all-mention:' || p_node_id, public.now_ms(),
       'notif.pageAll.title',
       -- When the sentence around the chip was empty the message is ours to
       -- write ("_message"); otherwise it is theirs, and stays as it is.
       case
         when nullif(left(p_message, 300), '') is null then
           jsonb_build_object(
             'who', author_name, 'page', page_title,
             '_message', 'notif.pageAll.message')
         else
           jsonb_build_object('who', author_name, 'page', page_title)
       end)
    on conflict (recipient_id, dedup_key) where dedup_key is not null
    do nothing;

    if found then
      sent := sent + 1;
    end if;
  end loop;

  return sent;
end;
$function$;


create or replace function public.start_live_session(
  p_page_id text,
  p_room_id text,
  p_title text,
  p_stream_url text
)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  caller text := (auth.uid())::text;
  caller_role public.page_role;
  existing public.live_sessions%rowtype;
  started bigint;
  host_name text;
  page_title text;
  ws text;
  person text;
  session_title text := left(coalesce(p_title, ''), 80);
  url text := nullif(left(coalesce(p_stream_url, ''), 500), '');
  sent integer := 0;
begin
  if caller is null or p_room_id is null or p_room_id = '' then
    return 0;
  end if;
  caller_role := public.page_effective_role(p_page_id, caller);
  if caller_role is null or caller_role::text in ('view', 'comment', 'suggest') then
    return 0;
  end if;
  if url is not null and url !~* '^https?://' then
    url := null;
  end if;

  select * into existing
  from public.live_sessions
  where page_id = p_page_id and room_id = p_room_id;

  -- Already live (a reload, a second tab): just refresh its details.
  if found and existing.ended_at is null then
    update public.live_sessions
    set title = session_title, stream_url = url
    where id = existing.id;
    return 0;
  end if;

  started := public.now_ms();
  insert into public.live_sessions
    (page_id, room_id, title, stream_url, host_id, started_at, ended_at)
  values
    (p_page_id, p_room_id, session_title, url, caller, started, null)
  on conflict (page_id, room_id) do update
    set title = excluded.title,
        stream_url = excluded.stream_url,
        host_id = excluded.host_id,
        started_at = excluded.started_at,
        ended_at = null;

  select nullif(title, ''), workspace_id into page_title, ws
  from public.pages where id = p_page_id;
  select name into host_name from public.people where id = caller;

  for person in
    select distinct p from (
      select wm.person_id as p
      from public.workspace_members wm
      where wm.workspace_id = ws
      union
      select pa.subject_id
      from public.page_access pa
      join public.pages pg on pg.id = pa.page_id
      where pg.workspace_id = ws and pa.subject_type = 'person'
      union
      select unnest(g.member_ids)
      from public.page_access pa
      join public.pages pg on pg.id = pa.page_id
      join public.groups g on g.id = pa.subject_id
      where pg.workspace_id = ws and pa.subject_type = 'group'
    ) candidates
  loop
    continue when person is null or person = caller;
    continue when public.page_effective_role(p_page_id, person) is null;

    insert into public.notifications
      (id, recipient_id, actor_id, type, title, message, read,
       source_page_id, source_page_title, dedup_key, created_at, emailed_at,
       i18n_key, i18n_params)
    values
      (gen_random_uuid()::text, person, caller, 'live-started',
       coalesce(host_name, 'Someone') || ' is live',
       coalesce(nullif(session_title, ''), page_title, 'A live session')
         || coalesce(' · ' || page_title, ''),
       false, p_page_id, page_title,
       'live:' || p_room_id || ':' || started::text, started, started,
       'notif.live.title', jsonb_build_object('who', host_name))
    on conflict (recipient_id, dedup_key) where dedup_key is not null
    do nothing;

    if found then
      sent := sent + 1;
    end if;
  end loop;

  return sent;
end;
$function$;


create or replace function public.end_live_session(
  p_page_id text,
  p_room_id text
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  caller text := (auth.uid())::text;
  caller_role public.page_role;
begin
  if caller is null then
    return;
  end if;
  caller_role := public.page_effective_role(p_page_id, caller);
  if caller_role is null or caller_role::text in ('view', 'comment', 'suggest') then
    return;
  end if;
  update public.live_sessions
  set ended_at = public.now_ms()
  where page_id = p_page_id and room_id = p_room_id and ended_at is null;
end;
$function$;

