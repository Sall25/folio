-- Suggestions as copies: someone who can only suggest edits their own copy
-- of the page, never the page itself. The copy is a document of its own on
-- the collaboration server ("copy:<page id>:<person id>"), made from the
-- page the first time they open it, and kept here.
--
--   * base_state / base_content: the page as it was when the copy was made,
--     so their changes can be told apart from the page's own later edits.
--   * state / content: the copy now (the server writes both, like
--     page_ydocs and pages.content for a page).
--   * status: 'draft' until they send it for review, then 'sent'. Only a
--     sent copy is shown to the people who can edit the page.
--
-- The app reads rows (never the binary columns) and changes the status
-- through send_page_copy. Everything else is the server's, with the
-- service role.

create table if not exists public.page_copies (
  page_id text not null references public.pages(id) on delete cascade,
  person_id text not null references public.people(id) on delete cascade,
  base_state bytea not null,
  base_content jsonb not null default '{}'::jsonb,
  state bytea,
  content jsonb,
  status text not null default 'draft' check (status in ('draft', 'sent')),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (page_id, person_id)
);

create index if not exists page_copies_page_status_idx
  on public.page_copies (page_id, status);

alter table public.page_copies enable row level security;

-- Whether the signed-in person can edit the page (owner, teamspace member,
-- or Can edit / Full access): the people who review its copies.
create or replace function public.can_review_page_copies(p_page_id text)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $function$
  select coalesce(
    public.collab_page_access(p_page_id, (auth.uid())::text) = 'edit',
    false
  );
$function$;

revoke all on function public.can_review_page_copies(text) from public, anon;
grant execute on function public.can_review_page_copies(text) to authenticated;

drop policy if exists page_copies_select on public.page_copies;
create policy page_copies_select on public.page_copies
  for select to authenticated
  using (
    person_id = (auth.uid())::text
    or (status = 'sent' and public.can_review_page_copies(page_id))
  );

-- No insert, update or delete for the app: the server makes and saves
-- copies, and the status changes through the function below.
revoke insert, update, delete on public.page_copies from anon, authenticated;
grant select on public.page_copies to authenticated;

-- Send your copy of a page for review (again, after more changes: the
-- time moves). Returns false when you have no copy of that page.
create or replace function public.send_page_copy(p_page_id text)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  caller text := (auth.uid())::text;
begin
  if caller is null then
    raise exception 'Not signed in';
  end if;
  update public.page_copies
     set status = 'sent', sent_at = now()
   where page_id = p_page_id and person_id = caller;
  return found;
end;
$function$;

revoke all on function public.send_page_copy(text) from public, anon;
grant execute on function public.send_page_copy(text) to authenticated;
