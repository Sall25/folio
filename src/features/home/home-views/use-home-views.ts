import { useCallback, useMemo } from "react";
import type { ID } from "src/types";
import { useLocalStorage } from "src/hooks/use-local-storage";
import { useCurrentWorkspace } from "src/hooks/use-workspaces";

// The database views you pinned to Home, in the order you pinned them. Kept
// on this device, per workspace (like the sidebar's order): a pin is a
// database and one of its views, nothing else.

export interface HomeViewPin {
  sourceId: ID;
  viewId: ID;
}

const EMPTY: HomeViewPin[] = [];

const serialize = (pins: HomeViewPin[]) => JSON.stringify(pins);
const deserialize = (raw: string): HomeViewPin[] => {
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) return EMPTY;
  return parsed.filter(
    (p): p is HomeViewPin =>
      !!p &&
      typeof p === "object" &&
      typeof (p as HomeViewPin).sourceId === "string" &&
      typeof (p as HomeViewPin).viewId === "string",
  );
};

export function useHomeViews() {
  const { workspace } = useCurrentWorkspace();
  const [pins, setPins] = useLocalStorage<HomeViewPin[]>(
    `folio-home-views:${workspace?.id ?? "none"}`,
    EMPTY,
    { serialize, deserialize },
  );

  const isPinned = useCallback(
    (sourceId: ID, viewId: ID) =>
      pins.some((p) => p.sourceId === sourceId && p.viewId === viewId),
    [pins],
  );

  const toggle = useCallback(
    (sourceId: ID, viewId: ID) =>
      setPins((prev) =>
        prev.some((p) => p.sourceId === sourceId && p.viewId === viewId)
          ? prev.filter((p) => !(p.sourceId === sourceId && p.viewId === viewId))
          : [...prev, { sourceId, viewId }],
      ),
    [setPins],
  );

  return useMemo(
    () => ({ pins, isPinned, toggle }),
    [pins, isPinned, toggle],
  );
}
