-- Calls in chat rooms: Folio makes the meeting link, the meeting itself
-- happens on the provider's site (Jitsi Meet), in the browser.
--
-- Folio can't see inside the meeting, so what it keeps is small:
--   chat_calls       → one row per call: who started it, the link, when. At
--                      most one open call per room.
--   chat_call_joins  → people who pressed "Join" in Folio (not everyone who is
--                      in the meeting: someone with the link can join without
--                      Folio ever knowing).
-- Writes go through three functions; reading is for anyone who can see the
-- room, and changes arrive live over Realtime.
--
-- A call whose starter closed the browser without ending it stays open in this
-- table; the app ignores rows older than 12 hours, and start_chat_call closes
-- them so the room can start a new one.

create table if not exists public.chat_calls (
  id text primary key default gen_random_uuid()::text,
  room_id text not null references public.chat_rooms(id) on delete cascade,
  started_by text references public.people(id) on delete set null,
  provider text not null default 'jitsi',
  url text not null,
  started_at bigint not null default public.now_ms(),
  ended_at bigint,
  constraint chat_calls_url_check check (url ~* '^https://' and length(url) <= 300)
);

create unique index if not exists chat_calls_open_uniq
  on public.chat_calls (room_id)
  where ended_at is null;

create table if not exists public.chat_call_joins (
  call_id text not null references public.chat_calls(id) on delete cascade,
  room_id text not null references public.chat_rooms(id) on delete cascade,
  person_id text not null references public.people(id) on delete cascade,
  joined_at bigint not null default public.now_ms(),
  primary key (call_id, person_id)
);

create index if not exists chat_call_joins_room_idx
  on public.chat_call_joins (room_id);

alter table public.chat_calls enable row level security;
alter table public.chat_call_joins enable row level security;

drop policy if exists chat_calls_select on public.chat_calls;
create policy chat_calls_select on public.chat_calls
  for select to authenticated
  using (public.can_see_chat_room(room_id, (auth.uid())::text));

drop policy if exists chat_call_joins_select on public.chat_call_joins;
create policy chat_call_joins_select on public.chat_call_joins
  for select to authenticated
  using (public.can_see_chat_room(room_id, (auth.uid())::text));

revoke all on public.chat_calls from anon, authenticated;
grant select on public.chat_calls to authenticated;
revoke all on public.chat_call_joins from anon, authenticated;
grant select on public.chat_call_joins to authenticated;

alter publication supabase_realtime add table public.chat_calls;
alter publication supabase_realtime add table public.chat_call_joins;

-- Starts a call in a room and counts the starter as having joined. Returns the
-- new call's id.
create or replace function public.start_chat_call(
  p_room text,
  p_provider text,
  p_url text
)
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  caller text := (auth.uid())::text;
  call_id text;
begin
  if caller is null
     or not (public.is_chat_member(p_room, caller)
             and public.chat_room_postable(p_room, caller)) then
    raise exception 'only room members can start a call'
      using errcode = '42501';
  end if;
  if p_url is null or p_url !~* '^https://' or length(p_url) > 300 then
    raise exception 'the call link must be an https link'
      using errcode = '22023';
  end if;

  -- Close calls whose starter never ended them.
  update public.chat_calls
  set ended_at = public.now_ms()
  where room_id = p_room
    and ended_at is null
    and started_at < public.now_ms() - 12 * 60 * 60 * 1000;

  insert into public.chat_calls (room_id, started_by, provider, url)
  values (p_room, caller, coalesce(nullif(left(p_provider, 20), ''), 'jitsi'), p_url)
  returning id into call_id;

  insert into public.chat_call_joins (call_id, room_id, person_id)
  values (call_id, p_room, caller);

  return call_id;
exception
  when unique_violation then
    raise exception 'a call is already running in this room'
      using errcode = '22023';
end;
$function$;

-- Records that the caller pressed "Join" on an open call.
create or replace function public.join_chat_call(p_call text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  caller text := (auth.uid())::text;
  c public.chat_calls;
begin
  select * into c from public.chat_calls where id = p_call;
  if c.id is null or c.ended_at is not null then
    raise exception 'this call has ended' using errcode = '22023';
  end if;
  if caller is null
     or not (public.is_chat_member(c.room_id, caller)
             and public.chat_room_postable(c.room_id, caller)) then
    raise exception 'only room members can join' using errcode = '42501';
  end if;

  insert into public.chat_call_joins (call_id, room_id, person_id)
  values (p_call, c.room_id, caller)
  on conflict do nothing;
end;
$function$;

-- Ends the call card. Only the starter or a room owner; the meeting itself
-- stays open on the provider's side until everyone leaves.
create or replace function public.end_chat_call(p_call text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  caller text := (auth.uid())::text;
  c public.chat_calls;
begin
  select * into c from public.chat_calls where id = p_call;
  if c.id is null then
    raise exception 'call not found' using errcode = '22023';
  end if;
  if c.started_by is distinct from caller and not exists (
    select 1 from public.chat_members m
    where m.room_id = c.room_id and m.person_id = caller and m.role = 'owner'
  ) then
    raise exception 'only the starter or a room owner can end it'
      using errcode = '42501';
  end if;

  update public.chat_calls
  set ended_at = public.now_ms()
  where id = p_call and ended_at is null;
end;
$function$;

revoke all on function public.start_chat_call(text, text, text) from public, anon;
grant execute on function public.start_chat_call(text, text, text) to authenticated;
revoke all on function public.join_chat_call(text) from public, anon;
grant execute on function public.join_chat_call(text) to authenticated;
revoke all on function public.end_chat_call(text) from public, anon;
grant execute on function public.end_chat_call(text) to authenticated;
