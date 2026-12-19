import { useMemo, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/core";
import { useTranslation } from "react-i18next";
import {
  GitBranch,
  MessageSquareText,
  ListFilter,
  X,
} from "src/components/icons";
import type { Thread } from "src/types";
import { useThreadsByPage } from "src/hooks/use-threads";
import { flash, scrollToAnchor } from "../scroll-to-thread";
import { DiscussionThreadItem } from "./discussion-thread-item";
import { SuggestedVersionsList } from "src/features/editor/suggestions/suggested-versions";
import { useSentCopies } from "src/features/editor/suggestions/use-sent-copies";
import { usePageCapabilities } from "src/hooks/use-page-role";
import { TabItem, TabList } from "src/components/tiptap-ui-primitive/tabs";
import "./discussion-pane.scss";

const PANE_WIDTH = 320;

// Fixed, full viewport height, over the toolbar's right side. Portaled to
// <body>: inside the editor layout an ancestor (transform / contain / its own
// stacking context) made "fixed" relative to the area under the toolbar. The
// right gutter in SimpleEditorContent still reserves PANE_WIDTH in the layout,
// so the pane never sits on top of the page text.
const PANE_STYLE: CSSProperties = {
  position: "fixed",
  top: 0,
  right: 0,
  bottom: 0,
  width: `min(${PANE_WIDTH}px, 100vw)`,
  height: "100dvh",
  // Above the toolbar; below the comment popover (1000) and menus (9999).
  zIndex: 900,
  display: "flex",
  flexDirection: "column",
  background: "var(--tt-bg-color)",
  borderLeft: "0.5px solid var(--tt-border-color)",
};

const BODY_STYLE: CSSProperties = {
  flex: 1,
  minHeight: 0,
  overflowY: "auto",
};

// Per-page comments pane. Lists ALL of the current page's threads — inline
// (anchor != null) and page-level (anchor == null). Selecting an inline one
// scrolls the page to its text and flashes the highlight; a page-level one
// scrolls to the page comments.
export function DiscussionPane({
  editor,
  pageId,
  onClose,
}: {
  editor: Editor | null;
  pageId: string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { data: threads = [] } = useThreadsByPage(pageId);
  // One thread open at a time (like the popover). Keyed by page so switching
  // pages starts collapsed without an effect.
  const [expanded, setExpanded] = useState<{
    pageId: string | null;
    id: string;
  } | null>(null);
  const expandedId = expanded?.pageId === pageId ? expanded.id : null;
  // Comments, or the versions people sent of the page (for the people who
  // can edit it). Comments first: suggestions wait until they're asked for.
  const { canEditContent } = usePageCapabilities(pageId);
  const { data: copies = [] } = useSentCopies(pageId, canEditContent);
  const suggestionCount = copies.length;
  const [picked, setPicked] = useState<"comments" | "suggestions" | null>(null);
  const tab = picked ?? "comments";

  // Stable order: inline threads by document position, then page-level.
  const ordered = useMemo(() => {
    const live = threads.filter(
      (th) => th.status !== "drafted" && th.status !== "deleted",
    );
    const inline = live
      .filter((th) => th.anchor != null)
      .sort((a, b) => (a.anchor!.from ?? 0) - (b.anchor!.from ?? 0));
    const pageLevel = live.filter((th) => th.anchor == null);
    return [...inline, ...pageLevel];
  }, [threads]);

  const handleSelect = (thread: Thread) => {
    setExpanded({ pageId, id: thread.id });
    if (thread.anchor == null) {
      // Page-level threads live in the page-comment node — scroll to it.
      const node = document.querySelector<HTMLElement>(
        '[data-type="page-comment"]',
      );
      if (node) {
        node.scrollIntoView({ behavior: "smooth", block: "center" });
        flash([node]);
      }
      return;
    }
    if (editor) scrollToAnchor(editor, thread);
  };

  return createPortal(
    <div className="discussion-pane" style={PANE_STYLE}>
      <div className="discussion-pane__header">
        <TabList
          className="discussion-pane__tabs"
          aria-label={t("comments.title", "Comments")}
        >
          <TabItem
            label={t("comments.title", "Comments")}
            active={tab === "comments"}
            onSelect={() => setPicked("comments")}
          />
          <TabItem
            label={
              suggestionCount > 0
                ? `${t("suggestions.title", "Suggestions")} ${suggestionCount}`
                : t("suggestions.title", "Suggestions")
            }
            active={tab === "suggestions"}
            onSelect={() => setPicked("suggestions")}
          />
        </TabList>
        <div className="discussion-pane__header-actions">
          <button
            type="button"
            className="discussion-pane__icon-btn"
            title={t("comments.filter", "Filter")}
            disabled
          >
            <ListFilter size={16} />
          </button>
          <button
            type="button"
            className="discussion-pane__icon-btn"
            onClick={onClose}
            title={t("actions.close", "Close")}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="discussion-pane__body" style={BODY_STYLE}>
        {tab === "suggestions" ? (
          pageId && copies.length > 0 ? (
            <SuggestedVersionsList pageId={pageId} copies={copies} />
          ) : (
            <div className="discussion-pane__empty">
              <GitBranch size={28} strokeWidth={1.5} />
              <p>{t("suggestions.versions.empty", "No suggested versions")}</p>
            </div>
          )
        ) : ordered.length === 0 ? (
          <div className="discussion-pane__empty">
            <MessageSquareText size={28} strokeWidth={1.5} />
            <p>{t("comments.empty", "No comments yet")}</p>
          </div>
        ) : (
          ordered.map((thread) => (
            <DiscussionThreadItem
              key={thread.id}
              thread={thread}
              editor={editor}
              expanded={thread.id === expandedId}
              onSelect={() => handleSelect(thread)}
              onCollapse={() => setExpanded(null)}
            />
          ))
        )}
      </div>
    </div>,
    document.body,
  );
}
