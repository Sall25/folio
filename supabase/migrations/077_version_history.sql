-- Version history: a page's past states, to look back at and restore.
--
--   * created_by: who saved it (the server's snapshot: the last person whose
--     change it saved); editors: everyone who changed the page since the
--     version before.
--   * kind: 'auto' (the collaboration server, every 30 minutes someone
--     edits), 'manual' (Save a version now), 'restore' (the page as it was
--     just before a restore, so the restore can be undone).
--
-- Reading and writing keep the existing policy (versions_all): anyone who
-- can read the page reads its versions; people who can edit it add and
-- name them.

alter table public.versions
  add column if not exists created_by text references public.people(id) on delete set null,
  add column if not exists editors text[] not null default '{}',
  add column if not exists kind text not null default 'auto';

alter table public.versions drop constraint if exists versions_kind_check;
alter table public.versions
  add constraint versions_kind_check check (kind in ('auto', 'manual', 'restore'));

create index if not exists versions_page_created_idx
  on public.versions (page_id, created_at desc);
