import { useSyncExternalStore } from "react";

const QUERY = "(hover: none)";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

// True on a screen you can only touch (nothing to hover with): a phone, most
// tablets. Hover-only UI — row buttons that appear under the pointer, drag
// handles — has no meaning there; a tap leaves a "hover" behind that only
// makes the next tap land on them by accident.
export function useTouchOnly(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
