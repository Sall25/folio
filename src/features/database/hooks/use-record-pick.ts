import { useCallback } from "react";
import { recordSelection } from "../utils/record-selection-store";

// Picking a record, wherever it is drawn.
//
// A database's selection is one set, kept per database and shared by every
// view of it (record-selection-store.ts): rows pick into it, and from here
// so do cards, event bars and the pages in a graph. What was picked in one
// view is what is picked in the next — the views stop being separate tabs
// and become ways of looking at the same handful of records.
//
// The rule is the same everywhere, which is why it is written once:
//
//   ⌘ or ctrl + press   picks, or drops one already picked
//   ⇧ + press           takes everything between the last one picked and
//                       this, in the order the view is showing them
//   press               opens the record — unless something is already
//                       picked, when it picks instead. Nobody who has
//                       chosen eight records wants the ninth press to
//                       leave the view.
//
// The anchor a ⇧ press counts from is the last id in the selection, so
// there is no separate thing to keep in step with it: the set remembers
// the order it was built in.

export interface PickModifiers {
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
}

/**
 * Judge a press. Returns true when it was taken as a pick, and the caller
 * should do nothing else with it; false when it was an ordinary press and
 * the view should open the record.
 */
export function pickRecord(
  databaseId: string | null | undefined,
  recordId: string | null | undefined,
  orderedIds: readonly string[],
  event: PickModifiers,
): boolean {
  if (!databaseId || !recordId) return false;

  const current = recordSelection.get(databaseId);
  // ⇧ counts as one of them: with nothing picked yet there is no run to
  // take, and the press starts one rather than leaving the view.
  const modified = !!(event.metaKey || event.ctrlKey || event.shiftKey);

  if (event.shiftKey && current.length > 0) {
    const anchor = current[current.length - 1];
    const from = orderedIds.indexOf(anchor);
    const to = orderedIds.indexOf(recordId);
    if (from !== -1 && to !== -1) {
      const run = orderedIds.slice(
        Math.min(from, to),
        Math.max(from, to) + 1,
      );
      recordSelection.selectRange(databaseId, run);
      return true;
    }
  }

  if (modified || current.length > 0) {
    recordSelection.toggle(databaseId, recordId);
    return true;
  }

  return false;
}

/** The same, bound to one record. */
export function useRecordPick(
  databaseId: string | null | undefined,
  recordId: string | null | undefined,
  orderedIds: readonly string[],
) {
  return useCallback(
    (event: PickModifiers) =>
      pickRecord(databaseId, recordId, orderedIds, event),
    [databaseId, recordId, orderedIds],
  );
}
