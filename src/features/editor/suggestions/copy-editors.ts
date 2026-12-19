import type { Editor } from "@tiptap/react";
import type { ID } from "src/types";

// The editors open on someone's own copy of a page, by page: Compare reads
// the copy from there, so it shows what was typed a moment ago (the saved
// copy trails by a few seconds).

const editors = new Map<ID, Editor>();

export function registerCopyEditor(pageId: ID, editor: Editor): () => void {
  editors.set(pageId, editor);
  return () => {
    if (editors.get(pageId) === editor) editors.delete(pageId);
  };
}

export const getCopyEditor = (pageId: ID): Editor | null =>
  editors.get(pageId) ?? null;
