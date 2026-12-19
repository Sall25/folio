-- Reviewing a copy (073, 074) in more than one sitting: the changes decided
-- on (accepted into the page, or rejected) move into the copy's base, so
-- they aren't offered again, while the ones not decided yet stay offered.
--
-- review_page_copy saves the new base. Done (nothing left), the copy is
-- marked merged; otherwise it stays sent, with what's left to review.

create or replace function public.review_page_copy(
  p_page_id text,
  p_person_id text,
  p_base_content jsonb,
  p_done boolean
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
     set base_content = p_base_content,
         status = case when p_done then 'merged' else 'sent' end,
         merged_at = case when p_done then now() else merged_at end,
         merged_by = case when p_done then caller else merged_by end
   where page_id = p_page_id
     and person_id = p_person_id
     and status = 'sent';
  return found;
end;
$function$;

revoke all on function public.review_page_copy(text, text, jsonb, boolean) from public, anon;
grant execute on function public.review_page_copy(text, text, jsonb, boolean) to authenticated;
