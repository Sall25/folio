// Suggestions as copies (supabase/migrations/073_page_copies.sql). Someone
// who can only suggest edits "copy:<page id>:<person id>", a document of
// their own made from the page the first time they open it; the page itself
// is read-only to them. The copy keeps the page's Yjs history from the
// moment it was made, so their changes can later be told apart from the
// page's own.

/** What a document name stands for: a page, or one person's copy of it. */
export type DocTarget =
  | { kind: "page"; pageId: string }
  | { kind: "copy"; pageId: string; ownerId: string };

export function docTarget(documentName: string): DocTarget {
  if (documentName.startsWith("copy:")) {
    const rest = documentName.slice("copy:".length);
    const cut = rest.lastIndexOf(":");
    if (cut > 0 && cut < rest.length - 1) {
      return {
        kind: "copy",
        pageId: rest.slice(0, cut),
        ownerId: rest.slice(cut + 1),
      };
    }
  }
  const pageId = documentName.startsWith("page:")
    ? documentName.slice("page:".length)
    : documentName;
  return { kind: "page", pageId };
}

export const pageDocName = (pageId: string) => `page:${pageId}`;

export interface CopyRecord {
  state: string | null; // bytea as "\x<hex>"
  base_state: string | null;
}
