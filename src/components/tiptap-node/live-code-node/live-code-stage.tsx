import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { X } from "src/components/icons";

// The block, opened over the page.
//
// The same bargain the image lightbox makes — a dark backdrop, Escape, a
// click on the dark, a way out at the top right — for a block that is a
// window onto something bigger than the column it sits in. A lesson's code
// is a file squeezed into a paragraph's width; this gives it the screen for
// as long as it is wanted, and gives it back.
//
// WHY IT IS PORTALLED
//
// Staying in place and going `position: fixed` does not work here: the
// editor is `contain: layout style`, and layout containment makes it the
// containing block for every fixed descendant. A block that tried it
// stayed in its column, trapped in the editor's stacking context, under
// the very backdrop meant to be behind it. The browser's own fullscreen
// has the same trouble from the other side — it hands the element the
// screen but not a layout, which is how the code ended up taller than the
// window with nothing to scroll.

export function LiveCodeStage({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Caught on the way down and stopped: Escape here must not also
      // clear the editor's selection underneath.
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  // The page behind does not scroll while the stage is up.
  useEffect(() => {
    if (!open) return;
    const held = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = held;
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="live-code-stage"
      role="dialog"
      aria-modal="true"
      aria-label={t("liveCode.title")}
      contentEditable={false}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        // The dark, not the block standing on it.
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <button
        type="button"
        className="live-code-stage__close"
        aria-label={t("liveCode.close")}
        title={t("liveCode.close")}
        onClick={onClose}
      >
        <X size={16} />
      </button>
      <div className="live-code-stage__box">{children}</div>
    </div>,
    document.body,
  );
}
