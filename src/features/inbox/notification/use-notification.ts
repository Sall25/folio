import { useEffect, useRef } from "react";
import { useNotificationActions } from "./notification-context";
import { useCurrentPerson } from "src/hooks/use-session";
import { notifyPageMentionAll } from "src/api/mention-all";

// A mention notification waits this long before it's sent, so the sentence
// around it is written by then and goes along as its message. Sent at once
// if the mention leaves the screen first (the page is closed…).
const MENTION_DELAY_MS = 8000;

/** "2026-12-04": the calendar day as the person sees it, so a reminder keeps
 *  its date whatever the timezone (toISOString would shift it). */
const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// PATCHED useMentionNotification — user mentions now target the MENTIONED
// PERSON as recipient (so it lands in THEIR bell, cross-user), with a DB-level
// dedupKey. Date reminders stay self-directed (no recipientId → defaults to the
// current user in the provider). Merge over your existing use-notification.ts.

export function useMentionNotification({
  mentionId,
  mentionLabel,
  isUserMention,
  date,
  sourcePageId,
  sourcePageTitle,
  targetNodeId,
  remind,
  getContext,
}: {
  mentionId: string;
  mentionLabel: string;
  isUserMention: boolean;
  date?: Date;
  sourcePageId?: string | number;
  sourcePageTitle?: string;
  targetNodeId?: string;
  remind?: string | null;
  /** The sentence around the mention, quoted as the notification's
   *  message so it makes sense without opening the page. */
  getContext?: () => string;
}) {
  const { hasNotified, addNotification, registerNotified } =
    useNotificationActions();
  const { person } = useCurrentPerson();
  const authorName = person?.name;

  // Read when the notification is sent, not when the hook first ran.
  const getContextRef = useRef(getContext);
  useEffect(() => {
    getContextRef.current = getContext;
  });
  const quote = () => {
    try {
      return getContextRef.current?.() ?? "";
    } catch {
      return "";
    }
  };
  const page = sourcePageTitle || "a page";
  /** "Reminder due today · Lab report", so the list says where. */
  const inPage = (title: string) =>
    sourcePageTitle ? `${title} · ${sourcePageTitle}` : title;
  /** The same title's key, for the one that says where. */
  const reminderKey = (kind: string) =>
    sourcePageTitle ? `notif.reminder.${kind}In` : `notif.reminder.${kind}`;

  // ── User mention → notify the MENTIONED PERSON ──────────────────────────
  useEffect(() => {
    if (!isUserMention) return;
    if (!targetNodeId) return;
    const key = `user-mention:${mentionId}:${targetNodeId}`;
    if (hasNotified(key)) return;
    registerNotified(key);

    // Sent a little later, with the sentence the mention ended up in.
    let sent = false;
    const firstQuote = quote();
    const send = () => {
      if (sent) return;
      sent = true;
      const said = quote() || firstQuote;
      addNotification({
        type: "user-mention",
        title: authorName
          ? `${authorName} mentioned you in ${page}`
          : `You were mentioned in ${page}`,
        message: said || `You were mentioned in ${page}.`,
        // The sentence is theirs, kept as it is; the title (and the message
        // when there is no sentence) is written in the reader's language.
        i18nKey: authorName ? "notif.mention.title" : "notif.mention.titleAnon",
        i18nParams: {
          who: authorName,
          page: sourcePageTitle,
          ...(said ? {} : { _message: "notif.mention.message" }),
        },
        recipientId: mentionId,
        dedupKey: key,
        mentionId,
        mentionLabel,
        sourcePageId,
        sourcePageTitle,
        targetNodeId,
      });
    };
    const timer = window.setTimeout(send, MENTION_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      send();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isUserMention, mentionId, targetNodeId]);

  // ── Date reminders → self-directed (recipient defaults to current user) ──
  useEffect(() => {
    if (isUserMention || !date) return;
    if (!targetNodeId) return;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    const dateKey = d.toISOString().split("T")[0];

    if (d < today) {
      const key = `date-overdue:${mentionId}:${dateKey}`;
      if (hasNotified(key)) return;
      registerNotified(key);
      addNotification({
        type: "date-overdue",
        title: inPage("Overdue reminder"),
        message:
          quote() ||
          `A reminder set for ${date.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })} is past due.`,
        i18nKey: reminderKey("overdue"),
        i18nParams: {
          page: sourcePageTitle,
          iso: localDay(d),
          ...(quote() ? {} : { _message: "notif.reminder.overdue.message" }),
        },
        dedupKey: key,
        mentionId,
        mentionLabel,
        sourcePageId,
        sourcePageTitle,
        targetNodeId,
      });
    } else if (d.getTime() === today.getTime()) {
      const key = `date-due:${mentionId}:today:${dateKey}`;
      if (hasNotified(key)) return;
      registerNotified(key);
      addNotification({
        type: "date-due",
        title: inPage("Reminder due today"),
        message: quote() || `Your reminder for today is due.`,
        i18nKey: reminderKey("today"),
        i18nParams: {
          page: sourcePageTitle,
          iso: localDay(d),
          ...(quote() ? {} : { _message: "notif.reminder.today.message" }),
        },
        dedupKey: key,
        mentionId,
        mentionLabel,
        sourcePageId,
        sourcePageTitle,
        targetNodeId,
      });
    } else if (d.getTime() === tomorrow.getTime()) {
      const key = `date-due:${mentionId}:tomorrow:${dateKey}`;
      if (hasNotified(key)) return;
      registerNotified(key);
      addNotification({
        type: "date-due",
        title: inPage("Reminder due tomorrow"),
        message: quote() || `You have a reminder set for tomorrow.`,
        i18nKey: reminderKey("tomorrow"),
        i18nParams: {
          page: sourcePageTitle,
          iso: localDay(d),
          ...(quote() ? {} : { _message: "notif.reminder.tomorrow.message" }),
        },
        dedupKey: key,
        mentionId,
        mentionLabel,
        sourcePageId,
        sourcePageTitle,
        targetNodeId,
      });
    }

    if (remind && remind !== "none" && date) {
      const remindLabels: Record<string, string> = {
        on_day: "On the day",
        "1_day_before": "1 day before",
        "2_days_before": "2 days before",
        "1_week_before": "1 week before",
      };
      const remindOffsets: Record<string, number> = {
        on_day: 0,
        "1_day_before": -1,
        "2_days_before": -2,
        "1_week_before": -7,
      };

      const offset = remindOffsets[remind] ?? 0;
      const remindDate = new Date(date);
      remindDate.setDate(remindDate.getDate() + offset);
      remindDate.setHours(0, 0, 0, 0);

      const todayNorm = new Date();
      todayNorm.setHours(0, 0, 0, 0);

      if (remindDate.getTime() === todayNorm.getTime()) {
        const key = `remind:${mentionId}:${remind}:${dateKey}`;
        if (!hasNotified(key)) {
          registerNotified(key);
          addNotification({
            type: "date-due",
            title: inPage("Reminder"),
            message:
              quote() ||
              (remind === "on_day"
                ? `Reminder for ${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                : `${remindLabels[remind]} reminder for ${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`),
            i18nKey: reminderKey("remind"),
            i18nParams: {
              page: sourcePageTitle,
              iso: localDay(d),
              ...(quote()
                ? {}
                : { _message: `notif.reminder.remind.${remind}` }),
            },
            dedupKey: key,
            mentionId,
            mentionLabel,
            sourcePageId,
            sourcePageTitle,
            targetNodeId,
          });
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isUserMention, mentionId, targetNodeId]);
}

/**
 * An @all chip in a page: once, a little after it's written (with the
 * sentence it ended up in), the server notifies everyone who can open the
 * page. Each person gets one notification per chip, so opening the page
 * again sends nothing new.
 */
export function useMentionAllNotification({
  enabled,
  pageId,
  targetNodeId,
  getContext,
}: {
  enabled: boolean;
  pageId?: string | number;
  targetNodeId?: string;
  getContext?: () => string;
}) {
  const { hasNotified, registerNotified } = useNotificationActions();

  const getContextRef = useRef(getContext);
  useEffect(() => {
    getContextRef.current = getContext;
  });

  useEffect(() => {
    if (!enabled || pageId == null || !targetNodeId) return;
    const key = `all-mention:${targetNodeId}`;
    if (hasNotified(key)) return;
    registerNotified(key);

    let sent = false;
    const send = () => {
      if (sent) return;
      sent = true;
      let message = "";
      try {
        message = getContextRef.current?.() ?? "";
      } catch {
        message = "";
      }
      notifyPageMentionAll({
        pageId: String(pageId),
        nodeId: targetNodeId,
        message,
      }).catch((err) => console.warn("[mention] @all not sent", err));
    };
    const timer = window.setTimeout(send, MENTION_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      send();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, pageId, targetNodeId]);
}
