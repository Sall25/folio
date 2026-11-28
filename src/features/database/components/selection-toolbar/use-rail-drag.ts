import { useCallback, useEffect, useRef, useState } from "react";
import {
  setSelectionRailPose,
  type SelectionRailPose,
} from "../../utils/selection-bar-place";

// Moving the rail.
//
// A panel beside the records is a panel over some of them, so it has to be
// movable — picked up by its grip, dropped anywhere, and stuck back to a
// side by dropping it near one. Which side it is stuck to is the side it
// puts itself away at, so moving it is also how its tab is placed.
//
// The move is written straight to the element, once a frame, and the store
// hears about it twice: when the gesture starts and when it ends. A panel
// that re-rendered on every pointer move would be re-rendering the record
// list, the property chips and every value in them, to move a box.

/** How near a side counts as dropping it there. */
const DOCK = 48;
/** Kept this far inside the window, so it can always be picked up again. */
const MARGIN = 8;

export interface RailDrag {
  /** On the grip. */
  handlers: {
    onPointerDown: (e: React.PointerEvent) => void;
    onPointerMove: (e: React.PointerEvent) => void;
    onPointerUp: (e: React.PointerEvent) => void;
    onPointerCancel: (e: React.PointerEvent) => void;
    onDoubleClick: () => void;
  };
  /** The panel itself, so the gesture can move it. */
  ref: (el: HTMLElement | null) => void;
  /** Being carried: the panel stops animating and the landing shows. */
  moving: boolean;
  /** The side it would be dropped at, while it is being carried. */
  landing: "left" | "right" | null;
}

export function useRailDrag(pose: SelectionRailPose): RailDrag {
  const box = useRef<HTMLElement | null>(null);
  const from = useRef<{
    dx: number;
    dy: number;
    w: number;
    h: number;
  } | null>(null);
  const at = useRef({ x: pose.x, y: pose.y });
  const frame = useRef<number | null>(null);
  const [moving, setMoving] = useState(false);
  const [landing, setLanding] = useState<"left" | "right" | null>(null);

  const paint = useCallback(() => {
    frame.current = null;
    const el = box.current;
    if (!el) return;
    el.style.left = `${at.current.x}px`;
    el.style.top = `${at.current.y}px`;
  }, []);

  const stopPainting = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  // The panel can be unmounted mid-gesture: the selection it belongs to is
  // cleared by a keystroke, or the view is switched underneath it.
  useEffect(() => stopPainting, [stopPainting]);

  const sideAt = useCallback((x: number, width: number) => {
    if (x < DOCK) return "left" as const;
    if (x + width > window.innerWidth - DOCK) return "right" as const;
    return null;
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      const el = box.current;
      if (!el) return;
      // Not the buttons sitting in the grip beside the dots.
      if ((e.target as HTMLElement).closest("button")) return;
      const rect = el.getBoundingClientRect();
      from.current = {
        dx: e.clientX - rect.left,
        dy: e.clientY - rect.top,
        w: rect.width,
        h: rect.height,
      };
      at.current = { x: rect.left, y: rect.top };
      // It keeps the size it had while it was docked, so it does not
      // change shape under the pointer.
      el.style.height = `${rect.height}px`;
      setMoving(true);
      const grip = e.currentTarget as HTMLElement;
      if (typeof grip.setPointerCapture === "function") {
        try {
          grip.setPointerCapture(e.pointerId);
        } catch {
          // A pointer already gone cannot be captured; the moves that do
          // arrive still move it.
        }
      }
      e.preventDefault();
    },
    [],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const held = from.current;
      if (!held) return;
      const x = Math.max(
        MARGIN,
        Math.min(e.clientX - held.dx, window.innerWidth - held.w - MARGIN),
      );
      const y = Math.max(
        MARGIN,
        Math.min(e.clientY - held.dy, window.innerHeight - held.h - MARGIN),
      );
      at.current = { x, y };
      const side = sideAt(x, held.w);
      setLanding((was) => (was === side ? was : side));
      if (frame.current === null)
        frame.current = requestAnimationFrame(paint);
      e.preventDefault();
    },
    [paint, sideAt],
  );

  const drop = useCallback(
    (e: React.PointerEvent) => {
      const held = from.current;
      from.current = null;
      stopPainting();
      setMoving(false);
      setLanding(null);
      const el = box.current;
      if (el) el.style.height = "";
      if (!held) return;
      const grip = e.currentTarget as HTMLElement;
      if (
        typeof grip.hasPointerCapture === "function" &&
        grip.hasPointerCapture(e.pointerId)
      )
        grip.releasePointerCapture(e.pointerId);
      setSelectionRailPose({
        edge: sideAt(at.current.x, held.w),
        x: at.current.x,
        y: at.current.y,
      });
    },
    [sideAt, stopPainting],
  );

  return {
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: drop,
      onPointerCancel: drop,
      // Back where it belongs, for a panel dropped somewhere unhelpful.
      onDoubleClick: () => setSelectionRailPose({ edge: "right" }),
    },
    ref: (el) => {
      box.current = el;
    },
    moving,
    landing,
  };
}
