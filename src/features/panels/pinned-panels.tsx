import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, MessageSquareText } from "src/components/icons";
import { useChatRoom } from "src/hooks/use-chat";
import { RoomContent } from "../chat/chat-room-view";
import { Panel } from "./panel";
import { panelPose, setPanelPose, usePanelPose } from "./panel-pose";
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
      <PanelStack pins={pins} />
      {pins.map((pin) => (
        <PinnedPanel key={panelIdOf(pin)} pin={pin} />
      ))}
    </>
  );
}

/** The tabs: what is pinned and put away, down the side it was left at. */
function PanelStack({ pins }: { pins: Pin[] }) {
  if (pins.length === 0) return null;
  return createPortal(
    <>
      <div className="folio-panel-stack" data-edge="right">
        {pins.map((pin) => (
          <StackTab
            key={panelIdOf(pin)}
            pin={pin}
            pins={pins}
            edge="right"
          />
        ))}
      </div>
      <div className="folio-panel-stack" data-edge="left">
        {pins.map((pin) => (
          <StackTab key={panelIdOf(pin)} pin={pin} pins={pins} edge="left" />
        ))}
      </div>
    </>,
    document.body,
  );
}

function StackTab({
  pin,
  pins,
  edge,
}: {
  pin: Pin;
  pins: Pin[];
  edge: "left" | "right";
}) {
  const id = panelIdOf(pin);
  const pose = usePanelPose(id);
  // A loose panel's tab goes to the side it is nearest, so nothing is ever
  // put away on the far side of the screen from where it was.
  const side =
    pose.edge ??
    (pose.x + pose.width / 2 < window.innerWidth / 2 ? "left" : "right");
  if (!pose.collapsed || side !== edge) return null;

  return (
    <button
      type="button"
      className="folio-panel-tab folio-panel-tab--stacked"
      data-edge={edge}
      contentEditable={false}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => open(id, pins)}
      title={pin.title ?? pin.id}
    >
      {edge === "left" ? (
        <ChevronRight className="tiptap-button-icon" size={15} />
      ) : (
        <ChevronLeft className="tiptap-button-icon" size={15} />
      )}
      <MessageSquareText className="tiptap-button-icon" size={15} />
      <span>{pin.title ?? pin.id}</span>
    </button>
  );
}

function PinnedPanel({ pin }: { pin: Pin }) {
  const pose = usePanelPose(panelIdOf(pin));
  if (pose.collapsed) return null;
  if (pin.kind === "chat") return <ChatPanel pin={pin} />;
  // Blocks and records are not tenants yet.
  return null;
}

function ChatPanel({ pin }: { pin: Pin }) {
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
      inStack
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
