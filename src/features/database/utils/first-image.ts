import type { JSONContent } from "@tiptap/core";
import { videoThumbnailSrc } from "src/components/tiptap-node/video-node/video-embed";

/** The first image — or video thumbnail, whichever comes first — in a page's
 *  content, for a card with no cover of its own (gallery and board, like other
 *  workspace apps do). A video counts when it has a still (the thumbnail its
 *  author set, or YouTube's); one without is passed over. Skips images still uploading
 *  (blob: addresses only exist on the device that dropped them). Walks
 *  into columns, callouts, toggles… in document order. */
export function firstImageSrc(
  content: JSONContent | null | undefined,
): string | null {
  if (!content) return null;
  const stack: JSONContent[] = [content];
  while (stack.length) {
    const node = stack.shift()!;
    if (node.type === "image") {
      const src = node.attrs?.src;
      if (typeof src === "string" && src && !src.startsWith("blob:")) {
        return src;
      }
    }
    if (node.type === "video") {
      const still = videoThumbnailSrc(
        node.attrs?.src as string | null | undefined,
        node.attrs?.poster as string | null | undefined,
      );
      if (still) return still;
    }
    if (node.content?.length) stack.unshift(...node.content);
  }
  return null;
}
