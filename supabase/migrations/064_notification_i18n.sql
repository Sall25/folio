-- Notifications in the reader's language.
--
-- A notification was stored as finished sentences, in the language of whoever
-- caused it (or in English, for the ones written here), so a person reading
-- in French was shown whatever the sender's app said. It now also keeps what
-- the sentence is made of:
--
--   i18n_key     the title's translation key, e.g. 'notif.chat.you.dm'
--   i18n_params  what goes in it, e.g. {"who": "Awa", "page": "Notes"};
--                a "_message" entry names the key of the message, when the
--                message is ours rather than something somebody wrote
--
-- and the app writes both in the reader's language. title / message stay as
-- they were: older rows have nothing else, and the notification emails still
-- read them.

alter table public.notifications
  add column if not exists i18n_key text,
  add column if not exists i18n_params jsonb;

create or replace function public.chat_notify_mentions()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  person text;
  author_name text;
  room public.chat_rooms;
  page_title text;
  where_text text;
  note_title text;
  excerpt text;
  has_all boolean;
  where_kind text;
  mentions_you boolean;
begin
  has_all := position('@[all]' in new.body) > 0;
  if new.deleted_at is not null
     or (position('@[person:' in new.body) = 0 and not has_all) then
    return new;
  end if;

  select * into room from public.chat_rooms where id = new.room_id;
  select name into author_name from public.people where id = new.author_id;
  excerpt := public.chat_mention_excerpt(new.body);

  if room.kind = 'page' then
    select nullif(title, '') into page_title from public.pages where id = room.page_id;
  end if;

  where_kind := case
    when room.kind = 'dm' then 'dm'
    when room.kind = 'page' then 'page'
    else 'room'
  end;

  where_text := case
    when room.kind = 'dm' then ' in a direct message'
    when room.kind = 'page' then
      ' in the discussion on "' || coalesce(page_title, 'a page') || '"'
    else ' in #' || coalesce(room.name, 'a room')
  end;

  for person in
    select distinct p from (
      select (regexp_matches(new.body, '@\[person:([^\]]+)\]', 'g'))[1] as p
      union
      select m.person_id from public.chat_members m
      where has_all and m.room_id = new.room_id
    ) recipients
  loop
    continue when person is null or person = new.author_id;
    continue when not public.can_see_chat_room(new.room_id, person);

    note_title := coalesce(author_name, 'Someone') || case
      when position('@[person:' || person || ']' in new.body) > 0
        then ' mentioned you'
      else ' mentioned everyone'
    end || where_text;

    mentions_you := position('@[person:' || person || ']' in new.body) > 0;

    -- i18n_key / i18n_params: what the title says, kept apart from the
    -- words, so it is written in the language of whoever reads it.
    insert into public.notifications
      (id, recipient_id, actor_id, type, title, message, read,
       source_room_id, source_page_id, source_page_title,
       target_node_id, dedup_key, created_at, i18n_key, i18n_params)
    select
      gen_random_uuid()::text, person, new.author_id, 'chat-mention',
      note_title, excerpt, false,
      new.room_id,
      case when room.kind = 'page' then room.page_id end,
      case when room.kind = 'page' then page_title end,
      new.id, 'chat:' || new.id || ':' || person, public.now_ms(),
      'notif.chat.' || case when mentions_you then 'you' else 'all' end
        || '.' || where_kind,
      jsonb_build_object(
        'who', author_name,
        'page', page_title,
        'room', room.name
      )
    where not exists (
      select 1 from public.notifications
      where dedup_key = 'chat:' || new.id || ':' || person
    );
  end loop;

  return new;
end;
$function$;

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
  if caller_role is null or caller_role in ('view', 'comment') then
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
  if caller_role is null or caller_role in ('view', 'comment') then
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
