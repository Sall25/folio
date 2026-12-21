import { useSyncExternalStore } from "react";
import type { ID } from "src/types";

// Which page's version history is open (version-history-panel.tsx): set
// from the page's "…" menu, read where the page's editor is.

let openFor: ID | null = null;
const listeners = new Set<() => void>();

export function openVersionHistory(pageId: ID | null) {
  openFor = pageId;
  listeners.forEach((l) => l());
}

export const closeVersionHistory = () => openVersionHistory(null);

export function useVersionHistoryFor(): ID | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => openFor,
    () => null,
  );
}
