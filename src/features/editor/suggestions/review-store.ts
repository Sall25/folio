import { useSyncExternalStore } from "react";
import type { ID } from "src/types";

// Whose copy of which page is open for review (review-overlay.tsx): set by
// the toolbar badge and the Suggestions tab, read where the page's editor
// is.

export interface ReviewTarget {
  pageId: ID;
  personId: ID;
}

let current: ReviewTarget | null = null;
const listeners = new Set<() => void>();

export function openReview(target: ReviewTarget | null) {
  current = target;
  listeners.forEach((l) => l());
}

export const closeReview = () => openReview(null);

export function useReview(): ReviewTarget | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => null,
  );
}
