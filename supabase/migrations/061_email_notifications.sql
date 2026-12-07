-- Email for notifications nobody has read.
--
-- Most people don't open Folio every day, so a mention can sit in the inbox
-- for days. A notification that is still unread after a few minutes is now
-- also sent to the person's email, in one message per person per run.
--
-- The sending lives in the send-notification-emails edge function, run every
-- few minutes (see that function's header for the schedule). This migration
-- is the database half:
--
--   * notifications.emailed_at — set the moment a notification is handed to
--     the sender, so it is never sent twice, whatever the schedule does.
--   * claim_unemailed_notifications — takes what is due, marks it, and
--     returns it with the person's address. One statement, so two runs that
--     overlap can't pick the same rows.
--   * unclaim_notifications — puts rows back when the email provider
--     refused the message, so the next run tries again.
--
-- A person turns this off with notification_settings.email = false (My
-- notifications); a type they have turned off in the app is not emailed
-- either. Both are read here, not in the function.

alter table public.notifications add column if not exists emailed_at bigint;

-- What the claim scans: unread, not yet emailed.
create index if not exists notifications_to_email_idx
  on public.notifications (created_at)
  where read = false and emailed_at is null;

create or replace function public.claim_unemailed_notifications(
  p_min_age_ms bigint default 600000,      -- wait 10 min: reading it in the app wins
  p_max_age_ms bigint default 86400000,    -- never email what is over a day old
  p_limit integer default 500
)
returns table (
  id text,
  recipient_id text,
  recipient_email text,
  recipient_name text,
  actor_name text,
  type text,
  title text,
  message text,
  source_page_id text,
  source_page_title text,
  source_room_id text,
  teamspace_id text,
  created_at bigint
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  now_value bigint := public.now_ms();
begin
  return query
  with due as (
    update public.notifications n
    set emailed_at = now_value
    where n.id in (
      select d.id
      from public.notifications d
      where d.read = false
        and d.emailed_at is null
        and d.created_at <= now_value - p_min_age_ms
        and d.created_at >= now_value - p_max_age_ms
      order by d.created_at
      limit p_limit
      for update skip locked
    )
    returning n.*
  )
  select
    due.id,
    due.recipient_id,
    r.email,
    r.name,
    a.name,
    due.type,
    due.title,
    due.message,
    due.source_page_id,
    due.source_page_title,
    due.source_room_id,
    coalesce(pg.teamspace_id, rm.teamspace_id),
    due.created_at
  from due
  join public.people r on r.id = due.recipient_id
  left join public.people a on a.id = due.actor_id
  left join public.pages pg on pg.id = due.source_page_id
  left join public.chat_rooms rm on rm.id = due.source_room_id
  where r.email is not null and r.email <> ''
    -- the person has not turned email off…
    and coalesce(r.notification_settings ->> 'email', 'true') <> 'false'
    -- …nor this kind of notification
    and coalesce(r.notification_settings ->> due.type, 'true') <> 'false'
    -- never about what they did themselves
    and due.actor_id is distinct from due.recipient_id
  order by due.recipient_id, due.created_at;
end;
$$;

create or replace function public.unclaim_notifications(p_ids text[])
returns void
language sql
security definer
set search_path = public
as $$
  update public.notifications set emailed_at = null where id = any(p_ids);
$$;

-- Only the edge function (service role) may use these.
revoke all on function public.claim_unemailed_notifications(bigint, bigint, integer)
  from public, anon, authenticated;
revoke all on function public.unclaim_notifications(text[])
  from public, anon, authenticated;
grant execute on function public.claim_unemailed_notifications(bigint, bigint, integer)
  to service_role;
grant execute on function public.unclaim_notifications(text[]) to service_role;
