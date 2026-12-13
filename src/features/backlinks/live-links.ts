import { useEffect, useSyncExternalStore } from "react";
import type { Editor } from "@tiptap/react";
import { pageLinkIds } from "src/features/database/utils/page-links";
import type { ID } from "src/types";

// What the pages open in this session link to, read from their live editors.
//
// The page list the app holds comes from the server, and the server saves a
// page's content a few seconds after the last edit (and the list isn't
// refreshed the moment it does). So a link you've just written wouldn't show
// as a backlink on its target until much later. Reading it from the editor
// that wrote it makes it show at once. A page that was edited here takes
// this over its saved copy for the rest of the session.

const byPage = new Map<ID, ReadonlySet<ID>>();
const listeners = new Set<() => void>();
let version = 0;

function set(pageId: ID, ids: ID[]) {
  const prev = byPage.get(pageId);
  if (prev && prev.size === ids.length && ids.every((id) => prev.has(id)))
    return;
  byPage.set(pageId, new Set(ids));
  version += 1;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** The links of the pages whose editors were open here, and a number that
 *  changes when they do. */
export function useLiveLinks(): {
  links: ReadonlyMap<ID, ReadonlySet<ID>>;
  version: number;
} {
  const v = useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );
  return { links: byPage, version: v };
}

const DEBOUNCE_MS = 600;

/** Keeps `pageId`'s live links up to date from its editor. Writes to the
 *  store above only (no React state is set from the editor's events). */
export function useTrackLiveLinks(editor: Editor | null, pageId: ID) {
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    let timer: number | undefined;
    const read = () => {
      if (editor.isDestroyed) return;
      set(pageId, pageLinkIds(editor.getJSON()));
    };
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, DEBOUNCE_MS);
    };
    read();
    editor.on("update", later);
    return () => {
      window.clearTimeout(timer);
      editor.off("update", later);
    };
  }, [editor, pageId]);
}
