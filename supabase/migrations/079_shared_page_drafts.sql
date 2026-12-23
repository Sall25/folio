-- Shared pages can need an owner's approval (workspace setting
-- settings.sharedNeedsApproval). A member's share waits in 'Drafts'.

alter table public.pages drop constraint if exists pages_category_check;
alter table public.pages add constraint pages_category_check
  check (category in
    ('Favorites', 'Shared', 'Private', 'Template', 'Teamspaces', 'Drafts'));

create or replace function public.is_workspace_owner_person(ws text, person text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.workspace_role_of(ws, person) is not distinct from 'owner'
      or exists (
        select 1 from public.workspaces w
        where w.id = ws and w.owner_id = person
      );
$$;

CREATE OR REPLACE FUNCTION public.page_effective_role(p_id text, person text)
 RETURNS public.page_role
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  best     public.page_role := null;
  pg_owner text;
  pg_cat   text;
  pg_ws    text;
  ga       public.general_access;
  ga_role  public.page_role;
  ts_id    text;
  in_ws    boolean := false;
begin
  select owner_id, category, workspace_id, general_access, general_access_role
    into pg_owner, pg_cat, pg_ws, ga, ga_role
  from public.pages where id = p_id;

  -- Page doesn't exist.
  if not found then
    return null;
  end if;

  -- 1. Owner always has full access.
  if person is not null and pg_owner is not null and person = pg_owner then
    return 'full';
  end if;

  -- Anonymous: only a 'public' general access grants anything.
  if person is null then
    if ga = 'public' then
      return ga_role;
    end if;
    return null;
  end if;

  -- Is the person part of THIS page's workspace? (Current members, or the
  -- workspace's owner.) Guests don't count.
  in_ws := exists (
      select 1 from public.people
      where id = person
        and role in ('owner', 'member')
        and workspace_id = pg_ws
    )
    or exists (
      select 1 from public.workspaces w
      where w.id = pg_ws and w.owner_id = person
    );

  -- 2. Explicit grants (direct + group), inherited up the parent chain.
  with recursive chain as (
    select id, parent_id from public.pages where id = p_id
    union all
    select p.id, p.parent_id
    from public.pages p join chain c on p.id = c.parent_id
  ),
  grants as (
    select pa.role
    from public.page_access pa
    join chain c on c.id = pa.page_id
    where pa.subject_type = 'person' and pa.subject_id = person
    union all
    select pa.role
    from public.page_access pa
    join chain c on c.id = pa.page_id
    join public.groups g on g.id = pa.subject_id
    where pa.subject_type = 'group' and person = any (g.member_ids)
  )
  select max(role) into best from grants;

  -- 3. General-access override.
  if ga = 'workspace' then
    if in_ws then
      best := public.greatest_role(best, ga_role);
    end if;
  elsif ga = 'teamspace' then
    -- "Everyone in the teamspace": owners, members and attached groups of
    -- the teamspace this page is in get the chosen role.
    ts_id := public.page_teamspace_id(p_id);
    if ts_id is not null and public.is_teamspace_member_person(ts_id, person) then
      best := public.greatest_role(best, ga_role);
    end if;
  elsif ga = 'public' then
    best := public.greatest_role(best, ga_role);
  end if;

  -- Drafts: the workspace's owners can read them, to review. The author
  -- already has full access, and nobody else gets anything from the category.
  if pg_cat = 'Drafts' then
    if public.is_workspace_owner_person(pg_ws, person) then
      best := public.greatest_role(best, 'view');
    end if;
    return best;
  end if;

  -- 4. Category baseline (only adds) — unless the page was set to "Only
  -- people invited", which must mean exactly that. A teamspace's own root
  -- page always stays open to its members.
  if ga = 'private' and not public.is_teamspace_root(p_id) then
    return best;
  end if;

  if pg_cat = 'Shared' then
    -- Members of this page's workspace.
    if in_ws then
      best := public.greatest_role(best, coalesce(ga_role, 'view'));
    end if;
  elsif pg_cat = 'Teamspaces' then
    ts_id := public.page_teamspace_id(p_id);
    if ts_id is not null and public.is_teamspace_member_person(ts_id, person) then
      best := public.greatest_role(best, 'view');
    end if;
  end if;

  return best;
end;
$function$;

-- Whatever route a member takes (section menu, share panel, drag, a sub-page
-- of a shared page), a page that would become visible to the workspace is held
-- in Drafts instead. Teamspace pages and database rows are not affected.
create or replace function public.hold_member_shares()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  caller text := (auth.uid())::text;
begin
  if caller is null
     or new.teamspace_id is not null
     or new.source_id is not null
     or public.is_workspace_owner_person(new.workspace_id, caller)
     or not exists (
       select 1 from public.workspaces w
       where w.id = new.workspace_id
         and w.settings ->> 'sharedNeedsApproval' = 'true'
     ) then
    return new;
  end if;

  -- Publishing to the web would skip the review altogether.
  if new.published_at is not null
     and (tg_op = 'INSERT' or old.published_at is null) then
    raise exception 'This page needs an owner''s approval first'
      using errcode = '42501';
  end if;

  if (new.category = 'Shared' or new.general_access in ('workspace', 'public'))
     and (tg_op = 'INSERT'
          or not (old.category = 'Shared'
                  or old.general_access in ('workspace', 'public'))) then
    new.category := 'Drafts';
    new.general_access := 'private';
  end if;

  return new;
end;
$$;

-- "z": after the triggers that stamp the teamspace and inherit sharing.
drop trigger if exists trg_z_hold_member_shares on public.pages;
create trigger trg_z_hold_member_shares
  before insert or update on public.pages
  for each row execute function public.hold_member_shares();

-- Approve or reject a draft, with the drafts and database rows inside it.
create or replace function public.review_draft(p_id text, approve boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  ws text;
begin
  select workspace_id into ws
  from public.pages
  where id = p_id and category = 'Drafts' and deleted_at is null;

  if ws is null then
    raise exception 'Draft not found' using errcode = 'P0002';
  end if;

  if not public.is_workspace_owner_person(ws, (auth.uid())::text) then
    raise exception 'Only workspace owners can review drafts'
      using errcode = '42501';
  end if;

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
  update public.pages
  set category = case
        when category <> 'Drafts' then category
        when approve then 'Shared'
        else 'Private'
      end,
      general_access = (case when approve then 'workspace' else 'private' end)
        ::public.general_access,
      general_access_role = 'view'
  where id in (select id from sub)
    and (category = 'Drafts' or source_id is not null);
end;
$$;

revoke all on function public.review_draft(text, boolean) from public, anon;
grant execute on function public.review_draft(text, boolean) to authenticated;