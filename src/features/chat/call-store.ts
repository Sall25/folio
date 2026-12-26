import { useSyncExternalStore } from "react";

// The meeting shown inside Folio. Kept outside any room, so moving around the
// app doesn't end your part of the call.
interface CallState {
  url: string | null;
  /** Where the call's room wants the meeting drawn; null = floating. */
  stage: HTMLElement | null;
  chatOpen: boolean;
}

let state: CallState = { url: null, stage: null, chatOpen: true };
const listeners = new Set<() => void>();

function set(patch: Partial<CallState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

// Calls you left: entering their room again doesn't pull you back in.
const left = new Set<string>();

export const openCallFrame = (url: string) => {
  left.delete(url);
  set({ url, chatOpen: true });
};
export const leaveCall = () => {
  if (state.url) left.add(state.url);
  set({ url: null });
};
export const canAutoJoin = (url: string) => !state.url && !left.has(url);
/** Signing out: nothing carries over to the next person. */
export const resetCalls = () => {
  left.clear();
  set({ url: null });
};
/** A ref callback for the room's meeting area. */
export const setCallStage = (stage: HTMLElement | null) => set({ stage });
export const toggleCallChat = () => set({ chatOpen: !state.chatOpen });

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useCallState(): CallState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
}
