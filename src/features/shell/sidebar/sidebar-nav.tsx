import { memo, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-location";
import {
  SbChatsIcon,
  SbHomeIcon,
  SbInboxIcon,
  SbTeamsIcon,
} from "src/components/tiptap-icons/sidebar-icons";
import { useNotificationState } from "src/features/inbox/notification/notification-context";
import { useMyWorkspaceInvites } from "src/hooks/use-workspace-members";
import { useMyInvites } from "src/hooks/use-teamspace-members";
import { useUnreadCounts } from "src/hooks/use-chat";
import { spaceHomePath, useCurrentSpace } from "src/hooks/use-current-space";
import { useIsMobile } from "src/hooks/use-breakpoint";
import { useEditorLayout } from "../context/editor-layout-context";
import { SidebarNavTab } from "./sidebar-nav-tab";
import { SidebarSearchInput } from "./sidebar-search-input";
import "./sidebar-nav.scss";

type NavId = "pages" | "inbox" | "chats" | "teams";

// The sidebar's top navigation: the search bar, then Home, Inbox, Chats
// and Teamspaces as one row of tabs.
//
// Only the open one says its name — the other three are their icon, which
// is what keeps four tabs inside a sidebar you can make narrow, and what
// keeps the page tree高 up the column. Each tab swaps what the body shows;
// Inbox and Chats carry their unread counts, a dot while collapsed and the
// number once open. Home again while already on Home goes to the space's
// home page. The bar searches inside pages as you type
// (sidebar-search-input), and Ctrl/⌘+Shift+F focuses it.
export const SidebarNav = memo(() => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const space = useCurrentSpace();
  const { sidebarView, setSidebarView, onCollapsedChange } = useEditorLayout();

  const { unreadCount } = useNotificationState();
  // Workspace and teamspace invitations count as something waiting in the
  // inbox.
  const { data: invites = [] } = useMyWorkspaceInvites();
  const { invites: teamspaceInvites } = useMyInvites();
  const { data: chatUnread = {} } = useUnreadCounts();
  const chatTotal = useMemo(
    () => Object.values(chatUnread).reduce((a, b) => a + b, 0),
    [chatUnread],
  );

  const active: NavId | null =
    sidebarView === "inbox" ||
    sidebarView === "chats" ||
    sidebarView === "teams"
      ? sidebarView
      : sidebarView === "pages"
        ? "pages"
        : null;


  const select = (id: NavId) => {
    if (id === "pages" && sidebarView === "pages") {
      const teamspaceId = space.kind === "teamspace" ? space.id : null;
      navigate({ to: spaceHomePath(teamspaceId) });
      if (isMobile) onCollapsedChange(true);
      return;
    }
    setSidebarView(id);
  };


  return (
    <nav className="sb-nav" aria-label={t("sidebar.navigation", "Sidebar")}>
      {/* Searching is a bar you can type in, not a row that turns into
          one: it is the first thing in the sidebar and never moves. */}
      <div className="sb-nav__bar">
        <SidebarSearchInput />
      </div>

      <div
        className="sb-nav__tabs"
        role="tablist"
        aria-label={t("sidebar.navigation", "Sidebar")}
      >
        <SidebarNavTab
          icon={<SbHomeIcon />}
          label={t("sidebar.home", "Home")}
          active={active === "pages"}
          onClick={() => select("pages")}
        />
        <SidebarNavTab
          icon={<SbInboxIcon />}
          label={t("sidebar.inbox", "Inbox")}
          active={active === "inbox"}
          count={unreadCount + invites.length + teamspaceInvites.length}
          onClick={() => select("inbox")}
        />
        <SidebarNavTab
          icon={<SbChatsIcon />}
          label={t("chat.title", "Chats")}
          active={active === "chats"}
          count={chatTotal}
          onClick={() => select("chats")}
        />
        <SidebarNavTab
          icon={<SbTeamsIcon />}
          label={t("sidebar.teamspaces", "Teamspaces")}
          active={active === "teams"}
          onClick={() => select("teams")}
        />
      </div>
    </nav>
  );
});
SidebarNav.displayName = "SidebarNav";
