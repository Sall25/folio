import { useEffect, useLayoutEffect, useRef } from "react";
import {
  useEditorLayoutActions,
  useEditorLayoutState,
  useEditorLayoutTransient,
} from "src/features/shell/context/editor-layout-context";
import { useLayoutMode } from "src/features/shell/hooks/use-layout-mode";
import { RAIL_WIDTH, roomPush, useRoomTaken } from "./panel-room";

/** The least the page may be left with before the sidebar gives way. */
export const MIN_PAGE_WIDTH = 880;

/** A little longer than the slide itself (panel.scss). */
const SETTLE_MS = 260;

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

  const first = useRef(true);
  useLayoutEffect(() => {
    const root = document.documentElement;
    // The page slides to its new place when a panel arrives or leaves, not
    // on a first load, and not on every other change of its size.
    let settle = 0;
    if (!first.current) {
      root.setAttribute("data-panel-settling", "");
      settle = window.setTimeout(
        () => root.removeAttribute("data-panel-settling"),
        SETTLE_MS,
      );
    }
    first.current = false;
    root.style.setProperty("--folio-panel-push", `${push}px`);
    root.style.setProperty(
      "--folio-rail-right",
      `${room.tabs > 0 ? RAIL_WIDTH : 0}px`,
    );
    return () => {
      window.clearTimeout(settle);
      root.removeAttribute("data-panel-settling");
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
