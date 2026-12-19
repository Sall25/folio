import { useSyncExternalStore } from "react";
import type { ID } from "src/types";

// Whether someone who can edit a page chose to suggest instead (the
// toolbar's Editing / Suggesting switch), per page, for this session.
// People with Can suggest always suggest; this is only for editors.

const chosen = new Set<ID>();
const listeners = new Set<() => void>();
let version = 0;

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function setSuggestModeChosen(pageId: ID, on: boolean) {
  if (on === chosen.has(pageId)) return;
  if (on) chosen.add(pageId);
  else chosen.delete(pageId);
  version++;
  listeners.forEach((fn) => fn());
}

/** Whether this page is switched to Suggesting by its editor. */
export function useSuggestModeChosen(pageId: ID | null | undefined): boolean {
  useSyncExternalStore(
    subscribe,
    () => version,
    () => version,
  );
  return !!pageId && chosen.has(pageId);
}
