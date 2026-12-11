import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { MessageSquareText } from "src/components/icons";
import { useChatRoom } from "src/hooks/use-chat";
import { RoomContent } from "../chat/chat-room-view";
import { Panel } from "./panel";
import { panelPose, setPanelPose } from "./panel-pose";
import { PanelRoom } from "./panel-room-host";
import { PanelStacks } from "./panel-stacks";
import { panelIdOf, renamePin, unpin, usePins, type Pin } from "./pins";
import "./panel.scss";

// Everything that is pinned, drawn.
//
// One host for the lot of it, mounted beside the app's other overlays: a
// pin follows the person rather than the page, so it cannot be drawn by
// whatever page it was pinned from.
//
// Open panels draw themselves; the ones put away become tabs in a stack
// down the edge, in the order they were pinned. Opening one docks it and
// puts away whatever was docked before it, so the page is never buried —
// unless a panel has been carried off its edge, which is how you ask for
// two at once.

/**
 * Opening one: it takes the docked place, and whatever was docked before
 * it is put away. A panel carried off its edge is left alone, which is how
 * two are had at once — by asking for it.
 */
function open(id: string, pins: Pin[]) {
  const mine = panelPose(id);
  if (mine.edge)
    for (const other of pins) {
      const otherId = panelIdOf(other);
      if (otherId === id) continue;
      const pose = panelPose(otherId);
      if (!pose.collapsed && pose.edge === mine.edge)
        setPanelPose(otherId, { collapsed: true });
    }
  setPanelPose(id, { collapsed: false });
}

export function PinnedPanels() {
  const pins = usePins();
  return (
    <>
      {/* The columns the tabs go in, one a side. */}
      <PanelStacks />
      {/* The room they take out of the page. */}
      <PanelRoom />
      {pins.map((pin) => (
        <PinnedPanel key={panelIdOf(pin)} pin={pin} pins={pins} />
      ))}
    </>
  );
}

function PinnedPanel({ pin, pins }: { pin: Pin; pins: Pin[] }) {
  // The panel draws its own tab when it is put away, so it is mounted
  // either way — what is drawn is the pose's business, not ours.
  if (pin.kind === "chat") return <ChatPanel pin={pin} pins={pins} />;
  // Records are not tenants yet.
  return null;
}

function ChatPanel({ pin, pins }: { pin: Pin; pins: Pin[] }) {
  const { t } = useTranslation();
  const { room, isLoading } = useChatRoom(pin.id);
  const untitled = t("chat.untitledRoom", "Untitled room");
  const name = room?.name || pin.title || untitled;

  // A room renamed somewhere else is renamed on its tab too.
  useEffect(() => {
    if (room?.name) renamePin("chat", pin.id, room.name);
  }, [room?.name, pin.id]);

  return (
    <Panel
      id={panelIdOf(pin)}
      title={name}
      icon={<MessageSquareText className="tiptap-button-icon" size={15} />}
      onClose={() => unpin("chat", pin.id)}
      onOpen={() => open(panelIdOf(pin), pins)}
    >
      {room ? (
        <RoomContent key={room.id} room={room} variant="panel" />
      ) : (
        <p className="folio-panel__empty">
          {isLoading
            ? t("chat.loading", "Loading…")
            : t("chat.roomGone", "This discussion is no longer here.")}
        </p>
      )}
    </Panel>
  );
}
