import type { ID } from "src/types";
import { supabase } from "./supabase-client";

// Suggestions as copies (supabase/migrations/073_page_copies.sql): someone
// who can only suggest edits their own copy of a page. The collaboration
// server makes and saves copies; the app reads their rows (never the binary
// columns) and sends them for review.

export type PageCopyStatus = "draft" | "sent" | "merged";

export interface PageCopy {
  pageId: ID;
  personId: ID;
  status: PageCopyStatus;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** The page when the copy was made, or last merged (Tiptap JSON). */
  baseContent: unknown;
  /** The copy as last saved (Tiptap JSON); only fetched for review. */
  content: unknown;
}

interface PageCopyRow {
  page_id: string;
  person_id: string;
  status: PageCopyStatus;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
  base_content?: unknown;
  content?: unknown;
}

const COLUMNS = "page_id,person_id,status,sent_at,created_at,updated_at";

const fromRow = (row: PageCopyRow): PageCopy => ({
  pageId: row.page_id,
  personId: row.person_id,
  status: row.status,
  sentAt: row.sent_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  baseContent: row.base_content ?? null,
  content: row.content ?? null,
});

/** The collaboration document of someone's copy of a page. */
export const copyDocName = (pageId: ID, personId: ID) =>
  `copy:${pageId}:${personId}`;

/** Your copy of a page, with the page as it was when you made it; null
 *  until the copy exists (it's made the first time you open the page). */
export async function fetchMyPageCopy(pageId: ID): Promise<PageCopy | null> {
  const { data: auth } = await supabase.auth.getSession();
  const me = auth.session?.user.id;
  if (!me) return null;
  const { data, error } = await supabase
    .from("page_copies")
    .select(`${COLUMNS},base_content`)
    .eq("page_id", pageId)
    .eq("person_id", me)
    .maybeSingle();
  if (error) throw error;
  return data ? fromRow(data as PageCopyRow) : null;
}

/** Sends your copy of a page for review (again, after more changes). */
export async function sendPageCopy(pageId: ID): Promise<boolean> {
  const { data, error } = await supabase.rpc("send_page_copy", {
    p_page_id: pageId,
  });
  if (error) throw error;
  return data === true;
}

/** The copies of a page sent for review, oldest first (people who can edit
 *  the page see them; RLS hides the rest). */
export async function fetchSentPageCopies(pageId: ID): Promise<PageCopy[]> {
  const { data, error } = await supabase
    .from("page_copies")
    .select(`${COLUMNS},base_content,content`)
    .eq("page_id", pageId)
    .eq("status", "sent")
    .order("sent_at", { ascending: true });
  if (error) throw error;
  return ((data ?? []) as PageCopyRow[]).map(fromRow);
}

/** Marks a sent copy merged, once its changes were taken into the page
 *  (kept or dropped). */
export async function resolvePageCopy(
  pageId: ID,
  personId: ID,
): Promise<boolean> {
  const { data, error } = await supabase.rpc("resolve_page_copy", {
    p_page_id: pageId,
    p_person_id: personId,
  });
  if (error) throw error;
  return data === true;
}

/** Saves a review of a copy: its new base (the base with the changes that
 *  were decided on, accepted or rejected, so they aren't offered again),
 *  and whether nothing is left to review (the copy is then merged). */
export async function savePageCopyReview(
  pageId: ID,
  personId: ID,
  baseContent: object,
  done: boolean,
): Promise<boolean> {
  const { data, error } = await supabase.rpc("review_page_copy", {
    p_page_id: pageId,
    p_person_id: personId,
    p_base_content: baseContent,
    p_done: done,
  });
  if (error) throw error;
  return data === true;
}

/** The page's content as last saved (Tiptap JSON), for bringing its later
 *  changes into your copy. */
export async function fetchPageContent(pageId: ID): Promise<unknown> {
  const { data, error } = await supabase
    .from("pages")
    .select("content")
    .eq("id", pageId)
    .maybeSingle();
  if (error) throw error;
  return (data as { content?: unknown } | null)?.content ?? null;
}

/** Moves your copy's base to the page as it is now, once the page's later
 *  changes were brought into the copy. */
export async function rebasePageCopy(
  pageId: ID,
  baseContent: object,
): Promise<boolean> {
  const { data, error } = await supabase.rpc("rebase_page_copy", {
    p_page_id: pageId,
    p_base_content: baseContent,
  });
  if (error) throw error;
  return data === true;
}
