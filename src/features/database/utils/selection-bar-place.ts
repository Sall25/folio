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

/**
 * How the rail is sitting: put away or open, docked to a side or left
 * loose, and where it was left. A panel that cannot be moved is a panel
 * over whatever you were trying to read.
 */
export interface SelectionRailPose {
  collapsed: boolean;
  /** The side it is stuck to, or null while it is loose. */
  edge: "left" | "right" | null;
  /** Where it was left, in the window, while it is loose. */
  x: number;
  y: number;
}

const RESTING: SelectionRailPose = {
  collapsed: false,
  edge: "right",
  x: 0,
  y: 96,
};

const KEY = "folio-selection-bar";
const POSE_KEY = "folio-selection-rail";

function stored(): SelectionBarPlace {
  try {
    return localStorage.getItem(KEY) === "rail" ? "rail" : "float";
  } catch {
    // A private window, or storage turned off: the floating bar, which is
    // the one that needs no room.
    return "float";
  }
}

function storedPose(): SelectionRailPose {
  try {
    const raw = localStorage.getItem(POSE_KEY);
    if (!raw) return RESTING;
    const held = JSON.parse(raw) as Partial<SelectionRailPose>;
    return {
      collapsed: held.collapsed === true,
      edge:
        held.edge === "left" || held.edge === "right" || held.edge === null
          ? held.edge
          : RESTING.edge,
      x: typeof held.x === "number" ? held.x : RESTING.x,
      y: typeof held.y === "number" ? held.y : RESTING.y,
    };
  } catch {
    // Nothing kept, or nothing readable: back where it started.
    return RESTING;
  }
}

let place: SelectionBarPlace = stored();
let pose: SelectionRailPose = storedPose();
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

export function selectionRailPose(): SelectionRailPose {
  return pose;
}

/** Move it, put it away, or stick it to a side. */
export function setSelectionRailPose(patch: Partial<SelectionRailPose>): void {
  const next = { ...pose, ...patch };
  if (
    next.collapsed === pose.collapsed &&
    next.edge === pose.edge &&
    next.x === pose.x &&
    next.y === pose.y
  )
    return;
  pose = next;
  try {
    localStorage.setItem(POSE_KEY, JSON.stringify(pose));
  } catch {
    // Moved for this session, not for the next.
  }
  listeners.forEach((run) => run());
}

export function useSelectionRailPose(): SelectionRailPose {
  return useSyncExternalStore(
    subscribeSelectionBarPlace,
    selectionRailPose,
    () => RESTING,
  );
}

/** For tests. */
export function forgetSelectionBarPlace(): void {
  place = "float";
  pose = RESTING;
  listeners.clear();
}

export function useSelectionBarPlace(): SelectionBarPlace {
  return useSyncExternalStore(
    subscribeSelectionBarPlace,
    selectionBarPlace,
    () => "float" as const,
  );
}
