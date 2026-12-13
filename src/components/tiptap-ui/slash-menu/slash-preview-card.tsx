import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const GAP = 8;
const MARGIN = 8;

/**
 * The card beside the slash menu with a picture of the highlighted block and
 * what it does. Fixed to the viewport, to the right of the menu (the left
 * when there's no room), level with the row.
 */
export function SlashPreviewCard({
  getAnchor,
  getMenu,
  art,
  description,
  tick,
}: {
  /** The highlighted row, and the menu itself. */
  getAnchor: () => HTMLElement | null;
  getMenu: () => HTMLElement | null;
  art: ReactNode | null;
  description?: string;
  /** Changes when the list scrolled, so the card follows its row. */
  tick: number;
}) {
  const [card, setCard] = useState<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  // Moving between rows glides; the first placement doesn't.
  const [glide, setGlide] = useState(false);
  useEffect(() => {
    if (!pos) return;
    const raf = requestAnimationFrame(() => setGlide(true));
    return () => cancelAnimationFrame(raf);
  }, [pos]);

  useLayoutEffect(() => {
    const anchor = getAnchor();
    const menu = getMenu();
    if (!card || !anchor || !menu) return;
    const row = anchor.getBoundingClientRect();
    const box = menu.getBoundingClientRect();
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    const room = window.innerWidth - box.right - GAP - MARGIN;
    const left =
      room >= w ? box.right + GAP : Math.max(MARGIN, box.left - GAP - w);
    // Level with the row, but never past the menu's own top and bottom (a
    // row scrolled out of view must not take the card with it), and inside
    // the screen.
    const lowest = Math.max(box.top, box.bottom - h);
    const top = Math.min(
      Math.max(MARGIN, Math.min(Math.max(row.top, box.top), lowest)),
      Math.max(MARGIN, window.innerHeight - h - MARGIN),
    );
    // Measuring the DOM, then placing the card: what a layout effect is for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPos((p) => (p && p.left === left && p.top === top ? p : { left, top }));
  }, [card, getAnchor, getMenu, art, description, tick]);

  return createPortal(
    <div
      ref={setCard}
      className="slash-preview"
      data-glide={glide || undefined}
      role="tooltip"
      style={{
        left: pos?.left ?? 0,
        top: pos?.top ?? 0,
        visibility: pos ? "visible" : "hidden",
      }}
    >
      {art && <div className="slash-preview__art">{art}</div>}
      {description && <div className="slash-preview__desc">{description}</div>}
    </div>,
    document.body,
  );
}
