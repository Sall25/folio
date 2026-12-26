import { useSyncExternalStore } from "react";

// The meeting shown inside Folio. Kept outside any room, so moving around the
// app doesn't end your part of the call.
let activeUrl: string | null = null;
const listeners = new Set<() => void>();

function set(url: string | null) {
  activeUrl = url;
  listeners.forEach((l) => l());
}

export const openCallFrame = (url: string) => set(url);
export const leaveCall = () => set(null);

export function useActiveCallUrl(): string | null {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => activeUrl,
    () => activeUrl,
  );
}
