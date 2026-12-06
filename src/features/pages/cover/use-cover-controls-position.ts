import { useEffect, useState } from "react";

// Where the controls sit: the cover's top-right corner, read from the cover
// itself and kept up to date while the controls are up (the page scrolls, the
// window resizes). They are portaled to <body> and fixed, so a position taken
// from the window alone put them at the window's corner, outside a centered
// page's own frame.
/** The part of `el` that can be seen: its box cut by every ancestor that
 *  clips (a modal, a scroller). A cover is often laid out wider than the pane
 *  that shows it (page-wide widths), so its own right edge can lie far outside
 *  the frame the person sees. A scrollbar is not part of the clip. */
function visibleRect(el: HTMLElement) {
  const box = el.getBoundingClientRect();
  let { top, right } = box;
  for (
    let p = el.parentElement;
    p && p !== document.body && p !== document.documentElement;
    p = p.parentElement
  ) {
    const cs = getComputedStyle(p);
    if (!/(auto|scroll|hidden|clip)/.test(cs.overflowX + cs.overflowY))
      continue;
    const pr = p.getBoundingClientRect();
    right = Math.min(right, pr.left + p.clientLeft + p.clientWidth);
    top = Math.max(top, pr.top + p.clientTop);
  }
  return { top, right };
}

export function useCoverControlsPosition(
  containerRef: React.RefObject<HTMLElement | null>,
  active: boolean,
) {
  const [pos, setPos] = useState({ top: 60, right: 20 });
  useEffect(() => {
    if (!active) return;
    const measure = () => {
      const el = containerRef.current;
      if (!el) return;
      const r = visibleRect(el);
      const next = {
        top: Math.max(8, Math.round(r.top + 12)),
        right: Math.max(8, Math.round(window.innerWidth - r.right + 12)),
      };
      setPos((cur) =>
        cur.top === next.top && cur.right === next.right ? cur : next,
      );
    };
    const frame = requestAnimationFrame(measure);
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [containerRef, active]);
  return pos;
}
