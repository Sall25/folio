import type { ID, Page } from "src/types";

// Pages being trashed or deleted: the list hides them at once (an
// optimistic cache update), but the server takes a moment to hear of it. Any
// refetch of the page list in that moment (another write settling, say)
// still returns them as they were, and the page came back for as long as it
// took the write to land. Until the server has it, the list's fetch
// (use-pages.ts) applies the same change to what it gets.

const trashed = new Map<ID, number>(); // id → the deletedAt it was given
const deleted = new Set<ID>();

export function holdTrashed(ids: ID[], deletedAt: number) {
  ids.forEach((id) => trashed.set(id, deletedAt));
}

export function releaseTrashed(ids: ID[]) {
  ids.forEach((id) => trashed.delete(id));
}

export function holdDeleted(ids: Iterable<ID>) {
  for (const id of ids) deleted.add(id);
}

export function releaseDeleted(ids: Iterable<ID>) {
  for (const id of ids) deleted.delete(id);
}

/** The fetched list with the pending changes applied to it. */
export function applyPendingRemovals(pages: Page[]): Page[] {
  if (trashed.size === 0 && deleted.size === 0) return pages;
  return pages
    .filter((p) => !deleted.has(p.id))
    .map((p) => {
      const at = trashed.get(p.id);
      return at !== undefined && p.deletedAt == null
        ? { ...p, deletedAt: at }
        : p;
    });
}
