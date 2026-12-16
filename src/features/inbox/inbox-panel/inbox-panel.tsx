import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Inbox as InboxIcon,
  AtSign,
  Calendar,
  Link2,
  Check,
  ChevronLeft,
  ChevronRight,
  MessagesSquare,
  Eye,
  UserPlus,
  Radio,
  ListChecks,
  X,
} from "src/components/icons";
import { useNotifications } from "src/features/inbox/notification/notification-context";
import type { Notification, NotificationType } from "src/types";
import { useOpenNotification } from "./use-open-notification";
import { WorkspaceInvites } from "./workspace-invites";
import { TeamspaceInvites } from "./teamspace-invites";
import { NotificationCard } from "./notification-card";
import { DevTestNotifications } from "./dev-test-notifications";
import { formatRelativeTime } from "src/utils/format-relative";
import { useMyWorkspaceInvites } from "src/hooks/use-workspace-members";
import { useMyInvites } from "src/hooks/use-teamspace-members";
import "./inbox-panel.scss";

export function InboxPanel({
  onOpened,
  onClose,
}: { onOpened?: () => void; onClose?: () => void } = {}) {
  const { t } = useTranslation();
  // Already scoped to this workspace and to your notification settings.
  const {
    notifications,
    unreadCount,
    elsewhere,
    elsewhereUnreadCount,
    markAllRead,
  } = useNotifications();
  const open = useOpenNotification(onOpened);
  const { data: invites = [] } = useMyWorkspaceInvites();
  const { invites: teamspaceInvites } = useMyInvites();
  const [showElsewhere, setShowElsewhere] = useState(false);

  // The notification opened in the panel, in place of the list. It's looked
  // up by id each render, so one that goes away (dismissed) drops back to the
  // list on its own.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected =
    selectedId == null
      ? null
      : ([...notifications, ...elsewhere].find((n) => n.id === selectedId) ??
        null);

  // A short preview in the list; pressing it opens the whole notification in
  // the panel, with Open / Mark as read / Dismiss and a way back.
  const item = (n: Notification) => (
    <InboxRow key={n.id} n={n} onSelect={() => setSelectedId(n.id)} />
  );

  if (selected) {
    return (
      <div className="inbox-panel">
        <div className="inbox-panel__header">
          <span className="inbox-panel__title">
            <button
              type="button"
              className="inbox-panel__close"
              aria-label={t("actions.back", "Back")}
              onClick={() => setSelectedId(null)}
            >
              <ChevronLeft size={16} />
            </button>
            {t(`inbox.kind.${selected.type}`)}
          </span>
          <span className="inbox-panel__actions">
            {onClose && (
              <button
                type="button"
                className="inbox-panel__close"
                aria-label={t("actions.close", "Close")}
                onClick={onClose}
              >
                <X size={14} />
              </button>
            )}
          </span>
        </div>
        <div className="inbox-panel__body">
          <NotificationCard
            notification={selected}
            icon={<NotifIcon type={selected.type} />}
            onOpen={() => void open(selected)}
            onClose={() => setSelectedId(null)}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="inbox-panel">
      <div className="inbox-panel__header">
        <span className="inbox-panel__title">
          {t("sidebar.inbox", "Inbox")}
          {unreadCount > 0 && (
            <span className="inbox-panel__count">{unreadCount}</span>
          )}
        </span>
        <span className="inbox-panel__actions">
          {/* Development only: send yourself test notifications. */}
          {import.meta.env.DEV && <DevTestNotifications />}
          {unreadCount > 0 && (
            <button
              type="button"
              className="inbox-panel__mark-all"
              onClick={() => markAllRead()}
            >
              <Check size={13} />
              <span>{t("inbox.markAllRead", "Mark all read")}</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              className="inbox-panel__close"
              aria-label={t("actions.close", "Close")}
              onClick={onClose}
            >
              <X size={14} />
            </button>
          )}
        </span>
      </div>

      <div className="inbox-panel__body">
        <WorkspaceInvites onDone={onOpened} />
        <TeamspaceInvites onDone={onOpened} />
        {notifications.length === 0 &&
        elsewhere.length === 0 &&
        invites.length === 0 &&
        teamspaceInvites.length === 0 ? (
          <div className="inbox-panel__empty">
            <InboxIcon size={26} strokeWidth={1.5} />
            <p>{t("inbox.empty", "No notifications")}</p>
          </div>
        ) : (
          <>
            {notifications.map(item)}

            {elsewhere.length > 0 && (
              <div className="inbox-panel__elsewhere">
                <button
                  type="button"
                  className="inbox-panel__elsewhere-toggle"
                  aria-expanded={showElsewhere}
                  onClick={() => setShowElsewhere((v) => !v)}
                >
                  <ChevronRight
                    size={13}
                    style={{
                      transform: showElsewhere ? "rotate(90deg)" : "none",
                      transition: "transform 150ms ease",
                    }}
                  />
                  <span>{t("inbox.otherWorkspaces")}</span>
                  {elsewhereUnreadCount > 0 && (
                    <span className="inbox-panel__count">
                      {elsewhereUnreadCount}
                    </span>
                  )}
                </button>
                {showElsewhere && elsewhere.map(item)}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// One row of the list. "Read more…" shows only when the preview is cut off
// (the title on one line, the message on two): a notification that fits has
// nothing more to read.
function InboxRow({ n, onSelect }: { n: Notification; onSelect: () => void }) {
  const { t, i18n } = useTranslation();
  const titleRef = useRef<HTMLSpanElement>(null);
  const messageRef = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState(false);

  useEffect(() => {
    const title = titleRef.current;
    const message = messageRef.current;
    const measure = () =>
      setCut(
        (!!title && title.scrollWidth > title.clientWidth + 1) ||
          (!!message && message.scrollHeight > message.clientHeight + 1),
      );
    const ro = new ResizeObserver(measure);
    if (title) ro.observe(title);
    if (message) ro.observe(message);
    return () => ro.disconnect();
  }, [n.title, n.message]);

  return (
    <button
      type="button"
      className={`inbox-item${n.read ? "" : " is-unread"}`}
      onClick={onSelect}
    >
      <span className="inbox-item__icon">
        <NotifIcon type={n.type} />
      </span>
      <span className="inbox-item__text">
        <span className="inbox-item__title" ref={titleRef}>
          {n.title}
        </span>
        {n.message && (
          <span className="inbox-item__message" ref={messageRef}>
            {n.message}
          </span>
        )}
        <span className="inbox-item__time">
          {formatRelativeTime(n.timestamp.getTime(), t, i18n.language)}
        </span>
      </span>
      {!n.read && <span className="inbox-item__dot" />}
      {cut && (
        <span className="inbox-item__more">
          {t("inbox.readMore", "Read more…")}
        </span>
      )}
    </button>
  );
}

function NotifIcon({ type }: { type: NotificationType }) {
  switch (type) {
    case "user-mention":
    case "comment-mention":
      return <AtSign size={15} />;
    case "chat-mention":
      return <MessagesSquare size={15} />;
    case "date-due":
    case "date-overdue":
      return <Calendar size={15} />;
    case "backlink":
      return <Link2 size={15} />;
    case "row-look":
      return <Eye size={15} />;
    case "row-assign":
      return <UserPlus size={15} />;
    case "live-started":
      return <Radio size={15} />;
    case "form-response":
      return <ListChecks size={15} />;
    default:
      return <InboxIcon size={15} />;
  }
}
