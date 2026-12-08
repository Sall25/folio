"use client";

import { useCallback } from "react";
import type { NodeViewProps } from "@tiptap/react";
import { NodeViewWrapper } from "@tiptap/react";
import { focusNextNode, isValidPosition } from "src/lib/tiptap-utils";
import { ImageUploadCard, type InsertedImage } from "./image-upload-card";

// The empty image block: shows the upload card, then replaces itself with
// the images that were uploaded, linked or picked.
export const ImageUploadNodeView: React.FC<NodeViewProps> = (props) => {
  const { accept, limit, maxSize } = props.node.attrs;
  const { editor, getPos, node, extension } = props;

  const insertImages = useCallback(
    (images: InsertedImage[]) => {
      const pos = getPos();
      if (!isValidPosition(pos)) return;

      const replaceAttrs = node.attrs._replaceAttrs ?? {};

      // A replacement keeps the old image's width, alignment and caption, but
      // not its alt text or measured size: those describe the old picture.
      const imageNodes = images.map((image) => ({
        type: "image",
        attrs: {
          ...replaceAttrs,
          src: image.src,
          alt: image.alt ?? "",
          naturalWidth: null,
          naturalHeight: null,
          ...(image.caption
            ? { caption: image.caption, showCaption: true }
            : {}),
        },
      }));

      editor
        .chain()
        .focus()
        .deleteRange({ from: pos, to: pos + node.nodeSize })
        .insertContentAt(pos, imageNodes)
        .run();

      focusNextNode(editor);
    },
    [editor, getPos, node],
  );

  // Replacing an image: closing the card puts the old one back.
  const replaceAttrs = node.attrs._replaceAttrs;
  const cancelReplace = useCallback(() => {
    const pos = getPos();
    if (!isValidPosition(pos) || !replaceAttrs) return;
    editor
      .chain()
      .focus()
      .insertContentAt(
        { from: pos, to: pos + node.nodeSize },
        { type: "image", attrs: replaceAttrs },
      )
      .setNodeSelection(pos)
      .run();
  }, [editor, getPos, node, replaceAttrs]);

  // Just added (the cursor or selection is on it) or a replacement: the
  // popover opens at once. A page that merely loads with an empty block in it
  // shows the bar and waits to be clicked.
  const autoOpen = (() => {
    if (props.selected) return true;
    const pos = getPos();
    if (!isValidPosition(pos) || !editor.isFocused) return false;
    const { from, to } = editor.state.selection;
    return from <= pos + node.nodeSize && to >= pos;
  })();

  return (
    <NodeViewWrapper>
      <ImageUploadCard
        autoOpen={autoOpen}
        accept={accept}
        limit={limit}
        maxSize={maxSize}
        upload={extension.options.upload}
        onError={extension.options.onError}
        onInsert={insertImages}
        onCancel={replaceAttrs ? cancelReplace : undefined}
      />
    </NodeViewWrapper>
  );
};
