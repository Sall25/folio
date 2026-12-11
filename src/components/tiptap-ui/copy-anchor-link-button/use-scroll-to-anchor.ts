// Takes the page to the block a "Copy link to block" link points at (#id):
// scrolls it to the top of the view and flashes it. Runs when the page opens
// with that hash, when the page changes, and when the hash itself changes.
//
// The block may not be there yet (the page is still syncing), and the page
// keeps growing under it for a moment (images, databases and embeds loading),
// so after the first scroll it is put back in place a few times, until the
// person scrolls or clicks themselves.
import { useEffect } from "react";
import type { Editor } from "@tiptap/react";

import "./use-scroll-to-anchor.scss";

interface Options {
  editor: Editor | null;
  /** Changes with the page, so a link to a block on another page works. */
  pageKey?: string | number | null;
  /** How long to wait for the block to appear (ms). */
  timeout?: number;
}

// Where the block ends up, as seen from the top of the scroll area.
const SETTLE_MS = [0, 120, 350, 800, 1500];
const HIGHLIGHT_MS = 1800;

function findNodePosByAnchorId(editor: Editor, id: string): number | null {
  let foundPos: number | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (foundPos !== null) return false;
    if (node.attrs?.id === id) {
      foundPos = pos;
      return false;
    }
  });
  return foundPos;
}

/** The block's own element (not the editor it is inside of). */
function blockElement(editor: Editor, pos: number): HTMLElement | null {
  const dom = editor.view.nodeDOM(pos);
  if (dom instanceof HTMLElement) return dom;
  return dom?.parentElement ?? null;
}

export function useScrollToAnchor({
  editor,
  pageKey = null,
  timeout = 10000,
}: Options) {
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;

    let cleanup: (() => void) | null = null;
    let waiting: (() => void) | null = null;

    const run = () => {
      cleanup?.();
      waiting?.();
      cleanup = null;
      waiting = null;

      let id = "";
      try {
        id = decodeURIComponent(window.location.hash.slice(1));
      } catch {
        return;
      }
      // "#view=…" only picks a database view.
      if (!id || id.startsWith("view=")) return;

      const scrollTo = (el: HTMLElement) => {
        el.classList.add("anchor-target");
        el.scrollIntoView({ behavior: "auto", block: "start" });
      };

      const start = (el: HTMLElement) => {
        const timers: ReturnType<typeof setTimeout>[] = [];
        let stopped = false;

        const stop = () => {
          if (stopped) return;
          stopped = true;
          timers.forEach(clearTimeout);
          el.classList.remove("anchor-target");
          for (const type of ["wheel", "touchstart", "pointerdown"] as const) {
            window.removeEventListener(type, stop, true);
          }
          window.removeEventListener("keydown", stop, true);
        };
        // The person scrolling, clicking or typing takes over.
        for (const type of ["wheel", "touchstart", "pointerdown"] as const) {
          window.addEventListener(type, stop, { passive: true, capture: true });
        }
        window.addEventListener("keydown", stop, true);

        SETTLE_MS.forEach((ms) =>
          timers.push(
            setTimeout(() => {
              if (!stopped && el.isConnected) scrollTo(el);
            }, ms),
          ),
        );
        timers.push(setTimeout(stop, SETTLE_MS[SETTLE_MS.length - 1] + 50));

        el.classList.add("anchor-highlight");
        timers.push(
          setTimeout(
            () => el.classList.remove("anchor-highlight"),
            HIGHLIGHT_MS,
          ),
        );

        cleanup = () => {
          stop();
          el.classList.remove("anchor-highlight");
        };
      };

      const tryFind = (): boolean => {
        if (editor.isDestroyed) return true;
        const pos = findNodePosByAnchorId(editor, id);
        if (pos === null) return false;
        const el = blockElement(editor, pos);
        if (!el) return false;
        start(el);
        return true;
      };

      if (tryFind()) return;

      // Not there yet: look again as the page's content arrives.
      const onUpdate = () => {
        if (tryFind()) stopWaiting();
      };
      const giveUp = setTimeout(() => stopWaiting(), timeout);
      const stopWaiting = () => {
        clearTimeout(giveUp);
        editor.off("update", onUpdate);
        waiting = null;
      };
      editor.on("update", onUpdate);
      waiting = stopWaiting;
    };

    run();
    window.addEventListener("hashchange", run);
    return () => {
      window.removeEventListener("hashchange", run);
      cleanup?.();
      waiting?.();
    };
  }, [editor, pageKey, timeout]);
}
