import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { Extensions } from "@tiptap/react";
import { EditorState } from "@tiptap/pm/state";
import type { Node as PMNode, Schema } from "@tiptap/pm/model";
import { transformToSuggestionTransaction } from "@handlewithcare/prosemirror-suggest-changes";
import { ChevronLeft, ChevronRight, Send, X } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { TabItem, TabList } from "src/components/tiptap-ui-primitive/tabs";
import { listSuggestions } from "src/components/tiptap-extension/suggest-changes/suggest-changes";
import type { ID } from "src/types";
import type { EditorExtensionRefs } from "../context/editor-extension-refs";
import { useEditorExtensions } from "../hooks/use-editor-extensions";
import { getCopyEditor } from "./copy-editors";
import { diffInto } from "./doc-diff";
import { useMyPageCopy } from "./use-my-page-copy";
import { PagePreview } from "./page-preview";
import { scrollToSuggestion } from "./suggestion-dom";
import { usePreviewEditor } from "./use-preview-editor";

type Layout = "split" | "inline";

/** The page when the copy was made, with the copy's changes on it as
 *  suggestions: what both sides of Compare show (each hiding one kind). */
function trackedChanges(
  schema: Schema,
  base: unknown,
  current: PMNode,
): { json: object; ids: (string | number)[] } | null {
  try {
    const from = schema.nodeFromJSON(base);
    const state = EditorState.create({ schema, doc: from });
    const tr = state.tr;
    diffInto(tr, from, current);
    if (tr.steps.length === 0) return { json: from.toJSON(), ids: [] };
    let n = 0;
    const doc = state.apply(
      transformToSuggestionTransaction(tr, state, () => `change-${++n}`),
    ).doc;
    return {
      json: doc.toJSON(),
      ids: listSuggestions(doc, schema).map((s) => s.id),
    };
  } catch (error) {
    console.error("Comparing the copy failed:", error);
    return null;
  }
}

/**
 * Your copy of a page beside the page as it was when you started, Git-style,
 * drawn by the page's own editor: what you removed in red on the left, what
 * you added in green on the right (or both in one column). Opened from the
 * toolbar's Compare.
 */
export function CompareDialog({
  pageId,
  onClose,
  onSend,
}: {
  pageId: ID;
  onClose: () => void;
  /** Send for review from here; left out once it's sent and unchanged. */
  onSend?: () => void;
}) {
  const { t } = useTranslation();
  const { data: copy, isLoading } = useMyPageCopy(pageId);
  // The copy as typed, from its open editor (the saved copy trails by a few
  // seconds), read once when Compare opens.
  const [live] = useState(() => {
    const editor = getCopyEditor(pageId);
    return editor ? { schema: editor.schema, doc: editor.state.doc } : null;
  });
  const base = copy?.baseContent ?? null;
  const tracked = useMemo(
    () => (live && base ? trackedChanges(live.schema, base, live.doc) : null),
    [live, base],
  );
  const count = tracked?.ids.length ?? 0;
  const [layout, setLayout] = useState<Layout>("split");
  const [at, setAt] = useState(0);
  const bodyRef = useRef<HTMLDivElement>(null);

  const refsRef = useRef<EditorExtensionRefs>({
    setTocContent: () => {},
    setActivePageId: () => {},
  });
  const { extensions } = useEditorExtensions(refsRef);

  const go = (index: number) => {
    if (!tracked || count === 0) return;
    const next = (index + count) % count;
    setAt(next);
    const id = tracked.ids[next];
    // Scroll the column showing the change's added text (or its removed
    // text, when nothing was added).
    const panes = bodyRef.current?.querySelectorAll<HTMLElement>(
      ".copy-compare__pane",
    );
    if (!scrollToSuggestion(panes?.[panes.length - 1], id)) {
      scrollToSuggestion(panes?.[0], id);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const ready = !isLoading && !!copy && !!tracked;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="copy-compare-title"
      className="copy-compare"
    >
      <header className="copy-compare__bar">
        <h2 id="copy-compare-title" className="copy-compare__title">
          {t("suggestions.copy.compareTitle", "Compare")}
        </h2>
        <span className="copy-compare__count">
          {count === 0
            ? t("suggestions.copy.noChanges", "No changes yet")
            : t("suggestions.copy.changes", { count })}
        </span>
        <TabList
          className="copy-compare__layout"
          aria-label={t("suggestions.copy.layout", "Layout")}
        >
          <TabItem
            label={t("suggestions.copy.sideBySide", "Side by side")}
            active={layout === "split"}
            onSelect={() => setLayout("split")}
          />
          <TabItem
            label={t("suggestions.copy.inline", "Inline")}
            active={layout === "inline"}
            onSelect={() => setLayout("inline")}
          />
        </TabList>
        <span className="copy-compare__spacer" />
        {count > 0 && (
          <div className="copy-compare__nav">
            <Button
              type="button"
              variant="ghost"
              aria-label={t("suggestions.copy.previous", "Previous change")}
              onClick={() => go(at - 1)}
            >
              <ChevronLeft className="tiptap-button-icon" />
            </Button>
            <span>
              {t("suggestions.copy.change", { index: at + 1, count })}
            </span>
            <Button
              type="button"
              variant="ghost"
              aria-label={t("suggestions.copy.next", "Next change")}
              onClick={() => go(at + 1)}
            >
              <ChevronRight className="tiptap-button-icon" />
            </Button>
          </div>
        )}
        {onSend && count > 0 && (
          <Button type="button" variant="primary" onClick={onSend}>
            <Send className="tiptap-button-icon" />
            <span className="tiptap-button-text">
              {t("suggestions.copy.send", "Send for review")}
            </span>
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          aria-label={t("suggestions.copy.backToEditing", "Back to editing")}
          tooltip={t("suggestions.copy.backToEditing", "Back to editing")}
          onClick={onClose}
        >
          <X className="tiptap-button-icon" />
        </Button>
      </header>

      {layout === "split" && (
        <div className="copy-compare__heads">
          <div className="copy-compare__head">
            {t("suggestions.copy.original", "The page when you started")}
          </div>
          <div className="copy-compare__head">
            {t("suggestions.copy.yours", "Your copy")}
          </div>
        </div>
      )}

      <div className="copy-compare__body" ref={bodyRef}>
        {!ready ? (
          <p className="copy-compare__note">
            {isLoading || !live
              ? t("suggestions.copy.loading", "Loading…")
              : t(
                  "suggestions.copy.notReady",
                  "Your copy is still being saved. Try again in a moment.",
                )}
          </p>
        ) : layout === "split" ? (
          <div className="copy-compare__split">
            <ComparePane
              pageId={pageId}
              json={tracked.json}
              extensions={extensions}
              side="before"
            />
            <ComparePane
              pageId={pageId}
              json={tracked.json}
              extensions={extensions}
              side="after"
            />
          </div>
        ) : (
          <ComparePane
            pageId={pageId}
            json={tracked.json}
            extensions={extensions}
            side="inline"
          />
        )}
      </div>
    </div>,
    document.body,
  );
}

/** One column: the page's editor, read-only. "before" hides what was
 *  added, "after" what was removed, "inline" shows both. */
function ComparePane({
  pageId,
  json,
  extensions,
  side,
}: {
  pageId: ID;
  json: object;
  extensions: Extensions;
  side: "before" | "after" | "inline";
}) {
  const editor = usePreviewEditor(extensions, json);
  return (
    <div className={`copy-compare__pane copy-compare__pane--${side}`}>
      <PagePreview pageId={pageId} editor={editor} />
    </div>
  );
}
