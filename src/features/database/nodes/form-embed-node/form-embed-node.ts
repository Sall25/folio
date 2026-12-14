import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import type { ID } from "src/types";
import { FormEmbedNodeView } from "./form-embed-node-view";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    formEmbed: {
      /** Without ids: an empty block that asks which form to show. */
      insertFormEmbed: (sourceId?: ID, viewId?: ID) => ReturnType;
    };
  }
}

// A form, filled in right on the page: what pasting a form's link makes.
export const FormEmbedNode = Node.create({
  name: "formEmbed",
  group: "block",
  content: "block*",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      sourceId: { default: null },
      viewId: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="form-embed"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "form-embed" }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(FormEmbedNodeView);
  },

  addCommands() {
    return {
      insertFormEmbed:
        (sourceId, viewId) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: { sourceId: sourceId ?? null, viewId: viewId ?? null },
          }),
    };
  },
});
