import { useCallback, useEffect, useRef, useState } from "react";
import {
  LIVE_CODE_MAX_HEIGHT,
  LIVE_CODE_MIN_HEIGHT,
} from "./live-code-node";

// Dragging the block's own edges.
//
// Two of them. The bar along the bottom sets how tall the block is in the
// page; the divider between the code and the result sets how the width is
// shared when both are shown. Both are the block's, not the person's: a
// lesson opens for everyone the size its author left it.
//
// The drag is written straight to the element, once a frame, and the page
// is written to once, when the pointer goes up. A size kept in the node's
// attributes is a document edit, and one per pointer move would put a few
// hundred of them in the page's history to drag a divider.

const MIN_SHARE = 20;
const MAX_SHARE = 80;

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

interface Options {
  canEdit: boolean;
  /** Opened over the page: the stage says how tall it is, not the block. */
  staged: boolean;
  height: number;
  codeSize: number;
  onCommit: (attrs: Record<string, unknown>) => void;
}

export interface LiveCodeSizing {
  /** What the block is drawn at right now. */
  style: { height?: number };
  /** How wide the code pane is, as a percentage of the pair. */
  share: number;
  /** The bar along the bottom. */
  tallerHandlers: HandleProps;
  /** The divider between the panes. */
  widerHandlers: HandleProps;
  dragging: boolean;
}

interface HandleProps {
  onPointerDown: (e: React.PointerEvent) => void;
  onPointerMove: (e: React.PointerEvent) => void;
  onPointerUp: (e: React.PointerEvent) => void;
  onPointerCancel: (e: React.PointerEvent) => void;
  onDoubleClick: () => void;
}

export function useLiveCodeSizing({
  canEdit,
  staged,
  height,
  codeSize,
  onCommit,
}: Options): LiveCodeSizing {
  // Found from the gesture: both handles sit inside the block, so the
  // element being dragged is one closest() away and nothing has to be
  // handed about to say which block this is.
  const box = useRef<HTMLElement | null>(null);
  const from = useRef<{ y: number; height: number; width: number } | null>(
    null,
  );
  const at = useRef({ height, share: codeSize });
  const frame = useRef<number | null>(null);
  const [dragging, setDragging] = useState(false);
  // While the pointer is down the panes are moved by writing to the
  // element; React hears about the new size once, when it goes up. So
  // there is nothing to hold here between the two.
  const share = codeSize;

  useEffect(() => {
    at.current.height = height;
  }, [height]);

  const paint = useCallback(() => {
    frame.current = null;
    const el = box.current;
    if (!el) return;
    el.style.height = `${at.current.height}px`;
    el.style.setProperty("--lc-code", `${at.current.share}%`);
  }, []);

  const ask = useCallback(() => {
    if (frame.current === null) frame.current = requestAnimationFrame(paint);
  }, [paint]);

  const stop = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  // A block deleted mid-drag, or a page navigated away from.
  useEffect(() => stop, [stop]);

  const begin = useCallback(
    (e: React.PointerEvent) => {
      if (!canEdit || e.button !== 0) return false;
      const el = (e.currentTarget as HTMLElement).closest<HTMLElement>(
        ".live-code",
      );
      if (!el) return false;
      box.current = el;
      const rect = el.getBoundingClientRect();
      from.current = { y: e.clientY, height: rect.height, width: rect.width };
      at.current = { height: rect.height, share };
      setDragging(true);
      const grip = e.currentTarget as HTMLElement;
      try {
        grip.setPointerCapture(e.pointerId);
      } catch {
        // A pointer already gone cannot be captured; the moves that do
        // arrive still move it.
      }
      e.preventDefault();
      e.stopPropagation();
      return true;
    },
    [canEdit, share],
  );

  const finish = useCallback(
    (e: React.PointerEvent, what: "height" | "share") => {
      const held = from.current;
      from.current = null;
      stop();
      setDragging(false);
      const grip = e.currentTarget as HTMLElement;
      if (grip.hasPointerCapture?.(e.pointerId))
        grip.releasePointerCapture(e.pointerId);
      if (!held) return;
      // One edit to the page, at the end of the gesture.
      if (what === "height") onCommit({ height: Math.round(at.current.height) });
      else onCommit({ codeSize: Math.round(at.current.share) });
    },
    [onCommit, stop],
  );

  const tallerHandlers: HandleProps = {
    onPointerDown: begin,
    onPointerMove: (e) => {
      const held = from.current;
      if (!held) return;
      at.current.height = clamp(
        held.height + (e.clientY - held.y),
        LIVE_CODE_MIN_HEIGHT,
        LIVE_CODE_MAX_HEIGHT,
      );
      ask();
    },
    onPointerUp: (e) => finish(e, "height"),
    onPointerCancel: (e) => finish(e, "height"),
    onDoubleClick: () => canEdit && onCommit({ height: 380 }),
  };

  const widerHandlers: HandleProps = {
    onPointerDown: begin,
    onPointerMove: (e) => {
      const held = from.current;
      const el = box.current;
      if (!held || !el) return;
      const rect = el.getBoundingClientRect();
      at.current.share = clamp(
        ((e.clientX - rect.left) / rect.width) * 100,
        MIN_SHARE,
        MAX_SHARE,
      );
      ask();
    },
    onPointerUp: (e) => finish(e, "share"),
    onPointerCancel: (e) => finish(e, "share"),
    onDoubleClick: () => canEdit && onCommit({ codeSize: 50 }),
  };

  return {
    // On the stage the panel says how tall it is; in the page the block does.
    style: staged ? {} : { height },
    share,
    tallerHandlers,
    widerHandlers,
    dragging,
  };
}
