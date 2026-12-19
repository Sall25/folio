import { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import * as Y from "yjs";
import type { Editor } from "@tiptap/react";
import { EditorState, type Transaction } from "@tiptap/pm/state";
import { Transform } from "@tiptap/pm/transform";
import { yDocToProsemirrorJSON } from "@tiptap/y-tiptap";
import {
  revertSuggestions,
  suggestChangesKey,
} from "@handlewithcare/prosemirror-suggest-changes";
import { Check, X } from "src/components/icons";
import { Avatar } from "src/components/tiptap-ui-primitive/avatar";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { listSuggestions } from "src/components/tiptap-extension/suggest-changes/suggest-changes";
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
import { buildChanges, decidedBase, type Built } from "./review-changes";
import { closeReview, useReview } from "./review-store";
import { SuggestionPopover } from "./suggestion-popover";
import { useCopyDoc } from "./use-copy-doc";
import { PagePreview } from "./page-preview";
import { usePreviewEditor } from "./use-preview-editor";
import { useSaveCopyReview, useSentCopies } from "./use-sent-copies";
import "./suggestions.scss";

/** The first change of the review, setting the suggestions up: not a
 *  decision. */
const SETUP_META = "copyReviewSetup";

/**
 * Someone's version of the page, opened for review by a person who can
 * edit it: the page as it is now, with that person's changes (their copy
 * against its base) shown as suggestions. Accepting one adds it to the page
 * right away; rejecting one sets it aside. Closing saves what was decided
 * into the copy's base, so it isn't offered again; what wasn't decided
 * stays in the version for later.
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
  // The copy's base: the page when it was made, plus what earlier reviews
  // decided. The changes are the copy against it.
  const { data: copies } = useSentCopies(target?.pageId ?? null, !!target);
  const sent = copies?.find((c) => c.personId === target?.personId);
  const gone = !!copies && !sent;

  // Leaving the page ends its review.
  useEffect(() => {
    if (review && pageId && review.pageId !== pageId) closeReview();
  }, [review, pageId]);

  if (!target || !editor || !provider) return null;

  return createPortal(
    <ReviewFrame personId={target.personId}>
      {failed || gone ? (
        <ReviewNote kind="failed" />
      ) : !copyDoc || !sent ? (
        <ReviewNote kind="loading" />
      ) : (
        <ReviewBody
          pageId={target.pageId}
          personId={target.personId}
          live={editor}
          copyDoc={copyDoc}
          baseContent={sent.baseContent}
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
  copyDoc,
  baseContent,
}: {
  pageId: ID;
  personId: ID;
  live: Editor;
  copyDoc: Y.Doc;
  baseContent: unknown;
}) {
  const { t } = useTranslation();
  const { show } = useToast();
  const { data: person } = usePerson(personId);
  const name = person?.name ?? t("suggestions.someone", "Someone");
  const save = useSaveCopyReview(pageId);

  // Read once: the review works on the page, the copy and its base as they
  // are now.
  const setup = useMemo(
    () => ({
      liveJson: live.getJSON() as object,
      copyJson: yDocToProsemirrorJSON(copyDoc, "default") as object,
      baseContent,
    }),
    // Once per review.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Whether the copy differs from its base at all.
  const hasChanges = useMemo(() => {
    try {
      const from = live.schema.nodeFromJSON(setup.baseContent);
      const tr = new Transform(from);
      diffInto(tr, from, live.schema.nodeFromJSON(setup.copyJson));
      return tr.steps.length > 0;
    } catch {
      return true;
    }
  }, [live, setup]);

  // The review's progress, outside React: what the page holds of it (the
  // page as it was, plus what's been accepted), the changes still shown,
  // whether anything was decided, and whether it was saved.
  const progress = useRef<{
    applied: object;
    built: Built;
    left: Set<string | number>;
    decided: boolean;
    finished: boolean;
  }>({
    applied: setup.liveJson,
    built: { baseTracked: null, ids: [] },
    left: new Set(),
    decided: false,
    finished: false,
  });

  // The page's own blocks, without its live connection: a preview.
  const refsRef = useRef<EditorExtensionRefs>({
    setTocContent: () => {},
    setActivePageId: () => {},
  });
  const { extensions } = useEditorExtensions(refsRef);
  const preview = usePreviewEditor(extensions, setup.liveJson, (editor) => {
    try {
      const { pageTracked, built } = buildChanges(
        editor.schema,
        setup.baseContent,
        setup.copyJson,
        editor.state.doc,
        personId,
      );
      const p = progress.current;
      p.built = built;
      if (pageTracked.eq(editor.state.doc)) return;
      const tr = editor.state.tr.replaceWith(
        0,
        editor.state.doc.content.size,
        pageTracked.content,
      );
      tr.setMeta(suggestChangesKey, { skip: true });
      tr.setMeta("addToHistory", false);
      tr.setMeta(SETUP_META, true);
      editor.view.dispatch(tr);
      p.left = new Set(
        listSuggestions(editor.state.doc, editor.schema).map((s) => s.id),
      );
    } catch (error) {
      console.error("Showing the suggested version failed:", error);
    }
  });
  const left = useSuggestions(preview).length;

  // Saves the review: the decided changes move into the copy's base, so
  // they aren't offered again; the others stay for next time.
  const finishRef = useRef<() => void>(() => {});
  useEffect(() => {
    finishRef.current = () => {
      const p = progress.current;
      if (p.finished || !p.built.baseTracked) return;
      p.finished = true;
      try {
        const done = p.left.size === 0;
        void save
          .mutateAsync({
            personId,
            baseContent: withoutSuggestionAttrs(
              decidedBase(p.built, p.left).toJSON(),
            ),
            done,
          })
          .catch((error: unknown) => {
            console.error("Saving the review failed:", error);
          });
        show(
          done
            ? t("suggestions.review.done", {
                name,
                defaultValue: "{{name}}'s version reviewed",
              })
            : t("suggestions.review.kept", {
                name,
                count: p.left.size,
              }),
          "success",
        );
      } catch (error) {
        console.error("Saving the review failed:", error);
        show(
          t("suggestions.review.mergeFailed", "Couldn't save the review."),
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
      p.left = new Set(
        listSuggestions(preview.state.doc, preview.schema).map((s) => s.id),
      );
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
        // Every change decided: done.
        if (p.left.size === 0) queueMicrotask(closeReview);
      } catch (error) {
        console.error("Bringing the page in line failed:", error);
      }
    };
    preview.on("transaction", onTransaction);
    return () => {
      preview.off("transaction", onTransaction);
    };
  }, [preview, live]);

  // Closing (the button, Escape, leaving the page): what was decided is
  // saved; what wasn't stays in the version, offered next time.
  useEffect(() => {
    const p = progress.current;
    const finish = finishRef;
    return () => {
      if (p.decided) finish.current();
    };
  }, []);

  const nothing = !hasChanges;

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
          <PagePreview
            pageId={pageId}
            editor={preview}
            className="copy-review__editor"
          />
          <SuggestionPopover editor={preview} pageId={pageId} />
        </div>
        <aside className="copy-review__side">
          <p className="copy-review__hint">
            {t(
              "suggestions.review.hint",
              "Accept adds a change to the page, Reject sets it aside. Changes you haven't decided on stay in the version for later.",
            )}
          </p>
          <SuggestionsList editor={preview} pageId={pageId} />
        </aside>
      </div>
    </>
  );
}
