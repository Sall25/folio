import { useEffect, useRef } from "react";
import {
  useEditorLayoutActions,
  useEditorLayoutState,
  useEditorLayoutTransient,
} from "src/features/shell/context/editor-layout-context";
import { useLayoutMode } from "src/features/shell/hooks/use-layout-mode";
import { RAIL_WIDTH, roomPush, useRoomTaken } from "./panel-room";

/** The least the page may be left with before the sidebar gives way. */
export const MIN_PAGE_WIDTH = 880;

// Making the room.
//
// Mounted once, with the panels' host. It writes what the panels are using
// onto the document (the page's area leaves that much on its right, and a
// docked panel stops short of the rail), and when what is left would run
// the page under the sidebar it puts the sidebar away — and brings it
// back, if it was the one that put it away, once there is room again.
export function PanelRoom() {
  const room = useRoomTaken();
  const push = roomPush(room);
  const { mode } = useLayoutMode();
  const { collapsed } = useEditorLayoutState();
  const { onCollapsedChange } = useEditorLayoutActions();
  const { expandedWidth } = useEditorLayoutTransient();
  const mine = useRef(false);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--folio-panel-push", `${push}px`);
    root.style.setProperty(
      "--folio-rail-right",
      `${room.tabs > 0 ? RAIL_WIDTH : 0}px`,
    );
    return () => {
      root.style.removeProperty("--folio-panel-push");
      root.style.removeProperty("--folio-rail-right");
    };
  }, [push, room.tabs]);

  useEffect(() => {
    // A sidebar opened by hand is the person's again.
    if (!collapsed) mine.current = false;
    if (mode !== "desktop") return;

    const settle = () => {
      const left = collapsed ? 0 : expandedWidth;
      if (
        !collapsed &&
        push > 0 &&
        window.innerWidth - left - push < MIN_PAGE_WIDTH
      ) {
        mine.current = true;
        onCollapsedChange(true);
      } else if (
        collapsed &&
        mine.current &&
        window.innerWidth - expandedWidth - push >= MIN_PAGE_WIDTH
      ) {
        mine.current = false;
        onCollapsedChange(false);
      }
    };
    settle();
    window.addEventListener("resize", settle);
    return () => window.removeEventListener("resize", settle);
  }, [collapsed, expandedWidth, mode, onCollapsedChange, push]);

  return null;
}
