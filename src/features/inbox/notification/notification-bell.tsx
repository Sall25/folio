import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Notification, NotificationType } from "src/types";

import "./notification-bell.scss";
// The invitations in the list are the inbox's own, with its styles.
import "../inbox-panel/inbox-panel.scss";
import {
  Card,
  CardBody,
  CardGroupLabel,
  CardHeader,
  CardItemGroup,
} from "src/components/tiptap-ui-primitive/card";
import { Button } from "src/components/tiptap-ui-primitive/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import { Bell } from "src/components/icons";
import { useNotifications } from "./notification-context";
import { useOpenNotification } from "../inbox-panel/use-open-notification";
import { WorkspaceInvites } from "../inbox-panel/workspace-invites";
import { TeamspaceInvites } from "../inbox-panel/teamspace-invites";
import { formatRelativeTime } from "src/utils/format-relative";
import { usePendingInvitations } from "./use-invitations";

// ── Icons (inline SVG, no extra dep) ──────────────────────────────────────
function BellIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

function AtIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="tiptap-button-icon"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
    >
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────

function typeIcon(type: NotificationType) {
  if (type === "user-mention") return <AtIcon />;
  if (type === "date-overdue") return <AlertIcon />;
  return <CalendarIcon />;
}

// ── Component ─────────────────────────────────────────────────────────────

export function NotificationBell() {
  const { t, i18n } = useTranslation();
  // Already scoped to this workspace and to your notification settings.
  const { notifications, unreadCount, markAllRead, dismiss, dismissAll } =
    useNotifications();
  // An invitation is too important to wait for the right workspace: it is
  // here, and counted, wherever you are.
  const invitations = usePendingInvitations();
  const badge = unreadCount + invitations.length;
  const [open, setOpen] = useState(false);
  // Same handler as the inbox; closes the popover once it navigates.
  const openNotification = useOpenNotification(() => setOpen(false));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className="notif-bell-root">
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            className="notif-bell-btn"
            aria-label={
              badge > 0
                ? `${t("notif.bell.title")}, ${badge}`
                : t("notif.bell.title")
            }
          >
            <Bell className="tiptap-button-icon" />
            {badge > 0 && (
              <span className="notif-badge" aria-hidden="true">
                {badge > 99 ? "99+" : badge}
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent>
          <Card
            className="notif-dropdown"
            role="dialog"
            aria-label={t("notif.bell.title")}
          >
            {/* Header */}
            <CardHeader className="notif-header">
              <h3>{t("notif.bell.title")}</h3>
              <div className="notif-header-actions">
                {unreadCount > 0 && (
                  <button
                    className="notif-action-btn"
                    onClick={() => markAllRead()}
                  >
                    {t("inbox.markAllRead")}
                  </button>
                )}
                {notifications.length > 0 && (
                  <button
                    className="notif-action-btn"
                    onClick={() => dismissAll()}
                  >
                    {t("notif.bell.clearAll")}
                  </button>
                )}
              </div>
            </CardHeader>

            {/* List */}
            <CardBody className="notif-list" role="list">
              <WorkspaceInvites onDone={() => setOpen(false)} />
              <TeamspaceInvites onDone={() => setOpen(false)} />
              {notifications.length === 0 && invitations.length === 0 ? (
                <CardGroupLabel className="notif-empty">
                  <BellIcon />
                  <span>{t("inbox.empty")}</span>
                </CardGroupLabel>
              ) : (
                notifications.map((n: Notification) => (
                  <CardItemGroup
                    key={n.id}
                    orientation="horizontal"
                    className={`notif-item${n.read ? "" : " unread"}`}
                    role="listitem"
                    onClick={() => void openNotification(n)}
                  >
                    {/* Type icon */}
                    <div className={`notif-icon type-${n.type}`}>
                      {typeIcon(n.type)}
                    </div>

                    {/* Text */}
                    <div className="notif-body">
                      <div className="notif-title">{n.title}</div>
                      <div className="notif-message">{n.message}</div>
                      <div className="notif-time">
                        {formatRelativeTime(
                          n.timestamp.getTime(),
                          t,
                          i18n.language,
                        )}
                      </div>
                    </div>

                    {/* Unread dot */}
                    {!n.read && (
                      <div className="notif-unread-dot" aria-hidden="true" />
                    )}

                    {/* Per-item dismiss */}
                    <Button
                      variant="ghost"
                      className="notif-dismiss"
                      aria-label={t("notif.bell.dismiss")}
                      onClick={(e) => {
                        e.stopPropagation();
                        dismiss(n.id);
                      }}
                    >
                      <CloseIcon />
                    </Button>
                  </CardItemGroup>
                ))
              )}
            </CardBody>
          </Card>
        </PopoverContent>
      </div>
    </Popover>
  );
}
