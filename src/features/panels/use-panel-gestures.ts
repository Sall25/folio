import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  PANEL_LIMITS,
  setPanelPose,
  type PanelPose,
} from "./panel-pose";

// Carrying a panel, and stretching it.
//
// Both are written straight to the element, once a frame, and the store
// hears about them twice: when the gesture starts and when it ends. A
// panel that re-rendered on every pointer move would be rendering whatever
// it holds — a record list, a conversation, a block — to move a box.

/** How near a side counts as dropping it there. */
const DOCK = 48;
/** Kept this far inside the window, so it can always be picked up again. */
const MARGIN = 8;

export type Stretch = "width" | "height" | "both";

export interface PanelGestures {
  /** For the grip across its top. */
  carry: {
    onPointerDown: (e: React.PointerEvent) => void;
    onPointerMove: (e: React.PointerEvent) => void;
    onPointerUp: (e: React.PointerEvent) => void;
    onPointerCancel: (e: React.PointerEvent) => void;
    onDoubleClick: () => void;
  };
  /** For an edge or the corner. One set each, built once. */
  stretch: Record<
    Stretch,
    {
      onPointerDown: (e: React.PointerEvent) => void;
      onPointerMove: (e: React.PointerEvent) => void;
      onPointerUp: (e: React.PointerEvent) => void;
      onPointerCancel: (e: React.PointerEvent) => void;
    }
  >;
  /** Being carried. */
  moving: boolean;
  /** The side it would be dropped at, while it is being carried. */
  landing: "left" | "right" | null;
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

/** The panel a grip or a handle belongs to. */
function panelOf(e: React.PointerEvent): HTMLElement | null {
  return (e.currentTarget as HTMLElement).closest<HTMLElement>(".folio-panel");
}

export function usePanelGestures(id: string, pose: PanelPose): PanelGestures {
  // Found from the gesture rather than kept on a ref the panel hands over:
  // the grip and the handles are inside the panel, so the element being
  // carried is always one closest() away, and nothing has to be passed
  // about to say which box this is.
  const box = useRef<HTMLElement | null>(null);
  const held = useRef<{
    dx: number;
    dy: number;
    w: number;
    h: number;
    x: number;
    y: number;
  } | null>(null);
  const at = useRef({ x: pose.x, y: pose.y });
  const size = useRef({ width: pose.width, height: pose.height });
  const frame = useRef<number | null>(null);
  const [moving, setMoving] = useState(false);
  const [landing, setLanding] = useState<"left" | "right" | null>(null);

  const paint = useCallback(() => {
    frame.current = null;
    const el = box.current;
    if (!el) return;
    el.style.left = `${at.current.x}px`;
    el.style.top = `${at.current.y}px`;
    el.style.width = `${size.current.width}px`;
    el.style.height = `${size.current.height}px`;
  }, []);

  const ask = useCallback(() => {
    if (frame.current === null) frame.current = requestAnimationFrame(paint);
  }, [paint]);

  const stopPainting = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  // A panel can go mid-gesture: the selection it belongs to is cleared by a
  // keystroke, the page it was pinned from is closed.
  useEffect(() => stopPainting, [stopPainting]);

  const sideAt = useCallback((x: number, width: number) => {
    if (x < DOCK) return "left" as const;
    if (x + width > window.innerWidth - DOCK) return "right" as const;
    return null;
  }, []);

  // ── carrying ──────────────────────────────────────────────────────────
  const onCarryDown = useCallback((e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const el = panelOf(e);
    if (!el) return;
    box.current = el;
    // Not the buttons sitting in the grip.
    if ((e.target as HTMLElement).closest("button")) return;
    const rect = el.getBoundingClientRect();
    held.current = {
      dx: e.clientX - rect.left,
      dy: e.clientY - rect.top,
      w: rect.width,
      h: rect.height,
      x: rect.left,
      y: rect.top,
    };
    at.current = { x: rect.left, y: rect.top };
    size.current = { width: rect.width, height: rect.height };
    setMoving(true);
    const grip = e.currentTarget as HTMLElement;
    try {
      grip.setPointerCapture(e.pointerId);
    } catch {
      // A pointer already gone cannot be captured; the moves that do
      // arrive still move it.
    }
    e.preventDefault();
  }, []);

  const onCarryMove = useCallback(
    (e: React.PointerEvent) => {
      const from = held.current;
      if (!from) return;
      at.current = {
        x: clamp(
          e.clientX - from.dx,
          MARGIN,
          window.innerWidth - from.w - MARGIN,
        ),
        y: clamp(
          e.clientY - from.dy,
          MARGIN,
          window.innerHeight - from.h - MARGIN,
        ),
      };
      const side = sideAt(at.current.x, from.w);
      setLanding((was) => (was === side ? was : side));
      ask();
      e.preventDefault();
    },
    [ask, sideAt],
  );

  const onCarryUp = useCallback(
    (e: React.PointerEvent) => {
      const from = held.current;
      held.current = null;
      stopPainting();
      setMoving(false);
      setLanding(null);
      if (!from) return;
      const grip = e.currentTarget as HTMLElement;
      if (grip.hasPointerCapture?.(e.pointerId))
        grip.releasePointerCapture(e.pointerId);
      setPanelPose(id, {
        edge: sideAt(at.current.x, from.w),
        x: at.current.x,
        y: at.current.y,
      });
    },
    [id, sideAt, stopPainting],
  );

  // ── stretching ────────────────────────────────────────────────────────
  const handlesFor = useCallback(
    (what: Stretch) => ({
      onPointerDown: (e: React.PointerEvent) => {
        if (e.button !== 0) return;
        const el = panelOf(e);
        if (!el) return;
        box.current = el;
        const rect = el.getBoundingClientRect();
        held.current = {
          dx: e.clientX,
          dy: e.clientY,
          w: rect.width,
          h: rect.height,
          x: rect.left,
          y: rect.top,
        };
        at.current = { x: rect.left, y: rect.top };
        size.current = { width: rect.width, height: rect.height };
        const grab = e.currentTarget as HTMLElement;
        try {
          grab.setPointerCapture(e.pointerId);
        } catch {
          /* as above */
        }
        e.stopPropagation();
        e.preventDefault();
      },
      onPointerMove: (e: React.PointerEvent) => {
        const from = held.current;
        if (!from) return;
        // Stuck to the right, a panel grows leftwards: the edge it is
        // stuck to cannot move, so the pointer going left widens it.
        const pull = pose.edge === "right" ? -1 : 1;
        if (what !== "height")
          size.current.width = clamp(
            from.w + (e.clientX - from.dx) * pull,
            PANEL_LIMITS.minWidth,
            Math.min(PANEL_LIMITS.maxWidth, window.innerWidth - 2 * MARGIN),
          );
        if (what !== "width")
          size.current.height = clamp(
            from.h + (e.clientY - from.dy),
            PANEL_LIMITS.minHeight,
            Math.min(
              PANEL_LIMITS.maxHeight,
              window.innerHeight - from.y - MARGIN,
            ),
          );
        ask();
        e.preventDefault();
      },
      onPointerUp: (e: React.PointerEvent) => {
        const from = held.current;
        held.current = null;
        stopPainting();
        if (!from) return;
        const grab = e.currentTarget as HTMLElement;
        if (grab.hasPointerCapture?.(e.pointerId))
          grab.releasePointerCapture(e.pointerId);
        setPanelPose(id, {
          width: size.current.width,
          height: size.current.height,
        });
      },
      onPointerCancel: (e: React.PointerEvent) => {
        held.current = null;
        stopPainting();
        const grab = e.currentTarget as HTMLElement;
        if (grab.hasPointerCapture?.(e.pointerId))
          grab.releasePointerCapture(e.pointerId);
      },
    }),
    [ask, id, pose.edge, stopPainting],
  );

  // Built once rather than per render: a fresh set of handlers on every
  // render is both wasteful and a change to every element they sit on.
  const carry = useMemo(
    () => ({
      onPointerDown: onCarryDown,
      onPointerMove: onCarryMove,
      onPointerUp: onCarryUp,
      onPointerCancel: onCarryUp,
      // Back where it belongs, for one dropped somewhere unhelpful.
      onDoubleClick: () => setPanelPose(id, { edge: "right" }),
    }),
    [id, onCarryDown, onCarryMove, onCarryUp],
  );

  const stretch = useMemo(
    () => ({
      width: handlesFor("width"),
      height: handlesFor("height"),
      both: handlesFor("both"),
    }),
    [handlesFor],
  );

  return useMemo(
    () => ({ carry, stretch, moving, landing }),
    [carry, stretch, moving, landing],
  );
}
