import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useEditorState, type Editor } from "@tiptap/react";

const TITLE = 'h1[data-type="title"]';
// How far above the title the pointer still counts as "on the page header":
// the row (and the page icon, when there is one) sit in that band.
const BAND_ABOVE = 56;
const GAP = 4;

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
    selector: ({ editor: e }) => !!e?.isFocused && !!e.isActive("title"),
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
    const parent = editor?.view.dom.parentElement ?? null;
    if (!parent) return;
    const before = parent.style.position;
    if (getComputedStyle(parent).position === "static") {
      parent.style.setProperty("position", "relative");
    }
    const mount = document.createElement("div");
    mount.style.cssText =
      "position:absolute;top:0;left:0;width:0;height:0;pointer-events:none";
    parent.appendChild(mount);
    // Set from a frame callback, not the effect body: the portal mounts one
    // frame later, which no one sees (the row starts hidden).
    const frame = requestAnimationFrame(() => setHost(mount));
    return () => {
      cancelAnimationFrame(frame);
      setHost(null);
      mount.remove();
      parent.style.setProperty("position", before);
    };
  }, [editor]);

  // Follow the title while the row is up (a cover loads, a panel animates in,
  // the title wraps…). One frame, two rects, no state.
  useEffect(() => {
    if (!visible || !host || !editor || editor.isDestroyed) return;
    let frame = 0;
    const place = () => {
      const row = rowRef.current;
      const title = editor.view.dom.querySelector<HTMLElement>(TITLE);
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
    if (!editor || editor.isDestroyed) return;
    const onMove = (e: PointerEvent) => {
      const title = editor.view.dom.querySelector<HTMLElement>(TITLE);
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

  if (!editor || !editor.isEditable || !host) return null;

  return createPortal(
    <div
      ref={rowRef}
      contentEditable={false}
      style={{
        position: "absolute",
        left: 0,
        top: 0,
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
