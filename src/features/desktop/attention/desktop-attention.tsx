import { useEffect, useRef, useState } from "react";
import { useNotificationState } from "src/features/inbox/notification/notification-context";
import { setAppBadge } from "./app-badge";
import { showSystemNotification } from "./system-notification";
import { newNotifications } from "./new-notifications";
import { usePendingInvitations } from "src/features/inbox/notification/use-invitations";

/** Desktop app, main window: the inbox's unread count on the app's icon
 *  (every workspace), and a system notification for each new one while
 *  Folio isn't the window in front. Types turned off in notification
 *  settings are already left out of the inbox, so they get neither.
 *  Invitations count and announce themselves too, from any workspace: they
 *  wait for an answer, and are the one thing here that cannot be turned
 *  off. */
export function DesktopAttention() {
  const { notifications, elsewhere, unreadCount, elsewhereUnreadCount } =
    useNotificationState();
  const invitations = usePendingInvitations();
  const total = unreadCount + elsewhereUnreadCount + invitations.length;

  useEffect(() => {
    void setAppBadge(total);
  }, [total]);
  // Signed out (the app unmounts): no count left on the icon.
  useEffect(() => () => void setAppBadge(0), []);

  const shown = useRef(new Set<string>());
  const [startedAt] = useState(() => Date.now());
  useEffect(() => {
    const fresh = newNotifications(
      [...notifications, ...elsewhere],
      shown.current,
      startedAt,
    );
    // In front: the bell and the badge say it.
    if (document.hasFocus()) return;
    for (const n of fresh) void showSystemNotification(n.title, n.message);
  }, [notifications, elsewhere, startedAt]);

  // Once each, like the others; ones already waiting when the app opened
  // are in the badge, not announced again.
  const shownInvites = useRef(new Set<string>());
  useEffect(() => {
    const items = invitations.map((inv) => ({
      ...inv,
      read: false,
      timestamp: new Date(inv.createdAt),
    }));
    const fresh = newNotifications(items, shownInvites.current, startedAt);
    if (document.hasFocus()) return;
    for (const inv of fresh)
      void showSystemNotification(inv.title, inv.message);
  }, [invitations, startedAt]);

  return null;
}
