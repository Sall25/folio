import { useSyncExternalStore } from "react";
import type { ID } from "src/types";

// The handful of records a view is cut down to.
//
// A selection answers "these ones"; a working set answers "only these" —
// the twelve things from Tuesday's meeting, read as a board, then as a
// timeline, with everything else out of the way. It is a filter nobody had
// to write, which is the point: writing one that names twelve records by
// hand is not something anyone does.
//
// Kept here rather than on the view, for the same reason the selection is:
// a set made by one person is not an edit to the page, and writing one on
// every press would put a version in the page's history for each. A set
// worth keeping is pinned instead (BaseView.workingSet), and that is an
// edit, made once, on purpose.
//
// Null is the ordinary state: no set, every record on show.

const sets = new Map<ID, ID[]>();
const listeners = new Map<ID, Set<() => void>>();

function tell(databaseId: ID) {
  for (const run of listeners.get(databaseId) ?? []) run();
}

/** The set this database is cut down to, or null for all of it. */
export function workingSet(databaseId: ID | undefined | null): ID[] | null {
  if (!databaseId) return null;
  return sets.get(databaseId) ?? null;
}

/** Cut it down to these, or hand it back all of them with null. */
export function setWorkingSet(
  databaseId: ID | undefined | null,
  ids: ID[] | null,
): void {
  if (!databaseId) return;
  const now = sets.get(databaseId) ?? null;
  if (ids === null) {
    if (now === null) return;
    sets.delete(databaseId);
    tell(databaseId);
    return;
  }
  if (now && now.length === ids.length && now.every((id, i) => id === ids[i]))
    return;
  sets.set(databaseId, [...ids]);
  tell(databaseId);
}

export function subscribeWorkingSet(
  databaseId: ID | undefined | null,
  run: () => void,
): () => void {
  if (!databaseId) return () => {};
  const forThis = listeners.get(databaseId) ?? new Set();
  forThis.add(run);
  listeners.set(databaseId, forThis);
  return () => {
    forThis.delete(run);
  };
}

/** For tests, and for a database that has gone. */
export function forgetWorkingSets(): void {
  sets.clear();
  listeners.clear();
}

export function useWorkingSet(databaseId: ID | undefined | null): ID[] | null {
  return useSyncExternalStore(
    (run) => subscribeWorkingSet(databaseId, run),
    () => workingSet(databaseId),
    () => null,
  );
}
