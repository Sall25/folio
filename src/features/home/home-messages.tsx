import { memo, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { ChatRoom, Page } from "src/types";
import { ArrowRight, MessagesSquare } from "src/components/icons";
import { Avatar } from "src/components/tiptap-ui-primitive/avatar";
import { fetchLatestMessages } from "src/api/chat";
import {
  useChatPeople,
  useChatRooms,
  useUnreadCounts,
} from "src/hooks/use-chat";
import { useCurrentPerson } from "src/hooks/use-session";
import { parseBody, mentionedPersonIds } from "src/lib/chat-mentions";
import { roomTitle, useOpenChatRoom } from "src/features/chat/chat-utils";
import { useEditorLayout } from "../shell/context/editor-layout-context";
import { homeWhen } from "./home-time";
import "./home-recent-row.scss";
import "./home-views/home-views-section.scss";
import "./home-messages.scss";

const ROOMS_SHOWN = 5;
/** Rooms whose last message is fetched: a few more than shown, as some turn
 *  out to have none left (deleted). */
const ROOMS_FETCHED = 8;

// Messages: where the conversation is. One card with your busiest rooms,
// direct messages and page discussions, newest first: where, who said it, the
// message as text, when, and how many you haven't read. Clicking one opens
// the room; the foot opens the chats list. Rooms only store when their last
// message was, so the messages come from fetchLatestMessages, fetched again
// whenever a room gets a new one (its lastMessageAt is in the key).
export const HomeMessages = memo(function HomeMessages({
  pages,
}: {
  pages: Page[];
}) {
  const { t, i18n } = useTranslation();
  const { person: me } = useCurrentPerson();
  const { rooms, dms, all } = useChatRooms();
  const { data: unread = {} } = useUnreadCounts();
  const openRoom = useOpenChatRoom();
  const { collapsed, setSidebarView, onCollapsedChange } = useEditorLayout();

  const unreadTotal = useMemo(
    () => Object.values(unread).reduce((a, b) => a + b, 0),
    [unread],
  );

  const candidates = useMemo<ChatRoom[]>(() => {
    // Page discussions only for pages you can see (and not in the trash):
    // otherwise they'd show as "Untitled".
    const pageRooms = all.filter(
      (r) =>
        r.kind === "page" &&
        pages.some((p) => p.id === r.pageId && !p.deletedAt),
    );
    return [...rooms, ...dms, ...pageRooms]
      .filter((r) => r.lastMessageAt != null)
      .sort((a, b) => (b.lastMessageAt ?? 0) - (a.lastMessageAt ?? 0))
      .slice(0, ROOMS_FETCHED);
  }, [rooms, dms, all, pages]);

  const { data: messages = {}, isFetched } = useQuery({
    queryKey: [
      "chat",
      "latest",
      ...candidates.map((r) => `${r.id}:${r.lastMessageAt}`),
    ],
    queryFn: () => fetchLatestMessages(candidates.map((r) => r.id)),
    enabled: candidates.length > 0,
  });

  // Once fetched, rooms with no message left are skipped.
  const latest = useMemo(
    () =>
      (isFetched ? candidates.filter((r) => messages[r.id]) : candidates).slice(
        0,
        ROOMS_SHOWN,
      ),
    [candidates, messages, isFetched],
  );

  // Names: the authors, the other person of a DM, and anyone mentioned.
  const personIds = useMemo(() => {
    const ids = new Set<string>();
    for (const r of latest) {
      if (r.kind === "dm") r.members.forEach((m) => ids.add(m.personId));
      const msg = messages[r.id];
      if (msg?.authorId) ids.add(msg.authorId);
      if (msg) mentionedPersonIds(msg.body).forEach((id) => ids.add(id));
    }
    return [...ids].sort();
  }, [latest, messages]);
  const { data: people = [] } = useChatPeople(personIds);
  const peopleById = useMemo(
    () => new Map(people.map((p) => [p.id, p])),
    [people],
  );

  const titleOf = (room: ChatRoom) => {
    if (room.kind === "page") {
      const page = pages.find((p) => p.id === room.pageId);
      return `${page?.title || t("page.untitled")} · ${t("chat.pageDiscussion", "Discussion")}`;
    }
    const title = roomTitle(room, peopleById, me?.id, t);
    return room.kind === "room" ? `#${title}` : title;
  };

  /** The message as text: mentions by name, "@all", pages as "@page". */
  const textOf = (body: string) =>
    parseBody(body)
      .map((s) =>
        s.kind === "text"
          ? s.text
          : s.kind === "person"
            ? `@${peopleById.get(s.id)?.name ?? "…"}`
            : s.kind === "all"
              ? "@all"
              : `@${pages.find((p) => p.id === s.id)?.title || t("page.untitled")}`,
      )
      .join("")
      .trim();

  const openChats = () => {
    setSidebarView("chats");
    if (collapsed) onCollapsedChange(false);
  };

  return (
    <section className="home-recent" aria-labelledby="home-messages-title">
      <h2 id="home-messages-title" className="home-recent__title">
        <MessagesSquare size={15} aria-hidden />
        {t("home.messages.title", "Messages")}
        {unreadTotal > 0 && (
          <span className="home-msgs__badge">
            {unreadTotal > 99 ? "99+" : unreadTotal}
          </span>
        )}
      </h2>

      <div className="home-view">
        {latest.length === 0 ? (
          <p className="home-view__none">
            {t("desktopHome.noMessages", "No messages yet.")}
          </p>
        ) : (
          <ul className="home-msgs__list">
            {latest.map((room) => {
              const msg = messages[room.id];
              const author = msg?.authorId
                ? msg.authorId === me?.id
                  ? t("home.you")
                  : (peopleById.get(msg.authorId)?.name ?? "…")
                : null;
              const count = unread[room.id] ?? 0;
              return (
                <li key={room.id}>
                  <button
                    type="button"
                    className="home-msgs__row"
                    onClick={() => openRoom(room)}
                  >
                    <Avatar
                      name={author ?? titleOf(room)}
                      src={
                        msg?.authorId
                          ? (peopleById.get(msg.authorId)?.avatarUrl ?? null)
                          : null
                      }
                      size="sm"
                      showTooltip={false}
                    />
                    <span className="home-msgs__body">
                      <span className="home-msgs__top">
                        <span
                          className={`home-msgs__room${count > 0 ? " is-unread" : ""}`}
                        >
                          {titleOf(room)}
                        </span>
                        <span className="home-msgs__when">
                          {homeWhen(
                            msg?.createdAt ?? room.lastMessageAt ?? 0,
                            t,
                            i18n.language,
                          )}
                        </span>
                      </span>
                      <span className="home-msgs__text">
                        {author && (
                          <span className="home-msgs__who">{author}: </span>
                        )}
                        {msg
                          ? textOf(msg.body) || t("desktopHome.sentAttachment")
                          : "…"}
                      </span>
                    </span>
                    {count > 0 && (
                      <span className="home-msgs__count">
                        {count > 99 ? "99+" : count}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <footer className="home-view__foot">
          <span>
            {unreadTotal > 0
              ? t("home.messages.unread", {
                  count: unreadTotal,
                  defaultValue_one: "{{count}} unread message",
                  defaultValue_other: "{{count}} unread messages",
                })
              : t("home.messages.caughtUp", "You're all caught up")}
          </span>
          <button type="button" className="home-view__link" onClick={openChats}>
            {t("home.allChats", "All chats")}
            <ArrowRight size={14} aria-hidden />
          </button>
        </footer>
      </div>
    </section>
  );
});
