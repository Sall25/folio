import { Button } from "src/components/tiptap-ui-primitive/button";
import { Spacer } from "src/components/tiptap-ui-primitive/spacer";
import {
  Toolbar,
  ToolbarGroup,
  ToolbarSeparator,
} from "src/components/tiptap-ui-primitive/toolbar";
import { Separator } from "src/components/tiptap-ui-primitive/separator";
import { UndoRedoButton } from "src/components/tiptap-ui/undo-redo-button";
import { ArrowLeftIcon } from "src/components/tiptap-icons/arrow-left-icon";
import { HighlighterIcon } from "src/components/tiptap-icons/highlighter-icon";
import { LinkIcon } from "src/components/tiptap-icons/link-icon";
import { MorePopover } from "./more-popover";
import { useActivePageState } from "../pages/context/active-page-context";
import type { ID, PageCategory, View } from "src/types";
import { LibraryBig, Menu, Pin } from "src/components/icons";
import { MessageSquareText } from "lucide-react";
import { PageCategorySelect } from "../pages/page-category-select";
import { Breadcrumbs } from "./breadcrumbs";
import { PinTopSlot, usePinCounts } from "../editor/pins";
import { usePatchPage } from "src/hooks/use-patch-page";
import { patchPage } from "src/api/pages";
import EditedTimeButton from "../pages/edited-time-button/edited-time-button";
import { useTranslation } from "react-i18next";
import {
  useEditorLayoutActions,
  useEditorLayoutState,
  useEditorLayoutTransient,
} from "./context/editor-layout-context";
import { useIsMobile, useIsTablet } from "src/hooks/use-breakpoint";
import { ShareButton } from "../pages/share/share-button";
import { CopyControls } from "../editor/suggestions/copy-controls";
import { SuggestedVersionsBadge } from "../editor/suggestions/suggested-versions";
import { useEffect, useRef, useState } from "react";
import { usePageCapabilities } from "src/hooks/use-page-role";
import { SyncStatus } from "./offline/sync-status";
import { ToolbarPresence } from "../editor/presence/toolbar-presence";
import { useLayoutMode } from "./hooks/use-layout-mode";
import { calculateSidebarWidth } from "src/lib/utils";
import { StarIcon } from "src/components/tiptap-icons";
import { useSearch } from "./search/search-context";
import { HomeToolbar } from "../home/home-toolbar";
import { InvitationPill } from "../inbox/invitation-pill/invitation-pill";
import { requestTeamspaceMove } from "../pages/teamspace-move";
import { isPageWindow } from "../desktop/page-window/page-window";

function Expand() {
  const { collapsed } = useEditorLayoutState();
  const { openPeek, closePeek, onCollapsedChange } = useEditorLayoutActions();

  // A page window (desktop app) has no sidebar to open.
  if (isPageWindow) return null;

  return (
    <Button
      onClick={() => onCollapsedChange(!collapsed)}
      onMouseEnter={() => collapsed && openPeek()}
      onMouseLeave={closePeek}
      variant="ghost"
      size="large"
      style={{ background: "transparent", padding: 0, cursor: "pointer" }}
    >
      <Menu className="tiptap-button-icon" />
    </Button>
  );
}

function FavoriteToggle() {
  const { t } = useTranslation();
  const { activePage, activePageId } = useActivePageState();
  const { mutateAsync } = usePatchPage(({ id, patch }) => patchPage(id, patch));

  const { canEditContent } = usePageCapabilities(activePageId);

  if (!activePage || !canEditContent) return null;

  const canFavorite =
    activePage.category === "Private" || activePage.category === "Favorites";
  if (!canFavorite) return null;

  const isFavorite = activePage.category === "Favorites";

  const toggle = () => {
    if (!activePageId) return;
    mutateAsync({
      id: activePageId,
      patch: {
        category: isFavorite ? "Private" : "Favorites",
        generalAccess: "private",
        generalAccessRole: "view",
      },
    });
  };

  return (
    <Button
      variant="ghost"
      tooltip={t(isFavorite ? "page.unfavorite" : "page.favorite")}
      onClick={toggle}
      className="toolbar-icon-btn"
    >
      <StarIcon
        className="tiptap-button-icon"
        fill={isFavorite ? "currentColor" : "none"}
        style={{ color: isFavorite ? "var(--tt-brand-color-500)" : undefined }}
      />
    </Button>
  );
}

function DiscussionTrigger() {
  const { discussionOpen } = useEditorLayoutState();
  const { onDiscussionOpenChanged } = useEditorLayoutActions();
  return (
    <Button
      variant="ghost"
      data-active={discussionOpen}
      onClick={() => onDiscussionOpenChanged(!discussionOpen)}
      tooltip="Comments"
      className="toolbar-icon-btn"
    >
      <MessageSquareText
        style={{ color: "var(--tt-text-primary)" }}
        className="tiptap-button-icon"
      />
    </Button>
  );
}

const PinsIcon = Pin;

/** Opens the pins pane; the badge counts this page's pins, yours and the
 *  teamspace's. */
