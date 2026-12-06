import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useEditorState, type Editor } from "@tiptap/react";

const TITLE = 'h1[data-type="title"]';
// How far above the title the pointer still counts as "on the page header":
// the row (and the page icon, when there is one) sit in that band.
const BAND_ABOVE = 56;
const GAP = 4;

// An editor that has not been mounted yet has no view: reading `view.dom` or
// `isEditable` throws ("The editor view is not available") instead of
// returning nothing. This runs on the first render, before the editor is in
// the page (a page full of node views takes longer to mount), so every read
// goes through these.
function viewDom(editor: Editor | null): HTMLElement | null {
  try {
    return editor && !editor.isDestroyed ? editor.view.dom : null;
  } catch {
    return null;
  }
}

function canEdit(editor: Editor | null): boolean {
  try {
    return !!editor && !editor.isDestroyed && editor.isEditable;
  } catch {
    return false;
  }
}

/**
 * Holds the "Add icon / Add cover / Comment" row just above the page title.
 * It shows while the pointer is over the title or the band above it, while
 * the title has the caret, and while its icon picker is open — and fades
 * otherwise. It takes no room in the page: the title's top margin is the
 * space it fills.
 *
 * The row lives INSIDE the editor's own container (a portal), placed from
 * the title's position relative to that container. Both rects are read in
 * the same frame, so whatever offsets the page from the window (the desktop
 * app's title bar, a transformed pane, a scroller) cancels out. Placing it
 * from window coordinates put it on top of the title there.
 */
export function TitleActionsAnchor({
  editor,
  pinned = false,
  children,
}: {
  editor: Editor | null;
  /** Keep it shown (an open picker). */
  pinned?: boolean;
  children: ReactNode;
}) {
  const focused = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      try {
        return !!e?.isFocused && !!e.isActive("title");
      } catch {
        return false;
      }
    },
  });
  const [hovered, setHovered] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const visible = hovered || focused || pinned;

  // The editor's container is the row's positioning context. The row mounts
  // into a node of its OWN inside it, never into the container itself: the
  // editor moves its DOM in and out of that container, and React could not
  // remove a portal's children from a node it doesn't own ("removeChild:
  // not a child of this node" when switching pages).
  useEffect(() => {
    let frame = 0;
    let undo: (() => void) | undefined;
    const mountIn = (parent: HTMLElement) => {
      const before = parent.style.position;
      if (getComputedStyle(parent).position === "static") {
        parent.style.setProperty("position", "relative");
      }
      const mount = document.createElement("div");
      mount.style.cssText =
        "position:absolute;top:0;left:0;width:0;height:0;pointer-events:none";
      parent.appendChild(mount);
      setHost(mount);
      return () => {
        setHost(null);
        mount.remove();
        parent.style.setProperty("position", before);
      };
    };
    // The editor may not be in the page yet: look again each frame (a couple
    // of seconds at most) until its container is there. Always from a frame
    // callback, never the effect body.
    const attach = (tries: number) => {
      const parent = viewDom(editor)?.parentElement ?? null;
      if (parent) undo = mountIn(parent);
      else if (tries > 0)
        frame = requestAnimationFrame(() => attach(tries - 1));
    };
    frame = requestAnimationFrame(() => attach(120));
    return () => {
      cancelAnimationFrame(frame);
      undo?.();
    };
  }, [editor]);

  // Follow the title while the row is up (a cover loads, a panel animates in,
  // the title wraps…). One frame, two rects, no state.
  useEffect(() => {
    if (!visible || !host || !editor) return;
    let frame = 0;
    const place = () => {
      const row = rowRef.current;
      const title = viewDom(editor)?.querySelector<HTMLElement>(TITLE);
      if (row && title) {
        const t = title.getBoundingClientRect();
        const h = host.getBoundingClientRect();
        row.style.left = `${t.left - h.left}px`;
        row.style.top = `${t.top - h.top}px`;
      }
      frame = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [visible, host, editor]);

  // Pointer over the title, or the band above it, or the row itself.
  useEffect(() => {
    if (!editor) return;
    const onMove = (e: PointerEvent) => {
      const title = viewDom(editor)?.querySelector<HTMLElement>(TITLE);
      if (!title) return setHovered(false);
      const r = title.getBoundingClientRect();
      const onRow = !!rowRef.current?.contains(e.target as Node);
      const onHeader =
        e.clientY >= r.top - BAND_ABOVE &&
        e.clientY <= r.bottom &&
        e.clientX >= r.left - 8 &&
        e.clientX <= r.right + 8;
      setHovered(onRow || onHeader);
    };
    document.addEventListener("pointermove", onMove);
    return () => document.removeEventListener("pointermove", onMove);
  }, [editor]);

  if (!host || !canEdit(editor)) return null;

  return createPortal(
    <div
      ref={rowRef}
      contentEditable={false}
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        // Its containing block (the mount node) is 0 wide: without this the
        // row shrinks to nothing and its labels wrap and clip.
        width: "max-content",
        whiteSpace: "nowrap",
        // Its own bottom edge sits GAP above the title's top: no height to
        // measure.
        translate: `0 calc(-100% - ${GAP}px)`,
        zIndex: 5,
        opacity: visible ? 1 : 0,
        pointerEvents: visible ? "auto" : "none",
        transition: "opacity 0.15s ease",
      }}
    >
      {children}
    </div>,
    host,
  );
}
