import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import {
  listSuggestions,
  type SuggestionSummary,
} from "src/components/tiptap-extension/suggest-changes/suggest-changes";

/** The page's suggestions, live, in reading order. */
export function useSuggestions(editor: Editor | null): SuggestionSummary[] {
  return (
    useEditorState({
      editor,
      selector: ({ editor: e }) =>
        e && e.schema.marks.insertion
          ? listSuggestions(e.state.doc, e.schema)
          : [],
      equalityFn: (a, b) =>
        a === b ||
        (!!a &&
          !!b &&
          a.length === b.length &&
          a.every(
            (s, i) =>
              s.id === b[i].id &&
              s.inserted === b[i].inserted &&
              s.deleted === b[i].deleted &&
              s.from === b[i].from,
          )),
    }) ?? []
  );
}

export type SuggestionKind = "replaced" | "added" | "deleted" | "changed";

export const kindOf = (s: SuggestionSummary): SuggestionKind =>
  s.inserted && s.deleted
    ? "replaced"
    : s.inserted
      ? "added"
      : s.deleted
        ? "deleted"
        : "changed";

/** A suggestion's text on one line, cut to `max` characters. */
export const clipText = (text: string, max = 140) => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
};