function PinsTrigger() {
  const { t } = useTranslation();
  const { pinsOpen } = useEditorLayoutState();
  const { onPinsOpenChanged } = useEditorLayoutActions();
  const { total } = usePinCounts();
  return (
    <Button
      variant="ghost"
      data-active={pinsOpen}
      aria-pressed={pinsOpen}
      onClick={() => onPinsOpenChanged(!pinsOpen)}
      tooltip={t("pins.panel")}
      className="pins-trigger"
      style={{
        height: "1.25rem",
        minWidth: "1.25rem",
        minHeight: "1.25rem",
        padding: total > 0 ? "0 2px" : 0,
      }}
    >
      <PinsIcon
        className="tiptap-button-icon"
        fill={pinsOpen ? "currentColor" : "none"}
        style={{ color: "var(--tt-text-primary)" }}
      />
      {total > 0 && <span className="pins-trigger__badge">{total}</span>}
    </Button>
  );
}

// ============================================================
// Types
// ============================================================

export type MobileView = "main" | "highlighter" | "link";

type ContentProps = {
  view: View;
};

type MobileSubToolbarProps = {
  type: "highlighter" | "link";
  onBack: () => void;
};

type SimpleEditorToolbarProps = {
  rectY: number;
  view: View;
};

// ============================================================
// Where the open page lives — the category dropdown's props, shared by the
// desktop bar and the mobile ••• menu.
//   • Favorites / Shared / Private: a page inside a teamspace moves out of it
//     to the top of that section; otherwise only the category changes.
//   • A teamspace: the page moves into it (top level of the teamspace).
//   • A teamspace's own page can't be moved from here.
// ============================================================
function usePageLocation() {
  const { activePage, activePageId } = useActivePageState();
  const { mutateAsync } = usePatchPage(({ id, patch }) => patchPage(id, patch));
  if (!activePage || !activePageId) return null;

  const isTeamspaceRoot =
    activePage.parentId == null && activePage.category === "Teamspaces";

  return {
    value: activePage.category,
    teamspaceId: activePage.teamspaceId ?? null,
    locked: isTeamspaceRoot,
    onChange: (category: PageCategory) =>
      mutateAsync({
        id: activePageId,
        patch: activePage.teamspaceId
          ? { category, parentId: null }
          : { category },
      }),
    // Into a teamspace: first ask who can open it (teamspace-move).
    onMoveToTeamspace: (teamspaceId: ID) =>
      requestTeamspaceMove({
        pageId: activePageId,
        teamspaceId,
        move: () =>
          mutateAsync({
            id: activePageId,
            patch: { parentId: teamspaceId, category: "Teamspaces" },
          }),
      }),
  };
}

// ============================================================
// Shared left group — title / category / breadcrumbs
// ============================================================
function TitleGroup({ view }: { view: View }) {
  const { activePage, activePageId } = useActivePageState();
  const pageLocation = usePageLocation();
  const { t } = useTranslation();
  const { collapsed } = useEditorLayoutState();

  const { canEditContent, isLoading } = usePageCapabilities(activePageId);

  return (
    // Shrinks before anything on the right does: the breadcrumbs give way
    // (titles cut with "…") instead of pushing Share and the rest off screen.
    <ToolbarGroup className="toolbar-title-group">
      {collapsed && <Expand />}

      {view === "library" && (
        <Button variant="ghost">
          <LibraryBig className="tiptap-button-icon" strokeWidth={2} />
          <span className="tiptap-button-text" style={{ fontWeight: "bold" }}>
            {t("sidebar.library")}
          </span>
        </Button>
      )}
      <Breadcrumbs pageId={activePageId} />

      {view !== "home" &&
        activePage &&
        pageLocation &&
        canEditContent &&
        !isLoading && <PageCategorySelect {...pageLocation} />}
      <SyncStatus />
    </ToolbarGroup>
  );
}

// ============================================================
// Desktop
// ============================================================
export const DesktopToolbarContent = ({ view }: ContentProps) => {
  const { activePage } = useActivePageState();

  return (
    <>
      <TitleGroup view={view} />
      <Spacer />

      <ToolbarGroup>
        <InvitationPill />
        {view === "page" && <PinTopSlot />}
        {/* A room's header already shows who is there. */}
        {view !== "chat" && <ToolbarPresence />}

        {view === "page" && activePage && (
          <>
            <EditedTimeButton page={activePage} />
          </>
        )}

        {view === "page" && activePage && (
          <>
            <CopyControls pageId={activePage.id} />
            <SuggestedVersionsBadge pageId={activePage.id} />
            <Spacer orientation="horizontal" size={2} />
          </>
        )}

        {view !== "home" && view !== "chat" && (
          <>
            <ShareButton />
            <Spacer orientation="horizontal" size={2} />
            <FavoriteToggle />
            <Spacer orientation="horizontal" size={2} />
            <DiscussionTrigger />
            <Spacer orientation="horizontal" size={2} />
          </>
        )}

        {view === "page" && (
          <>
            <PinsTrigger />
            <Spacer orientation="horizontal" size={8} />
          </>
        )}

        {view === "page" && <MorePopover />}
      </ToolbarGroup>
    </>
  );
};

