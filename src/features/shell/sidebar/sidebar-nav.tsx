import { memo, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-location";
import {
  SbChatsIcon,
  SbHomeIcon,
  SbTeamsIcon,
} from "src/components/tiptap-icons/sidebar-icons";
import { TbEdit } from "src/components/tiptap-icons/tabler-icons";
import { useCreatePageInSpace } from "src/api/use-create-page-in-space";
import { useActivePageActions } from "../../pages/context/active-page-context";
import { useUnreadCounts } from "src/hooks/use-chat";
import { spaceHomePath, useCurrentSpace } from "src/hooks/use-current-space";
import { useIsMobile } from "src/hooks/use-breakpoint";
import { useEditorLayout } from "../context/editor-layout-context";
import { SidebarNavTab } from "./sidebar-nav-tab";
import { SidebarNavRow } from "./sidebar-nav-row";
import { SB_ICON } from "./sidebar-icon";
import { LibraryPaletteTrigger } from "./library-palette-trigger";
import { TemplatePaletteTrigger } from "./template-palette-trigger";
import { SidebarSearchInput } from "./sidebar-search-input";
import "./sidebar-nav.scss";

type NavId = "pages" | "chats" | "teams";

// The sidebar's top navigation: the search bar, Home / Chats / Teamspaces
// as one row of tabs (Inbox is the icon in the top row, sidebar-header),
// then quick rows: New page, Library, Templates.
//
// Only the open tab says its name — the others are their icon, which
// keeps the tabs inside a sidebar you can make narrow and the page tree
// high up the column. Each tab swaps what the body shows;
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

  const { createPageInSpace, isPending } = useCreatePageInSpace();
  const { setActivePageId } = useActivePageActions();
  const { data: chatUnread = {} } = useUnreadCounts();
  const chatTotal = useMemo(
    () => Object.values(chatUnread).reduce((a, b) => a + b, 0),
    [chatUnread],
  );

  const active: NavId | null =
    sidebarView === "chats" || sidebarView === "teams"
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
          icon={<SbHomeIcon size={20} />}
          label={t("sidebar.home", "Home")}
          active={active === "pages"}
          onClick={() => select("pages")}
        />
        <SidebarNavTab
          icon={<SbChatsIcon size={20} />}
          label={t("chat.title", "Chats")}
          active={active === "chats"}
          count={chatTotal}
          onClick={() => select("chats")}
        />
        <SidebarNavTab
          icon={<SbTeamsIcon size={20} />}
          label={t("sidebar.teamspaces", "Teamspaces")}
          active={active === "teams"}
          onClick={() => select("teams")}
        />
      </div>

      <div className="sb-nav__quick">
        <SidebarNavRow
          icon={<TbEdit {...SB_ICON} />}
          label={t("page.newPage")}
          disabled={isPending}
          onClick={() => {
            createPageInSpace(t("page.newPage"))
              .then((page) => {
                if (!page) return;
                setActivePageId(page.id);
                if (isMobile) onCollapsedChange(true);
              })
              .catch(() => {});
          }}
        />
        <LibraryPaletteTrigger />
        <TemplatePaletteTrigger />
      </div>
    </nav>
  );
});
SidebarNav.displayName = "SidebarNav";
