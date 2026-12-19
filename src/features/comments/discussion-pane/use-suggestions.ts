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
