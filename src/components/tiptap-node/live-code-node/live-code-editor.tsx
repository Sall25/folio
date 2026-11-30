import { useEffect, useRef } from "react";
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { Compartment, EditorState } from "@codemirror/state";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from "@codemirror/autocomplete";
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { javascript } from "@codemirror/lang-javascript";
import { liveCodeSync } from "./live-code-sync";
import type * as Y from "yjs";
import type { Awareness } from "y-protocols/awareness";

export type LiveCodeLanguage = "html" | "css" | "js";

/** Marks the edits that bring in `value` from outside (not typing). */
const SYNC_EVENT = "folio.sync";

// The language's colours, from the block's own tokens (live-code-node.scss),
// so the editor reads on the page in either theme rather than carrying a
// dark of its own.
const liveCodeHighlight = HighlightStyle.define([
  { tag: [tags.tagName, tags.className], color: "var(--lc-syn-tag)" },
  {
    tag: [tags.propertyName, tags.attributeName],
    color: "var(--lc-syn-attr)",
  },
  { tag: [tags.string, tags.attributeValue], color: "var(--lc-syn-string)" },
  { tag: [tags.number, tags.unit, tags.color], color: "var(--lc-syn-number)" },
  {
    tag: [tags.keyword, tags.modifier, tags.operatorKeyword],
    color: "var(--lc-syn-keyword)",
  },
  {
    tag: [tags.atom, tags.bool, tags.constant(tags.name)],
    color: "var(--lc-syn-keyword)",
  },
  { tag: tags.function(tags.variableName), color: "var(--lc-syn-fn)" },
  { tag: tags.comment, color: "var(--lc-syn-comment)", fontStyle: "italic" },
  {
    tag: [tags.angleBracket, tags.punctuation, tags.bracket],
    color: "var(--lc-syn-punct)",
  },
  { tag: tags.invalid, color: "var(--lc-syn-invalid)" },
]);

// The editor's own surfaces, from the block's tokens as well: it is part
// of the page's surface, not a window cut into it.
const theme = EditorView.theme({
  "&": {
    backgroundColor: "var(--lc-bg)",
    color: "var(--lc-fg)",
    fontSize: "13px",
    height: "100%",
  },
  ".cm-scroller": {
    fontFamily: "var(--lc-mono)",
    lineHeight: "1.75",
  },
  ".cm-content": { caretColor: "var(--tt-cursor-color)", padding: "10px 0" },
  ".cm-gutters": {
    backgroundColor: "var(--lc-bg)",
    color: "var(--lc-fg-4)",
    border: "none",
  },
  ".cm-activeLine": { backgroundColor: "var(--lc-hover)" },
  ".cm-activeLineGutter": {
    backgroundColor: "transparent",
    color: "var(--lc-fg-3)",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection":
    { backgroundColor: "var(--tt-selection-color) !important" },
  ".cm-cursor": { borderLeftColor: "var(--tt-cursor-color)" },
  ".cm-tooltip": {
    backgroundColor: "var(--tt-card-bg-color)",
    border: "1px solid var(--lc-line)",
    borderRadius: "var(--tt-radius-sm)",
    boxShadow: "var(--tt-shadow-elevated-sm)",
    color: "var(--lc-fg)",
  },
  ".cm-tooltip-autocomplete > ul > li[aria-selected]": {
    backgroundColor: "var(--accent)",
    color: "#fff",
  },
});

const languageFor = (lang: LiveCodeLanguage) =>
  lang === "html"
    ? html({ autoCloseTags: true })
    : lang === "css"
      ? css()
      : javascript();

/**
 * One file's CodeMirror editor.
 *
 * With a `text` from the page's shared document it is bound to it: two
 * people typing in the same file merge character by character and see each
 * other's cursor, and nothing here has to sync anything. Without one — an
 * export, a published page, a reader's own copy — it follows `value` as it
 * changes from elsewhere, unless you are the one typing.
 */
export function LiveCodeEditor({
  language,
  value,
  readOnly,
  onChange,
  label,
  text,
  awareness,
  cursorKey,
}: {
  language: LiveCodeLanguage;
  value: string;
  readOnly: boolean;
  onChange: (value: string) => void;
  label: string;
  /** The file in the page's document, when the page has one. */
  text?: Y.Text | null;
  awareness?: Awareness | null;
  /** Which file this is, so that carets from another are not drawn here. */
  cursorKey?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  // Read when the editor is built, not on every render: changing which
  // file is open rebuilds it (the key on the element), and a binding
  // cannot be swapped under a running one.
  const shared = useRef(text ?? null);
  shared.current = text ?? null;
  const editable = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Created once per language; value and read-only follow below.
  useEffect(() => {
    if (!host.current) return;
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: shared.current ? shared.current.toString() : value,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          drawSelection(),
          ...(text ? [] : [history()]),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          autocompletion(),
          keymap.of([
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...historyKeymap,
            ...completionKeymap,
            indentWithTab,
          ]),
          languageFor(language),
          syntaxHighlighting(liveCodeHighlight),
          theme,
          EditorView.contentAttributes.of({ "aria-label": label }),
          editable.current.of([
            EditorView.editable.of(!readOnly),
            EditorState.readOnly.of(readOnly),
          ]),
          EditorView.updateListener.of((u) => {
            // Every edit but our own sync from `value` (below).
            if (
              u.docChanged &&
              u.transactions.some((t) => !t.isUserEvent(SYNC_EVENT))
            )
              onChangeRef.current(u.state.doc.toString());
          }),
          // Bound to the file in the page's document, where there is one.
          // It brings its own history, so the plain one above is dropped:
          // undo must undo your own typing and not your neighbour's.
          ...(shared.current
            ? liveCodeSync(
                shared.current,
                awareness ?? null,
                cursorKey ?? label,
              )
            : []),
        ],
      }),
    });
    view.current = v;
    return () => {
      v.destroy();
      view.current = null;
    };
    // Only on mount / language change: value and readOnly are synced below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  useEffect(() => {
    view.current?.dispatch({
      effects: editable.current.reconfigure([
        EditorView.editable.of(!readOnly),
        EditorState.readOnly.of(readOnly),
      ]),
    });
  }, [readOnly]);

  useEffect(() => {
    const v = view.current;
    if (!v || shared.current) return;
    const current = v.state.doc.toString();
    if (current === value) return;
    // Don't fight the person typing here: their own text wins until they
    // stop (their change comes back as this same value).
    if (v.hasFocus && !readOnly) return;
    v.dispatch({
      changes: { from: 0, to: current.length, insert: value },
      userEvent: SYNC_EVENT,
    });
  }, [value, readOnly]);

  return <div ref={host} className="live-code__editor" />;
}
