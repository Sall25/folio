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

export const openCallFrame = (url: string) => set({ url, chatOpen: true });
export const leaveCall = () => set({ url: null });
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
