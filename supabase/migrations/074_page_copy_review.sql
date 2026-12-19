-- Reviewing copies (073): someone who can edit the page opens a sent copy,
-- keeps or drops each change, and merges. Merging takes the whole copy into
-- the page's shared document (dropped changes are then undone), so the
-- copy's changes are never offered twice; the copy itself stays, and its
-- owner can go on and send it again.
--
--   * status gains 'merged'; merged_at / merged_by say when and by whom.
--   * resolve_page_copy marks a sent copy merged, and moves its base to the
--     copy as it is now, so its owner's Compare starts again from there.

alter table public.page_copies
  add column if not exists merged_at timestamptz,
  add column if not exists merged_by text references public.people(id) on delete set null;

alter table public.page_copies drop constraint if exists page_copies_status_check;
alter table public.page_copies
  add constraint page_copies_status_check
  check (status in ('draft', 'sent', 'merged'));

create or replace function public.resolve_page_copy(
  p_page_id text,
  p_person_id text
)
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
  if not public.can_review_page_copies(p_page_id) then
    raise exception 'Only someone who can edit the page reviews its copies';
  end if;
  update public.page_copies
     set status = 'merged',
         merged_at = now(),
         merged_by = caller,
         base_state = coalesce(state, base_state),
         base_content = coalesce(content, base_content)
   where page_id = p_page_id
     and person_id = p_person_id
     and status = 'sent';
  return found;
end;
$function$;

revoke all on function public.resolve_page_copy(text, text) from public, anon;
grant execute on function public.resolve_page_copy(text, text) to authenticated;
