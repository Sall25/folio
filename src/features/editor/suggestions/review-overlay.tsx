import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import * as Y from "yjs";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { yDocToProsemirrorJSON } from "@tiptap/y-tiptap";
import {
  applySuggestions,
  suggestChangesKey,
  transformToSuggestionTransaction,
} from "@handlewithcare/prosemirror-suggest-changes";
import { GitMerge, X } from "src/components/icons";
import { Avatar } from "src/components/tiptap-ui-primitive/avatar";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { makeSuggestionId } from "src/components/tiptap-extension/suggest-changes/suggest-changes";
import { SuggestionsList } from "src/features/comments/discussion-pane/suggestions-list";
import { useSuggestions } from "src/features/comments/discussion-pane/use-suggestions";
import { useToast } from "src/features/shell/toast";
import { usePageCapabilities } from "src/hooks/use-page-role";
import { usePerson } from "src/hooks/use-people";
import type { ID } from "src/types";
import { useCollabProvider } from "../context/collab-provider-context";
import type { EditorExtensionRefs } from "../context/editor-extension-refs";
import { useEditorExtensions } from "../hooks/use-editor-extensions";
import { diffInto } from "./doc-diff";
import { closeReview, useReview } from "./review-store";
import { SuggestionPopover } from "./suggestion-popover";
import { useCopyDoc } from "./use-copy-doc";
import { useResolveCopy } from "./use-sent-copies";
import "./suggestions.scss";

/**
 * Someone's version of the page, opened for review by a person who can
 * edit it: the page as it is now, with that person's changes shown as
 * suggestions to keep or drop, one by one or all at once. Merge takes the
 * whole copy into the page's shared document, then undoes what was dropped,
 * so none of its changes are offered again.
 */
export function ReviewOverlay({
  editor,
  pageId,
}: {
  editor: Editor | null;
  pageId: ID | null;
}) {
  const review = useReview();
  const { canEditContent } = usePageCapabilities(pageId);
  const provider = useCollabProvider();
  const target =
    review && pageId && review.pageId === pageId && canEditContent
      ? review
      : null;
  const { doc: copyDoc, failed } = useCopyDoc(
    target?.pageId ?? null,
    target?.personId ?? null,
  );
  // Bumped to start the review over (the page changed meanwhile).
  const [round, setRound] = useState(0);

  // Leaving the page ends its review.
  useEffect(() => {
    if (review && pageId && review.pageId !== pageId) closeReview();
  }, [review, pageId]);

  if (!target || !editor || !provider) return null;

  return createPortal(
    <ReviewFrame personId={target.personId}>
      {failed ? (
        <ReviewNote kind="failed" />
      ) : !copyDoc ? (
        <ReviewNote kind="loading" />
      ) : (
        <ReviewBody
          key={round}
          pageId={target.pageId}
          personId={target.personId}
          live={editor}
          liveDoc={provider.document}
          copyDoc={copyDoc}
          onRestart={() => setRound((n) => n + 1)}
        />
      )}
    </ReviewFrame>,
    document.body,
  );
}

function ReviewFrame({
  personId,
  children,
}: {
  personId: ID;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeReview();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="copy-review-title"
      className="copy-review"
      data-person={personId}
    >
      {children}
    </div>
  );
}

function ReviewNote({ kind }: { kind: "loading" | "failed" }) {
  const { t } = useTranslation();
  return (
    <>
      <header className="copy-review__bar">
        <span className="copy-review__spacer" />
        <CloseButton />
      </header>
      <p className="copy-review__note">
        {kind === "loading"
          ? t("suggestions.copy.loading", "Loading…")
          : t(
              "suggestions.review.failed",
              "Couldn't open this version. It may have been merged or withdrawn.",
            )}
      </p>
    </>
  );
}

function CloseButton() {
  const { t } = useTranslation();
  return (
    <Button
      type="button"
      variant="ghost"
      aria-label={t("suggestions.review.close", "Close")}
      tooltip={t("suggestions.review.close", "Close")}
      onClick={closeReview}
    >
      <X className="tiptap-button-icon" />
    </Button>
  );
}

type Json = { attrs?: Record<string, unknown>; content?: Json[] };

/** The JSON with every block's `suggestion` attribute cleared: none may
 *  reach the page. */
function withoutSuggestionAttrs<T>(node: T): T {
  const n = node as Json;
  const out: Json = { ...n };
  if (n.attrs && "suggestion" in n.attrs) {
    out.attrs = { ...n.attrs, suggestion: null };
  }
  if (n.content) out.content = n.content.map(withoutSuggestionAttrs);
  return out as T;
}

interface Setup {
  /** The page when the review opened, as its editor holds it. */
  livePm: Editor["state"]["doc"];
  liveJson: object;
  /** The page with the whole copy merged in (Yjs), as JSON. */
  mergedJson: object;
  /** The copy as reviewed: what Merge takes into the page. */
  copyUpdate: Uint8Array;
}

