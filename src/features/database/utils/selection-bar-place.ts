import { useSyncExternalStore } from "react";

// Where the bar for a selection sits.
//
// Two places, because they answer different questions. The bar floats
// under whatever is on show when the question is "do this to them" — it
// takes no room and reads the same in every view. It docks as a rail when
// the question is "which ones have I got?": only a column has the room to
// name them, and picking eight records across four views is exactly when
// you stop being sure.
//
// A person's own choice, not the view's: it says how they like to work,
// not anything about the database, so it is kept on this machine and never
// written into the page.

export type SelectionBarPlace = "float" | "rail";

const KEY = "folio-selection-bar";

function stored(): SelectionBarPlace {
  try {
    return localStorage.getItem(KEY) === "rail" ? "rail" : "float";
  } catch {
    // A private window, or storage turned off: the floating bar, which is
    // the one that needs no room.
    return "float";
  }
}

let place: SelectionBarPlace = stored();
const listeners = new Set<() => void>();

export function selectionBarPlace(): SelectionBarPlace {
  return place;
}

export function setSelectionBarPlace(next: SelectionBarPlace): void {
  if (place === next) return;
  place = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Not kept for next time, but moved for this one.
  }
  listeners.forEach((run) => run());
}

export function subscribeSelectionBarPlace(run: () => void): () => void {
  listeners.add(run);
  return () => {
    listeners.delete(run);
  };
}

/** For tests. */
export function forgetSelectionBarPlace(): void {
  place = "float";
  listeners.clear();
}

export function useSelectionBarPlace(): SelectionBarPlace {
  return useSyncExternalStore(
    subscribeSelectionBarPlace,
    selectionBarPlace,
    () => "float" as const,
  );
}
