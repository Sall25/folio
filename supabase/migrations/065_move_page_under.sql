-- Move a page (a database record, typically) under ANY page the caller can
-- edit, including a page of another workspace they belong to.
--
-- A plain PATCH of parent_id can't do this safely: pages_update never looks
-- at the destination, and the client can't read the other workspace's pages
-- (pages_select), so it couldn't even be offered. This function checks both
-- ends, then changes the parent; the existing triggers do the rest:
--   * trg_set_page_teamspace_id stamps teamspace_id / workspace_id from the
--     new parent, and
--   * trg_propagate_page_teamspace_id carries them down the page's subtree
--     (children and database rows).
-- Page chat rooms copy the page's workspace and teamspace, so those follow.
--
-- The moved page leaves its database (no source, no property values), like
-- a record moved under a page of the same workspace.
create or replace function public.move_page_under(
  p_id text,
  p_parent text,
  p_category text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller text := (auth.uid())::text;
  dest_ws text;
begin
  if caller is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if p_id = p_parent then
    raise exception 'A page can''t be moved inside itself' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.pages where id = p_id and deleted_at is null
  ) then
    raise exception 'Page not found' using errcode = 'P0002';
  end if;

  if public.is_teamspace_root(p_id) then
    raise exception 'A teamspace can''t be moved' using errcode = '42501';
  end if;

  -- Both ends: edit rights on the page, and on the page it goes under (the
  -- same rule as creating a page there).
  if not (public.can_write_page(p_id)
          or public.teamspace_grants_access_to_page(p_id)) then
    raise exception 'You can''t edit this page' using errcode = '42501';
  end if;

  select workspace_id into dest_ws
  from public.pages
  where id = p_parent and deleted_at is null;

  if dest_ws is null then
    raise exception 'Destination not found' using errcode = 'P0002';
  end if;

  if not (public.can_write_page(p_parent)
          or public.teamspace_grants_access_to_page(p_parent)) then
    raise exception 'You can''t edit the destination page'
      using errcode = '42501';
  end if;

  if not public.is_workspace_member_of(dest_ws, caller) then
    raise exception 'You are not a member of the destination workspace'
      using errcode = '42501';
  end if;

  -- Not into its own subtree (children and database rows).
  if exists (
    with recursive
    edges(id, up) as (
      select id, parent_id from public.pages where parent_id is not null
      union all
      select r.id, ds.page_id
      from public.pages r
      join public.data_sources ds on ds.id = r.source_id
      where ds.page_id is not null
    ),
    sub(id) as (
      select p_id
      union
      select e.id from sub s join edges e on e.up = s.id
    )
    select 1 from sub where id = p_parent
  ) then
    raise exception 'A page can''t be moved inside its own subpages'
      using errcode = '22023';
  end if;

  update public.pages
  set parent_id = p_parent,
      category = coalesce(p_category, 'Private'),
      source_id = null,
      "values" = null
  where id = p_id;

  -- Page chats follow the page (and its subpages) to the new workspace.
  with recursive
  edges(id, up) as (
    select id, parent_id from public.pages where parent_id is not null
    union all
    select r.id, ds.page_id
    from public.pages r
    join public.data_sources ds on ds.id = r.source_id
    where ds.page_id is not null
  ),
  sub(id) as (
    select p_id
    union
    select e.id from sub s join edges e on e.up = s.id
  )
  update public.chat_rooms r
  set workspace_id = pg.workspace_id,
      teamspace_id = pg.teamspace_id
  from public.pages pg
  where r.page_id = pg.id
    and pg.id in (select id from sub)
    and (r.workspace_id is distinct from pg.workspace_id
         or r.teamspace_id is distinct from pg.teamspace_id);
end;
$$;

revoke all on function public.move_page_under(text, text, text) from public, anon;
grant execute on function public.move_page_under(text, text, text) to authenticated;
