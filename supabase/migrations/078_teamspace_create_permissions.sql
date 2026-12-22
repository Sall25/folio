-- Per teamspace: who can add pages (everyone, or owners only). Owners only
-- covers every page in the teamspace: sub-pages, templates, database rows.

alter table public.teamspaces
  add column if not exists top_level_create text not null default 'members'
  constraint teamspaces_top_level_create_check
  check (top_level_create in ('members', 'owners'));

-- The whole rule lives here, so roles can extend it later. `ts_id` is the id
-- of any page: a teamspace's root, or a page somewhere inside it.
create or replace function public.can_add_to_teamspace_top(ts_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1
    from public.pages p
    join public.teamspaces t on t.id = p.teamspace_id
    where p.id = ts_id
      and t.top_level_create = 'owners'
      and (auth.uid())::text <> all (coalesce(t.owner_ids, '{}'))
  );
$$;

drop policy if exists pages_insert_teamspace_top on public.pages;

create policy pages_insert_teamspace_top
  on public.pages
  as restrictive
  for insert
  to authenticated
  with check (public.can_add_to_teamspace_top(teamspace_id));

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

  -- Owners-only teamspaces: only owners can move a page under them.
  if p_parent is distinct from (select parent_id from public.pages where id = p_id)
     and not public.can_add_to_teamspace_top(p_parent) then
    raise exception 'Only teamspace owners can add pages here'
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

CREATE OR REPLACE FUNCTION public.guard_page_moves()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  -- workspace_id is the server's to set.
  new.workspace_id := old.workspace_id;

  -- A teamspace root stays at the top of the Teamspaces section.
  if public.is_teamspace_root(old.id) and (
       new.parent_id is distinct from old.parent_id
       or new.source_id is distinct from old.source_id
       or new.category is distinct from old.category
     ) then
    raise exception 'A teamspace can''t be moved'
      using errcode = '42501';
  end if;

  -- Only real teamspaces sit at the top of the Teamspaces section.
  if new.category = 'Teamspaces'
     and new.parent_id is null
     and new.source_id is null
     and (new.category is distinct from old.category
          or new.parent_id is distinct from old.parent_id)
     and not public.is_teamspace_root(new.id) then
    raise exception 'Only teamspaces can be placed in the Teamspaces section'
      using errcode = '22023';
  end if;

  -- Owners-only teamspaces: only owners can move a page under them.
  if new.parent_id is distinct from old.parent_id
     and not public.can_add_to_teamspace_top(new.parent_id) then
    raise exception 'Only teamspace owners can add pages here'
      using errcode = '42501';
  end if;

  return new;
end;
$function$;