import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { PdfNodeView } from "./pdf-node-view";
import { PDF_DEFAULT_HEIGHT } from "./types";
import type { MediaUploadOptions } from "src/components/tiptap-node/media-upload-card";

/** Upload function, size limit and error callback (same as the audio block). */
export type PdfOptions = MediaUploadOptions;

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    pdf: {
      insertPdf: (attrs?: {
        src?: string;
        fileName?: string;
        caption?: string;
      }) => ReturnType;
    };
  }
}

export const PdfExtension = Node.create<PdfOptions>({
  name: "pdf",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addOptions() {
    return {
      upload: undefined,
      maxSize: 25 * 1024 * 1024,
      onError: undefined,
    };
  },

  addAttributes() {
    return {
      src: { default: null },
      fileName: { default: null },
      height: { default: PDF_DEFAULT_HEIGHT },
      caption: { default: "" },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="pdf"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": "pdf" })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(PdfNodeView);
  },

  addCommands() {
    return {
      insertPdf:
        (attrs = {}) =>
        ({ commands }) =>
          commands.insertContent({
            type: "pdf",
            attrs: {
              src: attrs.src ?? null,
              fileName: attrs.fileName ?? null,
              caption: attrs.caption ?? "",
            },
          }),
    };
  },
});
