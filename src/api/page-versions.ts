import type { ID } from "src/types";
import { newId } from "src/lib/id";
import { supabase } from "./supabase-client";

// A page's version history (supabase/migrations/077_version_history.sql):
// snapshots the collaboration server takes every 30 minutes someone edits,
// ones saved by hand, and the page as it was before each restore.

export type PageVersionKind = "auto" | "manual" | "restore";

export interface PageVersion {
  id: ID;
  pageId: ID;
  title: string;
  /** Given by someone; null for most. */
  name: string | null;
  createdAt: number;
  createdBy: ID | null;
  /** Everyone who changed the page since the version before. */
  editors: ID[];
  kind: PageVersionKind;
}

interface PageVersionRow {
  id: string;
  page_id: string;
  title: string | null;
  name: string | null;
  created_at: number | string;
  created_by: string | null;
  editors: string[] | null;
  kind: PageVersionKind | null;
}

const COLUMNS = "id,page_id,title,name,created_at,created_by,editors,kind";

const fromRow = (row: PageVersionRow): PageVersion => ({
  id: row.id,
  pageId: row.page_id,
  title: row.title ?? "",
  name: row.name,
  createdAt: Number(row.created_at),
  createdBy: row.created_by,
  editors: row.editors ?? [],
  kind: row.kind ?? "auto",
});

/** A page's versions, newest first, without their content. */
export async function listPageVersions(pageId: ID): Promise<PageVersion[]> {
  const { data, error } = await supabase
    .from("versions")
    .select(COLUMNS)
    .eq("page_id", pageId)
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  return ((data ?? []) as PageVersionRow[]).map(fromRow);
}

/** One version's content (Tiptap JSON). */
export async function fetchVersionContent(id: ID): Promise<unknown> {
  const { data, error } = await supabase
    .from("versions")
    .select("content")
    .eq("id", id)
    .single();
  if (error) throw error;
  return (data as { content: unknown }).content;
}

/** Saves the page as it is now as a version. */
export async function savePageVersion(args: {
  pageId: ID;
  title: string;
  content: unknown;
  kind: PageVersionKind;
  name?: string | null;
}): Promise<PageVersion> {
  const { data: auth } = await supabase.auth.getSession();
  const me = auth.session?.user.id ?? null;
  const row = {
    id: newId(),
    page_id: args.pageId,
    title: args.title,
    content: args.content,
    name: args.name ?? null,
    created_at: Date.now(),
    created_by: me,
    editors: me ? [me] : [],
    kind: args.kind,
  };
  const { data, error } = await supabase
    .from("versions")
    .insert(row)
    .select(COLUMNS)
    .single();
  if (error) throw error;
  return fromRow(data as PageVersionRow);
}

/** Names a version (an empty name removes it). */
export async function renamePageVersion(id: ID, name: string): Promise<void> {
  const { error } = await supabase
    .from("versions")
    .update({ name: name.trim() || null })
    .eq("id", id);
  if (error) throw error;
}
