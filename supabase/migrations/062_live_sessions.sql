-- Live sessions: what Home's "Live now" shows, and who gets told.
--
-- A live activity block (editor node) keeps its own state inside the page's
-- document; Home can't read that. So the host's browser also records the
-- session here:
--   start_live_session  → a row (one per block: page + room), and ONE
--                         notification for everyone who can open the page
--                         (same audience as @all, 054), only when the session
--                         really starts (or starts again after it ended);
--   end_live_session    → ended_at.
-- Both need edit access to the page. Reading is allowed to anyone who can open
-- the page (RLS), and changes arrive live over Realtime.
--
-- Notifications are marked as already emailed: "X is live" an hour later by
-- email would be noise (see 061's claim_unemailed_notifications).
--
-- A session whose host closed the browser without ending it stays "active" in
-- this table; the app ignores rows older than 12 hours.

create table if not exists public.live_sessions (
  id text primary key default gen_random_uuid()::text,
  page_id text not null references public.pages(id) on delete cascade,
  room_id text not null,
  title text not null default '',
  stream_url text,
  host_id text references public.people(id) on delete set null,
  started_at bigint not null default public.now_ms(),
  ended_at bigint,
  unique (page_id, room_id)
);

create index if not exists live_sessions_active_idx
  on public.live_sessions (started_at desc)
  where ended_at is null;

alter table public.live_sessions enable row level security;

drop policy if exists live_sessions_select on public.live_sessions;
create policy live_sessions_select on public.live_sessions
  for select to authenticated
  using (public.page_effective_role(page_id, (auth.uid())::text) is not null);

revoke all on public.live_sessions from anon, authenticated;
grant select on public.live_sessions to authenticated;

alter publication supabase_realtime add table public.live_sessions;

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
       source_page_id, source_page_title, dedup_key, created_at, emailed_at)
    values
      (gen_random_uuid()::text, person, caller, 'live-started',
       coalesce(host_name, 'Someone') || ' is live',
       coalesce(nullif(session_title, ''), page_title, 'A live session')
         || coalesce(' · ' || page_title, ''),
       false, p_page_id, page_title,
       'live:' || p_room_id || ':' || started::text, started, started)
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
  if caller_role is null or caller_role in ('view', 'comment') then
    return;
  end if;
  update public.live_sessions
  set ended_at = public.now_ms()
  where page_id = p_page_id and room_id = p_room_id and ended_at is null;
end;
$function$;

revoke all on function public.start_live_session(text, text, text, text)
  from public, anon;
grant execute on function public.start_live_session(text, text, text, text)
  to authenticated;
revoke all on function public.end_live_session(text, text)
  from public, anon;
grant execute on function public.end_live_session(text, text)
  to authenticated;
