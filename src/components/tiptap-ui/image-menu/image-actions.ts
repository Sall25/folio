import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { OPEN_LIGHTBOX_EVENT } from "src/components/tiptap-node/image-node/image-lightbox";

// The image's own actions, shared by its menu rows and its toolbar.

export const imageOf = (editor: Editor) => {
  const { selection } = editor.state;
  return selection instanceof NodeSelection &&
    selection.node.type.name === "image"
    ? selection
    : null;
};

export const isImageMenu = (editor: Editor): boolean => !!imageOf(editor);

/** Opens the selected image's lightbox by firing an event on its wrapper;
 *  the image's own node view listens for it. */
export function openSelectedImage(editor: Editor): void {
  const selection = imageOf(editor);
  if (!selection) return;
  const dom = editor.view.nodeDOM(selection.from) as HTMLElement | null;
  const wrapper = dom?.matches("[data-image-wrapper]")
    ? dom
    : dom?.querySelector("[data-image-wrapper]");
  wrapper?.dispatchEvent(new Event(OPEN_LIGHTBOX_EVENT));
}

/** Downloads the selected image. */
export function downloadSelectedImage(editor: Editor): void {
  const node = imageOf(editor)?.node;
  if (!node?.attrs?.src) return;
  const a = document.createElement("a");
  a.href = node.attrs.src;
  a.download = node.attrs.alt || "image";
  a.target = "_blank";
  a.click();
}
