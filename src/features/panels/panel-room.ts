import { useSyncExternalStore } from "react";

// How much of the window the panels are using.
//
// A panel docked to the right edge takes its width out of the page rather
// than lying over it, and the tabs of the ones put away take a slim rail.
// Each panel says what it is using here while it is on screen, and
// PanelRoom (panel-room.tsx) turns the total into room made in the page.

/** The column the put-away tabs sit in: the tab, and a little air. */
export const RAIL_WIDTH = 34;

/** Between a docked panel and the window's edge (or the tabs). */
export const DOCK_GAP = 8;

export interface RoomTaken {
  /** Docked to the right edge, in px. */
  docked: number;
  /** Put away on the right edge: how many tabs. */
  tabs: number;
}

const docked = new Map<string, number>();
const tabs = new Set<string>();
const listeners = new Set<() => void>();
let snapshot: RoomTaken = { docked: 0, tabs: 0 };

function publish() {
  let widest = 0;
  for (const w of docked.values()) widest = Math.max(widest, w);
  if (widest === snapshot.docked && tabs.size === snapshot.tabs) return;
  snapshot = { docked: widest, tabs: tabs.size };
  listeners.forEach((run) => run());
}

/** A panel docked to the right edge, open, this wide. */
export function claimDocked(id: string, width: number): void {
  if (docked.get(id) === width) return;
  docked.set(id, width);
  publish();
}

export function releaseDocked(id: string): void {
  if (docked.delete(id)) publish();
}

/** A panel put away on the right edge: a tab in the rail. */
export function claimTab(id: string): void {
  if (tabs.has(id)) return;
  tabs.add(id);
  publish();
}

export function releaseTab(id: string): void {
  if (tabs.delete(id)) publish();
}

export function roomTaken(): RoomTaken {
  return snapshot;
}

/** What the page has to leave: the rail, then the docked panel. */
export function roomPush(room: RoomTaken): number {
  return (
    (room.tabs > 0 ? RAIL_WIDTH : 0) +
    (room.docked > 0 ? room.docked + DOCK_GAP : 0)
  );
}

function subscribe(run: () => void): () => void {
  listeners.add(run);
  return () => {
    listeners.delete(run);
  };
}

export function useRoomTaken(): RoomTaken {
  return useSyncExternalStore(subscribe, roomTaken, roomTaken);
}

/** For tests. */
export function forgetRoom(): void {
  docked.clear();
  tabs.clear();
  snapshot = { docked: 0, tabs: 0 };
  listeners.clear();
}
