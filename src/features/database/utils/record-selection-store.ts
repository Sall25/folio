import { useSyncExternalStore } from "react";

type SelectionMap = Record<string, string[]>;

const EMPTY: string[] = [];

let selection: SelectionMap = {};
let hoveredRecordId: string | null = null;
// The database the hovered row belongs to (the row menu reads that
// database's actions; a page can hold several).
let hoveredDatabaseId: string | null = null;
// The record whose timeline bar is under the pointer right now — being
// dragged along the grid, or resized by one of its handles. Published by
// the bar, read by the record's row in the table beside it, so the two
// halves of one record show the same thing is happening to it.
let adjustingRecordId: string | null = null;
// The one record being read in the selection's own panel, and whose
// database it belongs to. The others in the set stay selected, and say so
// more faintly, so a panel saying "this one" is answered by the view.
let focusedRecordId: string | null = null;
let focusedDatabaseId: string | null = null;

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

let hoverClearTimer: ReturnType<typeof setTimeout> | null = null;

/**
 *
export const recordSelection = {
  // …rest unchanged
};
 */

export const recordSelection = {
  // ── Hover (published by the drag handle) ─────────────────────────────
  setHovered(recordId: string | null, databaseId: string | null = null) {
    // Clearing is deferred: the checkbox is portaled outside the row, so moving
    // onto it momentarily reads as "left the row". A short grace period stops
    // that from unmounting the element the pointer is travelling toward.
    if (recordId === null) {
      if (hoveredRecordId === null) return; // already clear
      if (hoverClearTimer) return; // a clear is already scheduled — let it fire
      hoverClearTimer = setTimeout(() => {
        hoverClearTimer = null;
        hoveredRecordId = null;
        hoveredDatabaseId = null;
        emit();
      }, 200);
      return;
    }

    // A real hover cancels any pending clear.
    if (hoverClearTimer) {
      clearTimeout(hoverClearTimer);
      hoverClearTimer = null;
    }

    if (hoveredRecordId === recordId && hoveredDatabaseId === databaseId) {
      return;
    }
    hoveredRecordId = recordId;
    hoveredDatabaseId = databaseId;
    emit();
  },
  // ── Being dragged or resized (published by the timeline bar) ─────────
  setAdjusting(recordId: string | null) {
    if (adjustingRecordId === recordId) return;
    adjustingRecordId = recordId;
    emit();
  },
  getAdjusting() {
    return adjustingRecordId;
  },

  // ── Being read in the panel (published by the selection bar) ─────────
  setFocused(recordId: string | null, databaseId: string | null = null) {
    if (focusedRecordId === recordId && focusedDatabaseId === databaseId)
      return;
    focusedRecordId = recordId;
    focusedDatabaseId = recordId ? databaseId : null;
    emit();
  },
  getFocused() {
    return focusedRecordId;
  },

  getHovered() {
    return hoveredRecordId;
  },
  getHoveredDatabase() {
    return hoveredDatabaseId;
  },

  // ── Selection bookkeeping ────────────────────────────────────────────
  get(databaseId: string): string[] {
    return selection[databaseId] ?? EMPTY;
  },
  isSelected(databaseId: string, recordId: string) {
    return (selection[databaseId] ?? EMPTY).includes(recordId);
  },
  toggle(databaseId: string, recordId: string) {
    const current = selection[databaseId] ?? EMPTY;
    selection = {
      ...selection,
      [databaseId]: current.includes(recordId)
        ? current.filter((id) => id !== recordId)
        : [...current, recordId],
    };
    emit();
  },
  selectRange(databaseId: string, ids: string[]) {
    const current = selection[databaseId] ?? EMPTY;
    selection = {
      ...selection,
      [databaseId]: Array.from(new Set([...current, ...ids])),
    };
    emit();
  },
  set(databaseId: string, ids: string[]) {
    selection = { ...selection, [databaseId]: ids };
    emit();
  },
  clear(databaseId: string) {
    if ((selection[databaseId] ?? EMPTY).length === 0) return;
    selection = { ...selection, [databaseId]: EMPTY };
    emit();
  },
};

/** Full selected-id list for a database — use for bulk actions/toolbar. */
export function useRecordSelection(databaseId: string | null) {
  return useSyncExternalStore(
    subscribe,
    () => (databaseId ? (selection[databaseId] ?? EMPTY) : EMPTY),
    () => EMPTY,
  );
}

/**
 * Per-row subscription. Returns booleans, so React bails out of re-rendering
 * every row on hover — only the two rows whose value actually flipped update.
 */
export function useRecordRowState(
  databaseId: string | null,
  recordId: string | null,
) {
  const isSelected = useSyncExternalStore(
    subscribe,
    () =>
      !!databaseId &&
      !!recordId &&
      (selection[databaseId] ?? EMPTY).includes(recordId),
    () => false,
  );

  const isHovered = useSyncExternalStore(
    subscribe,
    () => !!recordId && hoveredRecordId === recordId,
    () => false,
  );

  const isAdjusting = useSyncExternalStore(
    subscribe,
    () => !!recordId && adjustingRecordId === recordId,
    () => false,
  );

  // Another record in this database is the one being read: this one is
  // still selected, and says so more faintly.
  const isDimmed = useSyncExternalStore(
    subscribe,
    () =>
      !!recordId &&
      !!focusedRecordId &&
      focusedRecordId !== recordId &&
      (!databaseId || focusedDatabaseId === databaseId),
    () => false,
  );

  return { isSelected, isHovered, isAdjusting, isDimmed };
}

/** The record being read in the selection's panel, for a whole view to
 *  stand back from. Null when the panel is on the set as a whole. */
export function useFocusedRecord(databaseId: string | null) {
  return useSyncExternalStore(
    subscribe,
    () =>
      focusedRecordId &&
      (!databaseId || focusedDatabaseId === databaseId)
        ? focusedRecordId
        : null,
    () => null,
  );
}
