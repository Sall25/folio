import { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import * as Y from "yjs";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { Transform } from "@tiptap/pm/transform";
import { yDocToProsemirrorJSON } from "@tiptap/y-tiptap";
import {
  revertSuggestions,
  suggestChangesKey,
  transformToSuggestionTransaction,
} from "@handlewithcare/prosemirror-suggest-changes";
import { Check, X } from "src/components/icons";
import { Avatar } from "src/components/tiptap-ui-primitive/avatar";
import { Button } from "src/components/tiptap-ui-primitive/button";
import {
  listSuggestions,
  makeSuggestionId,
} from "src/components/tiptap-extension/suggest-changes/suggest-changes";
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

/** The first change of the review, setting the suggestions up: not a
 *  decision. */
const SETUP_META = "copyReviewSetup";

/**
 * Someone's version of the page, opened for review by a person who can
 * edit it: the page as it is now, with that person's changes shown as
 * suggestions. Accepting one adds it to the page right away; rejecting one
 * sets it aside. Once something was decided, closing the review (or
 * deciding the last change) takes the copy into the page's shared document
 * for good, so none of its changes are offered again: what wasn't accepted
 * is set aside.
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
          pageId={target.pageId}
          personId={target.personId}
          live={editor}
          liveDoc={provider.document}
          copyDoc={copyDoc}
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

/** The preview as the page should now be: what was accepted is in, what
 *  wasn't decided yet is not (run through the preview's plugins, so a block
 *  loses the copy of its marks too). */
function decidedJson(state: EditorState): object {
  let doc = state.doc;
  revertSuggestions(state, (tr: Transaction) => {
    doc = state.apply(tr).doc;
  });
  return withoutSuggestionAttrs(doc.toJSON());
}

function ReviewBody({
  pageId,
  personId,
  live,
  liveDoc,
  copyDoc,
}: {
  pageId: ID;
  personId: ID;
  live: Editor;
  liveDoc: Y.Doc;
  copyDoc: Y.Doc;
}) {
  const { t } = useTranslation();
  const { show } = useToast();
  const { data: person } = usePerson(personId);
  const name = person?.name ?? t("suggestions.someone", "Someone");
  const resolve = useResolveCopy(pageId);

  // Read once: the review works on the page and the copy as they are now.
  const setup = useMemo(() => {
    const copyUpdate = Y.encodeStateAsUpdate(copyDoc);
    const merged = new Y.Doc();
    Y.applyUpdate(merged, Y.encodeStateAsUpdate(liveDoc));
    Y.applyUpdate(merged, copyUpdate);
    const mergedJson = yDocToProsemirrorJSON(merged, "default") as object;
    merged.destroy();
    return { liveJson: live.getJSON() as object, mergedJson, copyUpdate };
    // Once per review.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
        tracked.setMeta(SETUP_META, true);
        editor.view.dispatch(tracked);
      } catch (error) {
        console.error("Showing the suggested version failed:", error);
      }
    },
  });
  const left = useSuggestions(preview).length;

  // The review's progress, outside React: what the page holds of it (the
  // page as it was, plus what's been accepted), whether anything was
  // decided, and whether the copy was taken in.
  const progress = useRef({
    applied: setup.liveJson,
    decided: false,
    finished: false,
  });

  // Takes the copy into the page's shared document for good, keeping the
  // page as it is (the copy's changes that weren't accepted come back
  // out), and marks it merged.
  const finishRef = useRef<() => void>(() => {});
  useEffect(() => {
    finishRef.current = () => {
      const p = progress.current;
      if (p.finished) return;
      p.finished = true;
      try {
        const before = live.state.doc;
        Y.applyUpdate(liveDoc, setup.copyUpdate);
        const tr = live.state.tr;
        diffInto(tr, live.state.doc, before);
        if (tr.steps.length > 0) live.view.dispatch(tr);
        void resolve.mutateAsync(personId).catch((error: unknown) => {
          console.error("Marking the version merged failed:", error);
        });
        show(
          t("suggestions.review.done", {
            name,
            defaultValue: "{{name}}'s version reviewed",
          }),
          "success",
        );
      } catch (error) {
        console.error("Finishing the review failed:", error);
        show(
          t("suggestions.review.mergeFailed", "Couldn't merge. Try again."),
          "error",
        );
      }
    };
  });

  // Each decision in the preview (Accept or Reject, one or all) brings the
  // page in line: only the change between what it held and what it should
  // hold now, moved past any edits others made meanwhile.
  useEffect(() => {
    if (!preview) return;
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      const p = progress.current;
      if (!transaction.docChanged || transaction.getMeta(SETUP_META)) return;
      if (p.finished) return;
      p.decided = true;
      try {
        const schema = live.schema;
        const nextJson = decidedJson(preview.state);
        const prev = schema.nodeFromJSON(p.applied);
        const next = schema.nodeFromJSON(nextJson);
        if (!prev.eq(next)) {
          // The change, step by step, last first: each step's positions
          // are those of `prev`...
          const change = new Transform(prev);
          diffInto(change, prev, next);
          // ...and `prev` to the page as it is now, to move each step.
          const drift = new Transform(prev);
          diffInto(drift, prev, live.state.doc);
          const tr = live.state.tr;
          for (const step of change.steps) {
            const moved = step.map(drift.mapping);
            if (moved) tr.maybeStep(moved);
          }
          if (tr.steps.length > 0) live.view.dispatch(tr);
          p.applied = nextJson;
        }
        if (listSuggestions(preview.state.doc, preview.schema).length === 0) {
          // Every change decided: done.
          queueMicrotask(closeReview);
        }
      } catch (error) {
        console.error("Bringing the page in line failed:", error);
      }
    };
    preview.on("transaction", onTransaction);
    return () => {
      preview.off("transaction", onTransaction);
    };
  }, [preview, live]);

  // Closing (the button, Escape, leaving the page): once anything was
  // decided, the review is over for good.
  useEffect(() => {
    const p = progress.current;
    const finish = finishRef;
    return () => {
      if (p.decided) finish.current();
    };
  }, []);

  const nothing =
    JSON.stringify(setup.liveJson) === JSON.stringify(setup.mergedJson);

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
        <Button
          type="button"
          variant="ghost"
          disabled={left === 0}
          onClick={() => preview?.commands.rejectAllSuggestions()}
        >
          <X className="tiptap-button-icon" />
          <span className="tiptap-button-text">
            {t("suggestions.rejectAll", "Reject all")}
          </span>
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={left === 0}
          onClick={() => preview?.commands.acceptAllSuggestions()}
        >
          <Check className="tiptap-button-icon" />
          <span className="tiptap-button-text">
            {t("suggestions.acceptAll", "Accept all")}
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
              "Accept adds a change to the page, Reject sets it aside. Once you've decided on one, closing sets aside the changes you haven't accepted.",
            )}
          </p>
          <SuggestionsList editor={preview} pageId={pageId} />
        </aside>
      </div>
    </>
  );
}
