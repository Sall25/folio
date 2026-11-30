import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { ROW_HEIGHT, type CellUnit } from "../../hooks/use-timeline-layout";

// Dragging a card.
//
// Sideways it moves the record's dates, a column at a time — an hour, a day,
// a week or a month, whichever the timeframe draws. Up and down it moves the
// record's row, which is the same move the drag handle makes on the table
// beside the grid, and ends in the same place (reorderRecord).
//
// One gesture does both: where a card is dropped is a date and a row, and
// asking for two drags to say that would be worse. Nothing is written until
// the drop, and a drag that ends where it began writes nothing at all.
//
// The card is also a link — clicking it opens the record — so a press only
// becomes a drag after a few pixels, and a press that became one swallows
// the click that follows it.

/** How far the pointer moves before a press counts as a drag, in pixels. */
const THRESHOLD = 4;

export interface BarDragState {
  /** Columns moved, snapped. Positive is later. */
  columns: number;
  /** Rows moved, snapped. Positive is further down. */
  rows: number;
}

interface Options {
  /** Where this record sits in the view's order. */
  index: number;
  /** How many records there are, so a drag cannot leave the list. */
  rowCount: number;
  /** The width of a column in this timeframe. */
  cellWidth: number;
  unit: CellUnit;
  /** Dragging is off while the view is locked or the card is being resized. */
  disabled?: boolean;
  /** The drop. Called once, with whatever actually changed. */
  onDrop: (state: BarDragState) => void;
}

export function useTimelineBarDrag({
  index,
  rowCount,
  cellWidth,
  disabled,
  onDrop,
}: Options) {
  const origin = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);
  // Where the card is being dragged to, and the box it is drawn in.
  //
  // Not state. A card carries its record's name and its properties, and
  // every one of those is a cell that would be rendered again on every
  // pointer move — a hundred times a second, to move a box that only needs
  // a transform. The move is written straight to the element instead, once
  // per frame, and React hears about the gesture twice: when it starts and
  // when it ends.
  const box = useRef<HTMLElement | null>(null);
  const at = useRef<BarDragState>({ columns: 0, rows: 0 });
  const frame = useRef<number | null>(null);
  const [dragging, setDragging] = useState(false);

  const paint = () => {
    frame.current = null;
    const el = box.current;
    if (!el) return;
    const { columns, rows } = at.current;
    el.style.transform = `translate(${columns * cellWidth}px, ${rows * ROW_HEIGHT}px)`;
  };

  const stopPainting = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };

  // A card unmounted mid-drag — a filter changing underneath, a view
  // switching — leaves a frame booked against an element that has gone.
  useEffect(() => stopPainting, []);

  /** Snapped to columns and rows, and kept inside the list. */
  const stateAt = (e: { clientX: number; clientY: number }): BarDragState => {
    const from = origin.current;
    if (!from) return { columns: 0, rows: 0 };
    const rows = Math.round((e.clientY - from.y) / ROW_HEIGHT);
    return {
      columns: Math.round((e.clientX - from.x) / cellWidth),
      rows: Math.max(-index, Math.min(rowCount - 1 - index, rows)),
    };
  };

  function onPointerDown(e: ReactPointerEvent) {
    // The right edge resizes; a cell in the card's property row is its own
    // control; the left button only.
    if (disabled || e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest(".db-tl-bar__resize-handle, .db-tl-bar__props")) return;
    origin.current = { x: e.clientX, y: e.clientY };
    moved.current = false;
    // No pointer capture here. While an element holds the pointer, the
    // click that follows is delivered to THAT element — so capturing on
    // the way down sent every click to this box and the card inside it,
    // which is what opens the record, never saw one. The capture is taken
    // below, once the press has turned into a drag and there is no click
    // left to deliver.
  }

  function onPointerMove(e: ReactPointerEvent) {
    const from = origin.current;
    if (!from) return;
    if (
      !moved.current &&
      Math.abs(e.clientX - from.x) < THRESHOLD &&
      Math.abs(e.clientY - from.y) < THRESHOLD
    )
      return;
    const el = e.currentTarget as HTMLElement;
    if (!moved.current) {
      moved.current = true;
      box.current = el;
      // The one render the gesture costs: it is what puts the ring on the
      // card and marks its row in the table beside the grid.
      setDragging(true);
      // Now that it is a drag, the pointer belongs to this card: it keeps
      // receiving moves after it has been dragged off itself, and the drop
      // still arrives if it ends somewhere else entirely.
      if (typeof el.setPointerCapture === "function") {
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // A pointer that is already gone cannot be captured; the drag
          // still works from the events that do arrive.
        }
      }
    }
    // The caret has no business here: this is a card, not text.
    e.preventDefault();
    at.current = stateAt(e);
    // One paint per frame, whatever the pointer's rate: a trackpad can
    // report faster than the screen can draw.
    if (frame.current === null) frame.current = requestAnimationFrame(paint);
  }

  function onPointerUp(e: ReactPointerEvent) {
    const was = moved.current;
    const state = stateAt(e);
    origin.current = null;
    stopPainting();
    // The card goes back to being placed by its dates: the drop writes
    // them, and until they land the bar is held where it was put
    // (timeline-bar.tsx).
    if (box.current) box.current.style.transform = "";
    box.current = null;
    at.current = { columns: 0, rows: 0 };
    if (was) setDragging(false);
    if (!was) return;
    if (state.columns !== 0 || state.rows !== 0) onDrop(state);
  }

  function onClickCapture(e: ReactPointerEvent | React.MouseEvent) {
    // The click that ends a drag is not a click on the card.
    if (!moved.current) return;
    moved.current = false;
    e.preventDefault();
    e.stopPropagation();
  }

  return {
    isDragging: dragging,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
      onClickCapture,
    },
  };
}
