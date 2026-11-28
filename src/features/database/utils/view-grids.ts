import { useCallback, useSyncExternalStore } from "react";
import type { ID } from "src/types";

// Where a view's bars go.
//
// A bar is drawn by its record's own node and portalled into the grid, and
// the two are different React trees: a child node view is rendered by its
// own renderer, so no context reaches from the view down to the bar. The
// grid was therefore found by searching the document — from the database
// node on a timeline, and by class alone on a calendar. Both stopped being
// true the moment a view could be opened over the page: the stage portals
// the grid to the body, out of the node being searched, and a page with two
// calendars on it never had a right answer to "the first .db-calendar__grid"
// in the first place.
//
// The grid says where it is instead, and the bars listen. It survives the
// move, because the element is the same element wherever it is put.

/** Which grid of a database: a page can hold a timeline and a calendar of
 *  the same one. */
export type GridKind = "timeline" | "calendar";

const grids = new Map<string, HTMLElement>();
const listeners = new Map<string, Set<() => void>>();
const key = (kind: GridKind, databaseId: ID) => `${kind}:${databaseId}`;

/** The grid of one database, or nothing if it is not on screen. */
export function viewGrid(
  kind: GridKind,
  databaseId: ID | undefined,
): HTMLElement | null {
  return (databaseId && grids.get(key(kind, databaseId))) || null;
}

/** A grid, saying where it is. Called with null when it goes away. */
export function setViewGrid(
  kind: GridKind,
  databaseId: ID | undefined,
  element: HTMLElement | null,
): void {
  if (!databaseId) return;
  const at = key(kind, databaseId);
  if (grids.get(at) === element) return;
  if (element) grids.set(at, element);
  else grids.delete(at);
  for (const run of listeners.get(at) ?? []) run();
}

export function subscribeViewGrid(
  kind: GridKind,
  databaseId: ID | undefined,
  run: () => void,
): () => void {
  if (!databaseId) return () => {};
  const at = key(kind, databaseId);
  const forGrid = listeners.get(at) ?? new Set<() => void>();
  forGrid.add(run);
  listeners.set(at, forGrid);
  return () => {
    forGrid.delete(run);
    if (forGrid.size === 0) listeners.delete(at);
  };
}

/** For tests. */
export function forgetViewGrids(): void {
  grids.clear();
  listeners.clear();
}

/** What a bar portals itself into, kept up to date as the grid moves. */
export function useViewGrid(
  kind: GridKind,
  databaseId: ID | undefined,
): HTMLElement | null {
  const subscribe = useCallback(
    (run: () => void) => subscribeViewGrid(kind, databaseId, run),
    [kind, databaseId],
  );
  const read = useCallback(() => viewGrid(kind, databaseId), [kind, databaseId]);
  return useSyncExternalStore(subscribe, read, read);
}
