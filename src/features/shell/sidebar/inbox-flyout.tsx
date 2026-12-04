import { memo, useEffect } from "react";
import { createPortal } from "react-dom";
import { Card } from "src/components/tiptap-ui-primitive/card";
import { InboxPanel } from "src/features/inbox/inbox-panel";
import { calculateSidebarWidth } from "src/lib/utils";
import {
  useEditorLayout,
  useEditorLayoutActions,
  useEditorLayoutState,
} from "../context/editor-layout-context";
import { useLayoutMode } from "../hooks/use-layout-mode";
import "./inbox-flyout.scss";

// The inbox opens as a second panel beside the sidebar, over the page. The
// sidebar keeps its own tab; this only adds the panel on its right.
export const InboxFlyout = memo(() => {
  const { inboxOpen } = useEditorLayoutState();
  const { setInboxOpen, onCollapsedChange } = useEditorLayoutActions();
  const { collapsed, expandedWidth } = useEditorLayout();
  const { mode, isMobile } = useLayoutMode();
  const left = isMobile
    ? 0
    : collapsed
      ? 0
      : calculateSidebarWidth(mode, collapsed, expandedWidth);

  useEffect(() => {
    if (!inboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setInboxOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      const el = e.target as Element | null;
      // The panel, its toggle, and the notification card it opens (a popover
      // rendered outside the panel) are all "inside".
      if (
        el?.closest(
          ".inbox-flyout, [data-inbox-toggle], [data-radix-popper-content-wrapper]",
        )
      )
        return;
      setInboxOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [inboxOpen, setInboxOpen]);

  if (!inboxOpen) return null;

  return createPortal(
    <Card
      className={`inbox-flyout${isMobile ? " inbox-flyout--mobile" : ""}`}
      style={{ left }}
    >
      <InboxPanel
        onClose={() => setInboxOpen(false)}
        onOpened={() => {
          if (isMobile) {
            setInboxOpen(false);
            onCollapsedChange(true);
          }
        }}
      />
    </Card>,
    document.body,
  );
});
