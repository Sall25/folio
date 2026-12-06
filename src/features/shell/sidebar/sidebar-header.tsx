import { memo } from "react";
import { useTranslation } from "react-i18next";
import {
  SbCollapseIcon,
  SbExpandIcon,
  SbInboxIcon,
} from "src/components/tiptap-icons/sidebar-icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import {
  CardHeader,
  CardItemGroup,
} from "src/components/tiptap-ui-primitive/card";
import { Spacer } from "src/components/tiptap-ui-primitive/spacer";
import { useNotificationState } from "src/features/inbox/notification/notification-context";
import { useMyWorkspaceInvites } from "src/hooks/use-workspace-members";
import { useMyInvites } from "src/hooks/use-teamspace-members";
import { isDesktopApp } from "src/lib/desktop";
import {
  useEditorLayoutActions,
  useEditorLayoutState,
} from "../context/editor-layout-context";
import { NewPageButton } from "./new-page-button";
import "./sidebar-tabs.scss";

// Top row: collapse on the left; Inbox and New page on the right. The
// space switcher and your account are in the footer (sidebar-footer).
export const SidebarHeader = memo(() => {
  const { t } = useTranslation();
  const { onCollapsedChange, collapseWithFloat } = useEditorLayoutActions();
  const { collapsed } = useEditorLayoutState();
  const { setInboxOpen } = useEditorLayoutActions();
  const { inboxOpen } = useEditorLayoutState();

  const { unreadCount } = useNotificationState();
  const { data: invites = [] } = useMyWorkspaceInvites();
  const { invites: teamspaceInvites } = useMyInvites();
  const inboxCount = unreadCount + invites.length + teamspaceInvites.length;
  const inboxLabel = t("sidebar.inbox", "Inbox");

  return (
    <CardHeader
      className="sidebar-header-content"
      style={{ border: "none", padding: 0 }}
    >
      <CardItemGroup
        style={{
          width: "100%",
          padding: "0px 5px",
          boxSizing: "border-box",
          minWidth: 0,
        }}
      >
        {/* Desktop app: the row's empty space drags the window, like the
            title bar it sits level with (desktop-title-bar.scss). */}
        <div
          className="sb-top"
          style={{ paddingTop: 4 }}
          data-tauri-drag-region={isDesktopApp ? "" : undefined}
        >
          <Button
            variant="ghost"
            size="large"
            className="sb-top__icon-btn"
            tooltip={collapsed ? t("sidebar.expand") : t("sidebar.collapse")}
            onClick={() => {
              if (!collapsed) collapseWithFloat();
              else onCollapsedChange(!collapsed);
            }}
          >
            {collapsed ? (
              <SbExpandIcon
                size={20}
                strokeWidth={1.6}
                className="tiptap-button-icon sb-top__chevrons"
              />
            ) : (
              <SbCollapseIcon
                size={20}
                strokeWidth={1.6}
                className="tiptap-button-icon sb-top__chevrons"
              />
            )}
          </Button>

          <span className="sb-top__spacer" />

          <Button
            variant="ghost"
            size="large"
            className="sb-top__icon-btn"
            data-active-state={inboxOpen ? "on" : "off"}
            aria-label={
              inboxCount > 0 ? `${inboxLabel} (${inboxCount})` : inboxLabel
            }
            tooltip={inboxLabel}
            data-inbox-toggle=""
            onClick={() => setInboxOpen(!inboxOpen)}
          >
            <span className="sb-top__inbox">
              <SbInboxIcon size={18} className="tiptap-button-icon" />
              {inboxCount > 0 && (
                <span className="sb-top__badge" aria-hidden="true">
                  {inboxCount > 99 ? "99+" : inboxCount}
                </span>
              )}
            </span>
          </Button>
          <NewPageButton className="sb-top__new" />
        </div>

        <Spacer orientation="vertical" size={4} />
      </CardItemGroup>
    </CardHeader>
  );
});
