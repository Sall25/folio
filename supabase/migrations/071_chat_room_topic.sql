-- A room's topic: one line under its name ("what is this room for").
-- Only a room's owners can change it, through set_chat_room_topic (the same
-- rule as renaming or deleting: an owner in chat_members).

alter table public.chat_rooms add column if not exists topic text;

alter table public.chat_rooms drop constraint if exists chat_rooms_topic_check;
alter table public.chat_rooms
  add constraint chat_rooms_topic_check
  check (topic is null or length(topic) <= 200);

create or replace function public.set_chat_room_topic(
  p_room text,
  p_topic text
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  caller text := (auth.uid())::text;
begin
  if caller is null or not exists (
    select 1 from public.chat_members m
    where m.room_id = p_room and m.person_id = caller and m.role = 'owner'
  ) then
    raise exception 'only a room owner can change the topic'
      using errcode = '42501';
  end if;

  update public.chat_rooms
  set topic = nullif(btrim(left(coalesce(p_topic, ''), 200)), '')
  where id = p_room and kind = 'room';
end;
$function$;

revoke all on function public.set_chat_room_topic(text, text) from public, anon;
grant execute on function public.set_chat_room_topic(text, text) to authenticated;
