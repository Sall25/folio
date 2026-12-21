import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/react";
import { EditorState } from "@tiptap/pm/state";
import {
  suggestChangesKey,
  transformToSuggestionTransaction,
} from "@handlewithcare/prosemirror-suggest-changes";
import { Eye, RotateCcw } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import type { PageVersion } from "src/api/page-versions";
import type { ID } from "src/types";
import type { EditorExtensionRefs } from "src/features/editor/context/editor-extension-refs";
import { useEditorExtensions } from "src/features/editor/hooks/use-editor-extensions";
import { diffInto } from "src/features/editor/suggestions/doc-diff";
import { PagePreview } from "src/features/editor/suggestions/page-preview";
import { usePreviewEditor } from "src/features/editor/suggestions/use-preview-editor";
import { useVersionContent } from "./use-page-versions";
import { versionTime } from "./version-format";

/** The page now, with what differs from the version as suggestions: what
 *  the version has that the page lost as added (green), what the page
 *  gained since as removed (red). */
function trackDifferences(editor: Editor, versionContent: unknown) {
  const schema = editor.schema;
  const now = editor.state.doc;
  const then = schema.nodeFromJSON(versionContent);
  const state = EditorState.create({ schema, doc: now });
  const tr = state.tr;
  diffInto(tr, now, then);
  if (tr.steps.length === 0) return;
  let n = 0;
  const tracked = state.apply(
    transformToSuggestionTransaction(tr, state, () => `version-${++n}`),
  ).doc;
  const out = editor.state.tr.replaceWith(
    0,
    editor.state.doc.content.size,
    tracked.content,
  );
  out.setMeta(suggestChangesKey, { skip: true });
  out.setMeta("addToHistory", false);
  editor.view.dispatch(out);
}

/**
 * A version of the page, read-only, beside the history panel: the page's
 * own editor drawing it, with what differs from the page now highlighted.
 * Nothing here touches the page.
 */
export function VersionPreview({
  pageId,
  live,
  version,
  onBack,
  onRestore,
}: {
  pageId: ID;
  live: Editor;
  version: PageVersion;
  onBack: () => void;
  onRestore: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { data: content, isError } = useVersionContent(version.id);

  return createPortal(
    <div
      className="vh-preview"
      role="region"
      aria-label={t("history.preview", "Version preview")}
    >
      <div className="vh-preview__bar">
        <Eye size={15} aria-hidden="true" />
        <span className="vh-preview__when">
          {version.name ?? versionTime(version.createdAt, i18n.language)}
        </span>
        <span className="vh-preview__note">
          {t("history.readOnly", "Read-only")}
        </span>
        <span className="vh-preview__legend">
          <span className="vh-preview__key vh-preview__key--then" />
          {t("history.inVersion", "In this version")}
          <span className="vh-preview__key vh-preview__key--now" />
          {t("history.addedSince", "Added since")}
        </span>
        <span className="vh-preview__spacer" />
        <Button type="button" variant="ghost" onClick={onBack}>
          <span className="tiptap-button-text">
            {t("history.back", "Back to the page")}
          </span>
        </Button>
        <Button type="button" variant="primary" onClick={onRestore}>
          <RotateCcw className="tiptap-button-icon" />
          <span className="tiptap-button-text">
            {t("history.restore", "Restore this version")}
          </span>
        </Button>
      </div>
      <div className="vh-preview__page">
        {isError ? (
          <p className="vh-preview__message">
            {t("history.loadFailed", "Couldn't open this version.")}
          </p>
        ) : content === undefined ? (
          <p className="vh-preview__message">
            {t("history.loading", "Loading…")}
          </p>
        ) : (
          <VersionBody
            key={version.id}
            pageId={pageId}
            live={live}
            content={content}
          />
        )}
      </div>
    </div>,
    document.body,
  );
}

function VersionBody({
  pageId,
  live,
  content,
}: {
  pageId: ID;
  live: Editor;
  content: unknown;
}) {
  const refsRef = useRef<EditorExtensionRefs>({
    setTocContent: () => {},
    setActivePageId: () => {},
  });
  const { extensions } = useEditorExtensions(refsRef);
  // Starts as the page now (read once), then shows the differences.
  const [start] = useState(() => live.getJSON());
  const editor = usePreviewEditor(extensions, start, (preview) => {
    try {
      trackDifferences(preview, content);
    } catch (error) {
      console.error("Showing the version failed:", error);
    }
  });
  return <PagePreview pageId={pageId} editor={editor} />;
}