// ============================================================
// Tablet
// ============================================================
export const TabletToolbarContent = ({ view }: ContentProps) => {
  const { activePage } = useActivePageState();

  return (
    <>
      <TitleGroup view={view} />
      <Spacer />

      <ToolbarGroup>
        <InvitationPill compact />
        <ToolbarPresence max={2} />
        {view !== "home" && activePage && (
          <>
            <UndoRedoButton action="undo" />
            <UndoRedoButton action="redo" />
            <Separator orientation="vertical" />
            <Spacer orientation="horizontal" size={5} />
          </>
        )}

        {view === "page" && (
          <MorePopover includeTheme={true} editedPage={activePage} />
        )}
      </ToolbarGroup>
    </>
  );
};

// ============================================================
// Mobile
// ============================================================
export const MobileToolbarContent = ({ view }: ContentProps) => {
  const { activePage, activePageId } = useActivePageState();
  const pageLocation = usePageLocation();
  const { collapsed } = useEditorLayoutState();

  return (
    <>
      <ToolbarGroup>
        {collapsed && <Expand />}
        <Breadcrumbs pageId={activePageId} />
      </ToolbarGroup>
      <Spacer />

      <ToolbarGroup>
        <InvitationPill compact />
        <ToolbarPresence max={1} />
        <SyncStatus compact />
        {view === "page" && (
          <>
            <MorePopover
              includeTheme
              includeUndoRedo
              includeNotifications
              editedPage={activePage}
              category={pageLocation ?? undefined}
            />
          </>
        )}
      </ToolbarGroup>
    </>
  );
};

// ============================================================
// Highlighter / link sub-view
// ============================================================
export const MobileSubToolbarContent = ({
  type,
  onBack,
}: MobileSubToolbarProps) => (
  <>
    <ToolbarGroup>
      <Button variant="ghost" onClick={onBack}>
        <ArrowLeftIcon className="tiptap-button-icon" />
        {type === "highlighter" ? (
          <HighlighterIcon className="tiptap-button-icon" />
        ) : (
          <LinkIcon className="tiptap-button-icon" />
        )}
      </Button>
    </ToolbarGroup>
    <ToolbarSeparator />
  </>
);

// ============================================================
// Composed toolbar
// ============================================================
export const SimpleEditorToolbar = ({ view }: SimpleEditorToolbarProps) => {
  const [mobileView, setMobileView] = useState<MobileView>("main");
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const { collapsed, discussionOpen, pinsOpen } = useEditorLayoutState();
  const { isMobile } = useLayoutMode();
  const { expandedWidth } = useEditorLayoutTransient();
  const { mode } = useLayoutMode();
  const sidebarWidth = calculateSidebarWidth(mode, collapsed, expandedWidth);
  const { onOpenChange: openQuickOpen } = useSearch();

  useEffect(() => {
    if (!isMobile && mobileView !== "main")
      requestAnimationFrame(() => setMobileView("main"));
  }, [isMobile, mobileView]);

  // Global shortcuts (the toolbar is always mounted):
  //   Ctrl/⌘+P        → quick open (shortcut only; no toolbar button)
  //   Ctrl/⌘+Shift+F  → quick open too (it finds page text as well)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (!e.shiftKey && key === "p") {
        e.preventDefault();
        openQuickOpen?.(true);
      } else if (e.shiftKey && key === "f") {
        // Find in pages is in the palette now (it searches page text too).
        e.preventDefault();
        openQuickOpen?.(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openQuickOpen]);

  const isMobileBp = useIsMobile();
  const isTabletBp = useIsTablet();

  const renderMain = () => {
    // Home has its own toolbar (Home / date, search, templates, New page).
    if (view === "home") {
      return (
        <HomeToolbar
          leading={collapsed && <Expand />}
          size={isMobileBp ? "mobile" : isTabletBp ? "tablet" : "desktop"}
        />
      );
    }
    if (isMobileBp) return <MobileToolbarContent view={view} />;
    if (isTabletBp) return <TabletToolbarContent view={view} />;
    return <DesktopToolbarContent view={view} />;
  };

  return (
    <Toolbar
      ref={toolbarRef}
      style={
        {
          "--sidebar-width": `${sidebarWidth}px`,
          // The pane on the right (comments / pins): the bar ends at its
          // edge instead of running under it.
          "--version-sidebar-width":
            mode === "desktop" && (discussionOpen || pinsOpen)
              ? "320px"
              : undefined,
          padding: collapsed ? "10px 0px !important" : 10,
        } as React.CSSProperties
      }
    >
      {mobileView === "main" ? (
        renderMain()
      ) : (
        <MobileSubToolbarContent
          type={mobileView === "highlighter" ? "highlighter" : "link"}
          onBack={() => setMobileView("main")}
        />
      )}
    </Toolbar>
  );
};
