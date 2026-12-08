import type { Page } from "src/types";
import { offlineKv } from "src/lib/offline-kv";

// The page list is saved on the device WITHOUT page content (see
// query-persistence.ts: content is most of its size, and it is read and
// parsed before the app can show anything). The content is kept here
// instead, in a store of its own that is read after the first paint
// (usePagesContentFill), so a reload still has previews and covers, offline
// too, without holding the start-up up.
//
// One entry per workspace: { [pageId]: [updatedAt, content] }.
// Wiped with the rest of the offline data (query-persistence.ts).

const kv = offlineKv("pages-content", "folio-pages-content", "kv");
const keyOf = (workspaceId: string) => `pages-content:${workspaceId}`;

export type SavedContent = Record<
  string,
  [number | null | undefined, Page["content"]]
>;

export async function loadPagesContent(
  workspaceId: string,
): Promise<SavedContent> {
  try {
    const raw = await kv.get(keyOf(workspaceId));
    return typeof raw === "string" ? (JSON.parse(raw) as SavedContent) : {};
  } catch {
    return {};
  }
}

export async function savePagesContent(
  workspaceId: string,
  saved: SavedContent,
): Promise<void> {
  try {
    await kv.put(keyOf(workspaceId), JSON.stringify(saved));
  } catch {
    /* storage full or blocked: best effort */
  }
}

export async function clearPagesContentCache(): Promise<void> {
  try {
    await kv.clear();
  } catch {
    /* best effort */
  }
}
