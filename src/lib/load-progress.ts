import { useSyncExternalStore } from "react";

// What the app's start-up has finished, for the progress bar shown while it
// loads (AppLoading). Each gate reports its own step when it is through:
//   cache      the saved data on this device is read back (AuthGate)
//   session    the signed-in person is known (AuthGate)
//   app        the app's code is downloaded and running (SignedInApp)
//   workspace  the saved data is confirmed as this person's (OfflineCacheGuard)
// Steps may finish in any order; the bar shows how many are done.

export type LoadStage = "cache" | "session" | "app" | "workspace";

export const LOAD_STAGES: readonly LoadStage[] = [
  "cache",
  "session",
  "app",
  "workspace",
];

let done: ReadonlySet<LoadStage> = new Set();
const listeners = new Set<() => void>();

export function markLoaded(stage: LoadStage): void {
  if (done.has(stage)) return;
  done = new Set(done).add(stage);
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useLoadedStages = (): ReadonlySet<LoadStage> =>
  useSyncExternalStore(
    subscribe,
    () => done,
    () => done,
  );
