import { useCallback, useRef } from "react";
import "./scroll-fog-mask.scss";

// Smoky edge fade for a scroll container: put `className="scroll-fog-mask"`
// on it and pass this callback as its ref. It sets data-fog-top while there
// is content scrolled out above and data-fog-bottom while there is more below,
// directly on the element — scrolling never re-renders anything.
//
//   const fogRef = useScrollFogMask();
//   <div className="scroll-fog-mask" ref={fogRef}>…</div>
function update(el: HTMLElement) {
  el.toggleAttribute("data-fog-top", el.scrollTop > 1);
  el.toggleAttribute(
    "data-fog-bottom",
    el.scrollTop + el.clientHeight < el.scrollHeight - 1,
  );
}

export function useScrollFogMask() {
  const cleanup = useRef<(() => void) | null>(null);

  return useCallback((el: HTMLElement | null) => {
    cleanup.current?.();
    cleanup.current = null;
    if (!el) return;

    const run = () => update(el);
    run();
    el.addEventListener("scroll", run, { passive: true });
    // The list grows and shrinks (sections open, search, new pages).
    const resize = new ResizeObserver(run);
    resize.observe(el);
    const mutation = new MutationObserver(run);
    mutation.observe(el, { childList: true, subtree: true });

    cleanup.current = () => {
      el.removeEventListener("scroll", run);
      resize.disconnect();
      mutation.disconnect();
    };
  }, []);
}
