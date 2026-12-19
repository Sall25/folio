-- Bringing the page's later changes into your copy (073): the app adds
-- them to the copy, then moves the copy's base to the page as it is now,
-- so the copy's changes stay its own changes, on top of the current page.

create or replace function public.rebase_page_copy(
  p_page_id text,
  p_base_content jsonb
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
  update public.page_copies
     set base_content = p_base_content
   where page_id = p_page_id and person_id = caller;
  return found;
end;
$function$;

revoke all on function public.rebase_page_copy(text, jsonb) from public, anon;
grant execute on function public.rebase_page_copy(text, jsonb) to authenticated;
