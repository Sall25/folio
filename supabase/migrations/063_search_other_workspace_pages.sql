-- General search across every workspace the caller belongs to.
--
-- The page list the client holds only covers the CURRENT workspace (pages_select
-- RLS), so a page that lives in another workspace can't be found by the search
-- palette. This returns light rows (no content) for the pages the caller can
-- read in their OTHER workspaces; the palette then switches workspace
-- (switch_workspace) when one is opened.
create or replace function public.list_other_workspace_pages()
returns table (
  id text,
  title text,
  cover jsonb,
  parent_id text,
  category text,
  workspace_id text,
  teamspace_id text,
  updated_at bigint,
  created_at bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.title, p.cover, p.parent_id, p.category, p.workspace_id,
         p.teamspace_id, p.updated_at, p.created_at
  from public.pages p
  where auth.uid() is not null
    and p.deleted_at is null
    and p.source_id is null
    and coalesce(p.category, '') <> 'Template'
    and p.workspace_id in (
      select m.workspace_id
      from public.workspace_members m
      where m.person_id = (auth.uid())::text
    )
    and p.workspace_id is distinct from (
      select pe.workspace_id from public.people pe
      where pe.id = (auth.uid())::text
    )
    and (
      p.owner_id = (auth.uid())::text
      or public.page_effective_role(p.id, (auth.uid())::text) is not null
    )
  order by coalesce(p.updated_at, p.created_at) desc nulls last
  limit 5000;
$$;

revoke all on function public.list_other_workspace_pages() from public, anon;
grant execute on function public.list_other_workspace_pages() to authenticated;