function ReviewBody({
  pageId,
  personId,
  live,
  liveDoc,
  copyDoc,
  onRestart,
}: {
  pageId: ID;
  personId: ID;
  live: Editor;
  liveDoc: Y.Doc;
  copyDoc: Y.Doc;
  onRestart: () => void;
}) {
  const { t } = useTranslation();
  const { show } = useToast();
  const { data: person } = usePerson(personId);
  const name = person?.name ?? t("suggestions.someone", "Someone");
  const resolve = useResolveCopy(pageId);
  const [busy, setBusy] = useState(false);

  // Read once: the review works on the page and the copy as they are now.
  const [setup] = useState<Setup>(() => {
    const copyUpdate = Y.encodeStateAsUpdate(copyDoc);
    const merged = new Y.Doc();
    Y.applyUpdate(merged, Y.encodeStateAsUpdate(liveDoc));
    Y.applyUpdate(merged, copyUpdate);
    const mergedJson = yDocToProsemirrorJSON(merged, "default") as object;
    merged.destroy();
    return {
      livePm: live.state.doc,
      liveJson: live.getJSON(),
      mergedJson,
      copyUpdate,
    };
  });

  // The page's own blocks, without its live connection: a preview.
  const refsRef = useRef<EditorExtensionRefs>({
    setTocContent: () => {},
    setActivePageId: () => {},
  });
  const { extensions } = useEditorExtensions(refsRef);
  const preview = useEditor({
    extensions,
    editable: false,
    content: setup.liveJson,
    shouldRerenderOnTransaction: false,
    onCreate: ({ editor }) => {
      try {
        const to = editor.schema.nodeFromJSON(setup.mergedJson);
        const tr = editor.state.tr;
        diffInto(tr, editor.state.doc, to);
        if (tr.steps.length === 0) return;
        const tracked = transformToSuggestionTransaction(tr, editor.state, () =>
          makeSuggestionId(personId),
        );
        tracked.setMeta(suggestChangesKey, { skip: true });
        tracked.setMeta("addToHistory", false);
        editor.view.dispatch(tracked);
      } catch (error) {
        console.error("Showing the suggested version failed:", error);
      }
    },
  });
  const left = useSuggestions(preview).length;

  const merge = async () => {
    if (!preview || busy) return;
    // Others edited the page meanwhile: what was shown no longer lines up.
    if (!live.state.doc.eq(setup.livePm)) {
      show(
        t(
          "suggestions.review.refreshed",
          "The page changed while you were reviewing, so the review started over.",
        ),
        "info",
      );
      onRestart();
      return;
    }
    setBusy(true);
    try {
      // The page as decided: every change still shown is kept.
      // (Applied through the preview's plugins, so a kept block loses the
      // copy of its marks too.)
      const state = preview.state;
      let decided = state.doc;
      applySuggestions(state, (tr) => {
        decided = state.apply(tr).doc;
      });
      const decidedJson = withoutSuggestionAttrs(decided.toJSON());
      // The whole copy into the shared document (Yjs merges it with the
      // page), so its changes are never offered again...
      Y.applyUpdate(liveDoc, setup.copyUpdate);
      // ...then what was dropped is undone.
      const target = live.schema.nodeFromJSON(decidedJson);
      const tr = live.state.tr;
      diffInto(tr, live.state.doc, target);
      if (tr.steps.length > 0) live.view.dispatch(tr);
      await resolve.mutateAsync(personId);
      show(
        t("suggestions.review.merged", {
          name,
          defaultValue: "Merged {{name}}'s version",
        }),
        "success",
      );
      closeReview();
    } catch (error) {
      console.error("Merging the suggested version failed:", error);
      show(
        t("suggestions.review.mergeFailed", "Couldn't merge. Try again."),
        "error",
      );
      setBusy(false);
    }
  };

  const dropAll = () => {
    preview?.commands.rejectAllSuggestions();
    void merge();
  };

  const nothing = useMemo(
    () => JSON.stringify(setup.liveJson) === JSON.stringify(setup.mergedJson),
    [setup],
  );

  return (
    <>
      <header className="copy-review__bar">
        <Avatar name={name} src={person?.avatarUrl} size="sm" />
        <h2 id="copy-review-title" className="copy-review__title">
          {t("suggestions.review.title", {
            name,
            defaultValue: "{{name}}'s version",
          })}
        </h2>
        <span className="copy-review__count">
          {t("suggestions.review.left", { count: left })}
        </span>
        <span className="copy-review__spacer" />
        <Button type="button" variant="ghost" disabled={busy} onClick={dropAll}>
          <span className="tiptap-button-text">
            {t("suggestions.review.dropAll", "Drop all")}
          </span>
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={busy}
          onClick={() => void merge()}
        >
          <GitMerge className="tiptap-button-icon" />
          <span className="tiptap-button-text">
            {t("suggestions.review.merge", "Merge into the page")}
          </span>
        </Button>
        <CloseButton />
      </header>
      <div className="copy-review__main">
        <div className="copy-review__page">
          {nothing && (
            <p className="copy-review__note">
              {t(
                "suggestions.review.nothing",
                "Nothing to review: this version matches the page.",
              )}
            </p>
          )}
          <EditorContent editor={preview} className="copy-review__editor" />
          <SuggestionPopover editor={preview} pageId={pageId} />
        </div>
        <aside className="copy-review__side">
          <p className="copy-review__hint">
            {t(
              "suggestions.review.hint",
              "Accept keeps a change, Reject drops it. What's still shown when you merge is kept.",
            )}
          </p>
          <SuggestionsList editor={preview} pageId={pageId} />
        </aside>
      </div>
    </>
  );
}
