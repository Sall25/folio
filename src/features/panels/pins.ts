import { useSyncExternalStore } from "react";

// What is pinned, and in what order.
//
// A pin says "keep this beside me while I work": a discussion, a block, a
// record. Each one becomes a panel, and a panel that is put away becomes a
// tab in the stack down the edge — so the stack is this list, minus
// whatever is open.
//
// Pins follow the person rather than the page. A discussion pinned while
// reading one page is still there on the next, which is the whole reason
// to pin it; a block pinned from another page is a live view of that page,
// which is what a wiki is for.
//
// Kept on this machine for now. They belong to the person rather than to
// the document, so the place they will end up is the person's own record
// on the server, and this store is where that change will land.

export type PinKind = "chat" | "block" | "record";

export interface Pin {
  kind: PinKind;
  /** The room, the block, the record. */
  id: string;
  /** What to call it before whatever it holds has loaded. */
  title?: string;
  /** Where it came from, for a pin that is not on the page you are on. */
  from?: string;
}

const KEY = "folio-pins";

function read(): Pin[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const held = JSON.parse(raw) as unknown;
    if (!Array.isArray(held)) return [];
    return held.filter(
      (p): p is Pin =>
        !!p &&
        typeof p === "object" &&
        typeof (p as Pin).id === "string" &&
        ["chat", "block", "record"].includes((p as Pin).kind),
    );
  } catch {
    return [];
  }
}

let pins: Pin[] = read();
const listeners = new Set<() => void>();

function keep() {
  try {
    localStorage.setItem(KEY, JSON.stringify(pins));
  } catch {
    // Pinned for this session, not for the next.
  }
  listeners.forEach((run) => run());
}

/** A block pin names the page it is on and the block in it. */
export function blockPinId(pageId: string, blockId: string): string {
  return `${pageId}#${blockId}`;
}

/** The two halves of one, for a pin that came from a page. */
export function splitBlockPin(id: string): { pageId: string; blockId: string } {
  const at = id.indexOf("#");
  return at === -1
    ? { pageId: "", blockId: id }
    : { pageId: id.slice(0, at), blockId: id.slice(at + 1) };
}

/** How a pin is named in a pose and in the stack. */
export function panelIdOf(pin: Pick<Pin, "kind" | "id">): string {
  return `${pin.kind}:${pin.id}`;
}

export function allPins(): Pin[] {
  return pins;
}

export function isPinned(kind: PinKind, id: string): boolean {
  return pins.some((p) => p.kind === kind && p.id === id);
}

/** Pin it, or leave it where it is in the stack if it is already there. */
export function pin(next: Pin): void {
  if (isPinned(next.kind, next.id)) return;
  pins = [...pins, next];
  keep();
}

export function unpin(kind: PinKind, id: string): void {
  if (!isPinned(kind, id)) return;
  pins = pins.filter((p) => !(p.kind === kind && p.id === id));
  keep();
}

export function togglePin(next: Pin): void {
  if (isPinned(next.kind, next.id)) unpin(next.kind, next.id);
  else pin(next);
}

/** Rename one in place — a room renamed, a block retitled. */
export function renamePin(kind: PinKind, id: string, title: string): void {
  const held = pins.find((p) => p.kind === kind && p.id === id);
  if (!held || held.title === title) return;
  pins = pins.map((p) =>
    p.kind === kind && p.id === id ? { ...p, title } : p,
  );
  keep();
}

export function subscribePins(run: () => void): () => void {
  listeners.add(run);
  return () => {
    listeners.delete(run);
  };
}

/** For tests. */
export function forgetPins(): void {
  pins = [];
  listeners.clear();
}

export function usePins(): Pin[] {
  return useSyncExternalStore(subscribePins, allPins, () => EMPTY);
}

export function useIsPinned(kind: PinKind, id: string | null): boolean {
  return useSyncExternalStore(
    subscribePins,
    () => (id ? isPinned(kind, id) : false),
    () => false,
  );
}

const EMPTY: Pin[] = [];
