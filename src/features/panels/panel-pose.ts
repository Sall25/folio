import { useSyncExternalStore } from "react";

// How a panel is sitting.
//
// A panel is a box that keeps something beside the page: the records you
// have picked, a discussion, a block you want in sight while you work
// somewhere else. It docks to a side or floats loose, it is moved by its
// grip, resized by its edges, and put away as a tab on the side it was
// left at.
//
// Where each one is sitting is the person's own, not the page's: it says
// how they like to work, so it is kept on this machine and never written
// into the document. One key holds them all, keyed by panel.

export interface PanelPose {
  /** Put away: a tab on the edge instead of the panel. */
  collapsed: boolean;
  /** The side it is stuck to, or null while it is loose. */
  edge: "left" | "right" | null;
  /** Where it was left, in the window, while it is loose. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export const RESTING: PanelPose = {
  collapsed: false,
  edge: "right",
  x: 0,
  y: 96,
  width: 360,
  height: 420,
};

/** What a panel may be stretched to, so it can always be caught again. */
export const PANEL_LIMITS = {
  minWidth: 300,
  maxWidth: 560,
  minHeight: 180,
  maxHeight: 900,
};

const KEY = "folio-panels";

type Poses = Record<string, PanelPose>;

function read(): Poses {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const held = JSON.parse(raw) as Record<string, Partial<PanelPose>>;
    const out: Poses = {};
    for (const id of Object.keys(held)) out[id] = clean(held[id]);
    return out;
  } catch {
    // Nothing kept, or nothing readable: every panel starts where panels
    // start.
    return {};
  }
}

function clean(held: Partial<PanelPose>): PanelPose {
  const side = held.edge;
  return {
    collapsed: held.collapsed === true,
    edge:
      side === "left" || side === "right" || side === null
        ? side
        : RESTING.edge,
    x: typeof held.x === "number" ? held.x : RESTING.x,
    y: typeof held.y === "number" ? held.y : RESTING.y,
    // Kept inside what it may be stretched to, so one left narrower than
    // today's smallest comes back at the smallest.
    width:
      typeof held.width === "number"
        ? Math.min(
            PANEL_LIMITS.maxWidth,
            Math.max(PANEL_LIMITS.minWidth, held.width),
          )
        : RESTING.width,
    height: typeof held.height === "number" ? held.height : RESTING.height,
  };
}

let poses: Poses = read();
const listeners = new Map<string, Set<() => void>>();

function tell(id: string) {
  for (const run of listeners.get(id) ?? []) run();
}

export function panelPose(id: string): PanelPose {
  return poses[id] ?? RESTING;
}

/** Move it, stretch it, stick it to a side, or put it away. */
export function setPanelPose(id: string, patch: Partial<PanelPose>): void {
  const now = panelPose(id);
  const next: PanelPose = { ...now, ...patch };
  if (
    next.collapsed === now.collapsed &&
    next.edge === now.edge &&
    next.x === now.x &&
    next.y === now.y &&
    next.width === now.width &&
    next.height === now.height
  )
    return;
  poses = { ...poses, [id]: next };
  try {
    localStorage.setItem(KEY, JSON.stringify(poses));
  } catch {
    // Moved for this session, not for the next.
  }
  tell(id);
}

export function subscribePanelPose(id: string, run: () => void): () => void {
  const forThis = listeners.get(id) ?? new Set<() => void>();
  forThis.add(run);
  listeners.set(id, forThis);
  return () => {
    forThis.delete(run);
  };
}

/** For tests. */
export function forgetPanelPoses(): void {
  poses = {};
  listeners.clear();
}

export function usePanelPose(id: string): PanelPose {
  return useSyncExternalStore(
    (run) => subscribePanelPose(id, run),
    () => panelPose(id),
    () => RESTING,
  );
}
