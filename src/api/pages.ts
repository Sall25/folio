import type { ID, Page, PageCover, PageSettings } from "src/types";
import type { JSONContent } from "@tiptap/react";
import { http, keysToCamel, keysToSnake } from "./client";
import { supabase } from "./supabase-client";
import { ensureSourcePersisted } from "../lib/draft-sources";

// No workspace filter: pages_select RLS defines exactly the readable set —
// your current workspace's pages (that you own or can read) plus pages of
// teamspaces you're a member of in other people's workspaces. Filtering by
// workspace_id here would drop the joined-teamspace pages.
export const fetchPages = () => http<Page[]>("/pages");

// Every column but the heavy jsonb `content`: the list is what a database,
// the sidebar and search wait on, and the content (usePagesContentFill) comes
// in behind it. Content is missing on these rows until then.
const LIGHT_COLUMNS =
  "id,title,settings,cover,parent_id,category,source_id,values,created_at," +
  "updated_at,workspace_id,general_access,general_access_role,owner_id," +
  "deleted_at,teamspace_id,edited_by,published_at,publish_subpages," +
  "draft_status";

export async function fetchPagesLight(): Promise<Page[]> {
  const { data, error } = await supabase.from("pages").select(LIGHT_COLUMNS);
  if (error) throw new Error(`Error GET /pages: ${error.message}`);
  return keysToCamel(data ?? []) as Page[];
}

/**
 * Light rows (no content) of the pages you can read in your OTHER workspaces,
 * for the search palette (migration 063). The normal list only holds the
 * current workspace.
 */
export async function fetchOtherWorkspacePages(): Promise<Page[]> {
  const { data, error } = await supabase.rpc("list_other_workspace_pages");
  if (error)
    throw new Error(`Error list_other_workspace_pages: ${error.message}`);
  return keysToCamel(data ?? []) as Page[];
}

/** The content of some pages, by id (the other half of fetchPagesLight). */
export async function fetchPageContents(
  ids: ID[],
): Promise<{ id: ID; content: Page["content"] }[]> {
  const { data, error } = await supabase
    .from("pages")
    .select("id,content")
    .in("id", ids);
  if (error) throw new Error(`Error GET /pages: ${error.message}`);
  return (data ?? []) as { id: ID; content: Page["content"] }[];
}

export const fetchPage = (id: ID) => http<Page>(`/pages/${id}`);

/**
 * A page by id, including one shared with you from another workspace (a
 * link, an invite). The normal read only covers your current workspace and
 * your teamspaces; when it finds nothing, get_accessible_page (migration 040)
 * returns the page if you have any role on it. Null when you don't.
 */
export async function fetchPageOrShared(id: ID): Promise<Page | null> {
  const own = await fetchPage(id);
  if (own) return own;
  const { data, error } = await supabase.rpc("get_accessible_page", {
    p_id: id,
  });
  if (error) throw new Error(error.message);
  const row = Array.isArray(data) ? data[0] : data;
  return row ? (keysToCamel(row) as Page) : null;
}

export const patchPage = (id: ID, patch: Partial<Page>) =>
  http<Page>(`/pages/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });

export const deletePage = (id: ID) =>
  http<void>(`/pages/${id}`, { method: "DELETE" });

export const createPage = async (page: Page) => {
  // A row of a database still held as a draft: the database is made first.
  if (page.sourceId) await ensureSourcePersisted(page.sourceId);
  return http<Page>("/pages", { method: "POST", body: JSON.stringify(page) });
};

/** Many pages in one request per `chunk` (an import's rows). `onProgress`
 *  gets the number created so far. */
export async function createPages(
  pages: Page[],
  onProgress?: (done: number) => void,
  chunk = 100,
): Promise<void> {
  for (let i = 0; i < pages.length; i += chunk) {
    const part = pages.slice(i, i + chunk);
    const { error } = await supabase
      .from("pages")
      .insert(keysToSnake(part) as Record<string, unknown>[]);
    if (error) throw new Error(`Error POST /pages: ${error.message}`);
    onProgress?.(Math.min(i + chunk, pages.length));
  }
}

// ── Publish to the web (migration 042) ──────────────────────────────────

/** Publish or unpublish a page (full access only; the server checks). */
export async function setPagePublished(
  id: ID,
  published: boolean,
  includeSubpages = false,
): Promise<void> {
  const { error } = await supabase.rpc("set_page_published", {
    p_id: id,
    p_published: published,
    p_subpages: includeSubpages,
  });
  if (error) throw new Error(error.message);
}

export type PublishedPageLink = {
  id: ID;
  title: string;
  cover: PageCover | null;
};

export type PublishedPage = {
  page: {
    id: ID;
    title: string;
    cover: PageCover | null;
    content: JSONContent | null;
    settings: PageSettings | null;
    updatedAt: number | null;
  };
  rootId: ID;
  /** Published ancestors, from the published page down to the parent. */
  trail: PublishedPageLink[];
  /** Visible subpages (only when the subpages are published). */
  subpages: PublishedPageLink[];
};

/** A published page as a visitor sees it — works signed out. Null when the
 *  page isn't published (or doesn't exist). */
export async function fetchPublishedPage(
  id: ID,
): Promise<PublishedPage | null> {
  const { data, error } = await supabase.rpc("get_published_page", {
    p_id: id,
  });
  if (error) throw new Error(error.message);
  return data ? (keysToCamel(data) as PublishedPage) : null;
}

/**
 * Moves a page (a database record, typically) under any page you can edit,
 * including one of another workspace you belong to (migration 065). The page
 * leaves its database. Checked on the server at both ends.
 */
export async function movePageUnder(
  id: ID,
  parentId: ID,
  category?: string,
): Promise<void> {
  const { error } = await supabase.rpc("move_page_under", {
    p_id: id,
    p_parent: parentId,
    p_category: category ?? null,
  });
  if (error) throw new Error(error.message);
}

/** Decide on a draft. 'remove' sends a rejected one back to its author's
 *  Private pages; the others are for workspace owners. */
export async function reviewDraft(
  id: ID,
  decision: "approve" | "reject" | "pending" | "remove",
): Promise<void> {
  const { error } = await supabase.rpc("review_draft", {
    p_id: id,
    decision,
  });
  if (error) throw new Error(error.message);
}
