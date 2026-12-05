import {
  useEffect,
  useLayoutEffect,
  useCallback,
  useRef,
  useSyncExternalStore,
} from "react";
import type { Editor } from "@tiptap/react";
import {
  publishDatabaseData,
  removeDatabaseData,
  readDatabaseData,
  subscribeDatabaseData,
  type DatabaseBridgeData,
} from "../utils/database-bridge";

/**
 * Cell/record NodeViews use this to read their database's bridge data and
 * re-render when it changes. Uses useSyncExternalStore — the purpose-built
 * React primitive for subscribing to an external store — so there's no manual
 * setState-in-effect (which React flags as cascading renders).
 *
 * Returns null until the database has published (cells can mount first).
 */
export function useDatabaseBridgeData(
  editor: Editor | null,
  databaseId: string | null,
): DatabaseBridgeData | null {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!editor || !databaseId) return () => {};
      return subscribeDatabaseData(editor, databaseId, onChange);
    },
    [editor, databaseId],
  );

  const getSnapshot = useCallback(() => {
    if (!editor || !databaseId) return null;
    return readDatabaseData(editor, databaseId);
  }, [editor, databaseId]);

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function shallowEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (
    typeof a !== "object" ||
    typeof b !== "object" ||
    a === null ||
    b === null
  )
    return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) {
    if (
      !Object.is(
        (a as Record<string, unknown>)[k],
        (b as Record<string, unknown>)[k],
      )
    )
      return false;
  }
  return true;
}

/**
 * Like useDatabaseBridgeData, but the NodeView only re-renders when the part
 * of the data it asked for changes.
 *
 * Every publish replaces the whole bridge object, and a table has a record
 * NodeView per row and a cell NodeView per row and column: with the whole
 * object as their snapshot, opening one sub-item row re-rendered all of them.
 * `select` picks what this view reads (primitives and identity-stable values,
 * so the shallow comparison means something); `deps` are what `select` itself
 * closes over (a record id, a property id).
 */
export function useDatabaseBridgeSlice<T>(
  editor: Editor | null,
  databaseId: string | null,
  select: (data: DatabaseBridgeData | null) => T,
  deps: readonly unknown[],
): T {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!editor || !databaseId) return () => {};
      return subscribeDatabaseData(editor, databaseId, onChange);
    },
    [editor, databaseId],
  );

  // The last answer, kept so an unchanged slice comes back as the SAME value
  // (useSyncExternalStore re-renders when the snapshot's identity changes).
  const last = useRef<{
    data: DatabaseBridgeData | null;
    deps: readonly unknown[];
    value: T;
  } | null>(null);

  const getSnapshot = () => {
    const data =
      editor && databaseId ? readDatabaseData(editor, databaseId) : null;
    const prev = last.current;
    if (
      prev &&
      prev.data === data &&
      prev.deps.length === deps.length &&
      prev.deps.every((d, i) => Object.is(d, deps[i]))
    ) {
      return prev.value;
    }
    const next = select(data);
    const value = prev && shallowEqual(prev.value, next) ? prev.value : next;
    last.current = { data, deps, value };
    return value;
  };

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Where each record sits in `sortedRecordIds`, built once per layout and
 *  shared by every record NodeView (indexOf per row was quadratic). */
const indexMaps = new WeakMap<readonly string[], Map<string, number>>();
export function sortedIndexOf(
  ids: readonly string[] | undefined,
  recordId: string,
): number {
  if (!ids) return -1;
  let map = indexMaps.get(ids);
  if (!map) {
    map = new Map();
    ids.forEach((id, i) => {
      if (!map!.has(id)) map!.set(id, i); // the first, as indexOf was
    });
    indexMaps.set(ids, map);
  }
  return map.get(recordId) ?? -1;
}

/**
 * The database NodeView calls this to publish its data. Publishing notifies
 * subscribed cells. Cleans up on unmount of the database node.
 */
export function usePublishDatabaseData(
  editor: Editor | null,
  databaseId: string | null,
  data: DatabaseBridgeData,
): void {
  // Publish whenever data changes. useLayoutEffect (not useEffect) — this must
  // run synchronously, in the same commit as the publisher's own render,
  // before the browser paints. Record/cell NodeViews subscribe via
  // useSyncExternalStore and live outside this React tree; if this ran in a
  // plain useEffect (post-paint), there'd be one visible frame where the new
  // grid container has mounted but subscribers are still rendering off the
  // PREVIOUS snapshot (stale view type / placement) — a flash of the old view
  // on every switch. useLayoutEffect closes that gap.
  //
  // IMPORTANT: no cleanup here — cleaning up on every data change would
  // delete the storage entry (and every subscribed cell's listener), so cells
  // would stop receiving updates after the first change. Publishing just
  // replaces entry.data and notifies listeners.
  useLayoutEffect(() => {
    if (!editor || !databaseId) return;
    publishDatabaseData(editor, databaseId, data);
  }, [editor, databaseId, data]);

  // Remove the entry ONLY on true unmount of the database node (or when the
  // id/editor identity itself changes), never on data updates. Not
  // paint-sensitive — plain useEffect is fine here.
  useEffect(() => {
    if (!editor || !databaseId) return;
    return () => {
      removeDatabaseData(editor, databaseId);
    };
  }, [editor, databaseId]);
}
