import { memo, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "@tanstack/react-location";
import { EyeOff, Hash, Layout, Lock, Pin } from "src/components/icons";
import type { ChatRoom } from "src/types";
import { useUnreadCounts } from "src/hooks/use-chat";
import { useUnreadMentions } from "src/hooks/use-chat-mentions";
import { useIsMobile } from "src/hooks/use-breakpoint";
import { useLocalStorage } from "../../../hooks/use-local-storage";
import { useEditorLayoutActions } from "../../shell/context/editor-layout-context";
import {
  Section,
  SectionMenuItem,
  SectionMenuLabel,
  SectionMenuSeparator,
} from "../../shell/sidebar/section";
import { chatRoomIdFromPath, useOpenChatRoom } from "../chat-utils";
import { togglePin, usePins } from "../../panels/pins";
import { useRoomsWithCall } from "src/hooks/use-chat-call";
import "../chats-panel.scss";
import "./rooms-section.scss";

type RoomsSort = "recent" | "name";

// The rooms you've joined in the current space, as a sidebar section — same
// Section shell (collapse, +, menu) as the page sections.
export const RoomsSection = memo(function RoomsSection({
  rooms,
  collapsed,
  onToggleCollapse,
  onAddRoom,
  onHide,
  allowSectionPrefs,
}: {
  rooms: ChatRoom[];
  collapsed: boolean;
  onToggleCollapse: () => void;
  onAddRoom?: () => void;
  onHide?: () => void;
  allowSectionPrefs: boolean;
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const activeRoomId = chatRoomIdFromPath(location.current.pathname);
  const [sort, setSort] = useLocalStorage<RoomsSort>(
    "folio:rooms-sort",
    "recent",
  );
  const { data: unread = {} } = useUnreadCounts();
  const roomsWithCall = useRoomsWithCall();
  const { data: mentions = {} } = useUnreadMentions();
  const openRoom = useOpenChatRoom();
  const isMobile = useIsMobile();
  const { onCollapsedChange, setCustomizeSidebarOpen } =
    useEditorLayoutActions();

  const untitled = t("chat.untitledRoom", "Untitled room");
  // Which of them are kept beside the page as panels.
  const pins = usePins();
  const pinnedRooms = useMemo(
    () => new Set(pins.filter((p) => p.kind === "chat").map((p) => p.id)),
    [pins],
  );
  const sorted = useMemo(() => {
    const byName = (a: ChatRoom, b: ChatRoom) =>
      (a.name || untitled).localeCompare(b.name || untitled);
    return [...rooms].sort((a, b) =>
      sort === "name"
        ? byName(a, b)
        : (b.lastMessageAt ?? 0) - (a.lastMessageAt ?? 0) || byName(a, b),
    );
  }, [rooms, sort, untitled]);

  const menu = (
    <>
      <SectionMenuLabel>{t("ui.orderBy")}</SectionMenuLabel>
      <SectionMenuItem
        label={t("sidebar.recentActivity", "Recent activity")}
        selected={sort === "recent"}
        closeOnClick={false}
        onClick={() => setSort("recent")}
      />
      <SectionMenuItem
        label={t("sidebar.byName", "Name")}
        selected={sort === "name"}
        closeOnClick={false}
        onClick={() => setSort("name")}
      />
      {allowSectionPrefs && (
        <>
          <SectionMenuSeparator />
          <SectionMenuItem
            icon={<EyeOff size={14} />}
            label={t("ui.hideSection")}
            onClick={() => onHide?.()}
          />
          <SectionMenuItem
            icon={<Layout size={14} />}
            label={t("ui.customizeSidebar")}
            onClick={() => setCustomizeSidebarOpen?.(true)}
          />
        </>
      )}
    </>
  );

  return (
    <Section
      label={t("section.rooms", "Rooms")}
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapse}
      onAddClick={onAddRoom}
      addLabel={t("chat.newRoom", "New room")}
      menu={menu}
      menuLabel={t("section.roomsOptions", "Rooms options")}
    >
      {sorted.map((room) => {
        const count = unread[room.id] ?? 0;
        const mentionCount = mentions[room.id] ?? 0;
        const active = room.id === activeRoomId;
        return (
          <button
            key={room.id}
            type="button"
            className={[
              "sb-room",
              active && "is-active",
              count > 0 && "is-unread",
            ]
              .filter(Boolean)
              .join(" ")}
            onClick={() => {
              openRoom(room);
              if (isMobile) onCollapsedChange(true);
            }}
          >
            <span className="sb-room__icon">
              {room.visibility === "private" ? (
                <Lock size={14} />
              ) : (
                <Hash size={15} />
              )}
            </span>
            <span className="sb-room__name">{room.name || untitled}</span>
            {roomsWithCall.has(room.id) && (
              <span
                className="sb-room__live"
                title={t("call.live", "A call is running")}
              />
            )}
            {mentionCount > 0 && (
              <span
                className="chat-row__at"
                title={t("chat.mentionedYou", "You were mentioned")}
              >
                @
              </span>
            )}
            {count > 0 && (
              <span className="chat-row__badge">
                {count > 99 ? "99+" : count}
              </span>
            )}
            {/* Kept beside the page as a panel, wherever you go next
                (src/features/panels). A span rather than a button: this
                row is one already, and one cannot hold another. */}
            <span
              role="button"
              tabIndex={-1}
              className="sb-room__pin"
              data-on={pinnedRooms.has(room.id) || undefined}
              aria-label={t("chat.pinRoom", "Keep this discussion beside me")}
              title={t("chat.pinRoom", "Keep this discussion beside me")}
              onClick={(e) => {
                e.stopPropagation();
                togglePin({
                  kind: "chat",
                  id: room.id,
                  title: room.name || untitled,
                });
              }}
            >
              <Pin size={13} />
            </span>
          </button>
        );
      })}
    </Section>
  );
});
