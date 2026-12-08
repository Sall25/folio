// The small panels an image opens under itself (src/components/tiptap-ui/
// image-bubble): where its link goes, and its alt text. Whatever asks for one
// — the image's menu, Ctrl+K on a selected image — fires this event on the
// window and the image's toolbar opens it, so none of them has to reach the
// toolbar's state.

export type ImagePanel = "link" | "alt";

export const OPEN_IMAGE_PANEL_EVENT = "folio:image-panel";

export function requestImagePanel(panel: ImagePanel): void {
  window.dispatchEvent(
    new CustomEvent<ImagePanel>(OPEN_IMAGE_PANEL_EVENT, { detail: panel }),
  );
}
